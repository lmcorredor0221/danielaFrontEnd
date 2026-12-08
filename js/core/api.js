/* Cliente HTTP centralizado App.api conforme a T070.
   Soporta credentials:'include', cabecera anti-CSRF x-requested-with, timeouts,
   normalización de problem+json (App.api.ErrorInfo), 401 con refresh automático y reintento en GET. */
(()=>{
if(!window.App) window.App = {};

class ErrorInfo extends Error {
  constructor(status, code, detail, errors, raw) {
    const msg = detail || code || (status ? `Error HTTP ${status}` : 'Error de conexión');
    super(msg);
    this.name = 'ErrorInfo';
    this.status = status || 0;
    this.code = code || (status ? `HTTP_${status}` : 'NETWORK_ERROR');
    this.detail = detail || msg;
    this.errors = errors || null;
    this.raw = raw || null;
  }
}

const config = {
  authMode: 'oidc_cookie',
  tenantId: '',
  apiBase: '',
  timeoutMs: 15000,
  timeoutProfiles: { aiInteractiveMs: 120000, aiMinimumMs: 45000 },
  version: '1.0.0'
};

App.config = config;

let isRefreshing = false;
let refreshPromise = null;
let sessionEpoch = 0;
let authTransitionQueue = Promise.resolve();
const identityRequests = new Set();
const tabId = generateRequestId();
const remoteAuthTransitions = new Map();
const AUTH_CHANNEL = 'daniela-auth-session-v1';
const authChannel = typeof BroadcastChannel === 'function' ? new BroadcastChannel(AUTH_CHANNEL) : null;

function normalizeUrl(path) {
  if (/^https?:\/\//i.test(path)) return path;
  const base = (App.config && App.config.apiBase != null) ? App.config.apiBase : '';
  const cleanBase = base.replace(/\/+$/, '');
  const cleanPath = path.startsWith('/') ? path : '/' + path;
  return cleanBase + cleanPath;
}

function generateRequestId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'req_' + Date.now() + '_' + Math.random().toString(36).slice(2, 9);
}

function normalizeError(status, data, rawText) {
  if (data && typeof data === 'object') {
    const code = data.code || (status ? `HTTP_${status}` : 'ERROR');
    const detail = data.detail || data.message || data.error || data.title || '';
    const errors = data.errors || null;
    return new ErrorInfo(status, code, detail, errors, data);
  }
  return new ErrorInfo(status, `HTTP_${status}`, rawText || '', null, rawText);
}

function clearSessionAndGoLogin() {
  const landing = App.ui?.authLanding;
  const invitationLanding = landing?.invitationId ? landing : null;
  const emailLinkLanding = /^[A-Za-z0-9_-]{8,128}$/.test(String(landing?.emailLinkFlowId || '')) &&
    /^[A-Za-z0-9_-]{43}$/.test(String(landing?.emailLinkToken || '')) ? landing : null;
  const preservedLanding = invitationLanding || emailLinkLanding;
  if (App.store && typeof App.store.resetDomain === 'function') {
    App.store.resetDomain({ navigate: false, keepAuthLanding: Boolean(preservedLanding) });
  }
  else if (typeof App.mutate === 'function') App.mutate(s => { s.session = { auth: false, role: 'docente' }; });
  else if (typeof App.S === 'function' && App.S()) App.S().session = { auth: false, role: 'docente' };
  if (preservedLanding) {
    if (typeof App.refresh === 'function') App.refresh();
    return;
  }
  if (typeof App.go === 'function') {
    App.go('login');
  } else if (typeof App.refresh === 'function') {
    App.refresh();
  }
}

function broadcastAuth(message) {
  try { authChannel?.postMessage({ ...message, source: tabId, sentAt: Date.now() }); } catch {}
}

function invalidateIdentityContext({ broadcast = true } = {}) {
  sessionEpoch += 1;
  for (const controller of [...identityRequests]) {
    try { controller.abort(); } catch {}
  }
  identityRequests.clear();
  if (broadcast) broadcastAuth({ type: 'identity-invalidated' });
  return sessionEpoch;
}

function notifyIdentityChanged() {
  broadcastAuth({ type: 'identity-changed' });
}

function runAuthTransition(operation, callback) {
  const run = async () => {
    for (const [id, startedAt] of remoteAuthTransitions) {
      if (Date.now() - startedAt < 30_000) {
        throw new ErrorInfo(409, 'AUTH_TRANSITION_IN_PROGRESS',
          'Otra pestaña está cambiando la sesión. Espera a que termine y vuelve a intentarlo.');
      }
      remoteAuthTransitions.delete(id);
    }
    const execute = async () => {
      const transitionId = generateRequestId();
      broadcastAuth({ type: 'transition-start', transitionId, operation });
      try { return await callback(); }
      finally { broadcastAuth({ type: 'transition-end', transitionId, operation }); }
    };
    if (typeof navigator !== 'undefined' && navigator.locks?.request) {
      return navigator.locks.request('daniela-auth-session-v1', { mode: 'exclusive' }, execute);
    }
    return execute();
  };
  const pending = authTransitionQueue.then(run, run);
  authTransitionQueue = pending.catch(() => {});
  return pending;
}

if (authChannel) {
  authChannel.addEventListener('message', event => {
    const message = event.data;
    if (!message || message.source === tabId || typeof message.type !== 'string') return;
    if (message.type === 'transition-start' && typeof message.transitionId === 'string') {
      remoteAuthTransitions.set(message.transitionId, Date.now());
    } else if (message.type === 'transition-end' && typeof message.transitionId === 'string') {
      remoteAuthTransitions.delete(message.transitionId);
    } else if (message.type === 'identity-invalidated' || message.type === 'identity-changed') {
      if (App.store && typeof App.store.resetDomain === 'function') {
        App.store.resetDomain({ navigate: false, broadcast: false });
      }
      if (message.type === 'identity-changed' && typeof App.initSession === 'function') {
        App.initSession().catch(() => {});
      } else if (typeof App.refresh === 'function') {
        App.refresh();
      }
    }
  });
}

async function request(method, path, body, options = {}) {
  const url = normalizeUrl(path);
  const requestEpoch = sessionEpoch;
  const timeoutProfile = options.timeoutProfile;
  const configuredInteractive = Number(App.config?.timeoutProfiles?.aiInteractiveMs);
  const configuredMinimum = Math.max(45000, Number(App.config?.timeoutProfiles?.aiMinimumMs) || 45000);
  const profileTimeout = timeoutProfile === 'aiInteractive'
    ? Math.max(configuredMinimum, Number.isFinite(configuredInteractive) && configuredInteractive > 0 ? configuredInteractive : 120000)
    : null;
  const requestedTimeout = Number(options.timeout);
  const timeoutMs = Number.isFinite(requestedTimeout) && requestedTimeout > 0
    ? requestedTimeout
    : profileTimeout || (App.config && App.config.timeoutMs) || 15000;

  const headers = {
    'x-requested-with': 'XMLHttpRequest',
    'x-request-id': generateRequestId(),
    'Accept': 'application/json, application/problem+json;q=0.9, text/plain;q=0.5, */*;q=0.1',
    ...(options.headers || {})
  };

  let payload = body;
  if (body != null && !(typeof FormData !== 'undefined' && body instanceof FormData)) {
    if (!headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }
    if (typeof body === 'object') {
      payload = JSON.stringify(body);
    }
  }

  let controller = null;
  let timer = null;
  const identityBound = options.identityBound !== false && !options.identityTransition;
  if (typeof AbortController !== 'undefined') {
    controller = new AbortController();
    if (identityBound) identityRequests.add(controller);
    timer = setTimeout(() => {
      controller.abort();
    }, timeoutMs);
  }

  let res;
  let rawText;
  try {
    const fetchFn = (typeof window !== 'undefined' && window.fetch) || (typeof fetch !== 'undefined' ? fetch : null);
    if (!fetchFn) {
      throw new ErrorInfo(0, 'NO_FETCH', 'Entorno sin soporte de fetch HTTP.');
    }

    res = await fetchFn(url, {
      method: method.toUpperCase(),
      headers,
      body: payload,
      credentials: 'include',
      signal: controller ? controller.signal : undefined
    });
    // The operation deadline covers the full response, including a delayed body.
    rawText = await res.text();
  } catch (err) {
    if (timer) clearTimeout(timer);
    if (controller) identityRequests.delete(controller);
    if (requestEpoch !== sessionEpoch && identityBound) {
      throw new ErrorInfo(409, 'SESSION_CONTEXT_CHANGED', 'La institución o la sesión cambió; se descartó esta respuesta.');
    }
    if (err && err.name === 'AbortError') {
      throw new ErrorInfo(408, 'TIMEOUT', `La solicitud a ${url} excedió el tiempo límite (${timeoutMs}ms).`);
    }

    // Reintento automático solo para métodos GET en fallo de red
    if (method.toUpperCase() === 'GET' && !options.noRetry && !options._retried) {
      await new Promise(r => setTimeout(r, 300));
      return request(method, path, body, { ...options, _retried: true });
    }

    throw new ErrorInfo(0, 'NETWORK_ERROR', err && err.message ? err.message : 'Error de conexión de red.');
  } finally {
    if (timer) clearTimeout(timer);
    if (controller) identityRequests.delete(controller);
  }
  if (requestEpoch !== sessionEpoch && identityBound) {
    throw new ErrorInfo(409, 'SESSION_CONTEXT_CHANGED', 'La institución o la sesión cambió; se descartó esta respuesta.');
  }
  let parsed = null;
  if (rawText) {
    try {
      parsed = JSON.parse(rawText);
    } catch {
      parsed = rawText;
    }
  }

  if (!res.ok) {
    // El refresh se declara por contrato. Las mutaciones nunca se reproducen automáticamente.
    if (res.status === 401 && !options.noRefresh && !options.authPublic && !options._isRetry && !options.identityTransition) {
      try {
        if (!isRefreshing) {
          isRefreshing = true;
          refreshPromise = runAuthTransition('refresh', () => request('POST', '/api/v1/auth/refresh', {}, {
            _isRetry: true, noRefresh: true, noRetry: true, authPublic: true, identityTransition: true, timeout: 8000
          }))
            .finally(() => {
              isRefreshing = false;
              refreshPromise = null;
            });
        }
        await refreshPromise;
      } catch (refreshErr) {
        clearSessionAndGoLogin();
        throw normalizeError(res.status, parsed, rawText);
      }
      if (method.toUpperCase() === 'GET' && !options.noRetry) {
        return request(method, path, body, { ...options, _isRetry: true, noRefresh: true });
      }
      throw normalizeError(res.status, parsed, rawText);
    }
    if (res.status === 401 && options._isRetry && !options.authPublic) clearSessionAndGoLogin();

    // Reintento en GET si el servidor responde con 503 Service Unavailable
    if (res.status === 503 && method.toUpperCase() === 'GET' && !options.noRetry && !options._retried) {
      await new Promise(r => setTimeout(r, 400));
      return request(method, path, body, { ...options, _retried: true });
    }

    throw normalizeError(res.status, parsed, rawText);
  }

  return parsed;
}

App.api = {
  ErrorInfo,
  request,
  get: (path, options) => request('GET', path, null, options),
  post: (path, body, options) => request('POST', path, body, options),
  put: (path, body, options) => request('PUT', path, body, options),
  patch: (path, body, options) => request('PATCH', path, body, options),
  del: (path, options) => request('DELETE', path, null, options),
  delete: (path, options) => request('DELETE', path, null, options),
  timeoutFor: (profile) => requestTimeoutFor(profile),
  normalizeError,
  clearSessionAndGoLogin,
  runAuthTransition,
  invalidateIdentityContext,
  notifyIdentityChanged,
  get sessionEpoch() { return sessionEpoch; },
  async loadConfig() {
    try {
      const cfg = await request('GET', '/config.json', null, { _retried: true, authPublic: true, noRefresh: true, timeout: 4000 });
      if (cfg && typeof cfg === 'object') {
        Object.assign(App.config, cfg);
      }
    } catch {}
    return App.config;
  }
};

// API de importación académica durable: mantiene los recibos en servidor y
// hereda la protección de identidad/epoch de request() para cada operación.
App.api.rosterImports = {
  capabilities: () => request('GET', '/api/v1/academic/offering-capabilities'),
  offerings: () => request('GET', '/api/v1/academic/subject-offerings'),
  preview: body => request('POST', '/api/v1/academic/roster/imports/preview', body),
  list: (limit = 10) => request('GET', `/api/v1/academic/roster/imports?limit=${encodeURIComponent(limit)}`),
  get: id => request('GET', `/api/v1/academic/roster/imports/${encodeURIComponent(id)}`),
  rows: (id, cursor, limit = 50) => {
    const query = new URLSearchParams({ limit: String(limit) });
    if (cursor != null) query.set('cursor', String(cursor));
    return request('GET', `/api/v1/academic/roster/imports/${encodeURIComponent(id)}/rows?${query}`);
  },
  errors: id => request('GET', `/api/v1/academic/roster/imports/${encodeURIComponent(id)}/errors`),
  apply: (id, body) => request('POST', `/api/v1/academic/roster/imports/${encodeURIComponent(id)}/apply`, body),
  cancel: (id, body) => request('POST', `/api/v1/academic/roster/imports/${encodeURIComponent(id)}/cancel`, body),
  retry: (id, body) => request('POST', `/api/v1/academic/roster/imports/${encodeURIComponent(id)}/retry`, body)
};

// Herencia académica durable. El servidor conserva la operación y el recibo;
// la interfaz sólo guarda el identificador no secreto para poder recuperarlo.
App.api.academicRollovers = {
  offerings: filters => {
    const query=new URLSearchParams();
    if(filters?.subjectId)query.set('subjectId',filters.subjectId);
    if(filters?.periodId)query.set('periodId',filters.periodId);
    const suffix=query.size?`?${query}`:'';
    return request('GET',`/api/v1/academic/subject-offerings${suffix}`);
  },
  preview: body => request('POST','/api/v1/academic/rollovers/preview',body),
  get: id => request('GET',`/api/v1/academic/rollovers/${encodeURIComponent(id)}`),
  execute: (id,body) => request('POST',`/api/v1/academic/rollovers/${encodeURIComponent(id)}/execute`,body),
  retry: (id,body) => request('POST',`/api/v1/academic/rollovers/${encodeURIComponent(id)}/retry`,body),
  cancel: (id,body) => request('POST',`/api/v1/academic/rollovers/${encodeURIComponent(id)}/cancel`,body)
};

function requestTimeoutFor(profile) {
  if (profile === 'aiInteractive') {
    const minimum = Math.max(45000, Number(App.config?.timeoutProfiles?.aiMinimumMs) || 45000);
    const configured = Number(App.config?.timeoutProfiles?.aiInteractiveMs);
    return Math.max(minimum, Number.isFinite(configured) && configured > 0 ? configured : 120000);
  }
  return Number(App.config?.timeoutMs) || 15000;
}
})();
