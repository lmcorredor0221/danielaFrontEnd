(() => {
  'use strict';
  const root = document.getElementById('platform-app');
  const localHost = ['localhost', '127.0.0.1'].includes(location.hostname);
  // La consola y su API comparten origen. En local, el API institucional
  // reenvía este prefijo al proceso global aislado en loopback.
  // El servidor estático independiente de desarrollo (5173) conserva el
  // acceso directo al API global local; la demo integrada usa solo :3000.
  const devFrontend = localHost && location.port === '5173';
  const apiBase = document.documentElement.dataset.platformApiBase ||
    (devFrontend ? `${location.protocol}//${location.hostname}:3001` : location.origin);
  const state = { principal: null, tenants: [], events: [], selected: null, detail: null, tenantConfigDrafts: {}, tab: 'tenants', loading: false, createSubmitting: false, message: null, createOpen: false, issueOpen: false, activation: null, loginUsername: '', pendingStatus: null, tenantSettingsTab: 'overview', tenantSettings: null, authProviderDraft: null, aiProbe: null, tenantContextVersion: 0, tenantSettingsRequestIds: { ai: 0, auth: 0 }, auditLoaded: false, auditTenantId: '', auditFilters: null, auditQueryKey: '', auditRequestId: 0, analyticsCharts: { series: 'tokens', breakdown: 'tokens' }, operations: { filters: null, tenantOptions: [], tenantOptionsLoaded: false, status: 'idle', error: null, requestId: 0, queryKey: '', result: null }, catalog: { search: '', status: '', limit: 20, offset: 0, hasNext: false, loaded: false, queryKey: '' }, analytics: { filters: null, tenantOptions: [], tenantOptionsLoaded: false, status: 'idle', error: null, requestId: 0, queryKey: '', overview: null, usage: null, exportStatus: 'idle', exportError: null, exportRows: null, exportRequestId: 0, exportController: null }, licenses: { tenants: [], tenantsLoaded: false, tenantId: '', periodId: '', search: '', returnTo: '', periods: [], history: null, usage: null, status: 'idle', error: null, requestId: 0 }, comparison: { tenants: [], tenantsLoaded: false, tenantSearch: '', tenantSearchDraft: '', tenantOffset: 0, tenantHasNext: false, tenantLoading: false, tenantListRequestId: 0, periodsByTenant: {}, pairs: [], mode: 'FULL_PERIOD', from: '', to: '', firstDays: 30, provider: '', model: '', feature: '', includeSimulated: false, status: 'idle', error: null, result: null, requestId: 0, routeKey: '' } };
  state.catalogDraft = { search: '', status: '' };
  state.catalogUsage = { status: 'idle', requestId: 0, byTenant: {}, error: null, forbidden: false, asOf: null, from: null, to: null, truncated: false };
  const ANALYTICS_DAY_MS = 24 * 60 * 60 * 1000;
  const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
  const csrf = () => {
    const pair = document.cookie.split(';').map(value => value.trim()).find(value => value.startsWith('platform_csrf=') || value.startsWith('__Host-platform_csrf='));
    return pair ? decodeURIComponent(pair.slice(pair.indexOf('=') + 1)) : '';
  };
  const idempotencyKey = () => globalThis.crypto?.randomUUID?.() || `op_${Date.now()}_${Math.random().toString(36).slice(2)}`;
  function routeActivation() {
    const [path, query = ''] = location.hash.replace(/^#\/?/, '').split('?');
    if (path !== 'platform/activate') return null;
    return new URLSearchParams(query).get('token') || '';
  }
  function currentRoute() {
    const [path, query = ''] = location.hash.replace(/^#\/?/, '').split('?');
    const parts = path.split('/').filter(Boolean).map(value => { try { return decodeURIComponent(value); } catch { return ''; } });
    const params = new URLSearchParams(query);
    if (parts[0] === 'activity') return { view: 'audit', tenantId: params.get('tenantId') || '', filters: auditFiltersFromParams(params) };
    if (parts[0] === 'operations') return { view: 'operations', filters: operationsFiltersFromParams(params) };
    if (parts[0] === 'licenses') return { view: 'licenses', tenantId: params.get('tenantId') || '', periodId: params.get('periodId') || '', search: params.get('search') || '', returnTo: safeComparisonReturnTo(params.get('returnTo')) };
    if (parts[0] === 'comparison') {
      const count = Math.min(10, Math.max(0, Number(params.get('pairCount')) || 0));
      const pairs = Array.from({ length: count }, (_, index) => ({ tenantId: params.get(`tenant${index}`) || '', periodId: params.get(`period${index}`) || '' }));
      return { view: 'comparison', pairs, mode: ['FULL_PERIOD','CALENDAR','FIRST_N_DAYS'].includes(params.get('mode')) ? params.get('mode') : 'FULL_PERIOD',
        from: params.get('from') || '', to: params.get('to') || '', firstDays: Math.min(366, Math.max(1, Number(params.get('firstDays')) || 30)),
        provider: params.get('provider') || '', model: params.get('model') || '', feature: params.get('feature') || '', includeSimulated: params.get('includeSimulated') === 'true', run: params.get('run') === 'true' };
    }
    if (['overview','usage'].includes(parts[0])) return { view: parts[0], filters: analyticsFiltersFromParams(params) };
    if (parts[0] === 'institutions' && parts.length === 1) return { view: 'catalog', search: params.get('search') || '', status: params.get('status') || '', offset: Math.max(0, Number(params.get('offset')) || 0) };
    if (parts[0] === 'institutions' && parts.length === 3 && ['general', 'licenses', 'ai', 'auth', 'usage', 'audit'].includes(parts[2])) {
      const panel = parts[2] === 'general' ? 'overview' : parts[2];
      return { view: 'tenant', tenantId: parts[1], panel, periodId: params.get('periodId') || '', filters: panel === 'usage' ? { ...analyticsFiltersFromParams(params), tenantId: parts[1] } : panel === 'audit' ? auditFiltersFromParams(params, parts[1]) : null };
    }
    return { view: 'catalog', search: '', status: '', offset: 0 };
  }
  function catalogHash({ search = state.catalog.search, status = state.catalog.status, offset = state.catalog.offset } = {}) {
    const query = new URLSearchParams();
    if (search) query.set('search', search);
    if (status) query.set('status', status);
    if (offset) query.set('offset', String(offset));
    const serialized = query.toString();
    return `#/institutions${serialized ? `?${serialized}` : ''}`;
  }
  function analyticsFiltersFromParams(params) {
    const now = Date.now();
    const parsedFrom = Number(params.get('from')), parsedTo = Number(params.get('to'));
    return { from: Number.isSafeInteger(parsedFrom) && parsedFrom > 0 ? parsedFrom : now - 30 * ANALYTICS_DAY_MS,
      to: Number.isSafeInteger(parsedTo) && parsedTo > 0 ? parsedTo : now, timezone: params.get('timezone') || 'America/Bogota',
      tenantId: params.get('tenantId') || '', provider: params.get('provider') || '', model: params.get('model') || '',
      feature: params.get('feature') || '', includeSimulated: params.get('includeSimulated') === 'true',
      groupBy: ['TENANT','PROVIDER','MODEL','FEATURE','STAGE'].includes(params.get('groupBy')) ? params.get('groupBy') : 'FEATURE',
      limit: Math.min(100, Math.max(1, Number(params.get('limit')) || 20)) };
  }
  function analyticsFilterKey(filters) {
    return ['from','to','timezone','tenantId','provider','model','feature','includeSimulated','groupBy','limit'].map(key => `${key}=${filters?.[key] ?? ''}`).join('&');
  }
  function analyticsHash(view, filters = state.analytics.filters || analyticsFiltersFromParams(new URLSearchParams())) {
    const params = new URLSearchParams();
    for (const key of ['from','to','timezone','tenantId','provider','model','feature','includeSimulated','groupBy','limit']) {
      const value = filters?.[key];
      if (value !== undefined && value !== null && value !== '') params.set(key, String(value));
    }
    return `#/${view}${params.size ? `?${params.toString()}` : ''}`;
  }
  function operationsFiltersFromParams(params) {
    const now = Date.now(), parsedFrom = Number(params.get('from')), parsedTo = Number(params.get('to'));
    return { from: Number.isSafeInteger(parsedFrom) && parsedFrom > 0 ? parsedFrom : now - 30 * ANALYTICS_DAY_MS,
      to: Number.isSafeInteger(parsedTo) && parsedTo > 0 ? parsedTo : now, tenantId: params.get('tenantId') || '' };
  }
  function operationsHash(filters = state.operations.filters || operationsFiltersFromParams(new URLSearchParams())) {
    const params = new URLSearchParams();
    for (const key of ['from','to','tenantId']) if (filters?.[key] !== undefined && filters[key] !== '') params.set(key, String(filters[key]));
    return `#/operations?${params.toString()}`;
  }
  function auditFiltersFromParams(params, fixedTenantId = '') {
    const now = Date.now(), fromValue = params.get('from'), toValue = params.get('to');
    const parsedFrom = fromValue === null || fromValue.trim() === '' ? NaN : Number(fromValue);
    const parsedTo = toValue === null || toValue.trim() === '' ? NaN : Number(toValue);
    return { from: Number.isSafeInteger(parsedFrom) && parsedFrom >= 0 ? parsedFrom : now - 30 * ANALYTICS_DAY_MS,
      to: Number.isSafeInteger(parsedTo) && parsedTo > 0 ? parsedTo : now,
      tenantId: fixedTenantId || params.get('tenantId') || '', action: params.get('action') || '' };
  }
  function auditFilterKey(filters = state.auditFilters || auditFiltersFromParams(new URLSearchParams())) {
    return ['from','to','tenantId','action'].map(key => `${key}=${filters?.[key] ?? ''}`).join('&');
  }
  function auditHash(filters = state.auditFilters || auditFiltersFromParams(new URLSearchParams()), fixedTenantId = '') {
    const params = new URLSearchParams();
    for (const key of ['from','to','action']) if (filters?.[key] !== undefined && filters[key] !== '') params.set(key, String(filters[key]));
    if (!fixedTenantId && filters?.tenantId) params.set('tenantId', filters.tenantId);
    return fixedTenantId ? `#/institutions/${encodeURIComponent(fixedTenantId)}/audit?${params}` : `#/activity?${params}`;
  }
  const auditActionLabels = {
    TENANT_PROVISION_INITIAL_ADMIN:'Institución creada', TENANT_ADMIN_LOCAL_LINK_ISSUED:'Enlace de administrador emitido', INITIAL_ADMIN_ACTIVATED:'Administrador activado',
    TENANT_CONFIGURATION_UPDATED:'Configuración institucional actualizada', TENANT_SUSPENDED:'Institución suspendida', TENANT_REACTIVATED:'Institución reactivada',
    TENANT_ARCHIVED:'Institución archivada', TENANT_RESTORED:'Institución restaurada', TENANT_AI_CONFIGURATION_UPDATED:'Configuración de IA actualizada',
    TENANT_AUTH_PROVIDER_UPDATED:'Proveedor de acceso actualizado', TENANT_AUTH_POLICY_UPDATED:'Política de acceso actualizada', TENANT_AUTH_PROVIDER_VALIDATED:'Proveedor de acceso validado',
    TENANT_AI_CONNECTION_PROBE_REQUESTED:'Prueba de conexión de IA solicitada', TENANT_AI_CONNECTION_PROBE_COMPLETED:'Prueba de conexión de IA completada',
    TENANT_AI_CONNECTION_PROBE_FAILED:'Prueba de conexión de IA fallida', TENANT_AI_CONNECTION_PROBE_UNKNOWN:'Resultado de conexión de IA incierto',
    LICENSE_PERIOD_CREATED:'Período contractual creado', LICENSE_PERIOD_CONFIRMED:'Período contractual confirmado', LICENSE_PERIOD_AMENDED:'Período contractual modificado',
    LICENSE_PERIOD_CLOSED:'Período contractual cerrado', LICENSE_PERIOD_CANCELLED:'Período contractual cancelado', PERIOD_COST_CREATED:'Costo del período registrado',
    PERIOD_COST_REVERSED:'Costo del período reversado', PLATFORM_ANALYTICS_EXPORT:'Consumo exportado'
  };
  function safeComparisonReturnTo(value) {
    return typeof value === 'string' && value.length <= 2048 && value.startsWith('#/comparison?') ? value : '';
  }
  function licensesHash(tenantId = state.licenses.tenantId, periodId = state.licenses.periodId, search = state.licenses.search, returnTo = state.licenses.returnTo) {
    const params = new URLSearchParams();
    if (tenantId) params.set('tenantId', tenantId);
    if (periodId) params.set('periodId', periodId);
    if (search) params.set('search', search);
    if (safeComparisonReturnTo(returnTo)) params.set('returnTo', returnTo);
    return `#/licenses${params.size ? `?${params.toString()}` : ''}`;
  }
  function comparisonHash(value = state.comparison, run = false) {
    const params = new URLSearchParams();
    params.set('pairCount', String(Math.min(10, value.pairs.length)));
    value.pairs.slice(0, 10).forEach((pair, index) => { if (pair.tenantId) params.set(`tenant${index}`, pair.tenantId); if (pair.periodId) params.set(`period${index}`, pair.periodId); });
    params.set('mode', value.mode || 'FULL_PERIOD');
    for (const key of ['from','to','firstDays','provider','model','feature']) if (value[key] !== undefined && value[key] !== '') params.set(key, String(value[key]));
    if (value.includeSimulated) params.set('includeSimulated','true');
    if (run) params.set('run','true');
    return `#/comparison?${params.toString()}`;
  }
  function replaceHash(hash) { history.replaceState(null, '', `${location.pathname}${location.search}${hash}`); }
  function navigate(hash) {
    const next = hash.startsWith('#') ? hash : `#${hash}`;
    if (location.hash === next) { void syncRoute(); return; }
    location.hash = next;
  }
  function tenantHash(tenantId, panel = 'overview', query = null) {
    const routePanel = panel === 'overview' ? 'general' : panel;
    const search = query instanceof URLSearchParams ? query.toString() : String(query || '').replace(/^\?/, '');
    return `#/institutions/${encodeURIComponent(tenantId)}/${routePanel}${search ? `?${search}` : ''}`;
  }
  async function call(path, { method = 'GET', body, retry = true } = {}) {
    const headers = { Accept: 'application/json, application/problem+json', 'X-Request-Id': idempotencyKey() };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (!['GET', 'HEAD'].includes(method)) headers['X-Platform-CSRF'] = csrf();
    const response = await fetch(`${apiBase}/api/v1/platform${path}`, { method, headers, credentials: 'include', body: body === undefined ? undefined : JSON.stringify(body) });
    const data = response.status === 204 ? null : await response.json().catch(() => null);
    if (response.status === 401 && retry && !path.startsWith('/auth/')) {
      const renewed = await fetch(`${apiBase}/api/v1/platform/auth/refresh`, { method: 'POST', headers: { 'X-Platform-CSRF': csrf(), 'X-Request-Id': idempotencyKey() }, credentials: 'include' });
      if (renewed.ok) return call(path, { method, body, retry: false });
    }
    if (!response.ok) { const error = new Error(data?.detail || data?.title || 'No fue posible completar la solicitud.'); error.status = response.status; error.code = data?.title; throw error; }
    return data;
  }
  async function fetchAnalyticsExport(filters, signal, retry = true) {
    const query = analyticsExportQuery(filters);
    const response = await fetch(`${apiBase}/api/v1/platform/analytics/usage/export?${query}`, {
      method: 'GET', credentials: 'include', cache: 'no-store', signal,
      headers: { Accept: 'text/csv, application/problem+json', 'X-Request-Id': idempotencyKey() }
    });
    if (response.status === 401 && retry) {
      const renewed = await fetch(`${apiBase}/api/v1/platform/auth/refresh`, {
        method: 'POST', headers: { 'X-Platform-CSRF': csrf(), 'X-Request-Id': idempotencyKey() }, credentials: 'include', signal
      });
      if (renewed.ok) return fetchAnalyticsExport(filters, signal, false);
    }
    if (!response.ok) {
      const data = await response.json().catch(() => null);
      const error = new Error(data?.detail || data?.title || 'No fue posible preparar el archivo CSV.');
      error.status = response.status; error.code = data?.title; error.count = data?.count; error.maxRows = data?.maxRows;
      throw error;
    }
    return response;
  }
  function resetAnalyticsExport() {
    state.analytics.exportRequestId += 1;
    state.analytics.exportController?.abort();
    state.analytics.exportController = null;
    state.analytics.exportStatus = 'idle'; state.analytics.exportError = null; state.analytics.exportRows = null;
  }
  function setBusy(value) { state.loading = value; root.setAttribute('aria-busy', String(value)); }
  function message(text, kind = 'info') { state.message = { text, kind }; }
  function selectedTenant() { return state.detail?.id === state.selected ? state.detail : state.tenants.find(item => item.id === state.selected) || null; }
  function tenantContextIsCurrent(tenantId, contextVersion) { return state.selected === tenantId && state.tenantContextVersion === contextVersion; }
  function tenantPanelIsCurrent(tenantId, contextVersion, panel) {
    if (!tenantContextIsCurrent(tenantId, contextVersion)) return false;
    const route = currentRoute();
    return route.view === 'tenant' && route.tenantId === tenantId && route.panel === panel;
  }
  function changeTenantContext(tenantId) {
    if (state.selected !== tenantId) {
      state.auditRequestId += 1;
      state.auditTenantId = '';
      state.auditLoaded = false;
      state.events = [];
    }
    state.tenantContextVersion += 1;
    state.selected = tenantId;
    state.tenantSettingsRequestIds.ai += 1;
    state.tenantSettingsRequestIds.auth += 1;
    return state.tenantContextVersion;
  }
  function formMessage(form, text, kind = 'error') {
    const target = form?.closest('section')?.querySelector('[data-form-message]');
    if (!target) return;
    target.className = `form-message notice ${kind}`;
    target.setAttribute('role', kind === 'error' ? 'alert' : 'status');
    target.textContent = text;
  }
  function notice() { return state.message ? `<div class="notice ${esc(state.message.kind)}" role="${state.message.kind === 'error' ? 'alert' : 'status'}">${esc(state.message.text)}</div>` : ''; }
  function statusTag(status) { const kind = status === 'ACTIVE' || status === 'PILOT' ? 'active' : status === 'PROVISIONING' ? 'provisioning' : status === 'SUSPENDED' || status === 'ARCHIVED' ? 'suspended' : ''; return `<span class="tag ${kind}">${esc(status)}</span>`; }
  function publicHeader() { return `<header class="public-header"><a class="platform-brand" href="/platform-admin.html"><img src="img/daniela-tutor.jpg" alt=""><span>Daniela<small>Administración de plataforma</small></span></a><span class="global-badge">Acceso global · uso interno</span></header>`; }
  function loginView() {
    return `${publicHeader()}<section class="card login-card"><div class="eyebrow">Acceso local seguro</div><h1>Administración de plataforma</h1><p class="muted">Inicia con tu usuario y contraseña de administrador global. Esta sesión está separada de los accesos institucionales.</p>${notice()}<form id="platform-login" autocomplete="on"><div class="field"><label for="username">Usuario</label><input id="username" name="username" autocomplete="username" required minlength="3" maxlength="80" autofocus value="${esc(state.loginUsername)}"></div><div class="field"><label for="password">Contraseña</label><input id="password" type="password" name="password" autocomplete="current-password" required></div><div class="actions"><button class="btn" type="submit" ${state.loading ? 'disabled' : ''}>${state.loading ? 'Validando…' : 'Iniciar sesión'}</button>${state.loading ? '<span class="busy"><span class="spinner"></span>Verificando acceso</span>' : ''}</div></form><p class="footer-note">No requiere correo, dominio, proveedor externo ni MFA. Usa el mecanismo local de bootstrap de la plataforma.</p></section>`;
  }
  function activationView(token) {
    if (!token) return `${publicHeader()}<section class="card login-card"><div class="eyebrow">Activación local</div><h1>Enlace incompleto</h1><div class="notice error" role="alert">Falta el token de activación. Solicita al administrador de plataforma que emita un enlace nuevo.</div><a class="btn secondary" href="/platform-admin.html">Volver a administración</a></section>`;
    if (state.activation) return `${publicHeader()}<section class="card login-card receipt"><div class="eyebrow">Acceso institucional activado</div><h1>${esc(state.activation.tenantName)}</h1><p>Ya puedes iniciar sesión como administrador de esta institución.</p><div class="one-time"><strong>Usuario institucional</strong><div class="code">${esc(state.activation.adminLogin)}</div><small>Este identificador local no requiere buzón de correo.</small></div><a class="btn" href="/#/login?tenantId=${encodeURIComponent(state.activation.tenantId)}">Ir al inicio de sesión de la institución</a></section>`;
    return `${publicHeader()}<section class="card login-card"><div class="eyebrow">Activación local</div><h1>Define la contraseña institucional</h1><p class="muted">El enlace es de un solo uso. Esta contraseña pertenece al primer administrador de la institución.</p>${notice()}<form id="activate-admin"><div class="field"><label for="new-password">Nueva contraseña</label><input id="new-password" name="password" type="password" minlength="12" maxlength="1024" autocomplete="new-password" required></div><div class="field"><label for="confirm-password">Confirma la contraseña</label><input id="confirm-password" name="confirmPassword" type="password" minlength="12" maxlength="1024" autocomplete="new-password" required></div><button class="btn" type="submit" ${state.loading ? 'disabled' : ''}>${state.loading ? 'Activando…' : 'Activar acceso'}</button></form><p class="footer-note">Acceso institucional con usuario y contraseña; no se solicita segundo factor.</p></section>`;
  }
  function tenantStatusLabel(status) { return ({ PROVISIONING: 'En preparación', ACTIVE: 'Activa', PILOT: 'Piloto', SUSPENDED: 'Suspendida', ARCHIVED: 'Archivada' })[status] || 'Estado desconocido'; }
  function tenantStatusTag(status) { const kind = status === 'ACTIVE' || status === 'PILOT' ? 'active' : status === 'PROVISIONING' ? 'provisioning' : status === 'SUSPENDED' || status === 'ARCHIVED' ? 'suspended' : ''; return `<span class="tag ${kind}">${tenantStatusLabel(status)}</span>`; }
  function tenantAiCell(tenant) {
    const ai = tenant.aiSummary;
    if (!ai || ai.status === 'NOT_CONFIGURED') return '<span class="catalog-state muted">Sin configurar</span><small>Proveedor de IA pendiente</small>';
    const provider = ({ deepseek: 'DeepSeek', openai: 'OpenAI', gemini: 'Gemini', mock: 'Simulada' })[ai.provider] || 'Proveedor no identificado';
    const credential = ai.credentialConfigured ? 'Credencial configurada' : 'Falta credencial';
    return `<span class="catalog-state">${esc(provider)}</span><small>${esc(ai.model || 'Modelo no indicado')} · ${credential}</small>`;
  }
  function tenantAccessCell(tenant) {
    const access = tenant.accessSummary;
    if (!access) return '<span class="catalog-state muted">Estado no disponible</span>';
    const label = access.mode === 'LOCAL' ? 'Usuario y contraseña' : access.mode === 'LOCAL_AND_OIDC' ? 'Contraseña + OIDC' : access.mode === 'OIDC' ? 'OIDC' : 'Acceso institucional';
    const detail = access.mode === 'LOCAL' ? 'Acceso local habilitado' : access.configured ? 'Proveedor validado' : access.providerStatus === 'UNKNOWN' ? 'Validación pendiente' : 'Requiere revisión';
    return `<span class="catalog-state">${label}</span><small>${detail}</small>`;
  }
  function tenantUsageCell(tenant) {
    const usage = state.catalogUsage;
    if (usage.status === 'loading' || usage.status === 'idle') return '<span class="catalog-state muted">Consultando consumo…</span>';
    if (usage.status === 'error') return usage.forbidden
      ? '<span class="catalog-state muted">Sin permiso analítico</span>'
      : '<span class="catalog-state muted">Consumo no disponible</span>';
    const row = usage.byTenant[tenant.id];
    if (!row) return usage.truncated
      ? '<span class="catalog-state muted">N/D · resultados analíticos limitados</span>'
      : '<span class="catalog-state muted">Sin consumo registrado</span><small>Últimos 30 días</small>';
    const tokens = row.inputTokens === null || row.outputTokens === null
      ? `Tokens ${row.inputTokens === null ? 'entrada N/D' : analyticsNumber(row.inputTokens)} · ${row.outputTokens === null ? 'salida N/D' : analyticsNumber(row.outputTokens)}`
      : `${analyticsNumber(Number(row.inputTokens) + Number(row.outputTokens))} tokens`;
    const cost = row.estimatedCostUsd === null ? 'Costo N/D' : `${analyticsUsd(row.estimatedCostUsd)} estimado`;
    const partial = row.knownInputCalls < row.calls || row.knownOutputCalls < row.calls || row.knownCostCalls < row.calls;
    return `<span class="catalog-state">${tokens}</span><small>${cost}${partial ? ' · cobertura parcial' : ''}</small>`;
  }
  function tenantRows() {
    if (state.loading && !state.tenants.length) return '<div class="no-items"><span class="busy"><span class="spinner"></span>Cargando instituciones…</span></div>';
    if (!state.tenants.length) return `<div class="no-items"><strong>No hay instituciones para estos filtros.</strong><br><span>Prueba otro nombre o estado, o crea una institución.</span></div>`;
    const visible = state.tenants.slice(0, state.catalog.limit);
    const rows = visible.map(t => `<tr class="tenant-row" data-id="${esc(t.id)}"><td data-label="Institución"><div class="tenant-name">${esc(t.name)}</div><div class="tenant-meta"><span class="code">${esc(t.slug)}</span><span>Administrador: ${esc(t.initialAdmin?.login || 'Pendiente')}</span></div></td><td data-label="Estado">${tenantStatusTag(t.status)}</td><td data-label="Proveedor IA">${tenantAiCell(t)}</td><td data-label="Acceso institucional">${tenantAccessCell(t)}</td><td data-label="Consumo · 30 días">${tenantUsageCell(t)}</td><td data-label="Acciones"><button type="button" class="btn secondary" data-action="open-tenant" data-id="${esc(t.id)}" aria-label="Ver institución: ${esc(t.name)}">Administrar</button></td></tr>`).join('');
    const summary = state.catalogUsage.status === 'success' && state.catalogUsage.asOf
      ? `Consumo IA · últimos 30 días · corte ${new Date(Number(state.catalogUsage.asOf)).toLocaleString('es-CO', { timeZone: 'America/Bogota' })} (Bogotá) · simulaciones excluidas`
      : 'El consumo se consulta aparte con permiso analítico; la administración institucional permanece disponible.';
    return `<div class="catalog-table-scroll"><table class="analytics-table tenant-table"><caption>${esc(summary)}</caption><thead><tr><th scope="col">Institución</th><th scope="col">Estado</th><th scope="col">Proveedor IA</th><th scope="col">Acceso institucional</th><th scope="col">Consumo · 30 días</th><th scope="col"><span class="sr-only">Acciones</span></th></tr></thead><tbody>${rows}</tbody></table></div>
      ${state.catalogUsage.status === 'error' && !state.catalogUsage.forbidden ? `<div class="catalog-analytics-error" role="status">No pudimos cargar el consumo. La lista y la administración siguen disponibles. <button type="button" class="btn secondary" data-action="retry-catalog-analytics">Reintentar consumo</button></div>` : ''}
      <nav class="pagination" aria-label="Paginación de instituciones"><span>${visible.length} en esta página · Página ${Math.floor(state.catalog.offset / state.catalog.limit) + 1}${state.catalog.hasNext || state.catalog.offset ? ' · resultados por bloques de 20' : ''}</span><div class="actions"><button class="btn secondary" type="button" data-action="catalog-previous" ${state.catalog.offset === 0 || state.loading ? 'disabled' : ''}>Anterior</button><button class="btn secondary" type="button" data-action="catalog-next" ${!state.catalog.hasNext || state.loading ? 'disabled' : ''}>Siguiente</button></div></nav>`;
  }
  function createPanel() {
    if (!state.createOpen) return '';
    const saved = sessionStorage.getItem('platform.pendingCreate');
    let pending = null; try { pending = saved ? JSON.parse(saved) : null; } catch { pending = null; }
    return `<section class="card">
      <div class="section-head"><div><div class="eyebrow">Nueva institución</div><h2>Crear institución y su primer administrador</h2></div><button type="button" class="back" data-action="close-create">Cancelar</button></div>
      <p class="muted">La institución queda en preparación hasta que el administrador acepte su enlace local. No se envía correo.</p>
      <form id="create-tenant" data-key="${esc(pending?.idempotencyKey || '')}">
        <div class="two-col">
          <div class="field"><label for="new-tenant-name">Nombre institucional</label><input id="new-tenant-name" name="name" required minlength="2" maxlength="255" value="${esc(pending?.name || '')}"></div>
          <div class="field"><label for="new-tenant-slug">Identificador URL (slug)</label><input id="new-tenant-slug" name="slug" required pattern="[a-z0-9]+(-[a-z0-9]+)*" maxlength="64" placeholder="universidad-nueva" value="${esc(pending?.slug || '')}"></div>
          <div class="field"><label for="new-admin-username">Usuario del primer administrador</label><input id="new-admin-username" name="adminUsername" required minlength="3" maxlength="64" pattern="[A-Za-z0-9._-]+" placeholder="admin" value="${esc(pending?.adminUsername || '')}"></div>
          <div class="field"><label for="new-admin-name">Nombre del primer administrador</label><input id="new-admin-name" name="adminName" required minlength="1" maxlength="255" value="${esc(pending?.adminName || '')}"></div>
        </div>
        <div class="actions"><button class="btn" type="submit" ${state.createSubmitting ? 'disabled' : ''}>${state.createSubmitting ? 'Creando…' : 'Crear institución'}</button><span class="footer-note">Si la conexión falla, puedes reintentar con los mismos datos sin duplicar la institución.</span></div>
      </form>
    </section>`;
  }
  function tenantOverview() {
    const t = state.detail || state.tenants.find(item => item.id === state.selected);
    if (!t) return '';
    const branding = t.branding || {}, regional = t.regional || {};
    const draft = state.tenantConfigDrafts[t.id] || {};
    const configValue = (key, fallback = '') => draft[key] !== undefined ? draft[key] : fallback;
    const statusOptions = ({
      PROVISIONING: [['ARCHIVED','Archivar institución']],
      ACTIVE: [['SUSPENDED','Suspender acceso'],['ARCHIVED','Archivar institución']],
      PILOT: [['ACTIVE','Habilitar acceso'],['SUSPENDED','Suspender acceso'],['ARCHIVED','Archivar institución']],
      SUSPENDED: [['ACTIVE','Reactivar acceso'],['ARCHIVED','Archivar institución']],
      ARCHIVED: [['RESTORE','Restaurar al estado anterior']]
    })[t.status] || [];
    const pendingStatus = state.pendingStatus?.tenantId === t.id ? state.pendingStatus : null;
    return `<section class="card">
      <div class="section-head"><div><div class="eyebrow">Datos generales</div><h2>Configuración y primer administrador</h2></div></div>
      ${notice()}
      <div class="detail-list"><div class="detail-line"><strong>Identificador interno</strong><span class="code">${esc(t.id)}</span></div><div class="detail-line"><strong>Slug</strong><span class="code">${esc(t.slug)}</span></div><div class="detail-line"><strong>Primer administrador</strong><span>${esc(t.initialAdmin?.name || 'Pendiente')} · <span class="code">${esc(t.initialAdmin?.login || 'No asignado')}</span></span></div><div class="detail-line"><strong>Activación</strong><span>${esc(t.invitationStatus || 'Sin invitación')} ${t.invitationExpiresAt ? `· vence ${new Date(Number(t.invitationExpiresAt)).toLocaleString('es-CO')}` : ''}</span></div><div class="detail-line"><strong>Protección de datos</strong><span>${esc(t.dataProtectionMode)} · retención cero: ${t.zeroDataRetention ? 'sí' : 'no'}</span></div></div>
      <form id="tenant-config" data-id="${esc(t.id)}" data-context-version="${state.tenantContextVersion}"><input type="hidden" name="expectedVersion" value="${esc(t.controlVersion)}"><div class="two-col">
        <div class="field"><label for="config-name">Nombre institucional</label><input id="config-name" name="name" required minlength="2" maxlength="255" value="${esc(configValue('name', t.name))}"></div>
        <div class="field"><label for="config-domain">Dominio (opcional)</label><input id="config-domain" name="domain" maxlength="255" placeholder="Déjalo vacío si no tienes dominio" value="${esc(configValue('domain', t.domain || ''))}"></div>
        <div class="field"><label for="config-color">Color institucional</label><input id="config-color" name="color" type="color" value="${esc(configValue('color', /^#[0-9a-f]{6}$/i.test(branding.color || '') ? branding.color : '#315ee8'))}"></div>
        <div class="field"><label for="config-tagline">Frase institucional</label><input id="config-tagline" name="tagline" maxlength="160" value="${esc(configValue('tagline', branding.tagline || ''))}"></div>
        <div class="field"><label for="config-locale">Idioma</label><select id="config-locale" name="locale">${[['es-CO','Español (Colombia)'],['es-MX','Español (México)'],['es-CL','Español (Chile)'],['es-ES','Español (España)'],['en-US','English (US)']].map(([v,l]) => `<option value="${v}" ${configValue('locale', regional.locale || 'es-CO') === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
        <div class="field"><label for="config-timezone">Zona horaria</label><select id="config-timezone" name="timezone">${['America/Bogota','America/Mexico_City','America/Lima','America/Santiago','Europe/Madrid','UTC'].map(v => `<option ${configValue('timezone', regional.timezone || 'America/Bogota') === v ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
      </div><button class="btn" type="submit" ${state.loading ? 'disabled' : ''}>${state.loading ? 'Guardando…' : 'Guardar configuración'}</button></form>
      ${statusOptions.length ? `<section class="status-controls"><div><h3>Estado y acceso</h3><p class="footer-note">Suspender revoca sesiones activas y detiene el acceso institucional. Archivar conserva los datos y permite restaurar el estado anterior.</p></div><form id="tenant-status" data-id="${esc(t.id)}" data-context-version="${state.tenantContextVersion}"><input type="hidden" name="expectedVersion" value="${esc(t.controlVersion)}"><div class="two-col"><div class="field"><label for="tenant-next-status">Acción</label><select id="tenant-next-status" name="status">${statusOptions.map(([value,label]) => `<option value="${value}" ${pendingStatus?.status === value ? 'selected' : ''}>${label}</option>`).join('')}</select></div><div class="field"><label for="tenant-status-reason">Motivo del cambio</label><input id="tenant-status-reason" name="reason" required minlength="3" maxlength="500" placeholder="Describe brevemente la decisión" value="${esc(pendingStatus?.reason || '')}"></div></div><button class="btn secondary" type="submit" ${state.loading ? 'disabled' : ''}>${state.loading ? 'Actualizando…' : 'Actualizar estado'}</button></form></section>` : ''}
      <div class="one-time"><div class="section-head"><div><strong>Primer administrador</strong><p class="footer-note">Emite un enlace local para entregar la activación. El enlace anterior queda revocado.</p></div><button class="btn secondary" type="button" data-action="open-issue" ${t.status !== 'PROVISIONING' || state.loading ? 'disabled' : ''}>Emitir enlace</button></div>${state.issueOpen ? `<form id="issue-link" data-tenant-id="${esc(t.id)}" data-context-version="${state.tenantContextVersion}"><div class="field"><label for="issue-password">Confirma la contraseña global</label><input id="issue-password" name="password" type="password" required autocomplete="current-password"></div><button class="btn" type="submit">Confirmar y emitir</button></form>` : ''}${state.activationUrl ? `<div class="notice warning" role="status">Este enlace solo se muestra ahora. Cópialo y entrégalo al administrador por un canal local seguro; no se envía por correo.<div class="code" id="activation-url">${esc(state.activationUrl)}</div><button type="button" class="btn secondary" data-action="copy-link">Copiar enlace local</button></div>` : ''}</div>
    </section>`;
  }
  function tenantSettingsTabs() {
    return `<div class="tabs" role="tablist" aria-label="Configuración de la institución">
      ${[['overview','General'],['licenses','Licencias y períodos'],['ai','IA y cuotas'],['auth','Autenticación'],['usage','Consumo y costos'],['audit','Actividad']].map(([key,label]) => `<button class="tab ${state.tenantSettingsTab===key?'active':''}" role="tab" aria-selected="${state.tenantSettingsTab===key}" data-action="tenant-settings-tab" data-tab="${key}">${label}</button>`).join('')}
    </div>`;
  }
  function settingsLoading(panel) {
    const current = state.tenantSettings?.tenantId === state.selected && state.tenantSettings.contextVersion === state.tenantContextVersion ? state.tenantSettings : null;
    const status = current?.[`${panel}Status`];
    if (status !== 'success') {
      if (status === 'error') return `<section class="card"><div class="notice error" role="alert">${esc(current[`${panel}Error`] || 'No fue posible cargar este panel.')}</div><button type="button" class="btn secondary" data-action="reload-tenant-settings">Reintentar</button></section>`;
      return '<section class="card"><span class="busy"><span class="spinner"></span>Cargando configuración segura…</span></section>';
    }
    return '';
  }
  function authProviderKindLabel(kind) {
    return ({ GENERIC_OIDC: 'OIDC genérico', ENTRA: 'Microsoft Entra ID', GOOGLE_WORKSPACE: 'Google Workspace' })[kind] || 'OIDC genérico';
  }
  function syncAuthProviderKindFields(form) {
    const kind = form?.querySelector('[name="providerKind"]')?.value || 'GENERIC_OIDC';
    form?.querySelectorAll('[data-provider-kind-panel]').forEach(panel => { panel.hidden = panel.dataset.providerKindPanel !== kind; });
  }
  function tenantAiPanel() {
    const snapshot = state.tenantSettings?.ai;
    if (settingsLoading('ai')) return settingsLoading('ai');
    const c = snapshot;
    const probe = state.aiProbe?.tenantId === state.selected ? state.aiProbe : null;
    const providers = ['deepseek','openai','gemini'];
    const purpose = c.quotas.purposeQuotaLimits || {};
    return `<section class="card">
      <div class="section-head"><div><div class="eyebrow">Configuración por institución · v${esc(c.version)}</div><h2>Modelos y cuotas de IA</h2><p class="footer-note">Las claves se cifran en el servidor y nunca se vuelven a mostrar. Guardar no llama al proveedor.</p></div><button type="button" class="btn secondary" data-action="reload-tenant-settings">Actualizar</button></div>
      <div class="form-message" data-form-message role="status"></div>
      ${probe?.error?`<div class="notice warning" role="alert">${esc(probe.error)} ${probe.receipt?.operationId?'La operación quedó registrada; consulta el mismo recibo.':'La clave de solicitud se conserva. Puedes reintentar sin crear otra operación.'}<button type="button" class="btn secondary" data-action="refresh-ai-probe" ${probe.busy?'disabled':''}>Recuperar prueba</button></div>`:''}
      ${probe?.receipt ? `<section class="notice ${probe.receipt.status==='COMPLETED'?'success':probe.receipt.status==='FAILED'||probe.receipt.status==='UNKNOWN'?'warning':'info'}" aria-live="polite"><strong>${probe.receipt.status==='COMPLETED'?'Prueba completada':probe.receipt.status==='FAILED'?'Prueba fallida':probe.receipt.status==='UNKNOWN'?'Resultado incierto': 'Prueba en curso'}</strong><p>${esc(probe.receipt.message||'Daniela está consultando el estado de la prueba.')}</p>${probe.receipt.provider?`<p>Proveedor/modelo: ${esc(probe.receipt.provider)} · ${esc(probe.receipt.model||'')}</p>`:''}${probe.receipt.consumption?`<p>Consumo: ${esc(probe.receipt.consumption.inputTokens??0)} tokens de entrada · ${esc(probe.receipt.consumption.outputTokens??0)} de salida · USD ${esc(probe.receipt.consumption.costUsd??0)}</p>`:''}${probe.receipt.simulated===true?'<p><strong>Simulación de prueba:</strong> no se contactó un proveedor externo.</p>':''}${probe.receipt.status==='UNKNOWN'?'<p>Por seguridad no se repetirá automáticamente. Revisa cuotas y trazabilidad antes de iniciar otra prueba.</p>':''}<button type="button" class="btn secondary" data-action="refresh-ai-probe" ${probe.busy?'disabled':''}>Consultar estado</button></section>`:''}
      <form id="tenant-ai-config" data-tenant-id="${esc(state.selected)}" data-version="${esc(c.version)}" data-context-version="${state.tenantContextVersion}">
        <div class="two-col"><div class="field"><label for="tenant-ai-active">Proveedor activo</label><select id="tenant-ai-active" name="activeProvider">${providers.map(p=>`<option value="${p}" ${c.activeProvider===p?'selected':''}>${p}</option>`).join('')}</select></div><div class="field"><label>Revisión</label><input value="${esc(c.version)}" readonly aria-readonly="true"></div></div>
        <div class="two-col">${providers.map(p=>`<fieldset class="card"><legend><strong>${p}</strong></legend><p class="footer-note">Modelo vigente: ${esc(c.providers[p].model)} · credencial ${c.providers[p].credentialConfigured?'configurada':'no configurada'}</p><div class="field"><label for="model-${p}">Modelo</label><input id="model-${p}" name="model_${p}" maxlength="64" required value="${esc(c.providers[p].model)}"></div><div class="field"><label for="secret-${p}">Nueva API key</label><input id="secret-${p}" name="secret_${p}" type="password" autocomplete="new-password" maxlength="4096" placeholder="${c.providers[p].credentialConfigured?'Vacío conserva la credencial':'No configurada'}"></div><label class="field"><span><input type="checkbox" name="clear_${p}"> Borrar credencial guardada</span></label></fieldset>`).join('')}</div>
        <div class="two-col"><div class="field"><label for="ai-temperature">Temperatura</label><input id="ai-temperature" name="temperature" type="number" min="0" max="2" step="0.01" value="${esc(c.temperature)}"></div><div class="field"><label for="ai-max-output">Máximo de tokens por respuesta</label><input id="ai-max-output" name="maxOutputTokens" type="number" min="1" max="1000000" value="${esc(c.maxOutputTokens)}"></div></div>
        <h3>Cuotas institucionales</h3><div class="two-col">${[['monthlyTokenLimit','Tokens mensuales',c.quotas.monthlyTokenLimit],['monthlyBudgetUsd','Presupuesto mensual USD',c.quotas.monthlyBudgetUsd],['dailyTokensPerUser','Tokens diarios por usuario',c.quotas.dailyTokensPerUser],['tokensPerMinute','Tokens por minuto',c.quotas.tokensPerMinute],['alertThresholdPct','Umbral de alerta (%)',c.quotas.alertThresholdPct]].map(([name,label,value])=>`<div class="field"><label for="quota-${name}">${label}</label><input id="quota-${name}" name="quota_${name}" type="number" min="0" step="${name==='monthlyBudgetUsd'?'0.01':'1'}" value="${esc(value)}"></div>`).join('')}</div>
        <div class="field"><label for="purpose-quotas">Cuotas por finalidad (JSON)</label><textarea id="purpose-quotas" name="purposeQuotaLimits" rows="8" spellcheck="false">${esc(JSON.stringify(purpose,null,2))}</textarea><span class="footer-note">Se aceptan TUTOR_OPEN, WORKSHOP_EVALUATION, AUTHORING, TEACHER_TESTING y OTHER.</span></div>
        <label class="field"><span><input type="checkbox" name="forcePromptCache" ${c.forcePromptCache?'checked':''}> Alinear prefijos para caché de prompts</span></label>
        <div class="actions"><button class="btn" type="submit" ${state.loading?'disabled':''}>Guardar configuración de IA</button><button class="btn secondary" type="button" data-action="test-tenant-ai" ${state.loading||probe?.busy||!c.configured?'disabled':''}>${probe?.busy?'Consultando…':probe?.receipt?.status==='PENDING'?'Consultar prueba pendiente':'Probar proveedor guardado'}</button></div>
        <p class="footer-note">La prueba usa la configuración ya guardada, registra una operación y consume cuota. Guardar no llama al proveedor.</p>
      </form>
    </section>`;
  }
  function tenantAuthPanel() {
    if (settingsLoading('auth')) return settingsLoading('auth');
    const snapshot = state.tenantSettings.auth;
    const draft = state.authProviderDraft?.tenantId === state.selected ? state.authProviderDraft : null;
    const policy = snapshot.policy;
    const poc = policy.pocAccess || { enabled:false, startsAt:null, endsAt:null, channels:[], allowInstitutionalHandoff:false };
    const toDateTimeLocal = value => {
      if (!value) return '';
      const date = new Date(value);
      if (!Number.isFinite(date.getTime())) return '';
      return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0,16);
    };
    const providers = snapshot.providers || [];
    const providerRows = providers.length ? `<div class="tenant-list">${providers.map(provider=>{const kind=provider.providerKind||provider.claimsPolicy?.providerKind||'GENERIC_OIDC';return `<article class="tenant-row"><div><strong>${esc(provider.name)}</strong><div class="tenant-meta">${esc(authProviderKindLabel(kind))} · ${esc(provider.issuer)} · ${provider.enabled?'habilitado':'deshabilitado'} · ${provider.credentialConfigured?'credencial guardada':'sin credencial'} · metadata ${esc(provider.validationStatus)}</div></div><div class="actions"><button type="button" class="btn secondary" data-action="edit-auth-provider" data-id="${esc(provider.id)}">Editar</button><button type="button" class="btn secondary" data-action="validate-auth-provider" data-id="${esc(provider.id)}" ${provider.credentialConfigured?'':'disabled'}>Validar metadata</button></div></article>`;}).join('')}</div>` : '<div class="no-items">No hay proveedores OIDC registrados.</div>';
    const providerKind = draft?.providerKind || 'GENERIC_OIDC';
    const claimsPolicy = draft?.claimsPolicy?.providerKind === providerKind ? draft.claimsPolicy : providerKind === 'ENTRA'
      ? { providerKind, allowedDirectoryIds: [], jitMode: 'DISABLED' }
      : providerKind === 'GOOGLE_WORKSPACE' ? { providerKind, allowedHostedDomains: [], jitMode: 'DISABLED' }
        : { providerKind: 'GENERIC_OIDC', jitMode: 'VERIFIED_EMAIL' };
    const providerForm = draft ? `<form id="tenant-auth-provider" data-tenant-id="${esc(draft.tenantId)}" data-context-version="${state.tenantContextVersion}" data-id="${esc(draft.id)}" data-version="${esc(draft.version)}">
      <h3>${draft.version===0?'Nuevo proveedor OIDC':'Editar proveedor OIDC'}</h3><div class="two-col">
      <div class="field"><label for="oidc-provider-kind">Tipo de proveedor</label><select id="oidc-provider-kind" name="providerKind" required><option value="GENERIC_OIDC" ${providerKind==='GENERIC_OIDC'?'selected':''}>OIDC genérico</option><option value="ENTRA" ${providerKind==='ENTRA'?'selected':''}>Microsoft Entra ID</option><option value="GOOGLE_WORKSPACE" ${providerKind==='GOOGLE_WORKSPACE'?'selected':''}>Google Workspace</option></select><span class="footer-note">Configura el proveedor de identidad para esta institución. La selección no inicia una conexión ni valida credenciales.</span></div>
      <div class="field"><label for="oidc-name">Nombre</label><input id="oidc-name" name="name" required maxlength="128" value="${esc(draft.name)}"></div>
      <div class="field"><label for="oidc-client-id">Client ID</label><input id="oidc-client-id" name="clientId" required maxlength="255" value="${esc(draft.clientId)}"></div>
      <div class="field"><label for="oidc-issuer">Issuer URL</label><input id="oidc-issuer" name="issuer" required type="url" value="${esc(draft.issuer)}" placeholder="https://idp.example.org"></div>
      <div class="field"><label for="oidc-domain">Restricción de dominio</label><input id="oidc-domain" name="domainRestriction" maxlength="255" value="${esc(draft.domainRestriction)}"></div>
      <div class="field"><label for="oidc-default-role">Rol predeterminado</label><select id="oidc-default-role" name="defaultRole"><option value="estudiante" ${draft.defaultRole==='estudiante'?'selected':''}>Estudiante</option><option value="docente" ${draft.defaultRole==='docente'?'selected':''}>Docente</option></select></div>
      <div class="field"><label for="oidc-client-secret">Client secret</label><input id="oidc-client-secret" name="clientSecret" type="password" autocomplete="new-password" maxlength="4096" placeholder="${draft.credentialConfigured?'Vacío conserva la credencial':'Ingresa la credencial'}"></div>
      <div class="field" data-provider-kind-panel="GENERIC_OIDC" ${providerKind==='GENERIC_OIDC'?'':'hidden'}><label for="oidc-jit-mode">Alta automática de usuarios</label><select id="oidc-jit-mode" name="jitMode"><option value="DISABLED" ${claimsPolicy.jitMode==='DISABLED'?'selected':''}>Desactivada</option><option value="VERIFIED_EMAIL" ${claimsPolicy.jitMode==='VERIFIED_EMAIL'?'selected':''}>Correo verificado</option></select><span class="footer-note">Microsoft Entra ID y Google Workspace usan usuarios preaprovisionados; no crean cuentas automáticamente.</span></div>
      <div class="field" data-provider-kind-panel="ENTRA" ${providerKind==='ENTRA'?'':'hidden'}><label for="oidc-directory-ids">Directorios autorizados (un ID por línea)</label><textarea id="oidc-directory-ids" name="allowedDirectoryIdsText" rows="3" placeholder="00000000-0000-4000-8000-000000000001">${esc((claimsPolicy.allowedDirectoryIds||[]).join('\n'))}</textarea><span class="footer-note">Usa el identificador de directorio (tenant ID) de Microsoft Entra ID. Se exige al menos uno; el aprovisionamiento JIT queda desactivado.</span></div>
      <div class="field" data-provider-kind-panel="GOOGLE_WORKSPACE" ${providerKind==='GOOGLE_WORKSPACE'?'':'hidden'}><label for="oidc-hosted-domains">Dominios de Google Workspace (uno por línea)</label><textarea id="oidc-hosted-domains" name="allowedHostedDomainsText" rows="3" placeholder="universidad.edu">${esc((claimsPolicy.allowedHostedDomains||[]).join('\n'))}</textarea><span class="footer-note">Escribe los dominios institucionales verificados. Se exige al menos uno; el aprovisionamiento JIT queda desactivado.</span></div></div>
      <label class="field"><span><input name="enabled" type="checkbox" ${draft.enabled?'checked':''}> Proveedor habilitado</span></label>${draft.credentialConfigured?'<label class="field"><span><input name="clearSecret" type="checkbox"> Borrar credencial</span></label>':''}
      <div class="actions"><button class="btn" type="submit">Guardar proveedor</button><button type="button" class="btn secondary" data-action="cancel-auth-provider-edit">Cancelar</button></div>
      <p class="footer-note">Guardar invalida una validación anterior. La validación revisa issuer/metadata y presencia del secreto; no comprueba un inicio de sesión de una persona.</p></form>` : '';
    return `<section class="card"><div class="section-head"><div><div class="eyebrow">Autenticación por institución · política v${esc(policy.version)}</div><h2>Acceso institucional</h2></div><button type="button" class="btn secondary" data-action="reload-tenant-settings">Actualizar</button></div>
      <div class="form-message" data-form-message role="status"></div>
      <div class="notice">Modo actual: <strong>${esc(policy.mode)}</strong>${policy.providerId?` · proveedor ${esc(policy.providerId)}`:''}. El acceso global conserva usuario y contraseña, sin MFA.</div>
      ${providerRows}<div class="actions"><button type="button" class="btn secondary" data-action="new-auth-provider">Añadir proveedor OIDC</button></div>${providerForm}
      <form id="tenant-auth-policy" data-tenant-id="${esc(state.selected)}" data-version="${esc(policy.version)}" data-context-version="${state.tenantContextVersion}"><h3>Política de acceso</h3><div class="two-col"><div class="field"><label for="auth-mode">Métodos permitidos</label><select id="auth-mode" name="mode"><option value="LOCAL" ${policy.mode==='LOCAL'?'selected':''}>Usuario y contraseña local</option><option value="LOCAL_AND_OIDC" ${policy.mode==='LOCAL_AND_OIDC'?'selected':''}>Local y OIDC</option><option value="OIDC" ${policy.mode==='OIDC'?'selected':''}>Solo OIDC</option></select></div><div class="field"><label for="auth-provider">Proveedor OIDC</label><select id="auth-provider" name="providerId"><option value="">Selecciona proveedor</option>${providers.map(p=>`<option value="${esc(p.id)}" ${policy.providerId===p.id?'selected':''} ${p.validationStatus==='VALID'&&p.enabled?'':'disabled'}>${esc(p.name)} · ${esc(p.validationStatus)}</option>`).join('')}</select></div></div><p class="footer-note">OIDC requiere proveedor habilitado y validado. Cambiar a OIDC exclusivo exige además que un administrador institucional haya iniciado sesión mediante ese proveedor.</p><button class="btn" type="submit">Guardar política de acceso</button></form>
      <form id="tenant-poc-access" data-tenant-id="${esc(state.selected)}" data-version="${esc(policy.version)}" data-context-version="${state.tenantContextVersion}"><h3>Acceso temporal al piloto</h3><p class="footer-note">Control global por institución. El acceso piloto requiere usuarios preprovisionados. SSO y esta configuración comparten la revisión de concurrencia; si aparece un conflicto, actualiza y vuelve a revisar. Desactivar revoca solo las sesiones PoC de esta institución.</p><label class="field"><span><input type="checkbox" name="enabled" ${poc.enabled?'checked':''}> Habilitar acceso piloto</span></label><div class="two-col"><div class="field"><label for="poc-starts-at">Inicio (hora local)</label><input id="poc-starts-at" name="startsAt" type="datetime-local" value="${esc(toDateTimeLocal(poc.startsAt))}"></div><div class="field"><label for="poc-ends-at">Fin (hora local)</label><input id="poc-ends-at" name="endsAt" type="datetime-local" value="${esc(toDateTimeLocal(poc.endsAt))}"></div></div><div class="field"><span>Canales de acceso permitidos</span><label><input type="checkbox" name="channels" value="EMAIL_OTP" ${poc.channels?.includes('EMAIL_OTP')?'checked':''}> Código temporal por correo (cuando el transporte esté habilitado)</label><label><input type="checkbox" name="channels" value="EMAIL_LINK" ${poc.channels?.includes('EMAIL_LINK')?'checked':''}> Enlace de acceso por correo (cuando el transporte esté habilitado)</label><label><input type="checkbox" name="allowInstitutionalHandoff" ${poc.allowInstitutionalHandoff?'checked':''}> Entrega manual de un código PoC a usuarios preprovisionados</label></div><div class="actions"><button class="btn" type="submit">Guardar acceso temporal</button></div><p class="footer-note">La consola no envía correo. Los canales por correo se habilitarán solo cuando el transporte seguro esté listo; el código manual no se considera verificación del buzón.</p></form>
    </section>`;
  }
  function tenantDetail() {
    const tab = state.tenantSettingsTab;
    const tenant = selectedTenant();
    const context = tenant ? `<section class="tenant-context" data-testid="tenant-context" aria-label="Institución que estás configurando"><div><div class="eyebrow">Configuración por institución</div><h2>${esc(tenant.name)}</h2><div class="tenant-context-meta"><span class="code">${esc(tenant.slug)}</span><span class="code">ID ${esc(tenant.id)}</span>${statusTag(tenant.status)}</div></div><button class="btn secondary" type="button" data-action="back-list">← Volver al catálogo</button></section>` : '';
    if (!tenant) return `<section class="card">${state.loading ? '<span class="busy"><span class="spinner"></span>Cargando la ficha de la institución…</span>' : `${notice()}<p>No se pudo abrir esta institución.</p><button class="btn secondary" type="button" data-action="retry-route">Reintentar</button> <a class="btn secondary" href="${catalogHash()}">Volver al catálogo</a>`}</section>`;
    const panel = tab === 'overview' ? tenantOverview()
      : tab === 'ai' ? tenantAiPanel()
      : tab === 'auth' ? tenantAuthPanel()
      : tab === 'licenses' ? licenseManagementView({ contextual: true })
      : tab === 'usage' ? usageView({ contextualTenantId: tenant.id })
      : tab === 'audit' ? `<section class="card"><div class="section-head"><div><div class="eyebrow">Actividad institucional</div><h2>Actividad y auditoría</h2><p class="footer-note">Eventos de esta institución; no se muestran prompts, secretos ni datos de otras instituciones.</p></div></div>${auditView({fixedTenantId:tenant.id})}</section>`
      : '<section class="card"><p>Selecciona una sección válida.</p></section>';
    return `${context}${tenantSettingsTabs()}${tab==='overview'?'':notice()}${panel}`;
  }
  async function loadTenantSettings(tenantId, { panel, renderAfter = true, contextVersion = state.tenantContextVersion } = {}) {
    if (!['ai', 'auth'].includes(panel) || !tenantContextIsCurrent(tenantId, contextVersion)) return false;
    const requestId = ++state.tenantSettingsRequestIds[panel];
    const current = state.tenantSettings?.tenantId === tenantId && state.tenantSettings.contextVersion === contextVersion
      ? state.tenantSettings : { tenantId, contextVersion, ai: null, auth: null, aiStatus: null, authStatus: null, aiError: null, authError: null };
    state.tenantSettings = { ...current, [`${panel}Status`]: 'loading', [`${panel}Error`]: null };
    if (renderAfter) render();
    try {
      const result = await call(`/tenants/${encodeURIComponent(tenantId)}/${panel === 'ai' ? 'ai-config' : 'auth-settings'}`);
      if (!tenantContextIsCurrent(tenantId, contextVersion) || requestId !== state.tenantSettingsRequestIds[panel]) return false;
      const latest = state.tenantSettings?.tenantId === tenantId && state.tenantSettings.contextVersion === contextVersion
        ? state.tenantSettings : current;
      state.tenantSettings = { ...latest, [panel]: result, [`${panel}Status`]: 'success', [`${panel}Error`]: null };
    } catch (error) {
      if (!tenantContextIsCurrent(tenantId, contextVersion) || requestId !== state.tenantSettingsRequestIds[panel]) return false;
      const latest = state.tenantSettings?.tenantId === tenantId && state.tenantSettings.contextVersion === contextVersion
        ? state.tenantSettings : current;
      state.tenantSettings = { ...latest, [`${panel}Status`]: 'error', [`${panel}Error`]: error.message };
    }
    if (renderAfter) render();
    return true;
  }
  function auditView({ fixedTenantId = '' } = {}) {
    const filters = state.auditFilters || auditFiltersFromParams(new URLSearchParams(),fixedTenantId), fixedTenant = fixedTenantId ? selectedTenant() : null;
    const tenantSelected = filters.tenantId && !state.tenants.some(item=>item.id===filters.tenantId) ? `<option value="${esc(filters.tenantId)}" selected>${esc(filters.tenantId)}</option>` : '';
    const tenantField = fixedTenantId ? `<input type="hidden" name="tenantId" value="${esc(fixedTenantId)}"><div class="field"><label>Institución</label><span class="fixed-filter-value">${esc(fixedTenant?.name||fixedTenantId)}</span></div>`
      : `<div class="field"><label for="audit-tenant">Institución</label><select id="audit-tenant" name="tenantId"><option value="">Todas las instituciones</option>${tenantSelected}${state.tenants.map(item=>`<option value="${esc(item.id)}" ${filters.tenantId===item.id?'selected':''}>${esc(item.name)}</option>`).join('')}</select></div>`;
    const actionOptions=Object.entries(auditActionLabels).map(([value,label])=>`<option value="${value}" ${filters.action===value?'selected':''}>${esc(label)}</option>`).join('');
    const form=`<form id="audit-filters" class="audit-filter-grid" ${fixedTenantId?`data-fixed-tenant="${esc(fixedTenantId)}"`:''} aria-label="Filtros de actividad"><div class="field"><label for="audit-from">Desde</label><input id="audit-from" name="fromDate" type="date" required value="${esc(analyticsDateInZone(filters.from,'America/Bogota'))}"></div><div class="field"><label for="audit-to">Hasta (inclusive)</label><input id="audit-to" name="toDate" type="date" required value="${esc(analyticsDateInZone(filters.to-1,'America/Bogota'))}"></div>${tenantField}<div class="field"><label for="audit-action">Tipo de evento</label><select id="audit-action" name="action"><option value="">Todos los eventos</option>${actionOptions}</select></div><div class="actions"><button class="btn" type="submit">Aplicar filtros</button><button class="btn secondary" type="button" data-action="reload-audit" ${state.loading?'disabled':''}>Actualizar</button><button class="btn secondary" type="button" data-action="export-audit" ${state.events.length?'':'disabled'}>Exportar resultados</button></div></form>`;
    if (state.loading && !state.auditLoaded) return `${form}<div class="no-items" role="status"><span class="busy"><span class="spinner"></span>Consultando eventos para este ámbito…</span></div>`;
    if (!state.events.length) return `${form}<div class="no-items">No hay eventos para la institución, tipo y fechas seleccionados.</div>`;
    const rows=state.events.map(event=>{
      const tenantName=event.tenantId?(state.tenants.find(item=>item.id===event.tenantId)?.name||event.tenantId):'Plataforma';
      const date=new Date(Number(event.createdAt)).toLocaleString('es-CO',{timeZone:'America/Bogota'});
      const outcome=event.outcome==='SUCCESS'?'Completado':event.outcome==='FAILED'?'Fallido':event.outcome||'N/D';
      return `<tr><td>${esc(date)}</td><td><strong>${esc(auditActionLabels[event.action]||event.action)}</strong><div class="footer-note code">${esc(event.action)}</div>${event.reason?`<div class="footer-note">Motivo: ${esc(event.reason)}</div>`:''}</td><td>${esc(tenantName)}</td><td>${esc(event.actorId||'Sistema')}</td><td>${esc(outcome)}</td></tr>`;
    }).join('');
    return `${form}<div class="section-head"><p class="footer-note">Hasta 100 eventos que coinciden con el filtro. Hora de Bogotá (UTC−5). El CSV exporta solo estos resultados.</p><span class="footer-note">${analyticsNumber(state.events.length)} eventos</span></div><div class="analytics-table-scroll" tabindex="0"><table class="analytics-table audit-table"><caption class="sr-only">Actividad global de la plataforma</caption><thead><tr><th>Fecha · Bogotá</th><th>Acción</th><th>Institución</th><th>Actor</th><th>Resultado</th></tr></thead><tbody>${rows}</tbody></table></div>${state.events.length===100?'<p class="notice warning">Se alcanzó el máximo de 100 eventos. Reduce el rango o elige un tipo de evento para revisar la actividad completa.</p>':''}`;
  }
  function downloadAuditCsv() {
    const cell=value=>{let text=String(value??'');if(/^[=+@\-]/.test(text))text=`'${text}`;return `"${text.replace(/"/g,'""')}"`;};
    const rows=[['Fecha UTC','Acción','Código de acción','Institución','ID institución','Actor','Resultado','Motivo'],...state.events.map(event=>[
      new Date(Number(event.createdAt)).toISOString(),auditActionLabels[event.action]||event.action,event.action,
      event.tenantId?(state.tenants.find(item=>item.id===event.tenantId)?.name||event.tenantId):'Plataforma',event.tenantId||'',event.actorId||'Sistema',event.outcome||'',event.reason||''
    ])];
    const blob=new Blob(['\uFEFF',rows.map(row=>row.map(cell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),anchor=document.createElement('a');
    anchor.href=url;anchor.download=`daniela-auditoria-${new Date().toISOString().slice(0,10)}.csv`;document.body.append(anchor);anchor.click();anchor.remove();URL.revokeObjectURL(url);
    message(`CSV generado con ${analyticsNumber(state.events.length)} eventos del filtro actual.`,'success');render();
  }
  function operationCounter(source, label) {
    return `<div><strong>${esc(label)}</strong><div class="footer-note">Pend. ${analyticsNumber(source?.pending)} · iniciadas ${analyticsNumber(source?.startedInWindow)} · cerradas ${analyticsNumber(source?.completedInWindow)} · fallidas ${analyticsNumber(source?.failedInWindow)}${source?.unknownInWindow ? ` · inciertas ${analyticsNumber(source.unknownInWindow)}` : ''}${source?.uncertainInWindow ? ` · inciertas ${analyticsNumber(source.uncertainInWindow)}` : ''}</div></div>`;
  }
  function operationsLoadState() {
    const value = state.operations;
    if (value.status === 'loading' && !value.result) return '<div class="notice" role="status"><span class="busy"><span class="spinner"></span>Consultando actividad operacional agregada…</span></div>';
    if (value.status === 'error' && !value.result) return `<div class="notice error" role="alert">${esc(value.error || 'No se pudo consultar operación.')} <button class="btn secondary" type="button" data-action="retry-operations">Reintentar</button></div>`;
    if (value.status === 'error') return `<div class="notice warning" role="status">${esc(value.error || 'No se pudo actualizar el reporte.')} Se conserva la última consulta del mismo filtro. <button class="btn secondary" type="button" data-action="retry-operations">Reintentar</button></div>`;
    if (value.status === 'loading') return '<div class="notice" role="status"><span class="busy"><span class="spinner"></span>Actualizando operación…</span></div>';
    return '';
  }
  function operationsView() {
    const value = state.operations, filters = value.filters || operationsFiltersFromParams(new URLSearchParams()), result = value.result;
    const tenantOptions = value.tenantOptions.map(row => `<option value="${esc(row.id)}" ${filters.tenantId === row.id ? 'selected' : ''}>${esc(row.name)}</option>`).join('');
    const rows = result?.tenants || [];
    const pendingTenants = rows.filter(row => Object.values(row.operations || {}).some(source => Number(source?.pending || 0) > 0)).length;
    const activeStudents = rows.reduce((sum, row) => sum + Number(row.adoption?.activeStudents || 0), 0);
    const interactions = rows.reduce((sum, row) => sum + Number(row.adoption?.interactions || 0), 0);
    const table = rows.length ? `<div class="analytics-table-scroll" tabindex="0"><table class="analytics-table operations-table"><thead><tr><th>Institución</th><th>Adopción aceptada</th><th>Diseño de talleres</th><th>Generación</th><th>Documentos / conocimiento</th><th>Tutor</th><th>Outbox</th><th>Latencia IA registrada</th><th>Acciones</th></tr></thead><tbody>${rows.map(row => {
      const op = row.operations || {}, outbox = op.outboxPublication || {}, latency = row.aiLatency || {};
      return `<tr><td><strong>${esc(row.name)}</strong><br>${statusTag(row.status)}<div class="footer-note">${esc(row.tenantId)}</div></td><td>${analyticsNumber(row.adoption?.activeStudents)} estudiantes · ${analyticsNumber(row.adoption?.interactions)} interacciones<div class="footer-note">Taller ${analyticsNumber(row.adoption?.workshopStudents)} · tutor ${analyticsNumber(row.adoption?.tutorStudents)} · refuerzo ${analyticsNumber(row.adoption?.reinforcementStudents)} · licenciados ${analyticsNumber(row.adoption?.licensedStudents)}</div></td><td>${operationCounter(op.authoring,'Autoría')}</td><td>${operationCounter(op.workshopGeneration,'Generación')}</td><td>${operationCounter(op.documentExtraction,'Extracción')}<hr>${operationCounter(op.courseKnowledge,'Conocimiento')}</td><td>${operationCounter(op.tutorTurns,'Turnos tutor')}</td><td><strong>Pend. publicación ${analyticsNumber(outbox.pendingPublication)}</strong><div class="footer-note">Eventos ${analyticsNumber(outbox.eventsCreated)} · publicados ${analyticsNumber(outbox.publishedInWindow)}</div></td><td>${latency.samples ? `p50 ${analyticsNumber(latency.p50Ms)} ms · p95 ${analyticsNumber(latency.p95Ms)} ms` : 'N/D'}<div class="footer-note">${analyticsNumber(latency.samples)} llamadas registradas</div></td><td><div class="actions"><a class="btn secondary" href="${tenantHash(row.tenantId)}">Ficha</a><a class="btn secondary" href="#/activity?tenantId=${encodeURIComponent(row.tenantId)}">Auditoría</a></div></td></tr>`;
    }).join('')}</tbody></table></div>` : '<div class="no-items">No hay instituciones que coincidan con este filtro en el corte consultado.</div>';
    return `<div class="dash-head"><div><div class="eyebrow">Salud operacional</div><h1>Operación y adopción</h1><p class="muted">Consulta estados durables por institución y la interacción aceptada por estudiantes. Esta pantalla agrega datos; no reclama ni modifica trabajos.</p></div><div class="actions"><button class="btn secondary" type="button" data-action="retry-operations" ${value.status==='loading'?'disabled':''}>Actualizar</button></div></div>
      <form class="analytics-filters" id="operations-filters"><div class="analytics-filter-grid"><label class="field">Desde<input id="operations-from" name="fromDate" type="date" value="${esc(analyticsDateInZone(filters.from,'America/Bogota'))}" required></label><label class="field">Hasta, inclusive<input id="operations-to" name="toDate" type="date" value="${esc(analyticsDateInZone(Math.max(filters.from,filters.to-1),'America/Bogota'))}" required></label><label class="field">Institución<select id="operations-tenant" name="tenantId"><option value="">Todas las instituciones</option>${tenantOptions}</select></label></div><div class="analytics-filter-actions"><button class="btn" type="submit">Aplicar filtros</button><span class="footer-note">Máximo 93 días · zona America/Bogota. El corte se conserva en la URL.</span></div></form>
      ${operationsLoadState()}${result ? `<div class="analytics-metrics">${analyticsMetric('Instituciones consultadas',analyticsNumber(result.tenantCount),result.truncated?'Resultado limitado a 100 instituciones':'En el ámbito seleccionado')}${analyticsMetric('Estudiantes activos',analyticsNumber(activeStudents),'Por interacción aceptada y clave seudonimizada')}${analyticsMetric('Interacciones aceptadas',analyticsNumber(interactions),'En la ventana elegida')}${analyticsMetric('Instituciones con pendientes',analyticsNumber(pendingTenants),'Al menos una fuente durable pendiente')}</div>
      <section class="card"><div class="section-head"><div><h2>Estado por institución</h2><p class="footer-note">Pendientes actuales; iniciadas/cerradas/fallidas corresponden a la ventana. Cada fuente conserva su semántica.</p></div><span class="footer-note">Corte: ${new Date(Number(result.asOf)).toLocaleString('es-CO',{timeZone:result.window?.timezone||'America/Bogota'})} · ${esc(result.window?.timezone||'America/Bogota')}</span></div>${table}</section>
      <div class="notice warning">${result.quality?.accountActivity==='NOT_AVAILABLE'?'No existe instrumentación para afirmar actividad de cuentas; se muestran estudiantes con interacción aceptada. ':''}La latencia corresponde a llamadas IA registradas, no a la latencia completa del flujo. El pendiente del outbox significa evento durable no publicado; no representa el backlog PgBoss.</div>` : ''}`;
  }
  async function loadOperations(filters, { force = false } = {}) {
    const key = `from=${filters.from}&to=${filters.to}&tenantId=${filters.tenantId || ''}`;
    if (!force && state.operations.queryKey === key && state.operations.status === 'success') { render(); return; }
    const requestId = ++state.operations.requestId, sameFilterData = state.operations.queryKey === key;
    state.operations.filters = filters; state.operations.queryKey = key; state.operations.status = 'loading'; state.operations.error = null;
    if (!sameFilterData) state.operations.result = null;
    render();
    const params = new URLSearchParams({ from: String(filters.from), to: String(filters.to) }); if (filters.tenantId) params.set('tenantId',filters.tenantId);
    try {
      const [result, tenants] = await Promise.all([call(`/analytics/operations?${params.toString()}`), state.operations.tenantOptionsLoaded ? Promise.resolve(null) : call('/tenants?limit=100&offset=0').catch(() => null)]);
      if (requestId !== state.operations.requestId || state.operations.queryKey !== key) return;
      if (tenants) { state.operations.tenantOptions = (tenants.tenants || []).map(({id,name}) => ({id,name})); state.operations.tenantOptionsLoaded = true; }
      else if (!state.operations.tenantOptionsLoaded) { state.operations.tenantOptions = (result.tenants || []).map(row => ({id:row.tenantId,name:row.name})); state.operations.tenantOptionsLoaded = true; }
      const knownOptions = new Map(state.operations.tenantOptions.map(row => [row.id,row]));
      for (const row of result.tenants || []) knownOptions.set(row.tenantId,{id:row.tenantId,name:row.name});
      state.operations.tenantOptions = [...knownOptions.values()].sort((a,b)=>a.name.localeCompare(b.name,'es'));
      state.operations.result = result; state.operations.status = 'success';
    } catch (error) {
      if (requestId !== state.operations.requestId || state.operations.queryKey !== key) return;
      state.operations.status = 'error'; state.operations.error = error.message || 'No se pudo consultar operación.';
    }
    render();
  }
  function analyticsNumber(value) { return new Intl.NumberFormat('es-CO', { maximumFractionDigits: 0 }).format(Number(value || 0)); }
  function analyticsUsd(value) {
    if (value === null || value === undefined) return 'N/D';
    return new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'USD', maximumFractionDigits: 4 }).format(Number(value));
  }
  function analyticsDateInZone(timestamp, timezone) {
    const parts = new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(Number(timestamp)));
    const get = type => parts.find(part => part.type === type)?.value || '';
    return `${get('year')}-${get('month')}-${get('day')}`;
  }
  function analyticsDateBoundary(date, timezone) {
    const target = Date.parse(`${date}T00:00:00Z`);
    if (!Number.isFinite(target)) return NaN;
    let guess = target;
    const formatter = new Intl.DateTimeFormat('en-US', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
    for (let attempt = 0; attempt < 3; attempt++) {
      const parts = formatter.formatToParts(new Date(guess));
      const get = type => Number(parts.find(part => part.type === type)?.value || 0);
      const represented = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
      guess = target - (represented - guess);
    }
    return guess;
  }
  function analyticsQuery(filters) {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(filters || {})) if (value !== undefined && value !== null && value !== '') params.set(key, String(value));
    return params.toString();
  }
  function analyticsExportQuery(filters) {
    const params = new URLSearchParams();
    for (const key of ['from','to','timezone','tenantId','provider','model','feature']) {
      const value = filters?.[key];
      if (value !== undefined && value !== null && value !== '') params.set(key, String(value));
    }
    if (filters?.includeSimulated) params.set('includeSimulated','true');
    return params.toString();
  }
  function analyticsFiltersView(view, { fixedTenantId = null } = {}) {
    const filters = state.analytics.filters || analyticsFiltersFromParams(new URLSearchParams());
    const options = state.analytics.tenantOptions || [];
    const tenantSelected = filters.tenantId && !options.some(item => item.id === filters.tenantId)
      ? `<option value="${esc(filters.tenantId)}" selected>${esc(filters.tenantId)}</option>` : '';
    const fixedTenant = fixedTenantId ? selectedTenant() : null;
    const tenantField = fixedTenantId
      ? `<div class="field"><label for="analytics-tenant">Institución</label><input id="analytics-tenant" type="hidden" name="tenantId" value="${esc(fixedTenantId)}"><span class="fixed-filter-value">${esc(fixedTenant?.name || fixedTenantId)}</span></div>`
      : `<div class="field"><label for="analytics-tenant">Institución</label><select id="analytics-tenant" name="tenantId"><option value="">Todas las instituciones</option>${tenantSelected}${options.map(item => `<option value="${esc(item.id)}" ${filters.tenantId === item.id ? 'selected' : ''}>${esc(item.name)} · ${esc(item.id)}</option>`).join('')}</select></div>`;
    const features = ['AUTHORING','AUTHORING_HELP','TUTORING','REMEDIATION','EVALUATION','TEACHER_TESTS','DOCUMENTS','PLATFORM_OPERATIONS','OTHER','UNCLASSIFIED'];
    const primaryFields = `<div class="field"><label for="analytics-from">Desde</label><input id="analytics-from" name="fromDate" type="date" required value="${esc(analyticsDateInZone(filters.from, filters.timezone))}"></div>
        <div class="field"><label for="analytics-to">Hasta (inclusive)</label><input id="analytics-to" name="toDate" type="date" required value="${esc(analyticsDateInZone(filters.to - 1, filters.timezone))}"></div>
        ${tenantField}
        <div class="field"><label for="analytics-provider">Proveedor</label><input id="analytics-provider" name="provider" maxlength="32" placeholder="Todos" value="${esc(filters.provider)}"></div>
        <div class="field"><label for="analytics-model">Modelo</label><input id="analytics-model" name="model" maxlength="64" placeholder="Todos" value="${esc(filters.model)}"></div>`;
    const advancedFields = `<div class="field"><label for="analytics-feature">Funcionalidad</label><select id="analytics-feature" name="feature"><option value="">Todas</option>${features.map(value => `<option value="${value}" ${filters.feature === value ? 'selected' : ''}>${value}</option>`).join('')}</select></div>
        <div class="field"><label for="analytics-timezone">Zona horaria del reporte</label><select id="analytics-timezone" name="timezone">${[['America/Bogota','Bogotá'],['UTC','UTC'],['America/Mexico_City','Ciudad de México'],['America/New_York','Nueva York']].map(([value,label]) => `<option value="${value}" ${filters.timezone === value ? 'selected' : ''}>${label}</option>`).join('')}</select></div>
        ${view === 'usage' ? `<div class="field"><label for="analytics-group">Desglosar por</label><select id="analytics-group" name="groupBy">${[['FEATURE','Funcionalidad'],['PROVIDER','Proveedor'],['MODEL','Modelo'],['STAGE','Etapa'],['TENANT','Institución']].map(([value,label]) => `<option value="${value}" ${filters.groupBy === value ? 'selected' : ''}>${label}</option>`).join('')}</select></div>` : ''}`;
    const advancedIsOpen = Boolean(filters.feature || filters.timezone !== 'America/Bogota' || (view === 'usage' && filters.groupBy !== 'FEATURE'));
    const fields = view === 'usage'
      ? `<div class="analytics-filter-grid analytics-filter-grid-primary">${primaryFields}</div><details class="analytics-advanced-filters" ${advancedIsOpen ? 'open' : ''}><summary>Filtros avanzados · funcionalidad, zona horaria y agrupación</summary><div class="analytics-filter-grid">${advancedFields}</div></details>`
      : `<div class="analytics-filter-grid">${primaryFields}${advancedFields}</div>`;
    return `<form class="analytics-filters analytics-filters--${view}" id="analytics-filters" data-view="${view}" ${fixedTenantId ? `data-tenant-context-id="${esc(fixedTenantId)}"` : ''} aria-label="Filtros de analítica">
      ${fields}
      <div class="analytics-filter-actions"><label class="analytics-check"><input type="checkbox" name="includeSimulated" ${filters.includeSimulated ? 'checked' : ''}> Incluir registros simulados</label><button class="btn" type="submit" ${state.analytics.status === 'loading' ? 'disabled' : ''}>${state.analytics.status === 'loading' ? 'Actualizando…' : 'Aplicar filtros'}</button><button class="btn secondary" type="button" data-action="retry-analytics" ${state.analytics.status === 'loading' ? 'disabled' : ''}>Actualizar datos</button><span class="footer-note">Las fechas se interpretan en ${esc(filters.timezone)}; el final se incluye completo.</span></div>
      <div class="form-message" data-analytics-message role="status">${esc(state.analytics.formError || '')}</div>
    </form>`;
  }
  function analyticsExportPanel() {
    const exporting = state.analytics.exportStatus === 'loading';
    const canExport = Boolean(state.analytics.usage) && state.analytics.status !== 'loading';
    let status = '';
    if (exporting) status = '<p class="analytics-export-status" role="status" aria-live="polite">Preparando el CSV con los filtros actuales. La consulta puede tardar unos segundos.</p>';
    else if (state.analytics.exportStatus === 'success') status = `<p class="analytics-export-status success" role="status" aria-live="polite">Descarga iniciada: ${analyticsNumber(state.analytics.exportRows)} llamadas. El archivo corresponde a los filtros aplicados.</p>`;
    else if (state.analytics.exportStatus === 'cancelled') status = '<p class="analytics-export-status warning" role="status" aria-live="polite">Descarga cancelada. No se generó un archivo parcial.</p>';
    else if (state.analytics.exportStatus === 'error') status = `<p class="analytics-export-status error" role="alert">${esc(state.analytics.exportError || 'No se pudo completar la descarga.')}</p>`;
    return `<section class="analytics-export-panel" aria-label="Exportar detalle de consumo">
      <div><strong>Exportar reporte</strong><p class="footer-note">CSV con los filtros aplicados; hasta 10.000 llamadas. No incluye datos de estudiantes, prompts ni claves.</p></div>
      <div class="actions">${exporting
        ? '<button class="btn secondary" type="button" data-action="cancel-analytics-export">Cancelar descarga</button>'
        : `<button class="btn secondary" type="button" data-action="export-analytics" ${canExport ? '' : 'disabled'}>${state.analytics.exportStatus === 'error' ? 'Reintentar descarga' : 'Exportar reporte'}</button>`}</div>
      ${status}
    </section>`;
  }
  function analyticsMetric(label, value, detail = '') {
    return `<article class="analytics-metric"><span>${esc(label)}</span><strong>${esc(value)}</strong>${detail ? `<small>${esc(detail)}</small>` : ''}</article>`;
  }
  function analyticsHasValue(value) { return value !== null && value !== undefined && Number.isFinite(Number(value)); }
  function analyticsMeasure(row, metric) {
    if (metric === 'calls') return { value: Number(row.calls || 0), coverage: Number(row.calls || 0), unit: 'llamadas' };
    if (metric === 'cost') return { value: analyticsHasValue(row.estimatedCostUsd) ? Number(row.estimatedCostUsd) : null,
      coverage: Number(row.knownCostCalls ?? (analyticsHasValue(row.estimatedCostUsd) ? row.calls : 0)), unit: 'USD estimados' };
    const knownInput = analyticsHasValue(row.inputTokens), knownOutput = analyticsHasValue(row.outputTokens);
    return { value: knownInput || knownOutput ? (knownInput ? Number(row.inputTokens) : 0) + (knownOutput ? Number(row.outputTokens) : 0) : null,
      coverage: Math.max(Number(row.knownInputCalls ?? (knownInput ? row.calls : 0)), Number(row.knownOutputCalls ?? (knownOutput ? row.calls : 0))),
      unit: 'tokens conocidos', knownInput, knownOutput };
  }
  function analyticsMeasureLabel(metric) { return metric === 'calls' ? 'Llamadas' : metric === 'cost' ? 'Costo IA estimado (USD)' : 'Tokens de entrada + salida'; }
  function analyticsMetricSelector(id, metric) {
    return `<label class="analytics-measure-control">Medida del gráfico<select aria-label="Medida del gráfico" data-analytics-chart="${id}"><option value="tokens" ${metric==='tokens'?'selected':''}>Tokens entrada + salida</option><option value="cost" ${metric==='cost'?'selected':''}>Costo estimado · USD</option><option value="calls" ${metric==='calls'?'selected':''}>Llamadas</option></select></label>`;
  }
  function analyticsFeatureBars(rows = [], metric = 'tokens', { includeDetails = true } = {}) {
    if (!rows.length) return '<div class="no-items">No hay actividad para esta medida y estos filtros.</div>';
    const sorted = [...rows].sort((a,b) => (analyticsMeasure(b,metric).value ?? -1) - (analyticsMeasure(a,metric).value ?? -1));
    let shown = sorted;
    if (sorted.length > 8) {
      const others = sorted.slice(7).reduce((acc,row) => {
        acc.calls += Number(row.calls || 0);
        for (const field of ['inputTokens','outputTokens','estimatedCostUsd']) if (analyticsHasValue(row[field])) acc[field] = Number(acc[field] || 0) + Number(row[field]);
        for (const field of ['knownInputCalls','knownOutputCalls','knownCostCalls']) acc[field] += Number(row[field] || 0);
        return acc;
      }, { key:'OTHER_CATEGORIES',label:`Otras ${sorted.length-7} categorías`,calls:0,inputTokens:null,outputTokens:null,estimatedCostUsd:null,knownInputCalls:0,knownOutputCalls:0,knownCostCalls:0 });
      for (const field of ['inputTokens','outputTokens','estimatedCostUsd']) if (!analyticsHasValue(others[field])) others[field] = null;
      shown = [...sorted.slice(0,7), others];
    }
    const max = Math.max(1, ...shown.map(row => analyticsMeasure(row,metric).value ?? 0));
    const barList = shown.map(row => {
      const label = row.label || row.feature || row.key || 'Sin clasificar', measured = analyticsMeasure(row,metric);
      const display = measured.value === null ? 'N/D' : metric === 'cost' ? analyticsUsd(measured.value) : analyticsNumber(measured.value);
      const coverage = metric === 'calls' ? `${analyticsNumber(row.calls)} llamadas` : `${analyticsNumber(measured.coverage)} de ${analyticsNumber(row.calls)} llamadas con dato`;
      return `<div class="analytics-bar-row"><div class="analytics-bar-label"><strong>${esc(label)}</strong><span>${esc(display)} ${esc(measured.unit)} · ${esc(coverage)}</span></div>${measured.value === null ? '<span class="footer-note">Sin medición conocida</span>' : `<progress max="${max}" value="${measured.value}" aria-label="${esc(label)}: ${esc(display)} ${esc(measured.unit)}"></progress>`}</div>`;
    }).join('');
    const detailsRows = sorted.map(row => {
      const measured = analyticsMeasure(row,metric), display = measured.value === null ? 'N/D' : metric === 'cost' ? analyticsUsd(measured.value) : analyticsNumber(measured.value);
      return `<tr><td>${esc(row.label || row.feature || row.key || 'Sin clasificar')}</td><td>${analyticsNumber(row.calls)}</td><td>${esc(display)}</td><td>${metric==='calls'?'Completa':`${analyticsNumber(measured.coverage)} / ${analyticsNumber(row.calls)}`}</td></tr>`;
    }).join('');
    return `<div class="analytics-bars" aria-label="${esc(analyticsMeasureLabel(metric))} por categoría">${barList}</div>${sorted.length>8?`<p class="footer-note">Se muestran 7 categorías principales y un grupo agregado con las ${sorted.length-7} restantes. La tabla conserva todas.</p>`:''}${includeDetails ? `<details class="footer-note"><summary>Ver tabla accesible de ${sorted.length} categorías</summary><div class="analytics-table-scroll" tabindex="0"><table class="analytics-table"><thead><tr><th>Categoría</th><th>Llamadas</th><th>${esc(analyticsMeasureLabel(metric))}</th><th>Cobertura</th></tr></thead><tbody>${detailsRows}</tbody></table></div></details>` : ''}`;
  }
  function analyticsSeries(series = [], metric = 'tokens') {
    if (!series.length) return '<div class="no-items">No hay actividad en este rango.</div>';
    const byDay = Object.values(series.reduce((acc,row) => {
      const day = String(row.day || ''), item = acc[day] || (acc[day] = { day, calls:0, inputTokens:null, outputTokens:null, estimatedCostUsd:null, knownInputCalls:0, knownOutputCalls:0, knownCostCalls:0 });
      item.calls += Number(row.calls || 0);
      for (const field of ['inputTokens','outputTokens','estimatedCostUsd']) if (analyticsHasValue(row[field])) item[field] = Number(item[field] || 0) + Number(row[field]);
      for (const field of ['knownInputCalls','knownOutputCalls','knownCostCalls']) item[field] += Number(row[field] || 0);
      return acc;
    },{})).sort((a,b)=>a.day.localeCompare(b.day));
    const width=760,height=240,padX=52,padTop=22,padBottom=38,plotHeight=height-padTop-padBottom;
    const xFor=index=>padX+(byDay.length<=1?(width-padX*2)/2:index*(width-padX*2)/(byDay.length-1));
    const valueFor=(row,key)=>analyticsHasValue(row[key])?Number(row[key]):null;
    const keys=metric==='tokens'?['inputTokens','outputTokens']:[metric==='cost'?'estimatedCostUsd':'calls'];
    const values=byDay.flatMap(row=>keys.map(key=>valueFor(row,key))).filter(value=>value!==null);
    const max=Math.max(1,...values), colors={inputTokens:'#315ee8',outputTokens:'#8765ec',estimatedCostUsd:'#315ee8',calls:'#315ee8'};
    const titleFor=(row,key)=>key==='inputTokens'?`Entrada ${analyticsNumber(row.inputTokens)} tokens · ${analyticsNumber(row.knownInputCalls)} de ${analyticsNumber(row.calls)} llamadas con dato`
      :key==='outputTokens'?`Salida ${analyticsNumber(row.outputTokens)} tokens · ${analyticsNumber(row.knownOutputCalls)} de ${analyticsNumber(row.calls)} llamadas con dato`
      :key==='estimatedCostUsd'?`${analyticsUsd(row.estimatedCostUsd)} · ${analyticsNumber(row.knownCostCalls)} de ${analyticsNumber(row.calls)} llamadas con costo conocido`
      :`${analyticsNumber(row.calls)} llamadas`;
    const paths=keys.map(key=>{
      let drawing=false;
      const commands=byDay.map((row,index)=>{const value=valueFor(row,key);if(value===null){drawing=false;return '';}const x=xFor(index),y=height-padBottom-(plotHeight*value/max);const cmd=`${drawing?'L':'M'}${x.toFixed(1)},${y.toFixed(1)}`;drawing=true;return cmd;}).filter(Boolean).join(' ');
      const dots=byDay.map((row,index)=>{const value=valueFor(row,key);if(value===null)return '';const x=xFor(index),y=height-padBottom-(plotHeight*value/max);return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.5" fill="${colors[key]}"><title>${esc(row.day)} · ${esc(titleFor(row,key))}</title></circle>`;}).join('');
      return `${commands?`<path d="${commands}" fill="none" stroke="${colors[key]}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"></path>`:''}${dots}`;
    }).join('');
    const labels=byDay.map((row,index)=>index===0||index===byDay.length-1||index%Math.max(1,Math.ceil(byDay.length/6))===0?`<text x="${xFor(index).toFixed(1)}" y="${height-12}" text-anchor="middle">${esc(String(row.day).slice(5))}</text>`:'').join('');
    const legend=metric==='tokens'?'<div class="analytics-chart-legend"><span><i style="background:#315ee8"></i>Entrada</span><span><i style="background:#8765ec"></i>Salida</span></div>':`<div class="analytics-chart-legend"><span><i style="background:#315ee8"></i>${esc(analyticsMeasureLabel(metric))}</span></div>`;
    const seriesLabel=metric==='tokens'?'Tokens de entrada y salida por día':metric==='cost'?'Costo IA estimado por día, USD':'Llamadas registradas por día';
    const chart=values.length?`<div class="analytics-chart" tabindex="0"><svg viewBox="0 0 ${width} ${height}" role="img" aria-label="${esc(seriesLabel)}; ${byDay.length} días con actividad; máximo ${metric==='cost'?analyticsUsd(max):analyticsNumber(max)}"><line x1="${padX}" y1="${height-padBottom}" x2="${width-padX}" y2="${height-padBottom}" stroke="#cbd4e3"></line>${paths}${labels}</svg></div>${legend}`:'<div class="no-items">No hay valores conocidos para esta medida. La tabla muestra N/D; no se interpreta como cero.</div>';
    return `${chart}${byDay.length>60?`<p class="footer-note">Se muestran todos los ${byDay.length} días con actividad; no se recortó el intervalo.</p>`:''}<details class="footer-note"><summary>Ver datos de la gráfica (${series.length} filas del ledger agrupadas)</summary><div class="analytics-table-scroll" tabindex="0"><table class="analytics-table"><thead><tr><th>Fecha</th><th>Funcionalidad</th><th>Llamadas</th><th>Tokens entrada</th><th>Cobertura entrada</th><th>Tokens salida</th><th>Cobertura salida</th><th>Costo IA estimado</th><th>Cobertura costo</th></tr></thead><tbody>${series.map(row=>`<tr><td>${esc(row.day)}</td><td>${esc(row.feature||'Todas')}</td><td>${analyticsNumber(row.calls)}</td><td>${analyticsHasValue(row.inputTokens)?analyticsNumber(row.inputTokens):'N/D'}</td><td>${analyticsNumber(row.knownInputCalls??0)} / ${analyticsNumber(row.calls)}</td><td>${analyticsHasValue(row.outputTokens)?analyticsNumber(row.outputTokens):'N/D'}</td><td>${analyticsNumber(row.knownOutputCalls??0)} / ${analyticsNumber(row.calls)}</td><td>${analyticsUsd(row.estimatedCostUsd)}</td><td>${analyticsNumber(row.knownCostCalls??0)} / ${analyticsNumber(row.calls)}</td></tr>`).join('')}</tbody></table></div></details>`;
  }
  function analyticsLoadState(view) {
    const data = view === 'overview' ? state.analytics.overview : state.analytics.usage;
    if (state.analytics.status === 'loading' && !data) return '<div class="no-items" role="status"><span class="busy"><span class="spinner"></span>Consultando métricas de consumo…</span></div>';
    if (state.analytics.status === 'error' && !data) return `<div class="notice error" role="alert">${esc(state.analytics.error || 'No se pudo cargar la analítica.')}<div class="actions"><button class="btn secondary" type="button" data-action="retry-analytics">Reintentar consulta</button></div></div>`;
    if (state.analytics.status === 'error') return `<div class="notice warning" role="status">${esc(state.analytics.error || 'No se pudo actualizar el reporte.')} Se muestran los últimos datos cargados. <button class="btn secondary" type="button" data-action="retry-analytics">Reintentar</button></div>`;
    if (state.analytics.status === 'loading') return '<div class="notice" role="status"><span class="busy"><span class="spinner"></span>Actualizando el reporte…</span></div>';
    return '';
  }
  function licenseDate(value, timezone = 'America/Bogota') {
    return value ? new Intl.DateTimeFormat('es-CO', { dateStyle: 'medium', timeZone: timezone }).format(new Date(Number(value))) : 'N/D';
  }
  function licenseMoney(value, currency) {
    if (value === null || value === undefined || !currency) return 'N/D';
    try { return new Intl.NumberFormat('es-CO', { style: 'currency', currency, maximumFractionDigits: 2 }).format(Number(value)); }
    catch { return `${analyticsNumber(value)} ${currency}`; }
  }
  function licenseErrorState() {
    const value = state.licenses;
    if (value.status === 'loading' && !value.tenants.length) return '<section class="card" role="status"><span class="busy"><span class="spinner"></span>Cargando instituciones y períodos contractuales…</span></section>';
    if (value.status === 'error') return `<section class="card"><div class="notice error" role="alert">${esc(value.error || 'No fue posible consultar licencias.')}</div><button type="button" class="btn secondary" data-action="reload-licenses">Reintentar</button></section>`;
    return '';
  }
  function licenseManagementView({ contextual = false } = {}) {
    const value = state.licenses, tenant = value.tenants.find(row => row.id === value.tenantId);
    const periods = value.periods || [], period = periods.find(row => row.id === value.periodId);
    const usage = value.usage?.periods?.find(row => row.periodId === period?.id);
    const history = value.history || {}, revisions = history.revisions || [], costs = history.costEntries || [];
    const tenantOptions = value.tenants.map(row => `<option value="${esc(row.id)}" ${row.id === value.tenantId ? 'selected' : ''}>${esc(row.name)} · ${esc(row.slug || row.id)}</option>`).join('');
    const periodRows = periods.length ? `<div class="analytics-table-scroll" tabindex="0"><table class="analytics-table"><thead><tr><th>Período contractual</th><th>Vigencia</th><th>Estado</th><th>Capacidad</th><th>Acción</th></tr></thead><tbody>${periods.map(row => `<tr><td><strong>${esc(row.name)}</strong><br><small>${esc(row.contractReference || 'Sin referencia contractual')}</small></td><td>${licenseDate(row.startAt,row.timezone)} – ${licenseDate(row.endAt,row.timezone)}</td><td><span class="tag ${row.status==='CONFIRMED'?'active':row.status==='CANCELLED'?'suspended':'provisioning'}">${esc(row.status)}</span></td><td>${row.capacity === undefined ? 'Pendiente' : analyticsNumber(row.capacity)}</td><td><button type="button" class="btn secondary" data-action="select-license-period" data-id="${esc(row.id)}">${row.id === value.periodId ? 'Seleccionado' : 'Ver período'}</button></td></tr>`).join('')}</tbody></table></div>` : '<div class="no-items">Esta institución aún no tiene períodos de licencia. Crea un borrador contractual para empezar.</div>';
    const details = period ? `<section class="card license-detail" data-testid="license-detail"><div class="section-head"><div><div class="eyebrow">${esc(tenant?.name || 'Institución')} · contrato</div><h2>${esc(period.name)}</h2><p class="footer-note">${licenseDate(period.startAt,period.timezone)} – ${licenseDate(period.endAt,period.timezone)} · ${esc(period.timezone)} · ${esc(period.contractReference || 'Sin referencia')}</p></div><span class="tag ${period.status==='CONFIRMED'?'active':period.status==='CANCELLED'?'suspended':'provisioning'}">${esc(period.status)}</span></div>
      ${value.usageError ? `<div class="notice warning" role="status">No se pudo consultar el uso. Se conserva el contrato y su historial; el consumo se muestra como N/D. <button type="button" class="btn secondary" data-action="reload-license-usage">Reintentar uso</button></div>` : ''}
      <div class="analytics-metrics license-metrics">${analyticsMetric('Licencias contratadas', period.capacity === undefined ? 'Pendiente' : analyticsNumber(period.capacity), `Revisión ${analyticsNumber(period.version || period.currentRevision || 0)}`)}${analyticsMetric('Licencias utilizadas', usage ? analyticsNumber(usage.used) : 'N/D', usage ? 'Estudiantes únicos del período' : 'La consulta de uso no está disponible')}${analyticsMetric('Disponibles', usage ? analyticsNumber(usage.available) : 'N/D', usage ? `${analyticsNumber(usage.overage)} sobre capacidad` : 'No se calcula sin uso confirmado')}${analyticsMetric('Utilización', !usage || usage.utilizationPct === null ? 'N/D' : `${Number(usage.utilizationPct).toLocaleString('es-CO')}%`, usage ? 'Consumo registrado en el período' : 'Sin cobertura consultable')}</div>
      ${period.status === 'DRAFT' ? `<form class="license-command" id="license-confirm-form" data-version="${Number(period.version || 0)}"><h3>Confirmar capacidad contratada</h3><p class="footer-note">La confirmación crea la primera revisión. La cantidad debe reflejar el contrato aprobado.</p><div class="analytics-filter-grid"><label class="field">Licencias contratadas<input name="capacity" type="number" min="1" max="100000000" required></label><label class="field">Valor total (opcional)<input name="contractTotal" type="number" min="0" step="0.0001"></label><label class="field">Moneda<input name="currency" maxlength="3" placeholder="COP"></label><label class="field">Impuestos<select name="taxBasis"><option value="NOT_APPLICABLE">No aplica / no especificado</option><option value="INCLUDED">Incluidos</option><option value="EXCLUDED">Excluidos</option></select></label><label class="field">Efectiva desde<input name="effectiveDate" type="date" value="${new Date(Number(period.startAt)).toISOString().slice(0,10)}" required></label><label class="field">Motivo<input name="reason" required minlength="3" maxlength="500" value="Confirmación contractual inicial"></label></div><div class="form-message" data-form-message role="alert"></div><button class="btn" type="submit">Confirmar período</button></form>` : ''}
      ${period.status === 'CONFIRMED' ? `<form class="license-command" id="license-amend-form" data-version="${Number(period.version || 0)}"><h3>Registrar enmienda contractual</h3><p class="footer-note">Se crea una nueva revisión con fecha efectiva, motivo y actor. No se reescribe el historial anterior.</p><div class="analytics-filter-grid"><label class="field">Nueva capacidad<input name="capacity" type="number" min="1" max="100000000" value="${Number(period.capacity || '')}" required></label><label class="field">Valor total (opcional)<input name="contractTotal" type="number" min="0" step="0.0001" value="${period.contractTotal ?? ''}"></label><label class="field">Moneda<input name="currency" maxlength="3" value="${esc(period.currency || '')}" placeholder="COP"></label><label class="field">Impuestos<select name="taxBasis"><option value="NOT_APPLICABLE" ${period.taxBasis==='NOT_APPLICABLE'?'selected':''}>No aplica / no especificado</option><option value="INCLUDED" ${period.taxBasis==='INCLUDED'?'selected':''}>Incluidos</option><option value="EXCLUDED" ${period.taxBasis==='EXCLUDED'?'selected':''}>Excluidos</option></select></label><label class="field">Efectiva desde<input name="effectiveDate" type="date" value="${new Date().toISOString().slice(0,10)}" required></label><label class="field">Motivo<input name="reason" required minlength="3" maxlength="500" placeholder="Documento o acuerdo que sustenta el cambio"></label></div><div class="form-message" data-form-message role="alert"></div><button class="btn" type="submit">Guardar enmienda</button></form>` : ''}
      ${['DRAFT','CONFIRMED'].includes(period.status) ? `<form class="license-command license-transition" id="license-transition-form" data-action-kind="${period.status==='DRAFT'?'cancel':'close'}" data-version="${Number(period.version || 0)}"><h3>${period.status==='DRAFT'?'Cancelar borrador':'Cerrar período'}</h3><p class="footer-note">${period.status==='DRAFT'?'Conserva el registro de auditoría y no crea capacidad.':'El cierre conserva activaciones, revisiones y costos para consulta histórica.'}</p><label class="field">Motivo<input name="reason" required minlength="3" maxlength="500"></label><div class="form-message" data-form-message role="alert"></div><button class="btn danger" type="submit">${period.status==='DRAFT'?'Cancelar período':'Cerrar período'}</button></form>` : ''}
      ${period.status === 'CONFIRMED' ? `<form class="license-command" id="license-cost-form"><h3>Registrar costo documentado</h3><p class="footer-note">Los costos operativos permanecen en su moneda original. Para costos de IA conciliados, registra una referencia de cobertura para evitar doble conteo del ledger.</p><div class="analytics-filter-grid"><label class="field">Categoría<select name="category"><option value="INFRASTRUCTURE">Infraestructura</option><option value="SUPPORT">Soporte</option><option value="OTHER">Otro</option><option value="AI_RECONCILED">IA conciliada</option></select></label><label class="field">Valor<input name="amount" type="number" min="0.0001" step="0.0001" required></label><label class="field">Moneda<input name="currency" maxlength="3" value="${esc(period.currency || 'COP')}" required></label><label class="field">Fuente<select name="sourceType"><option value="INVOICE">Factura</option><option value="DOCUMENT">Documento</option><option value="IMPORT">Importación</option><option value="MANUAL">Registro manual</option></select></label><label class="field">Referencia de fuente<input name="sourceReference" required maxlength="160"></label><label class="field">Asignación<select name="allocationMethod"><option value="DIRECT">Directa</option><option value="SHARED">Compartida</option><option value="NOT_APPLICABLE">No aplica</option></select></label><label class="field">Servicio desde<input name="serviceFrom" type="date" value="${new Date(Number(period.startAt)).toISOString().slice(0,10)}" required></label><label class="field">Servicio hasta<input name="serviceTo" type="date" value="${new Date(Number(period.endAt)).toISOString().slice(0,10)}" required></label><label class="field">Referencia de conciliación IA<input name="coverageReference" maxlength="160"></label><label class="field">Nota<input name="note" maxlength="1000"></label></div><div class="form-message" data-form-message role="alert"></div><button class="btn" type="submit">Registrar costo</button></form>` : ''}
      <section class="card license-history"><div class="section-head"><div><h3>Historial de revisiones</h3><p class="footer-note">Cada cambio conserva fecha efectiva, registro, motivo y versión previa.</p></div></div>${revisions.length ? `<div class="analytics-table-scroll" tabindex="0"><table class="analytics-table"><thead><tr><th>Versión</th><th>Efectiva</th><th>Capacidad</th><th>Condiciones</th><th>Motivo</th></tr></thead><tbody>${revisions.map(row => `<tr><td>${analyticsNumber(row.version)}</td><td>${licenseDate(row.effectiveAt,period.timezone)}</td><td>${analyticsNumber(row.capacity)}</td><td>${row.contractTotal == null ? 'N/D' : `${licenseMoney(row.contractTotal,row.currency)} · ${esc(row.taxBasis)}`}</td><td>${esc(row.reason)}</td></tr>`).join('')}</tbody></table></div>` : '<div class="no-items">El borrador todavía no tiene revisiones confirmadas.</div>'}</section>
      <section class="card license-history"><h3>Costos operativos documentados</h3>${costs.length ? `<div class="analytics-table-scroll" tabindex="0"><table class="analytics-table"><thead><tr><th>Servicio</th><th>Categoría</th><th>Valor</th><th>Fuente</th><th>Estado</th></tr></thead><tbody>${costs.map(row => `<tr><td>${licenseDate(row.serviceFrom,period.timezone)} – ${licenseDate(row.serviceTo,period.timezone)}</td><td>${esc(row.category)}</td><td>${licenseMoney(row.amount,row.currency)}</td><td>${esc(row.sourceType)} · ${esc(row.sourceReference)}</td><td>${row.reversedAt ? `Revertido: ${esc(row.reversalReason || '')}` : `<details><summary>Revertir</summary><form class="license-reversal-form" data-cost-id="${esc(row.id)}"><label class="field">Motivo de reversión<input name="reason" required minlength="3" maxlength="500"></label><div class="form-message" data-form-message role="alert"></div><button class="btn danger" type="submit">Confirmar reversión</button></form></details>`}</td></tr>`).join('')}</tbody></table></div>` : '<div class="no-items">No se han registrado costos para este período.</div>'}</section>
      <p class="footer-note">Las activaciones no se copian a períodos nuevos. El uso, el costo de IA y el valor contractual son indicadores separados; superar capacidad genera una alerta y no bloquea actividades académicas automáticamente.</p></section>` : '';
    const heading = contextual ? '' : `<div class="dash-head"><div><div class="eyebrow">Administración global</div><h1>Licencias y períodos</h1><p class="muted">Administra contratos por institución, conserva revisiones históricas y consulta activaciones sin mezclarlas entre períodos.</p></div><div class="actions">${value.returnTo ? `<a class="btn secondary" href="${esc(value.returnTo)}" data-action="navigate-comparison-return" data-testid="comparison-return">Volver a comparación</a>` : ''}<button type="button" class="btn secondary" data-action="reload-licenses" ${value.status==='loading'?'disabled':''}>Actualizar datos</button></div></div>${notice()}`;
    const filterPanel = contextual ? '' : `<section class="card license-toolbar"><form id="license-tenant-filter"><div class="analytics-filter-grid"><label class="field">Institución<select name="tenantId" id="license-tenant" required><option value="">Selecciona una institución</option>${tenantOptions}</select></label><label class="field">Buscar institución<input name="search" value="${esc(value.search || '')}" placeholder="Nombre o identificador"></label></div><div class="analytics-filter-actions"><button class="btn" type="submit">Consultar períodos</button><span class="footer-note">La selección de institución y período queda en la dirección para poder recargar o compartir la vista.</span></div></form>${tenant ? `<div class="tenant-context" data-testid="license-tenant-context"><div><strong>${esc(tenant.name)}</strong><div class="tenant-context-meta">${esc(tenant.slug || tenant.id)} · ${esc(tenant.status)} · ${periods.length} período(s)</div></div></div>` : ''}</section>`;
    const content = `${heading}${licenseErrorState()}${filterPanel}
      ${tenant ? `<section class="card"><div class="section-head"><div><div class="eyebrow">${contextual ? 'Contratos de la institución' : ''}</div><h2>Períodos de ${esc(tenant.name)}</h2><p class="footer-note">Cada período se administra de forma independiente. “Crear período siguiente” abre un borrador nuevo; no copia activaciones ni condiciones del anterior.</p></div><div class="actions">${contextual ? `<button type="button" class="btn secondary" data-action="reload-licenses" ${value.status==='loading'?'disabled':''}>Actualizar</button>` : ''}<button type="button" class="btn" data-action="new-license-period">Crear período</button></div></div>${periodRows}<details class="license-create" ${value.createOpen?'open':''}><summary>Crear borrador contractual</summary><form id="license-create-period"><div class="analytics-filter-grid"><label class="field">Nombre del período<input name="name" required minlength="2" maxlength="120" placeholder="Agosto–noviembre 2027"></label><label class="field">Referencia académica (opcional)<input name="academicPeriodId" maxlength="64" placeholder="ID del período académico del tenant"></label><label class="field">Zona horaria<input name="timezone" required maxlength="64" value="America/Bogota"></label><label class="field">Inicio contractual<input name="startDate" type="datetime-local" required></label><label class="field">Fin contractual<input name="endDate" type="datetime-local" required></label><label class="field">Referencia del contrato<input name="contractReference" maxlength="128" placeholder="Contrato o documento de soporte"></label></div><p class="footer-note">La referencia académica es opcional y debe existir dentro de la institución seleccionada. Las fechas y la zona horaria forman parte del registro del contrato.</p><div class="form-message" data-form-message role="alert"></div><button class="btn" type="submit">Guardar borrador</button></form></details></section>${details}` : ''}`;
    return contextual ? `<div data-tenant-panel-context="licenses" data-tenant-id="${esc(state.selected)}" data-context-version="${state.tenantContextVersion}">${content}</div>` : content;
  }
  async function loadLicenses({ tenantId = '', periodId = '', search = state.licenses.search, returnTo = state.licenses.returnTo, force = false, contextual = false, contextVersion = state.tenantContextVersion } = {}) {
    const requestId = ++state.licenses.requestId;
    const desiredTenant = tenantId || state.licenses.tenantId;
    const tenantPanel = contextual || (state.tab === 'tenants' && state.selected === desiredTenant && state.tenantSettingsTab === 'licenses');
    const isCurrent = () => requestId === state.licenses.requestId && (!tenantPanel || tenantPanelIsCurrent(desiredTenant, contextVersion, 'licenses'));
    const searchChanged = search !== state.licenses.search;
    state.licenses.search = search || '';
    state.licenses.returnTo = safeComparisonReturnTo(returnTo);
    if (!tenantPanel) state.tab = 'licenses';
    state.licenses.status = 'loading'; state.licenses.error = null;
    render();
    try {
      if (force || !state.licenses.tenantsLoaded || searchChanged) {
        const params = new URLSearchParams({ limit: '100', offset: '0' }); if (search) params.set('search', search);
        const result = await call(`/tenants?${params.toString()}`);
        if (!isCurrent()) return;
        state.licenses.tenants = result.tenants || []; state.licenses.tenantsLoaded = true;
      }
      let selectedTenant = desiredTenant || state.licenses.tenants[0]?.id || '';
      if (selectedTenant && !state.licenses.tenants.some(row => row.id === selectedTenant)) {
        const result = await call(`/tenants/${encodeURIComponent(selectedTenant)}`);
        if (!isCurrent()) return;
        if (result.tenant) state.licenses.tenants = [...state.licenses.tenants, result.tenant];
      }
      state.licenses.tenantId = selectedTenant;
      if (!selectedTenant) { state.licenses.periodId = ''; state.licenses.periods = []; state.licenses.history = null; state.licenses.usage = null; state.licenses.status = 'success'; render(); return; }
      const result = await call(`/tenants/${encodeURIComponent(selectedTenant)}/license-periods`);
      if (!isCurrent()) return;
      state.licenses.periods = result.periods || [];
      const selectedPeriod = (periodId && state.licenses.periods.some(row => row.id === periodId) ? periodId : '') || state.licenses.periods[0]?.id || '';
      state.licenses.periodId = selectedPeriod;
      state.licenses.history = null; state.licenses.usage = null; state.licenses.usageError = null;
      if (selectedPeriod) {
        const period = state.licenses.periods.find(row => row.id === selectedPeriod);
        const params = new URLSearchParams({ from: String(period.startAt), to: String(period.endAt), timezone: period.timezone, tenantId: selectedTenant, groupBy: 'TENANT', limit: '100' });
        const [history, usage] = await Promise.allSettled([
          call(`/tenants/${encodeURIComponent(selectedTenant)}/license-periods/${encodeURIComponent(selectedPeriod)}/history`),
          call(`/analytics/licenses/usage?${params.toString()}`)
        ]);
        if (!isCurrent()) return;
        if (history.status === 'fulfilled') state.licenses.history = history.value;
        else throw history.reason;
        if (usage.status === 'fulfilled') state.licenses.usage = usage.value;
        else state.licenses.usageError = usage.reason?.message || 'Consulta no disponible.';
      }
      state.licenses.status = 'success';
    } catch (error) {
      if (!isCurrent()) return;
      state.licenses.status = 'error'; state.licenses.error = error.message || 'No se pudo consultar la gestión de licencias.';
    }
    if (isCurrent()) render();
  }
  const comparisonPeriods = tenantId => (state.comparison.periodsByTenant[tenantId] || []).filter(period => ['CONFIRMED','CLOSED'].includes(period.status));
  async function ensureComparisonPeriods(tenantId, requestId, force = false) {
    if (!tenantId || (!force && state.comparison.periodsByTenant[tenantId])) return;
    const result = await call(`/tenants/${encodeURIComponent(tenantId)}/license-periods`);
    if (requestId !== state.comparison.requestId) return;
    state.comparison.periodsByTenant[tenantId] = result.periods || [];
  }
  const COMPARISON_TENANT_PAGE_SIZE = 50;
  async function loadComparisonTenantPage({ search = state.comparison.tenantSearch, offset = 0, append = false, parentRequestId = null } = {}) {
    const value = state.comparison, requestId = ++value.tenantListRequestId;
    value.tenantLoading = true; value.tenantError = null; render();
    try {
      const params = new URLSearchParams({ limit: String(COMPARISON_TENANT_PAGE_SIZE + 1), offset: String(offset) });
      if (search) params.set('search', search);
      const result = await call(`/tenants?${params.toString()}`);
      if (requestId !== value.tenantListRequestId || (parentRequestId !== null && parentRequestId !== value.requestId)) return;
      const received = result.tenants || [], page = received.slice(0, COMPARISON_TENANT_PAGE_SIZE);
      const selected = value.pairs.map(pair => value.tenants.find(tenant => tenant.id === pair.tenantId)).filter(Boolean);
      const base = append ? value.tenants : selected;
      const merged = new Map(base.map(tenant => [tenant.id, tenant]));
      for (const tenant of page) merged.set(tenant.id, tenant);
      value.tenants = [...merged.values()]; value.tenantsLoaded = true;
      value.tenantSearch = search; value.tenantSearchDraft = search;
      value.tenantOffset = offset + page.length; value.tenantHasNext = received.length > COMPARISON_TENANT_PAGE_SIZE;
    } catch (error) {
      if (requestId === value.tenantListRequestId && (parentRequestId === null || parentRequestId === value.requestId)) value.tenantError = error.message || 'No se pudo cargar el catálogo de instituciones.';
    } finally {
      if (requestId === value.tenantListRequestId && (parentRequestId === null || parentRequestId === value.requestId)) { value.tenantLoading = false; render(); }
    }
  }
  async function ensureComparisonTenantDetails(tenantIds, requestId) {
    const missing = [...new Set(tenantIds.filter(id => id && !state.comparison.tenants.some(tenant => tenant.id === id)))];
    const details = await Promise.all(missing.map(async id => (await call(`/tenants/${encodeURIComponent(id)}`)).tenant));
    if (requestId !== state.comparison.requestId) return;
    const byId = new Map(state.comparison.tenants.map(tenant => [tenant.id, tenant]));
    for (const tenant of details) if (tenant?.id) byId.set(tenant.id, tenant);
    state.comparison.tenants = [...byId.values()];
  }
  function comparisonRouteKey(route) { return JSON.stringify({ ...route, pairs: route.pairs || [] }); }
  async function syncComparisonRoute(route, { force = false } = {}) {
    const key = comparisonRouteKey(route);
    if (!force && state.comparison.routeKey === key && state.comparison.status !== 'idle' && (!route.run || state.comparison.result)) { render(); return; }
    const requestId = ++state.comparison.requestId;
    if (state.selected !== null) changeTenantContext(null);
    state.selected = null; state.detail = null; state.tenantSettings = null; state.authProviderDraft = null; state.aiProbe = null;
    state.tab = 'comparison'; state.comparison.status = 'loading'; state.comparison.error = null; state.comparison.routeKey = key;
    state.comparison.mode = route.mode; state.comparison.from = route.from; state.comparison.to = route.to; state.comparison.firstDays = route.firstDays;
    state.comparison.provider = route.provider; state.comparison.model = route.model; state.comparison.feature = route.feature; state.comparison.includeSimulated = route.includeSimulated;
    setBusy(false); render();
    try {
      if (!state.comparison.tenantsLoaded) {
        await loadComparisonTenantPage({ search: '', offset: 0, append: false, parentRequestId: requestId });
        if (requestId !== state.comparison.requestId) return;
      }
      const pairs = (route.pairs?.length ? route.pairs : state.comparison.tenants.slice(0, 2).map(row => ({ tenantId: row.id, periodId: '' })))
        .slice(0, 10).map(pair => ({ tenantId: pair.tenantId || '', periodId: pair.periodId || '' }));
      while (pairs.length < 2) pairs.push({ tenantId: '', periodId: '' });
      await ensureComparisonTenantDetails(pairs.map(pair => pair.tenantId), requestId);
      if (requestId !== state.comparison.requestId) return;
      await Promise.all([...new Set(pairs.map(pair => pair.tenantId).filter(Boolean))].map(tenantId => ensureComparisonPeriods(tenantId, requestId)));
      if (requestId !== state.comparison.requestId) return;
      for (const pair of pairs) {
        const periods = comparisonPeriods(pair.tenantId);
        if (!periods.some(period => period.id === pair.periodId)) pair.periodId = periods[0]?.id || '';
      }
      state.comparison.pairs = pairs;
      const normalizedHash = comparisonHash(state.comparison, route.run);
      if (normalizedHash !== location.hash) replaceHash(normalizedHash);
      const ready = pairs.filter(pair => pair.tenantId && pair.periodId).length >= 2;
      if (route.run && ready) await requestComparison(requestId);
      else state.comparison.status = ready ? 'success' : 'empty';
    } catch (error) {
      if (requestId !== state.comparison.requestId) return;
      state.comparison.status = 'error'; state.comparison.error = error.message || 'No se pudieron cargar las instituciones y sus períodos.';
    }
    render();
  }
  async function requestComparison(parentRequestId = null) {
    const input = state.comparison;
    const pairs = input.pairs.filter(pair => pair.tenantId && pair.periodId);
    if (pairs.length < 2) { input.status = 'error'; input.error = 'Selecciona al menos dos pares de institución y período.'; render(); return; }
    if (input.mode === 'CALENDAR' && (!input.from || !input.to)) { input.status = 'error'; input.error = 'Indica el inicio incluido y el fin exclusivo del intervalo.'; render(); return; }
    const requestId = parentRequestId ?? ++input.requestId;
    input.status = 'loading'; input.error = null; input.result = null; render();
    const body = { pairs, mode: input.mode, includeSimulated: input.includeSimulated,
      ...(input.mode === 'CALENDAR' ? { from: new Date(`${input.from}T00:00:00`).getTime(), to: new Date(`${input.to}T00:00:00`).getTime() } : {}),
      ...(input.mode === 'FIRST_N_DAYS' ? { firstDays: Number(input.firstDays) } : {}),
      ...(input.provider ? { provider: input.provider } : {}), ...(input.model ? { model: input.model } : {}), ...(input.feature ? { feature: input.feature } : {}) };
    try {
      const result = await call('/analytics/institution-comparison', { method: 'POST', body });
      if (requestId !== input.requestId) return;
      input.result = result; input.status = 'success';
    } catch (error) {
      if (requestId !== input.requestId) return;
      input.error = error.message || 'No se pudo generar la comparación.'; input.status = 'error';
    }
    render();
  }
  async function changeComparisonTenant(index, tenantId) {
    const input = state.comparison, pair = input.pairs[index];
    if (!pair) return;
    pair.tenantId = tenantId; pair.periodId = ''; input.result = null; input.status = 'loading'; input.error = null; render();
    const requestId = ++input.requestId;
    try {
      await ensureComparisonPeriods(tenantId, requestId);
      if (requestId !== input.requestId) return;
      pair.periodId = comparisonPeriods(tenantId)[0]?.id || '';
      input.status = input.pairs.filter(row => row.tenantId && row.periodId).length >= 2 ? 'success' : 'empty';
      replaceHash(comparisonHash(input));
    } catch (error) {
      if (requestId !== input.requestId) return;
      input.status = 'error'; input.error = error.message || 'No se pudieron consultar los períodos.';
    }
    render();
  }
  function comparisonChart(rows) {
    if (!rows.length) return '<div class="no-items">Sin datos para graficar.</div>';
    const width=760,height=220,pad=34,slot=(width-pad*2)/rows.length,max=Math.max(1,...rows.map(row=>Number(row.adoption.activeStudents||0)));
    const bars=rows.map((row,index)=>{const value=Number(row.adoption.activeStudents||0),barHeight=Math.max(value?2:0,(height-70)*value/max),x=pad+index*slot+slot*.16;return `<g><rect x="${x.toFixed(1)}" y="${(height-38-barHeight).toFixed(1)}" width="${Math.max(4,slot*.68).toFixed(1)}" height="${barHeight.toFixed(1)}" rx="5" fill="#315ee8"><title>${esc(row.tenantName)} · ${esc(row.periodName)} · ${analyticsNumber(value)} estudiantes-período activos</title></rect><text x="${(x+slot*.34).toFixed(1)}" y="${height-14}" text-anchor="middle">${index+1}</text></g>`;}).join('');
    return `<div class="analytics-chart" tabindex="0"><svg viewBox="0 0 ${width} ${height}" role="img" aria-label="Estudiantes-período activos por comparación; el número bajo cada barra corresponde a la fila de la tabla">${bars}<line x1="${pad}" y1="${height-38}" x2="${width-pad}" y2="${height-38}" stroke="#cbd4e3"/></svg></div><p class="footer-note">Las barras se corresponden por número con las filas de la tabla; la tabla contiene las cifras exactas.</p>`;
  }
  function comparisonView() {
    const value=state.comparison,result=value.result,rows=result?.pairs||[];
    const tenantOptions=value.tenants.map(tenant=>`<option value="${esc(tenant.id)}">${esc(tenant.name)} · ${esc(tenant.slug||tenant.id)}</option>`).join('');
    const tenantPicker=`<section class="card comparison-tenant-picker"><div class="section-head"><div><h2>Instituciones disponibles</h2><p class="footer-note">Carga el catálogo por páginas para buscar instituciones más allá de las primeras 50. La lista no descarga todo el catálogo de una vez.</p></div><span class="tag">${analyticsNumber(value.tenants.length)} cargadas</span></div><form id="comparison-tenant-search" class="analytics-filter-grid"><label class="field">Buscar institución<input name="search" data-comparison-tenant-search value="${esc(value.tenantSearchDraft)}" maxlength="100" placeholder="Nombre o identificador"></label><div class="comparison-picker-actions"><button class="btn secondary" type="submit" ${value.tenantLoading?'disabled':''}>Buscar</button><button class="btn secondary" type="button" data-action="load-more-comparison-tenants" ${!value.tenantHasNext||value.tenantLoading?'disabled':''}>${value.tenantLoading?'Cargando…':'Cargar más instituciones'}</button></div></form>${value.tenantError?`<div class="notice error" role="alert">${esc(value.tenantError)} <button type="button" class="btn secondary" data-action="retry-comparison-tenants">Reintentar</button></div>`:''}</section>`;
    const pairCards=value.pairs.map((pair,index)=>{
      const periods=comparisonPeriods(pair.tenantId);
      const periodOptions=periods.map(period=>`<option value="${esc(period.id)}" ${period.id===pair.periodId?'selected':''}>${esc(period.name)} · ${licenseDate(period.startAt,period.timezone)}–${licenseDate(period.endAt,period.timezone)} · ${esc(period.status)}</option>`).join('');
      return `<fieldset class="comparison-pair"><legend>Comparación ${index+1}</legend><label class="field">Institución<select name="tenant${index}" data-comparison-tenant="${index}" required><option value="">Selecciona una institución</option>${tenantOptions.replace(`value="${esc(pair.tenantId)}"`,`value="${esc(pair.tenantId)}" selected`)}</select></label><label class="field">Período contratado<select name="period${index}" data-comparison-period="${index}" ${!pair.tenantId?'disabled':''} required><option value="">${periods.length?'Selecciona un período confirmado':'Sin períodos confirmados'}</option>${periodOptions}</select></label>${value.pairs.length>2?`<button class="btn secondary" type="button" data-action="remove-comparison-pair" data-index="${index}">Quitar fila</button>`:''}</fieldset>`;
    }).join('');
    const costsLabel=row=>row.length?row.map(cost=>`${analyticsNumber(cost.amount)} ${esc(cost.currency)}`).join(' · '):'N/D';
    const table=rows.length?`<div class="analytics-table-scroll" tabindex="0"><table class="analytics-table comparison-table"><thead><tr><th>#</th><th>Institución / período</th><th>Ventana observada</th><th>Licencias C/U/disponibles</th><th>Utilización</th><th>Activos · taller · tutor · intersección</th><th>Recursos W/T</th><th>Tokens entrada/salida</th><th>IA estimada USD / activo</th><th>Costos documentados por moneda</th><th>Cobertura</th></tr></thead><tbody>${rows.map((row,index)=>`<tr><td>${index+1}</td><td><strong>${esc(row.tenantName)}</strong><br>${esc(row.periodName)} · ${esc(row.status)}</td><td>${licenseDate(row.window.from)}–${licenseDate(row.window.to)}<br>${analyticsNumber(row.window.days)} días${row.window.noOverlap?' · sin intersección':''}</td><td>${analyticsNumber(row.license.capacity)} / ${analyticsNumber(row.license.used)} / ${analyticsNumber(row.license.available)}${row.license.overage?`<br>Exceso ${analyticsNumber(row.license.overage)}`:''}</td><td>${row.license.utilizationPct===null?'N/D':`${Number(row.license.utilizationPct).toLocaleString('es-CO')}%`}</td><td>${analyticsNumber(row.adoption.activeStudents)} · ${analyticsNumber(row.adoption.workshopActiveStudents)} · ${analyticsNumber(row.adoption.tutorActiveStudents)} · ${analyticsNumber(row.adoption.workshopTutorIntersection)}</td><td>${analyticsNumber(row.adoption.workshopResources)} / ${analyticsNumber(row.adoption.tutorResources)}</td><td>${row.ai.inputTokens===null?'N/D':analyticsNumber(row.ai.inputTokens)} / ${row.ai.outputTokens===null?'N/D':analyticsNumber(row.ai.outputTokens)}</td><td>${analyticsUsd(row.ai.estimatedCostUsd)} / ${analyticsUsd(row.ai.costPerActiveUsd)}</td><td>${costsLabel(row.documentedCosts)}${row.reconciledAiCosts.length?`<br>IA conciliada: ${costsLabel(row.reconciledAiCosts)}`:''}${row.documentedCosts.some(cost=>cost.partialEntries)?'<br><small>Incluye prorrateo</small>':''}</td><td>${analyticsNumber(row.coverage.receipts)} recibos<br>${row.ai.unknownTokenCalls?`${analyticsNumber(row.ai.unknownTokenCalls)} llamadas sin tokens<br>`:''}${row.coverage.sourceCoverage==='NOT_CERTIFIED'?'Completitud no certificada':''}</td></tr>`).join('')}</tbody></table></div>`:'<div class="no-items">Genera una comparación para ver la tabla y la gráfica con el mismo corte.</div>';
    const notice=value.status==='loading'?'<div class="notice" role="status"><span class="busy"><span class="spinner"></span>Consultando contratos, activaciones, uso y costos…</span></div>':value.status==='error'?`<div class="notice error" role="alert">${esc(value.error||'No se pudo consultar la comparación.')} <button type="button" class="btn secondary" data-action="retry-comparison">Reintentar</button></div>`:'';
    const contractLinks=rows.map(row=>`<a class="btn secondary" data-testid="comparison-contract-link" href="${esc(licensesHash(row.tenantId,row.periodId,'',comparisonHash(value,true)))}">Ver contrato: ${esc(row.tenantName)} · ${esc(row.periodName)}</a>`).join('');
    const summary=result?`<section class="comparison-results"><div class="analytics-metrics">${analyticsMetric('Licencias contratadas',analyticsNumber(result.totals.contracted),`${analyticsNumber(result.totals.used)} usadas · ${analyticsNumber(result.totals.available)} disponibles · períodos al corte`)}${analyticsMetric('Utilización ponderada',result.totals.utilizationPct===null?'N/D':`${result.totals.utilizationPct}%`,'Suma de uso / suma de contratos; no promedio de porcentajes')}${analyticsMetric('Estudiantes-período activos',analyticsNumber(result.totals.studentPeriods),'La misma persona en períodos distintos cuenta una vez por período')}${analyticsMetric('Tokens de IA',result.totals.inputTokens===null||result.totals.outputTokens===null?'Parcial':analyticsNumber(Number(result.totals.inputTokens)+Number(result.totals.outputTokens)),`${result.totals.inputTokens===null?'Entrada N/D':analyticsNumber(result.totals.inputTokens)} entrada · ${result.totals.outputTokens===null?'salida N/D':`${analyticsNumber(result.totals.outputTokens)} salida`}`)}${analyticsMetric('IA estimada por estudiante-período',analyticsUsd(result.totals.costPerActiveUsd),`${analyticsUsd(result.totals.estimatedCostUsd)} estimados en USD · no es factura`)}</div><section class="card"><div class="section-head"><div><h2>Adopción de talleres y tutores</h2><p class="footer-note">Cada fila es un par institución/período. El cruce cuenta estudiantes con interacción aceptada en ambos orígenes.</p></div></div>${comparisonChart(rows)}</section><section class="card"><div class="section-head"><div><h2>Detalle comparable</h2><p class="footer-note">Licencias muestran uso oficial del período completo. IA, adopción y costos siguen la ventana indicada por fila.</p></div></div>${table}<details class="comparison-export"><summary>Vista previa de los datos para exportar</summary><pre>${esc(JSON.stringify(rows,null,2))}</pre></details><div class="comparison-contract-links"><h3>Administrar licencias de cada fila</h3><p class="footer-note">El enlace abre la institución y el período exactos. Al volver, conserva los pares, filtros y la comparación generada.</p>${contractLinks}</div></section><div class="notice warning">${esc(result.methodology.coverage)} Los importes documentados conservan su moneda; el costo estimado del ledger IA y el costo IA conciliado se muestran por separado. No existe conversión automática entre monedas.</div></section>`:'';
    return `<div class="dash-head"><div><div class="eyebrow">Análisis global</div><h1>Comparar instituciones</h1><p class="muted">Compara períodos equivalentes de licencias, adopción y costos sin mezclar cohortes ni monedas.</p></div><div class="actions"><button class="btn secondary" type="button" data-action="retry-comparison" ${value.status==='loading'?'disabled':''}>Actualizar comparación</button></div></div>
      ${tenantPicker}<form class="analytics-filters comparison-filters" id="comparison-form"><div class="comparison-pair-grid">${pairCards}</div><div class="actions comparison-actions"><button class="btn secondary" type="button" data-action="add-comparison-pair" ${value.pairs.length>=10?'disabled':''}>Añadir institución (máximo 10)</button></div>
      <div class="analytics-filter-grid"><label class="field">Modo de comparación<select name="mode"><option value="FULL_PERIOD" ${value.mode==='FULL_PERIOD'?'selected':''}>Períodos completos</option><option value="CALENDAR" ${value.mode==='CALENDAR'?'selected':''}>Intervalo calendario común</option><option value="FIRST_N_DAYS" ${value.mode==='FIRST_N_DAYS'?'selected':''}>Primeros N días</option></select></label>${value.mode==='CALENDAR'?`<label class="field">Inicio incluido<input type="date" name="from" value="${esc(value.from)}" required></label><label class="field">Fin exclusivo<input type="date" name="to" value="${esc(value.to)}" required></label>`:''}${value.mode==='FIRST_N_DAYS'?`<label class="field">Días desde inicio del período<input type="number" name="firstDays" min="1" max="366" value="${Number(value.firstDays)||30}" required></label>`:''}<label class="field">Proveedor (solo IA)<input name="provider" value="${esc(value.provider)}" maxlength="32" placeholder="Todos"></label><label class="field">Modelo (solo IA)<input name="model" value="${esc(value.model)}" maxlength="64" placeholder="Todos"></label><label class="field">Funcionalidad (solo IA)<select name="feature"><option value="">Todas</option>${['AUTHORING','AUTHORING_HELP','TUTORING','REMEDIATION','EVALUATION','TEACHER_TESTS','DOCUMENTS','PLATFORM_OPERATIONS','OTHER','UNCLASSIFIED'].map(feature=>`<option value="${feature}" ${value.feature===feature?'selected':''}>${feature}</option>`).join('')}</select></label></div><label class="analytics-check"><input type="checkbox" name="includeSimulated" ${value.includeSimulated?'checked':''}>Incluir llamadas simuladas (solo IA)</label><div class="analytics-filter-actions"><button class="btn" type="submit" ${value.status==='loading'?'disabled':''}>Generar comparación</button><span class="footer-note">Los filtros de IA no alteran el uso contractual de licencias. Intervalos con fechas futuras, sin solapamiento o cobertura parcial se identifican en los resultados.</span></div></form>
      ${notice}${value.status==='empty'?'<div class="notice warning" role="status">Selecciona al menos dos instituciones con un período confirmado o cerrado para comparar.</div>':''}${summary}`;
  }
  function analyticsBreakdownDetailTable(rows = [], groupBy = 'FEATURE') {
    if (!rows.length) return '<div class="no-items">No hay detalle para los filtros actuales.</div>';
    const dimensions = { FEATURE: 'funcionalidad', PROVIDER: 'proveedor', MODEL: 'modelo', STAGE: 'etapa', TENANT: 'institución' };
    const totalKnownCost = rows.reduce((sum, row) => sum + (analyticsHasValue(row.estimatedCostUsd) ? Number(row.estimatedCostUsd) : 0), 0);
    const tableRows = [...rows].sort((a,b) => Number(b.calls || 0) - Number(a.calls || 0)).map(row => {
      const calls = Number(row.calls || 0);
      const inputKnown = analyticsHasValue(row.inputTokens), outputKnown = analyticsHasValue(row.outputTokens);
      const costKnown = analyticsHasValue(row.estimatedCostUsd);
      const knownCost = costKnown ? Number(row.estimatedCostUsd) : null;
      const costShare = costKnown && totalKnownCost > 0 ? `${(knownCost / totalKnownCost * 100).toLocaleString('es-CO', { maximumFractionDigits: 1 })}%` : 'N/D';
      const inputCoverage = Math.min(calls, Number(row.knownInputCalls ?? (inputKnown ? calls : 0)));
      const outputCoverage = Math.min(calls, Number(row.knownOutputCalls ?? (outputKnown ? calls : 0)));
      const costCoverage = Math.min(calls, Number(row.knownCostCalls ?? (costKnown ? calls : 0)));
      return `<tr><td>${esc(row.label || row.feature || row.key || 'Sin clasificar')}</td><td>${analyticsNumber(calls)}</td><td>${inputKnown ? analyticsNumber(row.inputTokens) : 'N/D'}</td><td>${outputKnown ? analyticsNumber(row.outputTokens) : 'N/D'}</td><td>${knownCost === null ? 'N/D' : analyticsUsd(knownCost)}</td><td>${costShare}</td><td>Entrada ${analyticsNumber(inputCoverage)}/${analyticsNumber(calls)} · salida ${analyticsNumber(outputCoverage)}/${analyticsNumber(calls)} · costo ${analyticsNumber(costCoverage)}/${analyticsNumber(calls)}</td></tr>`;
    }).join('');
    return `<div class="analytics-table-scroll usage-detail-table" tabindex="0"><table class="analytics-table"><caption>Detalle por ${esc(dimensions[groupBy] || 'categoría')}</caption><thead><tr><th>${esc(dimensions[groupBy] ? dimensions[groupBy][0].toUpperCase() + dimensions[groupBy].slice(1) : 'Categoría')}</th><th>Llamadas</th><th>Tokens de entrada</th><th>Tokens de salida</th><th>Costo IA estimado · USD</th><th>Parte del costo conocido</th><th>Cobertura entrada / salida / costo</th></tr></thead><tbody>${tableRows}</tbody></table></div><p class="footer-note">El porcentaje usa únicamente costos conocidos. N/D indica que no hay dato registrado; no equivale a cero.</p>`;
  }
  function overviewCoverageReview(groups = [], filters = state.analytics.filters || analyticsFiltersFromParams(new URLSearchParams())) {
    const byTenant = new Map();
    for (const row of groups) {
      if (!row.tenantId) continue;
      const calls = Math.max(0, Number(row.calls || 0));
      if (!calls) continue;
      const item = byTenant.get(row.tenantId) || { id: row.tenantId, name: row.tenantName || row.tenantId, calls: 0, inputKnown: 0, outputKnown: 0, costKnown: 0 };
      item.calls += calls;
      item.inputKnown += Math.min(calls, Number(row.knownInputCalls ?? (analyticsHasValue(row.inputTokens) ? calls : 0)));
      item.outputKnown += Math.min(calls, Number(row.knownOutputCalls ?? (analyticsHasValue(row.outputTokens) ? calls : 0)));
      item.costKnown += Math.min(calls, Number(row.knownCostCalls ?? (analyticsHasValue(row.estimatedCostUsd) ? calls : 0)));
      byTenant.set(row.tenantId, item);
    }
    const flagged = [...byTenant.values()].map(item => ({ ...item,
      inputMissing: Math.max(0, item.calls - item.inputKnown), outputMissing: Math.max(0, item.calls - item.outputKnown), costMissing: Math.max(0, item.calls - item.costKnown)
    })).filter(item => item.inputMissing || item.outputMissing || item.costMissing).sort((a,b) => (b.inputMissing + b.outputMissing + b.costMissing) - (a.inputMissing + a.outputMissing + a.costMissing));
    const rows = flagged.slice(0, 10).map(item => {
      const signals = [];
      if (item.inputMissing) signals.push(`Entrada sin dato en ${analyticsNumber(item.inputMissing)} de ${analyticsNumber(item.calls)} llamadas`);
      if (item.outputMissing) signals.push(`Salida sin dato en ${analyticsNumber(item.outputMissing)} de ${analyticsNumber(item.calls)} llamadas`);
      if (item.costMissing) signals.push(`Costo sin dato en ${analyticsNumber(item.costMissing)} de ${analyticsNumber(item.calls)} llamadas`);
      const target = analyticsHash('usage', { ...filters, tenantId: item.id });
      return `<tr><td><strong>${esc(item.name)}</strong><div class="footer-note">${esc(item.id)}</div></td><td>${signals.map(signal => `<span class="overview-signal">${esc(signal)}</span>`).join('')}</td><td><a class="btn secondary" href="${target}">Revisar consumo</a></td></tr>`;
    }).join('');
    const content = flagged.length
      ? `<div class="analytics-table-scroll"><table class="analytics-table overview-attention-table"><thead><tr><th>Institución</th><th>Cobertura por revisar</th><th>Acción</th></tr></thead><tbody>${rows}</tbody></table></div>${flagged.length > 10 ? `<p class="footer-note">Se muestran 10 de ${analyticsNumber(flagged.length)} instituciones con cobertura incompleta.</p>` : ''}`
      : '<div class="no-items">No se detectan brechas de cobertura de tokens o costos en el rango consultado.</div>';
    return `<section class="card overview-attention"><div class="section-head"><div><h2>Instituciones que requieren atención</h2><p class="footer-note">Señales de cobertura del ledger IA. No son alertas de facturación.</p></div><span class="tag ${flagged.length ? 'provisioning' : 'active'}">${analyticsNumber(flagged.length)} por revisar</span></div>${content}</section>`;
  }
  function overviewFiltersDisclosure() {
    const filters = state.analytics.filters || analyticsFiltersFromParams(new URLSearchParams());
    const query = new URLSearchParams(location.hash.split('?')[1] || '');
    const open = query.has('from') || query.has('to') || Boolean(filters.tenantId || filters.provider || filters.model || filters.feature || filters.includeSimulated || filters.groupBy !== 'FEATURE' || filters.timezone !== 'America/Bogota');
    const tenantName = filters.tenantId ? (state.analytics.tenantOptions || []).find(item => item.id === filters.tenantId)?.name || filters.tenantId : 'Todas las instituciones';
    const range = `${analyticsDateInZone(filters.from, filters.timezone)} – ${analyticsDateInZone(filters.to - 1, filters.timezone)}`;
    return `<details class="overview-filter-details" ${open ? 'open' : ''}><summary><strong>Filtros del resumen</strong><span>${esc(range)} · ${esc(tenantName)}${filters.includeSimulated ? ' · simulaciones incluidas' : ''}</span></summary>${analyticsFiltersView('overview')}</details>`;
  }
  function overviewView() {
    const data = state.analytics.overview;
    const summary = data?.summary || {};
    const license = data?.licenseTotals || {};
    const featureRows = Object.values((data?.groups || []).reduce((acc, row) => {
      const key = row.feature || 'UNCLASSIFIED';
      const item = acc[key] || (acc[key] = { key, label: key, calls: 0, inputTokens: null, outputTokens: null, estimatedCostUsd: null, knownInputCalls: 0, knownOutputCalls: 0, knownCostCalls: 0 });
      item.calls += Number(row.calls || 0);
      for (const field of ['inputTokens','outputTokens','estimatedCostUsd']) if (analyticsHasValue(row[field])) item[field] = Number(item[field] || 0) + Number(row[field]);
      for (const field of ['knownInputCalls','knownOutputCalls','knownCostCalls']) item[field] += Number(row[field] || 0);
      return acc;
    }, {})).sort((a,b) => b.calls-a.calls);
    const countTenants = new Set((data?.groups || []).map(row => row.tenantId).filter(Boolean)).size;
    const filters = state.analytics.filters || analyticsFiltersFromParams(new URLSearchParams());
    return `<div class="dash-head overview-heading"><div><div class="eyebrow">Visión global</div><h1>Tu plataforma, en perspectiva</h1><p class="muted">Instituciones, consumo de IA y señales que requieren atención.</p></div><div class="actions"><a class="btn secondary" href="#/institutions">Ver instituciones</a></div></div>${overviewFiltersDisclosure()}${analyticsLoadState('overview')}${data ? `<div class="analytics-metrics overview-primary-metrics">
      ${analyticsMetric('Instituciones con consumo', analyticsNumber(countTenants), 'En el rango y filtros actuales')}
      ${analyticsMetric('Llamadas registradas', analyticsNumber(summary.calls), `${analyticsNumber(summary.providerAttempts)} intentos contabilizados`)}
      ${analyticsMetric('Tokens entrada + salida', summary.inputTokens === null || summary.outputTokens === null ? 'Parcial' : analyticsNumber(Number(summary.inputTokens)+Number(summary.outputTokens)), `${summary.inputTokens === null ? 'Entrada N/D' : analyticsNumber(summary.inputTokens)} entrada · ${summary.outputTokens === null ? 'salida N/D' : analyticsNumber(summary.outputTokens)} salida`)}
      ${analyticsMetric('Costo IA estimado · USD', analyticsUsd(summary.estimatedCostUsd), `${analyticsNumber(summary.callsWithUnknownCost)} llamadas sin costo conocido`)}</div>
      <section class="overview-license-strip"><div><span>Licencias del período</span><strong>${analyticsNumber(license.contracted)} contratadas</strong></div><p>${analyticsNumber(license.used)} usadas · ${analyticsNumber(license.available)} disponibles · ${license.utilizationPct === null || license.utilizationPct === undefined ? 'N/D' : `${Number(license.utilizationPct).toLocaleString('es-CO')}% de utilización`} · ${analyticsNumber(license.overage)} sobre capacidad</p><a href="#/licenses">Gestionar licencias</a></section>
      <div class="analytics-two-col overview-visual-grid"><section class="card"><div class="section-head"><div><h2>Evolución del consumo</h2><p class="footer-note">Series basadas en campos del ledger. Los datos ausentes quedan como N/D.</p></div><div class="actions">${analyticsMetricSelector('series',state.analyticsCharts.series)}<a class="btn secondary" href="${analyticsHash('usage')}">Ver consumo detallado</a></div></div>${analyticsSeries(data.series || [],state.analyticsCharts.series)}</section><section class="card"><div class="section-head"><div><h2>Consumo por funcionalidad</h2><p class="footer-note">Clasificación versionada; registros sin evidencia quedan como UNCLASSIFIED. Se indican tokens/costos con cobertura conocida.</p></div>${analyticsMetricSelector('breakdown',state.analyticsCharts.breakdown)}</div>${analyticsFeatureBars(featureRows,state.analyticsCharts.breakdown)}</section></div>
      ${overviewCoverageReview(data.groups || [], filters)}
      <div class="notice">Costo IA en USD es estimado según el ledger, no una factura. Los costos operativos documentados y licencias conservan su moneda; no se convierten automáticamente. Simulados ${data.quality?.simulatedIncluded ? 'incluidos' : 'excluidos'}. Corte: ${new Date(Number(data.asOf)).toLocaleString('es-CO', { timeZone: data.timezone })} (${esc(data.timezone)}).</div>` : ''}`;
  }
  function usageView({ contextualTenantId = null } = {}) {
    const data = state.analytics.usage;
    const summary = data?.summary || {};
    const breakdown = data?.breakdown?.breakdown || [];
    const calls = data?.calls?.calls || [];
    const cachePct = analyticsHasValue(summary.cachedTokens) && analyticsHasValue(summary.inputTokens) && Number(summary.inputTokens) > 0
      ? `${(Number(summary.cachedTokens) / Number(summary.inputTokens) * 100).toLocaleString('es-CO', { maximumFractionDigits: 1 })}%` : 'N/D';
    const knownTokens = summary.inputTokens === null || summary.inputTokens === undefined || summary.outputTokens === null || summary.outputTokens === undefined
      ? 'Parcial' : analyticsNumber(Number(summary.inputTokens) + Number(summary.outputTokens));
    const contextualHeading = contextualTenantId
      ? `<section class="card contextual-module-heading"><div class="section-head"><div><div class="eyebrow">Consumo institucional</div><h2>Consumo de IA y costos</h2><p class="footer-note">Este reporte está fijado a ${esc(selectedTenant()?.name || contextualTenantId)} y no incluye otras instituciones.</p></div></div></section>`
      : `<div class="dash-head usage-heading"><div><div class="eyebrow">Consumo y costos</div><h1>Consumo y costos de IA</h1><p class="muted">Compara instituciones y descubre qué funcionalidades generan más consumo.</p></div>${analyticsExportPanel()}</div>`;
    return `${contextualHeading}${analyticsFiltersView('usage', { fixedTenantId: contextualTenantId })}${contextualTenantId ? analyticsExportPanel() : ''}${analyticsLoadState('usage')}${data ? `<div class="analytics-metrics usage-primary-metrics">
      ${analyticsMetric('Tokens conocidos', knownTokens, `Entrada ${summary.inputTokens === null || summary.inputTokens === undefined ? 'N/D' : analyticsNumber(summary.inputTokens)} · salida ${summary.outputTokens === null || summary.outputTokens === undefined ? 'N/D' : analyticsNumber(summary.outputTokens)} · caché incluida en entrada`)}
      ${analyticsMetric('Costo IA estimado · USD', analyticsUsd(summary.estimatedCostUsd), `${analyticsNumber(summary.knownCostCalls)} llamadas con costo conocido`) }
      ${analyticsMetric('Entrada desde caché', cachePct, analyticsHasValue(summary.cachedTokens) ? `${analyticsNumber(summary.cachedTokens)} tokens · subconjunto de entrada` : 'Tokens de caché no disponibles')}
      ${analyticsMetric('Consumo sin confirmar', analyticsNumber(summary.callsWithUnknownTokens), `${analyticsNumber(summary.callsWithUnknownCost)} llamadas con costo no conocido; los conteos pueden cruzarse`)}</div>
      <div class="analytics-metrics usage-secondary-metrics">
        ${analyticsMetric('Llamadas', analyticsNumber(summary.calls), `${analyticsNumber(summary.providerAttempts)} intentos al proveedor`)}
        ${analyticsMetric('Tokens de entrada', summary.inputTokens === null || summary.inputTokens === undefined ? 'N/D' : analyticsNumber(summary.inputTokens), `${analyticsNumber(summary.knownInputCalls)} llamadas con dato conocido`)}
        ${analyticsMetric('Tokens de salida', summary.outputTokens === null || summary.outputTokens === undefined ? 'N/D' : analyticsNumber(summary.outputTokens), `${analyticsNumber(summary.knownOutputCalls)} llamadas con dato conocido`)}
        ${analyticsMetric('Latencia media', summary.averageLatencyMs === null || summary.averageLatencyMs === undefined ? 'N/D' : `${analyticsNumber(summary.averageLatencyMs)} ms`, 'Solo llamadas con latencia registrada')}</div>
      <div class="analytics-two-col usage-visual-grid"><section class="card"><div class="section-head"><div><h2>Histórico del consumo conocido</h2><p class="footer-note">Las reservas de cuota no se presentan como consumo.</p></div>${analyticsMetricSelector('series',state.analyticsCharts.series)}</div>${analyticsSeries(data.series || [],state.analyticsCharts.series)}</section><section class="card"><div class="section-head"><div><h2>Distribución por ${esc(data.breakdown?.groupBy === 'FEATURE' ? 'funcionalidad' : data.breakdown?.groupBy || 'categoría')}</h2><p class="footer-note">Cambia la medida para consultar tokens conocidos, costo estimado o llamadas.</p></div>${analyticsMetricSelector('breakdown',state.analyticsCharts.breakdown)}</div>${analyticsFeatureBars(breakdown,state.analyticsCharts.breakdown,{includeDetails:false})}</section></div>
      <section class="card usage-breakdown-detail"><div class="section-head"><div><h2>Detalle por ${esc(data.breakdown?.groupBy === 'FEATURE' ? 'funcionalidad' : data.breakdown?.groupBy || 'categoría')}</h2><p class="footer-note">Los reintentos ya están incluidos. La cobertura separa los datos conocidos de los no registrados.</p></div></div>${analyticsBreakdownDetailTable(breakdown, data.breakdown?.groupBy || 'FEATURE')}</section>
      <details class="usage-calls-details"><summary>Llamadas recientes <span>Máximo 100 por consulta · sin prompts ni respuestas</span></summary><section class="card"><div class="section-head"><div><h2>Llamadas recientes</h2><p class="footer-note">Muestra detalle técnico para inspeccionar el ledger; no contiene prompts ni respuestas.</p></div></div>${calls.length ? `<div class="analytics-table-scroll" tabindex="0"><table class="analytics-table"><thead><tr><th>Fecha</th><th>Institución</th><th>Proveedor / modelo</th><th>Funcionalidad</th><th>Etapa</th><th>Entrada</th><th>Salida</th><th>Costo estimado</th><th>Estado</th></tr></thead><tbody>${calls.map(row => `<tr><td>${new Date(Number(row.createdAt)).toLocaleString('es-CO',{timeZone:state.analytics.filters?.timezone})}</td><td>${esc(row.tenantName || row.tenantId)}</td><td>${esc(row.provider)} / ${esc(row.model)}</td><td>${esc(row.feature)}</td><td>${esc(row.stage || 'N/D')}</td><td>${row.inputTokens === null ? 'N/D' : analyticsNumber(row.inputTokens)}</td><td>${row.outputTokens === null ? 'N/D' : analyticsNumber(row.outputTokens)}</td><td>${analyticsUsd(row.estimatedCostUsd)}</td><td>${esc(row.callStatus)}${row.simulated?' · simulada':''}</td></tr>`).join('')}</tbody></table></div>` : '<div class="no-items">No hay llamadas registradas en este rango.</div>'}<details class="analytics-export-preview footer-note"><summary>Campos incluidos en el archivo</summary><p>Fecha UTC, institución, proveedor, modelo, funcionalidad, etapa, tokens de entrada/salida/caché, costo estimado USD, latencia, estado, indicador de simulación e intentos. No incluye prompts, respuestas, credenciales ni claves.</p></details></section></details>
      <div class="notice">Costo mostrado como estimación USD del ledger. cached_tokens es subconjunto de entrada y no se suma de nuevo. Las llamadas simuladas ${summary.simulatedCalls ? `incluyen ${analyticsNumber(summary.simulatedCalls)} registro(s)` : 'no se incluyeron'} según el filtro.</div>` : ''}`;
  }
  async function loadAnalytics(view, filters, { force = false } = {}) {
    const key = `${view}|${analyticsFilterKey(filters)}`;
    if (state.analytics.queryKey !== key) resetAnalyticsExport();
    if (!force && state.analytics.queryKey === key && state.analytics.status === 'success') { render(); return; }
    const requestId = ++state.analytics.requestId;
    const sameFilterData = state.analytics.queryKey === key;
    state.analytics.filters = filters;
    state.analytics.queryKey = key;
    state.analytics.status = 'loading';
    state.analytics.error = null;
    state.analytics.formError = null;
    if (!sameFilterData) { state.analytics.overview = null; state.analytics.usage = null; }
    render();
    const query = analyticsQuery(filters);
    try {
      const [payload, tenantResult] = await Promise.all([
        (async () => {
          if (view === 'overview') {
            const [overview, timeseries] = await Promise.all([
              call(`/analytics/overview?${query}`),
              call(`/analytics/usage/timeseries?${query}`)
            ]);
            return { view, overview, timeseries };
          }
          const [summary, timeseries, breakdown, calls] = await Promise.all([
            call(`/analytics/usage/summary?${query}`),
            call(`/analytics/usage/timeseries?${query}`),
            call(`/analytics/usage/breakdown?${analyticsQuery({ ...filters, groupBy: filters.groupBy })}`),
            call(`/analytics/usage/calls?${analyticsQuery({ ...filters, limit: Math.min(filters.limit || 100, 100) })}`)
          ]);
          return { view, summary, timeseries, breakdown, calls };
        })(),
        state.analytics.tenantOptionsLoaded
          ? Promise.resolve(null)
          : call('/tenants?limit=100&offset=0').catch(() => null)
      ]);
    if (requestId !== state.analytics.requestId || state.analytics.queryKey !== key) return;
      if (tenantResult) {
        state.analytics.tenantOptions = (tenantResult.tenants || []).map(({ id, name }) => ({ id, name }));
        state.analytics.tenantOptionsLoaded = true;
      } else if (!state.analytics.tenantOptionsLoaded) state.analytics.tenantOptionsLoaded = true;
      if (payload.view === 'overview') {
        state.analytics.overview = { ...payload.overview, series: payload.timeseries.series || [],
          quality: payload.timeseries.quality || payload.overview.quality };
      } else {
        state.analytics.usage = { summary: payload.summary.summary || {}, quality: payload.summary.quality,
          series: payload.timeseries.series || [], timezone: payload.timeseries.timezone,
          breakdown: payload.breakdown, calls: payload.calls };
      }
      state.analytics.status = 'success';
    } catch (error) {
      if (requestId !== state.analytics.requestId || state.analytics.queryKey !== key) return;
      state.analytics.status = 'error';
      state.analytics.error = error.message || 'No se pudo cargar la analítica.';
    }
    render();
  }
  async function exportAnalyticsUsage() {
    const filters = state.analytics.filters;
    if (!filters || !state.analytics.usage || state.analytics.status === 'loading') return;
    const requestId = ++state.analytics.exportRequestId;
    const controller = new AbortController();
    state.analytics.exportController = controller;
    state.analytics.exportStatus = 'loading'; state.analytics.exportError = null; state.analytics.exportRows = null;
    render();
    try {
      const response = await fetchAnalyticsExport(filters, controller.signal);
      const blob = await response.blob();
      if (requestId !== state.analytics.exportRequestId) return;
      const header = response.headers.get('content-disposition') || '';
      const proposed = /filename="([^"]+)"/i.exec(header)?.[1] || `daniela-consumo-ia-${new Date().toISOString().slice(0,10)}.csv`;
      const filename = /^daniela-consumo-ia-\d{4}-\d{2}-\d{2}\.csv$/.test(proposed)
        ? proposed : `daniela-consumo-ia-${new Date().toISOString().slice(0,10)}.csv`;
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement('a'); link.href = objectUrl; link.download = filename; link.hidden = true;
      document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
      state.analytics.exportRows = Number(response.headers.get('x-export-rows')) || 0;
      state.analytics.exportStatus = 'success';
    } catch (error) {
      if (requestId !== state.analytics.exportRequestId) return;
      if (error?.name === 'AbortError') state.analytics.exportStatus = 'cancelled';
      else {
        state.analytics.exportStatus = 'error';
        state.analytics.exportError = error?.status === 413
          ? `El filtro coincide con ${analyticsNumber(error.count)} llamadas; el máximo es 10.000. Ajusta el período o filtra por institución y vuelve a descargar.`
          : error?.message || 'No se pudo completar la descarga.';
      }
    } finally {
      if (requestId === state.analytics.exportRequestId) { state.analytics.exportController = null; render(); }
    }
  }
  function dashboardView() {
    const tenantCatalog = `<header class="dash-head catalog-heading"><div><h1>Instituciones</h1><p class="muted">Configura cada institución y consulta su estado en un solo lugar.</p></div><div class="actions"><button class="btn" type="button" data-action="new-tenant">+ Crear institución</button></div></header>
      <section class="card catalog-card" aria-labelledby="catalog-table-heading"><div class="catalog-toolbar"><div><h2 id="catalog-table-heading">Catálogo de instituciones</h2><p class="footer-note">Consulta proveedores, acceso y consumo sin entrar a cada institución.</p></div><button class="btn secondary" type="button" data-action="reload-tenants" ${state.loading ? 'disabled' : ''}>Actualizar</button></div>
        <details class="catalog-help"><summary>¿Cómo funciona el alta institucional?</summary><p>La institución se crea en preparación. Daniela muestra el usuario del primer administrador y genera un enlace local de activación de un solo uso. No se requiere correo, dominio ni MFA.</p></details>
        <form class="filters catalog-filters" id="tenant-filters"><label class="sr-only" for="tenant-search">Buscar instituciones</label><input id="tenant-search" name="search" value="${esc(state.catalogDraft.search)}" placeholder="Buscar por nombre o identificador…"><label class="sr-only" for="tenant-status">Estado</label><select id="tenant-status" name="status"><option value="">Todos los estados</option>${[['PROVISIONING','En preparación'],['ACTIVE','Activa'],['PILOT','Piloto'],['SUSPENDED','Suspendida'],['ARCHIVED','Archivada']].map(([value,label]) => `<option value="${value}" ${state.catalogDraft.status === value ? 'selected' : ''}>${label}</option>`).join('')}</select><button class="btn secondary" type="submit">Aplicar filtros</button>${state.catalogDraft.search || state.catalogDraft.status ? '<button class="btn secondary" type="button" data-action="clear-catalog-filters">Limpiar</button>' : ''}</form>
        ${tenantRows()}${state.loading ? '<p class="busy" role="status"><span class="spinner"></span>Actualizando instituciones…</p>' : ''}
      </section>${createPanel()}`;
    const activity = `<section class="card"><div class="section-head"><div><h2>Actividad y auditoría</h2><p class="footer-note">Consulta qué cambió, en qué institución y con qué resultado. No se exponen claves, contraseñas, prompts ni metadatos de autenticación.</p></div>${state.auditTenantId?'<a class="btn secondary" href="#/operations">Volver a operación</a>':''}</div>${auditView()}</section>`;
    const detail = state.tab === 'tenants' && state.selected;
    const analytics = state.tab === 'overview' ? overviewView() : state.tab === 'usage' ? usageView() : null;
    const licenses = state.tab === 'licenses' ? licenseManagementView() : null;
    const comparison = state.tab === 'comparison' ? comparisonView() : null;
    const operations = state.tab === 'operations' ? operationsView() : null;
    const title = state.tab === 'audit' ? 'Actividad y auditoría' : state.tab === 'overview' ? 'Resumen ejecutivo' : state.tab === 'usage' ? 'Consumo y costos' : state.tab === 'licenses' ? 'Licencias y períodos' : state.tab === 'comparison' ? 'Comparar instituciones' : state.tab === 'operations' ? 'Operación y adopción' : detail ? (selectedTenant()?.name || 'Institución') : 'Instituciones';
    const disabledLinks = [['Resumen','Resumen ejecutivo'],['Licencias y períodos','Gestión de contratos y licencias'],['Consumo y costos','Consumo y costos'],['Comparar instituciones','Análisis comparativo'],['Operación','Operación']];
    return `<div class="platform-shell">
      <aside class="platform-sidebar" aria-label="Navegación de plataforma"><a class="platform-brand" href="/platform-admin.html#/institutions"><img src="img/daniela-tutor.jpg" alt=""><span>Daniela<small>Administración de plataforma</small></span></a>
        <div class="platform-scope"><strong>Ámbito global</strong>Configuración y datos de todas las instituciones.</div>
        <nav class="platform-nav" aria-label="Administración"><div class="nav-heading">ADMINISTRACIÓN</div>
          ${[['overview','▥','Resumen',state.tab === 'overview'],['institutions','▦','Instituciones',state.tab === 'tenants'],['licenses','▤','Licencias y períodos',state.tab === 'licenses'],['usage','◷','Consumo y costos',state.tab === 'usage'],['comparison','⇄','Comparar instituciones',state.tab === 'comparison'],['operations','⌁','Operación',state.tab === 'operations'],['activity','≡','Actividad y auditoría',state.tab === 'audit']].map(([key,icon,label,active]) => {
            if (key === 'institutions' || key === 'activity' || key === 'licenses') return `<a class="platform-nav-link ${active?'active':''}" href="${key==='activity'?'#/activity':key==='licenses'?licensesHash():catalogHash({search:'',status:'',offset:0})}" ${active?'aria-current="page"':''}><span aria-hidden="true">${icon}</span>${label}</a>`;
            if (key === 'overview' || key === 'usage') return `<a class="platform-nav-link ${active?'active':''}" href="${analyticsHash(key)}" ${active?'aria-current="page"':''}><span aria-hidden="true">${icon}</span>${label}</a>`;
            if (key === 'comparison') return `<a class="platform-nav-link ${active?'active':''}" href="${comparisonHash()}" ${active?'aria-current="page"':''}><span aria-hidden="true">${icon}</span>${label}</a>`;
            if (key === 'operations') return `<a class="platform-nav-link ${active?'active':''}" href="${operationsHash()}" ${active?'aria-current="page"':''}><span aria-hidden="true">${icon}</span>${label}</a>`;
            const description = disabledLinks.find(([name]) => name === label)?.[1] || 'Disponible en una fase posterior';
            return `<span class="platform-nav-link disabled" aria-disabled="true" title="${esc(description)}"><span aria-hidden="true">${icon}</span>${label}<small>Próximamente</small></span>`;
          }).join('')}
        </nav>
        <div class="platform-account"><span class="platform-avatar">${esc((state.principal.displayName || state.principal.username || 'A').slice(0,1).toUpperCase())}</span><span><strong>${esc(state.principal.displayName)}</strong><small>Administrador global</small></span></div>
      </aside>
      <div class="platform-workspace"><header class="platform-header"><div class="platform-crumb">Daniela <span>›</span> Administración de plataforma <span>›</span> <strong>${esc(title)}</strong></div><div class="actions"><span class="global-badge">Administrador de plataforma · acceso global</span><button type="button" class="btn secondary" data-action="logout" ${state.loading?'disabled':''}>Cerrar sesión</button></div></header>
        <main class="platform-content">${state.selected && state.tab === 'tenants' ? '' : ['licenses','comparison','operations'].includes(state.tab) ? '' : notice()}${state.tab === 'audit' ? activity : licenses || comparison || operations || analytics || (detail ? tenantDetail() : tenantCatalog)}<footer class="platform-footer">${state.tab === 'tenants' && state.selected ? 'La información de esta ficha se limita a la institución seleccionada y respeta sus permisos.' : 'Los datos analíticos son globales y agregados; el acceso respeta las capacidades de administrador de plataforma.'}</footer></main>
      </div>
    </div>`;
  }
  function render() {
    const activationToken = routeActivation();
    root.innerHTML = state.activation ? activationView('activated') : activationToken !== null ? activationView(activationToken) : state.principal ? dashboardView() : loginView();
    keepActiveNavigationVisible();
  }
  function keepActiveNavigationVisible() {
    if (state.principal && matchMedia('(max-width: 680px)').matches) {
      const nav = root.querySelector('.platform-nav'), active = nav?.querySelector('.platform-nav-link.active');
      if (nav && active) nav.scrollLeft = Math.max(0, active.getBoundingClientRect().left - nav.getBoundingClientRect().left + nav.scrollLeft - (nav.clientWidth - active.clientWidth) / 2);
    }
  }
  function catalogUsageWindow() {
    const timezone = 'America/Bogota';
    const to = Date.now();
    const today = analyticsDateInZone(to, timezone);
    const firstDay = new Date(Date.parse(`${today}T00:00:00Z`) - 29 * ANALYTICS_DAY_MS).toISOString().slice(0, 10);
    return { from: analyticsDateBoundary(firstDay, timezone), to, timezone };
  }
  async function loadCatalogUsage(contextVersion, queryKey) {
    const requestId = ++state.catalogUsage.requestId;
    const window = catalogUsageWindow();
    state.catalogUsage = { ...state.catalogUsage, status: 'loading', error: null, forbidden: false, from: window.from, to: window.to, requestId };
    render();
    const query = new URLSearchParams({ ...Object.fromEntries(Object.entries(window).map(([key,value]) => [key,String(value)])), groupBy: 'TENANT', limit: '100', includeSimulated: 'false' });
    try {
      const result = await call(`/analytics/usage/summary?${query.toString()}`);
      if (requestId !== state.catalogUsage.requestId || state.tab !== 'tenants' || state.selected !== null || state.catalog.queryKey !== queryKey || state.tenantContextVersion !== contextVersion) return;
      const byTenant = {};
      for (const group of result.groups || []) {
        const row = byTenant[group.tenantId] || (byTenant[group.tenantId] = { calls: 0, inputTokens: null, outputTokens: null, estimatedCostUsd: null, knownInputCalls: 0, knownOutputCalls: 0, knownCostCalls: 0 });
        row.calls += Number(group.calls || 0);
        row.knownInputCalls += Number(group.knownInputCalls || 0);
        row.knownOutputCalls += Number(group.knownOutputCalls || 0);
        row.knownCostCalls += Number(group.knownCostCalls || 0);
        if (group.inputTokens !== null && group.inputTokens !== undefined) row.inputTokens = (row.inputTokens || 0) + Number(group.inputTokens);
        if (group.outputTokens !== null && group.outputTokens !== undefined) row.outputTokens = (row.outputTokens || 0) + Number(group.outputTokens);
        if (group.estimatedCostUsd !== null && group.estimatedCostUsd !== undefined) row.estimatedCostUsd = (row.estimatedCostUsd || 0) + Number(group.estimatedCostUsd);
      }
      state.catalogUsage = { ...state.catalogUsage, status: 'success', byTenant, asOf: result.asOf, truncated: Boolean(result.quality?.truncated), error: null, forbidden: false };
    } catch (error) {
      if (requestId !== state.catalogUsage.requestId || state.tab !== 'tenants' || state.selected !== null || state.catalog.queryKey !== queryKey || state.tenantContextVersion !== contextVersion) return;
      state.catalogUsage = { ...state.catalogUsage, status: 'error', error: error.message, forbidden: error.status === 403, byTenant: {} };
    }
    if (requestId === state.catalogUsage.requestId && state.tab === 'tenants' && state.selected === null && state.catalog.queryKey === queryKey && state.tenantContextVersion === contextVersion) render();
  }
  async function loadTenants(params = new URLSearchParams()) {
    const contextVersion = changeTenantContext(null);
    state.detail = null; state.tenantSettings = null; state.authProviderDraft = null; state.aiProbe = null;
    setBusy(true); render();
    try {
      const query = params.toString(); const result = await call(`/tenants${query ? `?${query}` : ''}`);
      if (state.tenantContextVersion !== contextVersion) return;
      const rows = result.tenants || [];
      state.tenants = rows.slice(0, state.catalog.limit); state.catalog.hasNext = rows.length > state.catalog.limit; state.catalog.loaded = true;
      state.catalog.queryKey = `${state.catalog.search}\u0000${state.catalog.status}\u0000${state.catalog.offset}`;
      state.catalogUsage = { ...state.catalogUsage, status: 'loading', error: null, forbidden: false, byTenant: {} };
      state.selected = null; state.detail = null; state.tenantSettings = null; state.authProviderDraft = null; state.message = null;
    } catch (error) { if (state.tenantContextVersion === contextVersion) message(error.message, 'error'); }
    finally { if (state.tenantContextVersion === contextVersion) { setBusy(false); render(); if (state.catalog.loaded) void loadCatalogUsage(contextVersion, state.catalog.queryKey); } }
  }
  async function bootstrap() {
    const token = routeActivation();
    if (token !== null) { render(); return; }
    try { const result = await call('/auth/me', { retry: false }); state.principal = result.principal; await syncRoute({ force: true }); }
    catch { state.principal = null; render(); }
  }
  function catalogParams() {
    const params = new URLSearchParams({ limit: String(state.catalog.limit + 1), offset: String(state.catalog.offset) });
    if (state.catalog.search) params.set('search', state.catalog.search);
    if (state.catalog.status) params.set('status', state.catalog.status);
    return params;
  }
  async function loadTenantPanel(tenantId, panel, { contextVersion = state.tenantContextVersion, periodId = '', filters = null, force = false } = {}) {
    if (!tenantPanelIsCurrent(tenantId, contextVersion, panel)) return false;
    if (panel === 'ai' || panel === 'auth') return loadTenantSettings(tenantId, { panel, contextVersion, renderAfter: true });
    if (panel === 'licenses') return loadLicenses({ tenantId, periodId, force, contextual: true, contextVersion });
    if (panel === 'usage') {
      const requested = filters || analyticsFiltersFromParams(new URLSearchParams());
      await loadAnalytics('usage', { ...requested, tenantId }, { force });
      return true;
    }
    if (panel === 'audit') {
      await loadAudit({ ...(filters || auditFiltersFromParams(new URLSearchParams(),tenantId)), tenantId });
      return true;
    }
    render();
    return true;
  }
  async function openTenant(tenantId, panel = 'overview', { force = false, periodId = '', filters = null } = {}) {
    const sameTenant = state.selected === tenantId && state.detail?.id === tenantId;
    state.tab = 'tenants'; state.tenantSettingsTab = panel; state.message = null; state.authProviderDraft = null;
    if (sameTenant && !force) {
      const current = state.tenantSettings;
      const settingsReady = ['ai','auth'].includes(panel) && current?.tenantId === tenantId && current.contextVersion === state.tenantContextVersion && current[`${panel}Status`] === 'success';
      const licenseReady = panel === 'licenses' && state.licenses.tenantId === tenantId && state.licenses.periodId === (periodId || state.licenses.periods[0]?.id || '') && state.licenses.status === 'success';
      const usageFilters = { ...(filters || analyticsFiltersFromParams(new URLSearchParams())), tenantId };
      const analyticsReady = panel === 'usage' && state.analytics.queryKey === `usage|${analyticsFilterKey(usageFilters)}` && state.analytics.status === 'success';
      const auditFilters = { ...(filters || auditFiltersFromParams(new URLSearchParams(),tenantId)), tenantId };
      const auditReady = panel === 'audit' && state.auditQueryKey === auditFilterKey(auditFilters) && state.auditLoaded;
      if (force || (panel === 'ai' || panel === 'auth' ? !settingsReady : panel === 'licenses' ? !licenseReady : panel === 'usage' ? !analyticsReady : panel === 'audit' ? !auditReady : false)) {
        await loadTenantPanel(tenantId, panel, { periodId, filters, force, contextVersion: state.tenantContextVersion });
      } else render();
      return;
    }
    const contextVersion = changeTenantContext(tenantId);
    state.licenses.requestId += 1;
    state.licenses.createOpen = false;
    state.detail = null; state.tenantSettings = null; state.aiProbe = null; state.activationUrl = null; state.issueOpen = false;
    setBusy(true); render();
    try {
      const result = await call(`/tenants/${encodeURIComponent(tenantId)}`);
      if (!tenantContextIsCurrent(tenantId, contextVersion)) return;
      state.detail = result.tenant;
      if (!state.tenants.some(item => item.id === tenantId)) state.tenants = [...state.tenants, result.tenant];
    } catch (error) { if (tenantContextIsCurrent(tenantId, contextVersion)) message(error.message, 'error'); }
    finally { if (tenantContextIsCurrent(tenantId, contextVersion)) { setBusy(false); render(); } }
    if (tenantContextIsCurrent(tenantId, contextVersion) && state.detail) await loadTenantPanel(tenantId, panel, { contextVersion, periodId, filters, force });
  }
  async function syncRoute({ force = false } = {}) {
    if (routeActivation() !== null) { render(); return; }
    if (!state.principal) { render(); return; }
    const route = currentRoute(); state.message = null;
    if (route.view !== 'usage' && state.analytics.exportStatus === 'loading') resetAnalyticsExport();
    if (route.view !== 'comparison' && state.tab === 'comparison') { state.comparison.requestId++; state.comparison.routeKey = ''; }
    if (route.view !== 'operations' && state.tab === 'operations') state.operations.requestId++;
    if (route.view === 'audit') {
      if (state.selected !== null) changeTenantContext(null);
      state.selected = null; state.detail = null; state.tenantSettings = null; state.authProviderDraft = null; state.aiProbe = null;
      const changed = state.tab !== 'audit' || state.auditQueryKey !== auditFilterKey(route.filters); state.tab = 'audit';
      if (force || changed || !state.auditLoaded) await loadAudit(route.filters); else render();
      return;
    }
    if (route.view === 'operations') {
      const changed = state.tab !== 'operations' || state.operations.queryKey !== `from=${route.filters.from}&to=${route.filters.to}&tenantId=${route.filters.tenantId}`;
      if (state.selected !== null) changeTenantContext(null);
      state.selected = null; state.detail = null; state.tenantSettings = null; state.authProviderDraft = null; state.aiProbe = null;
      state.tab = 'operations';
      await loadOperations(route.filters, { force: force || changed });
      return;
    }
    if (route.view === 'licenses') {
      if (state.selected !== null) changeTenantContext(null);
      state.selected = null; state.detail = null; state.tenantSettings = null; state.authProviderDraft = null; state.aiProbe = null;
      await loadLicenses({ tenantId: route.tenantId, periodId: route.periodId, search: route.search, returnTo: route.returnTo, force: force || state.tab !== 'licenses' });
      return;
    }
    if (route.view === 'comparison') { await syncComparisonRoute(route, { force }); return; }
    if (route.view === 'overview' || route.view === 'usage') {
      const filtersChanged = analyticsFilterKey(state.analytics.filters) !== analyticsFilterKey(route.filters);
      const changed = state.tab !== route.view || state.selected !== null || filtersChanged;
      if (state.selected !== null) changeTenantContext(null);
      state.selected = null; state.detail = null; state.tenantSettings = null; state.authProviderDraft = null; state.aiProbe = null;
      state.tab = route.view; state.message = null;
      await loadAnalytics(route.view, route.filters, { force: force || changed });
      return;
    }
    if (route.view === 'tenant') { await openTenant(route.tenantId, route.panel, { force, periodId: route.periodId, filters: route.filters }); return; }
    const changed = state.tab !== 'tenants' || state.selected !== null || state.catalog.search !== route.search || state.catalog.status !== route.status || state.catalog.offset !== route.offset;
    state.tab = 'tenants'; state.catalog.search = route.search; state.catalog.status = route.status; state.catalog.offset = route.offset;
    state.catalogDraft = { search: route.search, status: route.status };
    const queryKey = `${route.search}\u0000${route.status}\u0000${route.offset}`;
    if (force || changed || !state.catalog.loaded || state.catalog.queryKey !== queryKey) await loadTenants(catalogParams()); else render();
  }
  root.addEventListener('change', event => {
    const target=event.target;
    if (target.name === 'providerKind' && target.closest('#tenant-auth-provider')) { syncAuthProviderKindFields(target.closest('#tenant-auth-provider')); return; }
    if (target.matches('[data-analytics-chart]')) {
      if (['series','breakdown'].includes(target.dataset.analyticsChart) && ['tokens','cost','calls'].includes(target.value)) {
        state.analyticsCharts[target.dataset.analyticsChart] = target.value; render();
      }
      return;
    }
    if (target.id === 'tenant-status') { state.catalogDraft.status = target.value; return; }
    if(target.matches('[data-comparison-tenant]')) { void changeComparisonTenant(Number(target.dataset.comparisonTenant),target.value); return; }
    if(target.matches('[data-comparison-period]')) {
      const index=Number(target.dataset.comparisonPeriod),pair=state.comparison.pairs[index];
      if(pair){pair.periodId=target.value;state.comparison.result=null;state.comparison.error=null;state.comparison.status=state.comparison.pairs.filter(row=>row.tenantId&&row.periodId).length>=2?'success':'empty';replaceHash(comparisonHash());render();}
      return;
    }
    if(target.name==='mode'&&target.closest('#comparison-form')){
      const form=target.closest('form'),data=new FormData(form);state.comparison.mode=target.value;
      state.comparison.pairs=Array.from({length:state.comparison.pairs.length},(_,index)=>({tenantId:String(data.get(`tenant${index}`)||''),periodId:String(data.get(`period${index}`)||'')}));
      state.comparison.from=String(data.get('from')||'');state.comparison.to=String(data.get('to')||'');state.comparison.firstDays=Number(data.get('firstDays'))||30;
      state.comparison.provider=String(data.get('provider')||'').trim();state.comparison.model=String(data.get('model')||'').trim();state.comparison.feature=String(data.get('feature')||'');
      state.comparison.includeSimulated=form.elements.includeSimulated.checked;state.comparison.result=null;state.comparison.status='success';replaceHash(comparisonHash());render();
    }
  });
  root.addEventListener('input', event => {
    if (event.target.id === 'tenant-search') state.catalogDraft.search = event.target.value;
    if (event.target.matches('[data-comparison-tenant-search]')) state.comparison.tenantSearchDraft = event.target.value;
  });
  root.addEventListener('submit', async event => {
    event.preventDefault(); const form = event.target;
    const tenantPanelContext = form.closest('[data-tenant-panel-context]');
    const tenantPanelId = tenantPanelContext?.dataset.tenantId || '';
    const tenantPanelVersion = Number(tenantPanelContext?.dataset.contextVersion);
    const tenantPanelCurrent = () => !tenantPanelContext || tenantPanelIsCurrent(tenantPanelId, tenantPanelVersion, tenantPanelContext.dataset.tenantPanelContext);
    if (!tenantPanelCurrent()) return;
    if (form.id === 'platform-login') {
      const data = Object.fromEntries(new FormData(form)); state.loginUsername = data.username; setBusy(true); message('Comprobando usuario y contraseña…'); render();
      try { const result = await call('/auth/login', { method: 'POST', body: data, retry: false }); state.principal = result.principal; state.loginUsername = ''; state.message = null; state.catalog.loaded = false; const keepRoute = location.hash.startsWith('#/institutions') || ['#/activity','#/overview','#/usage','#/licenses','#/comparison','#/operations'].some(route => location.hash.startsWith(route)); navigate(keepRoute ? location.hash : '#/institutions'); }
      catch (error) { message(error.message, 'error'); }
      finally { setBusy(false); render(); }
    } else if (form.id === 'create-tenant') {
      const data = Object.fromEntries(new FormData(form)); data.idempotencyKey = form.dataset.key || idempotencyKey();
      form.dataset.key = data.idempotencyKey; sessionStorage.setItem('platform.pendingCreate', JSON.stringify(data));
      state.createSubmitting = true; setBusy(true); message('Creando la institución y registrando el primer administrador…'); render();
      try { const result = await call('/tenants', { method: 'POST', body: data }); sessionStorage.removeItem('platform.pendingCreate'); state.createOpen = false; state.catalog = { search: '', status: '', limit: 20, offset: 0, hasNext: false, loaded: false, queryKey: '' }; message(`Institución creada. Usuario local: ${result.adminLogin}. Emite el enlace de activación desde el detalle.`, 'success'); navigate(tenantHash(result.tenantId)); }
      catch (error) { message(error.status === 409 ? `${error.message} Tus datos siguen disponibles; revisa el catálogo antes de reintentar.` : error.message, error.status === 409 ? 'warning' : 'error'); }
      finally { state.createSubmitting = false; setBusy(false); render(); }
    } else if (form.id === 'tenant-filters') {
      const data = Object.fromEntries(new FormData(form)); state.catalog.search = String(data.search || '').trim(); state.catalog.status = data.status || ''; state.catalogDraft = { search: state.catalog.search, status: state.catalog.status }; state.catalog.offset = 0;
      navigate(catalogHash());
    } else if (form.id === 'comparison-tenant-search') {
      const search = String(new FormData(form).get('search') || '').trim();
      await loadComparisonTenantPage({ search, offset: 0, append: false });
    } else if (form.id === 'license-tenant-filter') {
      const values = Object.fromEntries(new FormData(form));
      state.message = null;
      navigate(licensesHash(values.tenantId, '', values.search.trim()));
    } else if (form.id === 'comparison-form') {
      const data=new FormData(form),count=state.comparison.pairs.length;
      state.comparison.pairs=Array.from({length:count},(_,index)=>({tenantId:String(data.get(`tenant${index}`)||''),periodId:String(data.get(`period${index}`)||'')}));
      state.comparison.mode=String(data.get('mode')||'FULL_PERIOD');state.comparison.from=String(data.get('from')||'');state.comparison.to=String(data.get('to')||'');
      state.comparison.firstDays=Number(data.get('firstDays'))||30;state.comparison.provider=String(data.get('provider')||'').trim();state.comparison.model=String(data.get('model')||'').trim();
      state.comparison.feature=String(data.get('feature')||'');state.comparison.includeSimulated=form.elements.includeSimulated.checked;
      const runHash=comparisonHash(state.comparison,true);replaceHash(comparisonHash(state.comparison));navigate(runHash);
    } else if (form.id === 'operations-filters') {
      const values = Object.fromEntries(new FormData(form)), from = analyticsDateBoundary(values.fromDate, 'America/Bogota'), to = analyticsDateBoundary(values.toDate, 'America/Bogota') + ANALYTICS_DAY_MS;
      if (!Number.isFinite(from) || !Number.isFinite(to) || from >= to || to - from > 93 * ANALYTICS_DAY_MS) {
        state.operations.error = 'Selecciona fechas válidas en un rango de máximo 93 días.'; state.operations.status = 'error'; render(); return;
      }
      state.operations.error = null;
      navigate(operationsHash({ from, to, tenantId: String(values.tenantId || '') }));
    } else if (form.id === 'audit-filters') {
      const values=Object.fromEntries(new FormData(form)),fixedTenantId=form.dataset.fixedTenant||'';
      const from=analyticsDateBoundary(values.fromDate,'America/Bogota'),to=analyticsDateBoundary(values.toDate,'America/Bogota')+ANALYTICS_DAY_MS;
      if(!Number.isFinite(from)||!Number.isFinite(to)||from>=to||to-from>366*ANALYTICS_DAY_MS){message('Selecciona un intervalo válido de máximo 366 días.','error');render();return;}
      const filters={from,to,tenantId:fixedTenantId||String(values.tenantId||''),action:String(values.action||'')};
      state.auditFilters=filters;state.events=[];state.auditLoaded=false;
      navigate(auditHash(filters,fixedTenantId));
    } else if (form.id === 'license-create-period') {
      const values = Object.fromEntries(new FormData(form));
      const startAt = new Date(values.startDate).getTime(), endAt = new Date(values.endDate).getTime();
      const body = { idempotencyKey: idempotencyKey(), name: values.name.trim(), timezone: values.timezone.trim(), startAt, endAt,
        ...(values.academicPeriodId.trim() ? { academicPeriodId: values.academicPeriodId.trim() } : {}), ...(values.contractReference.trim() ? { contractReference: values.contractReference.trim() } : {}) };
      const button = form.querySelector('[type="submit"]'); button.disabled = true;
      try {
        const result = await call(`/tenants/${encodeURIComponent(state.licenses.tenantId)}/license-periods`, { method: 'POST', body, retry: false });
        if (!tenantPanelCurrent()) return;
        if (tenantPanelContext) replaceHash(tenantHash(tenantPanelId, 'licenses', new URLSearchParams({ periodId: result.id })));
        else replaceHash(licensesHash(state.licenses.tenantId, result.id, state.licenses.search));
        state.licenses.createOpen = false;
        await loadLicenses({ tenantId: state.licenses.tenantId, periodId: result.id });
        state.message = { text: 'Borrador contractual guardado. Confirma la capacidad cuando hayas verificado sus condiciones.', kind: 'success' };
        render();
      } catch (error) { formMessage(form, error.status === 409 ? `${error.message} Revisa si el borrador ya existe antes de reintentar.` : error.message); button.disabled = false; }
    } else if (form.id === 'license-confirm-form' || form.id === 'license-amend-form') {
      const values = Object.fromEntries(new FormData(form));
      const period = state.licenses.periods.find(row => row.id === state.licenses.periodId);
      if (!period) return;
      const effectiveAt = new Date(`${values.effectiveDate}T12:00:00`).getTime();
      const body = { expectedVersion: Number(form.dataset.version), capacity: Number(values.capacity), effectiveAt,
        reason: values.reason.trim(), taxBasis: values.taxBasis, idempotencyKey: idempotencyKey(),
        ...(values.contractTotal !== undefined && values.contractTotal !== '' ? { contractTotal: Number(values.contractTotal) } : {}),
        ...(values.currency?.trim() ? { currency: values.currency.trim().toUpperCase() } : {}) };
      const action = form.id === 'license-confirm-form' ? 'confirm' : 'amendments';
      const button = form.querySelector('[type="submit"]'); button.disabled = true;
      try {
        await call(`/tenants/${encodeURIComponent(period.tenantId)}/license-periods/${encodeURIComponent(period.id)}/${action}`, { method: 'POST', body, retry: false });
        if (!tenantPanelCurrent()) return;
        await loadLicenses({ tenantId: period.tenantId, periodId: period.id });
        state.message = { text: action === 'confirm' ? 'Contrato confirmado y primera revisión guardada.' : 'Enmienda guardada como una nueva revisión auditable.', kind: 'success' };
        render();
      } catch (error) { formMessage(form, error.status === 409 ? `${error.message} Se conservó el formulario; actualiza la revisión antes de reintentar.` : error.message, error.status === 409 ? 'warning' : 'error'); button.disabled = false; }
    } else if (form.id === 'license-transition-form') {
      const values = Object.fromEntries(new FormData(form)), period = state.licenses.periods.find(row => row.id === state.licenses.periodId);
      if (!period) return;
      const action = form.dataset.actionKind;
      const button = form.querySelector('[type="submit"]'); button.disabled = true;
      try {
        await call(`/tenants/${encodeURIComponent(period.tenantId)}/license-periods/${encodeURIComponent(period.id)}/${action}`, { method: 'POST', body: { expectedVersion: Number(form.dataset.version), reason: values.reason.trim(), idempotencyKey: idempotencyKey() }, retry: false });
        if (!tenantPanelCurrent()) return;
        await loadLicenses({ tenantId: period.tenantId, periodId: period.id });
        state.message = { text: action === 'cancel' ? 'Período cancelado. El registro y su auditoría se conservaron.' : 'Período cerrado. Su historia permanece disponible.', kind: 'success' };
        render();
      } catch (error) { formMessage(form, error.status === 409 ? `${error.message} Recarga el período para revisar su versión y uso.` : error.message, error.status === 409 ? 'warning' : 'error'); button.disabled = false; }
    } else if (form.id === 'license-cost-form') {
      const values = Object.fromEntries(new FormData(form)), period = state.licenses.periods.find(row => row.id === state.licenses.periodId);
      if (!period) return;
      const serviceFrom = new Date(`${values.serviceFrom}T00:00:00`).getTime();
      const endDate = new Date(`${values.serviceTo}T00:00:00`); endDate.setDate(endDate.getDate() + 1);
      const body = { idempotencyKey: idempotencyKey(), category: values.category, amount: Number(values.amount), currency: values.currency.trim().toUpperCase(),
        serviceFrom, serviceTo: endDate.getTime(), sourceType: values.sourceType, sourceReference: values.sourceReference.trim(),
        allocationMethod: values.allocationMethod, ...(values.coverageReference.trim() ? { coverageReference: values.coverageReference.trim() } : {}), ...(values.note.trim() ? { note: values.note.trim() } : {}) };
      const button = form.querySelector('[type="submit"]'); button.disabled = true;
      try {
        await call(`/tenants/${encodeURIComponent(period.tenantId)}/license-periods/${encodeURIComponent(period.id)}/cost-entries`, { method: 'POST', body, retry: false });
        if (!tenantPanelCurrent()) return;
        await loadLicenses({ tenantId: period.tenantId, periodId: period.id });
        state.message = { text: 'Costo documentado y vinculado al período. Se conserva en su moneda original.', kind: 'success' };
        render();
      } catch (error) { formMessage(form, error.status === 409 ? `${error.message} Comprueba que la fuente no esté ya registrada.` : error.message); button.disabled = false; }
    } else if (form.matches('.license-reversal-form')) {
      const values = Object.fromEntries(new FormData(form)), period = state.licenses.periods.find(row => row.id === state.licenses.periodId);
      if (!period) return;
      const button = form.querySelector('[type="submit"]'); button.disabled = true;
      try {
        await call(`/tenants/${encodeURIComponent(period.tenantId)}/license-periods/${encodeURIComponent(period.id)}/cost-entries/${encodeURIComponent(form.dataset.costId)}/reversal`, { method: 'POST', body: { idempotencyKey: idempotencyKey(), reason: values.reason.trim() }, retry: false });
        await loadLicenses({ tenantId: period.tenantId, periodId: period.id });
        state.message = { text: 'Reversión registrada. El costo original se conserva para auditoría y deja de sumarse como vigente.', kind: 'success' };
        render();
      } catch (error) { formMessage(form, error.message); button.disabled = false; }
    } else if (form.id === 'analytics-filters') {
      const values = Object.fromEntries(new FormData(form));
      const timezone = values.timezone || 'America/Bogota';
      if (values.fromDate > values.toDate) { state.analytics.formError = 'La fecha inicial debe ser anterior o igual a la fecha final.'; render(); return; }
      const dateSpan = (Date.parse(`${values.toDate}T00:00:00Z`) - Date.parse(`${values.fromDate}T00:00:00Z`)) / ANALYTICS_DAY_MS + 1;
      if (!Number.isFinite(dateSpan) || dateSpan > 366) { state.analytics.formError = 'El rango máximo es de 366 días. Ajusta las fechas y vuelve a consultar.'; render(); return; }
      const endDate = new Date(Date.parse(`${values.toDate}T00:00:00Z`) + ANALYTICS_DAY_MS).toISOString().slice(0,10);
      const from = analyticsDateBoundary(values.fromDate, timezone), to = analyticsDateBoundary(endDate, timezone);
      if (!Number.isFinite(from) || !Number.isFinite(to) || to <= from) { state.analytics.formError = 'No fue posible interpretar las fechas en esa zona horaria.'; render(); return; }
      if (to - from > 366 * ANALYTICS_DAY_MS) { state.analytics.formError = 'El rango de fechas en la zona horaria seleccionada supera el máximo de 366 días.'; render(); return; }
      const filters = { from, to, timezone, tenantId: values.tenantId || '', provider: String(values.provider || '').trim(),
        model: String(values.model || '').trim(), feature: values.feature || '', includeSimulated: values.includeSimulated === 'on',
        groupBy: values.groupBy || 'FEATURE', limit: 100 };
      state.analytics.formError = null;
      if (form.dataset.tenantContextId) navigate(tenantHash(form.dataset.tenantContextId, 'usage', analyticsQuery(filters)));
      else navigate(analyticsHash(form.dataset.view || state.tab, filters));
    } else if (form.id === 'tenant-ai-config') {
      const tenantId = form.dataset.tenantId, contextVersion = Number(form.dataset.contextVersion);
      if (!tenantContextIsCurrent(tenantId, contextVersion)) return;
      const values = Object.fromEntries(new FormData(form));
      const body = { expectedVersion: Number(form.dataset.version), activeProvider: values.activeProvider,
        models: Object.fromEntries(['deepseek','openai','gemini'].map(provider => [provider, values[`model_${provider}`].trim()])),
        temperature: Number(values.temperature), maxOutputTokens: Number(values.maxOutputTokens), forcePromptCache: form.elements.forcePromptCache.checked };
      const credentials = {};
      for (const provider of ['deepseek','openai','gemini']) {
        if (form.elements[`clear_${provider}`].checked) credentials[provider] = { action: 'clear' };
        else if (values[`secret_${provider}`].trim()) credentials[provider] = { action: 'replace', secret: values[`secret_${provider}`].trim() };
      }
      if (Object.keys(credentials).length) body.credentials = credentials;
      try {
        body.quotas = { monthlyTokenLimit: Number(values.quota_monthlyTokenLimit), monthlyBudgetUsd: Number(values.quota_monthlyBudgetUsd),
          dailyTokensPerUser: Number(values.quota_dailyTokensPerUser), tokensPerMinute: Number(values.quota_tokensPerMinute), alertThresholdPct: Number(values.quota_alertThresholdPct),
          purposeQuotaLimits: JSON.parse(values.purposeQuotaLimits) };
      } catch { formMessage(form, 'El JSON de cuotas por finalidad no es válido. Corrígelo y vuelve a guardar.'); return; }
      const button = form.querySelector('[type="submit"]'); button.disabled = true; setBusy(true);
      try {
        await call(`/tenants/${encodeURIComponent(tenantId)}/ai-config`, { method: 'PATCH', body });
        if (!tenantContextIsCurrent(tenantId, contextVersion)) return;
        await loadTenantSettings(tenantId, { panel: 'ai', renderAfter: false, contextVersion });
        if (!tenantContextIsCurrent(tenantId, contextVersion)) return;
        state.message = { text: 'Configuración de IA guardada y leída nuevamente desde el servidor. No se ejecutó ninguna llamada al proveedor.', kind: 'success' };
        render();
      } catch (error) {
        form.querySelectorAll('input[type="password"]').forEach(input => { input.value = ''; });
        if (tenantContextIsCurrent(tenantId, contextVersion)) { formMessage(form, error.status === 409 ? `${error.message} Los campos editables se conservaron; verifica la versión antes de reintentar.` : `${error.message} Los campos editables se conservaron. Vuelve a ingresar las claves si quieres reemplazarlas.`, error.status === 409 ? 'warning' : 'error'); button.disabled = false; }
      } finally { if (tenantContextIsCurrent(tenantId, contextVersion)) setBusy(false); }
    } else if (form.id === 'tenant-auth-provider') {
      const tenantId = form.dataset.tenantId, contextVersion = Number(form.dataset.contextVersion), providerId = form.dataset.id;
      if (!tenantContextIsCurrent(tenantId, contextVersion)) return;
      const values = Object.fromEntries(new FormData(form));
      const secret = String(values.clientSecret || '').trim();
      const clientSecret = values.clearSecret === 'on' ? { action: 'clear' } : secret ? { action: 'replace', secret } : { action: 'preserve' };
      const providerKind = String(values.providerKind || 'GENERIC_OIDC');
      const listValue = (value) => String(value || '').split(/[\r\n,]+/).map(item => item.trim()).filter(Boolean);
      const claimsPolicy = providerKind === 'ENTRA'
        ? { providerKind, allowedDirectoryIds: listValue(values.allowedDirectoryIdsText), jitMode: 'DISABLED' }
        : providerKind === 'GOOGLE_WORKSPACE'
          ? { providerKind, allowedHostedDomains: listValue(values.allowedHostedDomainsText), jitMode: 'DISABLED' }
          : { providerKind: 'GENERIC_OIDC', jitMode: String(values.jitMode || 'VERIFIED_EMAIL') };
      const body = { expectedVersion: Number(form.dataset.version), name: values.name.trim(), clientId: values.clientId.trim(), issuer: values.issuer.trim(),
        domainRestriction: values.domainRestriction.trim(), defaultRole: values.defaultRole, enabled: values.enabled === 'on', clientSecret, providerKind, claimsPolicy };
      const button = form.querySelector('[type="submit"]'); button.disabled = true; setBusy(true);
      try {
        await call(`/tenants/${encodeURIComponent(tenantId)}/auth-providers/${encodeURIComponent(providerId)}`, { method: 'PUT', body });
        if (!tenantContextIsCurrent(tenantId, contextVersion)) return;
        state.authProviderDraft = null;
        await loadTenantSettings(tenantId, { panel: 'auth', renderAfter: false, contextVersion });
        if (!tenantContextIsCurrent(tenantId, contextVersion)) return;
        state.message = { text: 'Proveedor OIDC guardado. La revisión anterior quedó invalidada; valida la metadata antes de incluirlo en la política.', kind: 'success' };
        render();
      } catch (error) {
        const secretInput = form.querySelector('#oidc-client-secret'); if (secretInput) secretInput.value = '';
        if (tenantContextIsCurrent(tenantId, contextVersion)) { formMessage(form, error.status === 409 ? `${error.message} Revisa la revisión del proveedor antes de reintentar.` : `${error.message} Los campos se conservaron; vuelve a ingresar el client secret si deseas reemplazarlo.`, error.status === 409 ? 'warning' : 'error'); button.disabled = false; }
      } finally { if (tenantContextIsCurrent(tenantId, contextVersion)) setBusy(false); }
    } else if (form.id === 'tenant-auth-policy') {
      const tenantId = form.dataset.tenantId, contextVersion = Number(form.dataset.contextVersion);
      if (!tenantContextIsCurrent(tenantId, contextVersion)) return;
      const values = Object.fromEntries(new FormData(form));
      const body = { expectedVersion: Number(form.dataset.version), mode: values.mode, ...(values.mode === 'LOCAL' ? {} : { providerId: values.providerId }) };
      const button = form.querySelector('[type="submit"]'); button.disabled = true; setBusy(true);
      try {
        const result = await call(`/tenants/${encodeURIComponent(tenantId)}/auth-policy`, { method: 'PATCH', body });
        if (!tenantContextIsCurrent(tenantId, contextVersion)) return;
        await loadTenantSettings(tenantId, { panel: 'auth', renderAfter: false, contextVersion });
        if (!tenantContextIsCurrent(tenantId, contextVersion)) return;
        state.message = { text: `Política guardada (${result.policy.mode}). Se revocaron ${result.revokedSessions} sesión(es) incompatibles.`, kind: 'success' };
        render();
      } catch (error) { if (tenantContextIsCurrent(tenantId, contextVersion)) { formMessage(form, error.message, error.status === 409 ? 'warning' : 'error'); button.disabled = false; } }
      finally { if (tenantContextIsCurrent(tenantId, contextVersion)) setBusy(false); }
    } else if (form.id === 'tenant-poc-access') {
      const tenantId = form.dataset.tenantId, contextVersion = Number(form.dataset.contextVersion);
      if (!tenantContextIsCurrent(tenantId, contextVersion)) return;
      const values = Object.fromEntries(new FormData(form));
      const startsAt = values.startsAt ? new Date(values.startsAt) : null;
      const endsAt = values.endsAt ? new Date(values.endsAt) : null;
      const enabled = form.elements.namedItem('enabled')?.checked === true;
      const channels = [...form.querySelectorAll('input[name="channels"]:checked')].map(input => input.value);
      const allowInstitutionalHandoff = form.elements.namedItem('allowInstitutionalHandoff')?.checked === true;
      if ((startsAt && !Number.isFinite(startsAt.getTime())) || (endsAt && !Number.isFinite(endsAt.getTime())) ||
          (Boolean(startsAt) !== Boolean(endsAt)) || (enabled && (!startsAt || !endsAt || endsAt <= startsAt || endsAt - startsAt > 180 * 24 * 60 * 60_000)) ||
          (enabled && !channels.length && !allowInstitutionalHandoff)) {
        formMessage(form, 'Revisa las fechas: ambas deben ser válidas, el fin posterior al inicio y el período no puede superar 180 días. Activa al menos un canal.', 'error');
        return;
      }
      const pocAccess = { enabled, startsAt: startsAt?.toISOString() || null, endsAt: endsAt?.toISOString() || null, channels, allowInstitutionalHandoff };
      const button = form.querySelector('[type="submit"]'); button.disabled = true; setBusy(true);
      try {
        const result = await call(`/tenants/${encodeURIComponent(tenantId)}/auth-policy`, {
          method: 'PATCH', body: { expectedVersion: Number(form.dataset.version), pocAccess }
        });
        if (!tenantContextIsCurrent(tenantId, contextVersion)) return;
        await loadTenantSettings(tenantId, { panel: 'auth', renderAfter: false, contextVersion });
        if (!tenantContextIsCurrent(tenantId, contextVersion)) return;
        state.message = { text: `Acceso temporal guardado y leído nuevamente. Se revocaron ${result.revokedSessions || 0} sesión(es) PoC; las sesiones institucionales continúan.`, kind: 'success' };
        render();
      } catch (error) {
        if (tenantContextIsCurrent(tenantId, contextVersion)) {
          formMessage(form, error.status === 409 ? `${error.message} SSO o el acceso PoC se modificó en otra sesión; actualiza la ficha y revisa el formulario antes de guardar otra vez.` : error.message, error.status === 409 ? 'warning' : 'error');
          button.disabled = false;
        }
      } finally { if (tenantContextIsCurrent(tenantId, contextVersion)) setBusy(false); }
    } else if (form.id === 'tenant-config') {
      const tenantId = form.dataset.id, contextVersion = Number(form.dataset.contextVersion);
      if (!tenantContextIsCurrent(tenantId, contextVersion)) return;
      const values = Object.fromEntries(new FormData(form)); const body = { expectedVersion: Number(values.expectedVersion), name: values.name, domain: values.domain, branding: { color: values.color, tagline: values.tagline }, regional: { locale: values.locale, timezone: values.timezone } };
      state.tenantConfigDrafts[tenantId] = { ...values };
      setBusy(true); message('Guardando la configuración…'); render();
      try {
        const result = await call(`/tenants/${encodeURIComponent(tenantId)}/configuration`, { method: 'PATCH', body });
        if (!tenantContextIsCurrent(tenantId, contextVersion)) return;
        delete state.tenantConfigDrafts[tenantId];
        state.tenants = state.tenants.map(item => item.id === result.tenant.id ? result.tenant : item); state.detail = result.tenant;
        message('Configuración guardada. Se conservó y actualizó la versión de la institución.', 'success');
      } catch (error) {
        if (tenantContextIsCurrent(tenantId, contextVersion)) {
          if (error.status === 409) {
            try {
              const latest = await call(`/tenants/${encodeURIComponent(tenantId)}`);
              if (tenantContextIsCurrent(tenantId, contextVersion) && latest.tenant) {
                state.detail = latest.tenant;
                state.tenants = state.tenants.map(item => item.id === tenantId ? latest.tenant : item);
              }
            } catch { /* Se conserva el borrador local aunque la relectura también falle. */ }
            message('La institución cambió en otra sesión. Se cargó su versión actual y se conservaron tus campos; compáralos antes de volver a guardar.', 'warning');
          } else message(`${error.message} Tus campos se conservaron.`, 'error');
        }
      }
      finally { if (tenantContextIsCurrent(tenantId, contextVersion)) { setBusy(false); render(); } }
    } else if (form.id === 'tenant-status') {
      const tenantId = form.dataset.id, contextVersion = Number(form.dataset.contextVersion);
      if (!tenantContextIsCurrent(tenantId, contextVersion)) return;
      const values = Object.fromEntries(new FormData(form));
      state.pendingStatus = { tenantId, status: values.status, reason: values.reason };
      setBusy(true); message('Guardando el cambio de estado y revocando las sesiones que correspondan…'); render();
      try {
        const result = await call(`/tenants/${encodeURIComponent(tenantId)}/status`, { method: 'PATCH', body: { expectedVersion: Number(values.expectedVersion), status: values.status, reason: values.reason } });
        if (!tenantContextIsCurrent(tenantId, contextVersion)) return;
        state.detail = result.tenant; state.tenants = state.tenants.map(item => item.id === result.tenant.id ? result.tenant : item);
        state.pendingStatus = null;
        message(`Estado actualizado a ${result.tenant.status}. Las sesiones revocadas no se reactivan al restaurar o reanudar.`, 'success');
      } catch (error) { if (tenantContextIsCurrent(tenantId, contextVersion)) message(error.status === 409 ? `${error.message} El detalle y los datos se conservaron.` : error.message, error.status === 409 ? 'warning' : 'error'); }
      finally { if (tenantContextIsCurrent(tenantId, contextVersion)) { setBusy(false); render(); } }
    } else if (form.id === 'issue-link') {
      const tenantId = form.dataset.tenantId, contextVersion = Number(form.dataset.contextVersion);
      if (!tenantContextIsCurrent(tenantId, contextVersion)) return;
      const password = new FormData(form).get('password'); setBusy(true); message('Verificando la contraseña global y emitiendo un enlace de un solo uso…'); render();
      try { const result = await call(`/tenants/${encodeURIComponent(tenantId)}/initial-admin-link`, { method: 'POST', body: { password } }); if (!tenantContextIsCurrent(tenantId, contextVersion)) return; state.activationUrl = result.activationUrl; state.issueOpen = false; message('Enlace emitido. El enlace anterior fue revocado y este se muestra una sola vez.', 'success'); }
      catch (error) { if (tenantContextIsCurrent(tenantId, contextVersion)) message(error.message, 'error'); }
      finally { if (tenantContextIsCurrent(tenantId, contextVersion)) { setBusy(false); render(); } }
    } else if (form.id === 'activate-admin') {
      const values = Object.fromEntries(new FormData(form)); if (values.password !== values.confirmPassword) { message('Las contraseñas no coinciden.', 'error'); render(); return; }
      setBusy(true); message('Activando el acceso institucional…'); render();
      try { const result = await call('/activation/initial-admin', { method: 'POST', body: { token: routeActivation(), password: values.password }, retry: false }); state.activation = result; state.message = null; history.replaceState(null, '', `${location.pathname}${location.search}#/platform/activated`); }
      catch (error) { message(error.message, 'error'); }
      finally { setBusy(false); render(); }
    }
  });
  root.addEventListener('click', async event => {
    const button = event.target.closest('[data-action]'); if (!button) return;
    const action = button.dataset.action;
    if (action === 'navigate-comparison-return') { event.preventDefault(); const target = safeComparisonReturnTo(button.getAttribute('href')); if (target) navigate(target); return; }
    if (action === 'reload-licenses' || action === 'reload-license-usage') { await loadLicenses({ tenantId: state.licenses.tenantId, periodId: state.licenses.periodId, search: state.licenses.search, returnTo: state.licenses.returnTo, force: true }); }
    if (action === 'add-comparison-pair' && state.comparison.pairs.length<10) { state.comparison.pairs.push({tenantId:'',periodId:''});state.comparison.result=null;state.comparison.status='empty';replaceHash(comparisonHash());render(); }
    if (action === 'remove-comparison-pair') { const index=Number(button.dataset.index);if(state.comparison.pairs.length>2&&Number.isInteger(index)){state.comparison.pairs.splice(index,1);state.comparison.result=null;state.comparison.status='success';replaceHash(comparisonHash());render();} }
    if (action === 'load-more-comparison-tenants') { await loadComparisonTenantPage({ search: state.comparison.tenantSearch, offset: state.comparison.tenantOffset, append: true }); }
    if (action === 'retry-comparison-tenants') { await loadComparisonTenantPage({ search: state.comparison.tenantSearch, offset: state.comparison.tenantOffset, append: state.comparison.tenantOffset > 0 }); }
    if (action === 'retry-comparison') { const route=currentRoute();if(route.view==='comparison')await syncComparisonRoute({...route,run:true},{force:true}); }
    if (action === 'select-license-period') {
      const route = currentRoute();
      if (route.view === 'tenant' && route.panel === 'licenses') navigate(tenantHash(route.tenantId, 'licenses', new URLSearchParams({ periodId: button.dataset.id })));
      else navigate(licensesHash(state.licenses.tenantId, button.dataset.id, state.licenses.search, state.licenses.returnTo));
    }
    if (action === 'new-license-period') { state.licenses.createOpen = true; render(); root.querySelector('#license-create-period input[name="name"]')?.focus(); }
    if (action === 'retry-analytics') { const route = currentRoute(); if (route.view === 'overview' || route.view === 'usage') await loadAnalytics(route.view, route.filters, { force: true }); else if (route.view === 'tenant' && route.panel === 'usage') await loadAnalytics('usage', route.filters, { force: true }); }
    if (action === 'export-analytics') await exportAnalyticsUsage();
    if (action === 'cancel-analytics-export') state.analytics.exportController?.abort();
    if (action === 'new-tenant') { state.createOpen = true; changeTenantContext(null); state.detail = null; state.tenantSettings = null; state.message = null; render(); document.querySelector('#create-tenant input[name="name"]')?.focus(); }
    if (action === 'close-create') { state.createOpen = false; state.message = null; render(); }
    if (action === 'open-tenant') navigate(tenantHash(button.dataset.id));
    if (action === 'retry-route') { const route = currentRoute(); if (route.view === 'tenant') await openTenant(route.tenantId, route.panel, { force: true }); }
    if (action === 'back-list') navigate(catalogHash());
    if(action==='test-tenant-ai'){
      const tenantId=state.selected, version=Number(state.tenantSettings?.ai?.version||0);
      if(!tenantId||!version||!state.tenantSettings?.ai?.configured)return;
      if(!state.aiProbe||state.aiProbe.tenantId!==tenantId||state.aiProbe.configVersion!==version||state.aiProbe.receipt){
        state.aiProbe={tenantId,configVersion:version,idempotencyKey:idempotencyKey(),receipt:null,busy:false};
      }
      const probe=state.aiProbe;probe.busy=true;render();
      try{
        if(!probe.receipt){
          probe.receipt=await call(`/tenants/${encodeURIComponent(tenantId)}/ai-config/test`,{method:'POST',body:{expectedVersion:version,idempotencyKey:probe.idempotencyKey},retry:false});
        }else if(probe.receipt.status==='PENDING'){
          probe.receipt=await call(`/tenants/${encodeURIComponent(tenantId)}/ai-config/tests/${encodeURIComponent(probe.receipt.operationId)}`,{retry:false});
        }
        for(let attempt=0;attempt<3&&probe.receipt.status==='PENDING';attempt++){
          await new Promise(resolve=>setTimeout(resolve,1000));
          probe.receipt=await call(`/tenants/${encodeURIComponent(tenantId)}/ai-config/tests/${encodeURIComponent(probe.receipt.operationId)}`,{retry:false});
        }
      }catch(error){probe.error=error.message;}
      finally{probe.busy=false;render();}
    }
    if(action==='refresh-ai-probe'){
      const probe=state.aiProbe;if(!probe||probe.tenantId!==state.selected)return;
      probe.busy=true;render();
      try{
        if(probe.receipt?.operationId){probe.receipt=await call(`/tenants/${encodeURIComponent(probe.tenantId)}/ai-config/tests/${encodeURIComponent(probe.receipt.operationId)}`,{retry:false});probe.error=null;}
        else {probe.receipt=await call(`/tenants/${encodeURIComponent(probe.tenantId)}/ai-config/test`,{method:'POST',body:{expectedVersion:probe.configVersion,idempotencyKey:probe.idempotencyKey},retry:false});probe.error=null;}
      }catch(error){probe.error=error.message;}
      finally{probe.busy=false;render();}
    }
    if (action === 'tenant-settings-tab') navigate(tenantHash(state.selected, button.dataset.tab));
    if (action === 'reload-tenant-settings') { const tenantId = state.selected, contextVersion = state.tenantContextVersion, panel = state.tenantSettingsTab; state.authProviderDraft = null; await loadTenantSettings(tenantId, { panel, contextVersion }); }
    if (action === 'new-auth-provider') { state.authProviderDraft = { tenantId: state.selected, id: `oidc_${idempotencyKey().replace(/[^A-Za-z0-9_-]/g,'').slice(-30)}`, version: 0, name: '', clientId: '', issuer: '', domainRestriction: '', defaultRole: 'estudiante', enabled: false, credentialConfigured: false, providerKind: 'GENERIC_OIDC', claimsPolicy: { providerKind: 'GENERIC_OIDC', jitMode: 'VERIFIED_EMAIL' } }; render(); document.querySelector('#oidc-name')?.focus(); }
    if (action === 'edit-auth-provider') { const provider = state.tenantSettings?.auth?.providers?.find(item => item.id === button.dataset.id); if (provider) { const providerKind=provider.providerKind||provider.claimsPolicy?.providerKind||'GENERIC_OIDC'; state.authProviderDraft = { tenantId: state.selected, id: provider.id, version: provider.version, name: provider.name, clientId: provider.clientId, issuer: provider.issuer, domainRestriction: provider.domainRestriction, defaultRole: provider.defaultRole, enabled: provider.enabled, credentialConfigured: provider.credentialConfigured, providerKind, claimsPolicy: provider.claimsPolicy||{providerKind:'GENERIC_OIDC',jitMode:'VERIFIED_EMAIL'} }; render(); document.querySelector('#oidc-name')?.focus(); } }
    if (action === 'cancel-auth-provider-edit') { state.authProviderDraft = null; render(); }
    if (action === 'validate-auth-provider') {
      const tenantId = state.selected, contextVersion = state.tenantContextVersion;
      const provider = state.tenantSettings?.tenantId === tenantId ? state.tenantSettings?.auth?.providers?.find(item => item.id === button.dataset.id) : null;
      if (provider) { button.disabled = true; setBusy(true); try {
        const result = await call(`/tenants/${encodeURIComponent(tenantId)}/auth-providers/${encodeURIComponent(provider.id)}/validate`, { method: 'POST', body: { expectedVersion: provider.version, idempotencyKey: idempotencyKey() } });
        if (!tenantContextIsCurrent(tenantId, contextVersion)) return;
        await loadTenantSettings(tenantId, { panel: 'auth', renderAfter: false, contextVersion });
        if (!tenantContextIsCurrent(tenantId, contextVersion)) return;
        state.message = { text: result.status === 'VALID' ? 'Metadata OIDC verificada. Esto no confirma un inicio de sesión real.' : result.status === 'UNKNOWN' ? 'No se pudo confirmar la metadata por conectividad; el acceso actual se conserva.' : 'La validación detectó datos inválidos o incompletos. Revisa los detalles y corrige el proveedor.', kind: result.status === 'VALID' ? 'success' : 'warning' };
        render();
      } catch (error) { if (tenantContextIsCurrent(tenantId, contextVersion)) formMessage(button.closest('section'), error.message, error.status === 409 ? 'warning' : 'error'); } finally { if (tenantContextIsCurrent(tenantId, contextVersion)) { setBusy(false); button.disabled = false; } } }
    }
    if (action === 'reload-tenants') { state.catalog.loaded = false; await loadTenants(catalogParams()); }
    if (action === 'retry-catalog-analytics') { await loadCatalogUsage(state.tenantContextVersion, state.catalog.queryKey); }
    if (action === 'clear-catalog-filters') { state.catalog.search = ''; state.catalog.status = ''; state.catalogDraft = { search: '', status: '' }; state.catalog.offset = 0; navigate(catalogHash()); }
    if (action === 'catalog-previous') { state.catalog.offset = Math.max(0, state.catalog.offset - state.catalog.limit); navigate(catalogHash()); }
    if (action === 'catalog-next' && state.catalog.hasNext) { state.catalog.offset += state.catalog.limit; navigate(catalogHash()); }
    if (action === 'tab-tenants') navigate(catalogHash());
    if (action === 'tab-audit') navigate('#/activity');
    if (action === 'reload-audit') { state.auditLoaded = false; await loadAudit(state.auditFilters || auditFiltersFromParams(new URLSearchParams(),state.auditTenantId)); }
    if (action === 'export-audit') downloadAuditCsv();
    if (action === 'retry-operations') { await loadOperations(state.operations.filters || operationsFiltersFromParams(new URLSearchParams()), { force: true }); }
    if (action === 'open-issue') { state.issueOpen = true; render(); document.querySelector('#issue-link input')?.focus(); }
    if (action === 'copy-link') { try { await navigator.clipboard.writeText(state.activationUrl); message('Enlace copiado al portapapeles. Entrégalo por un canal seguro; no lo vuelvas a publicar.','success'); } catch { message('El navegador no permitió copiarlo. Selecciona y copia el enlace mostrado.','warning'); } render(); }
    if (action === 'logout') { resetAnalyticsExport(); setBusy(true); try { await call('/auth/logout', { method: 'POST', body: {} }); } catch {} changeTenantContext(null); state.principal = null; state.tenants = []; state.events = []; state.selected = null; state.tenantSettings = null; state.authProviderDraft = null; state.activationUrl = null; state.auditLoaded = false; state.auditTenantId = ''; state.auditFilters = null; state.auditQueryKey = ''; state.analyticsCharts = {series:'tokens',breakdown:'tokens'}; state.operations = { filters: null, tenantOptions: [], tenantOptionsLoaded: false, status: 'idle', error: null, requestId: state.operations.requestId + 1, queryKey: '', result: null }; state.catalog.loaded = false; state.catalogUsage = { status: 'idle', requestId: state.catalogUsage.requestId + 1, byTenant: {}, error: null, forbidden: false, asOf: null, from: null, to: null, truncated: false }; state.analytics = { filters: null, tenantOptions: [], tenantOptionsLoaded: false, status: 'idle', error: null, formError: null, requestId: state.analytics.requestId + 1, queryKey: '', overview: null, usage: null, exportStatus: 'idle', exportError: null, exportRows: null, exportRequestId: state.analytics.exportRequestId + 1, exportController: null }; state.licenses = { tenants: [], tenantsLoaded: false, tenantId: '', periodId: '', search: '', periods: [], history: null, usage: null, status: 'idle', error: null, requestId: state.licenses.requestId + 1 }; state.comparison = { tenants: [], tenantsLoaded: false, periodsByTenant: {}, pairs: [], mode: 'FULL_PERIOD', from: '', to: '', firstDays: 30, provider: '', model: '', feature: '', includeSimulated: false, status: 'idle', error: null, result: null, requestId: state.comparison.requestId + 1, routeKey: '' }; state.message = { text: 'Sesión global cerrada.', kind: 'success' }; setBusy(false); navigate('#/login'); render(); }
  });
  async function loadAudit(filters = auditFiltersFromParams(new URLSearchParams())) {
    const normalized={...filters,tenantId:filters.tenantId||'',action:filters.action||''},key=auditFilterKey(normalized);
    const requestId = ++state.auditRequestId;
    if (state.auditQueryKey !== key) { state.events = []; state.auditLoaded = false; }
    state.auditTenantId = normalized.tenantId;state.auditFilters=normalized;state.auditQueryKey=key;
    setBusy(true); render();
    const params=new URLSearchParams({from:String(normalized.from),to:String(normalized.to),limit:'100'});if(normalized.tenantId)params.set('tenantId',normalized.tenantId);if(normalized.action)params.set('action',normalized.action);
    try { const result = await call(`/audit?${params.toString()}`); if (requestId !== state.auditRequestId || state.auditQueryKey!==key) return; state.events = result.events || []; state.auditLoaded = true; state.message = null; }
    catch (error) { if (requestId === state.auditRequestId && state.auditQueryKey===key) message(error.message, 'error'); }
    finally { if (requestId === state.auditRequestId && state.auditQueryKey===key) { setBusy(false); render(); } }
  }
  window.addEventListener('hashchange', () => { state.activation = null; state.message = null; void syncRoute(); });
  window.addEventListener('resize', keepActiveNavigationVisible);
  render(); bootstrap();
})();
