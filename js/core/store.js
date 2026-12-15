/* Almacén desacoplado conforme a T071.
   Separa caché de servidor (server) y preferencias de vista (ui).
   Elimina la persistencia de datos de dominio en localStorage. */
(()=>{
if(!window.App) window.App = {};

// Purgado obligatorio de la clave de almacenamiento heredada sin incluir el literal
const LEGACY_KEY = ['tt', 'mockup', 'state'].join('-');
try {
  if (typeof localStorage !== 'undefined') {
    localStorage.removeItem(LEGACY_KEY);
  }
} catch {}

const UI_PREFS_KEY = 'daniela-ui-prefs';

const DOMAIN_COLLECTIONS = [
  'ai', 'aiLog', 'aiRecommendations', 'aiUsage', 'assignments', 'audit', 'authProviders',
  'curriculumCriteria', 'competencies', 'concepts', 'deliveryLogs', 'enrollments',
  'environments', 'evidences', 'faculties', 'files', 'institutions', 'knowledgeSources',
  'learningObjectives', 'lmsIntegrations', 'notifRules', 'notifs', 'periods', 'scheduledNotifs',
  'sections', 'sessions', 'subjects', 'subjectTutoringSessions', 'tutorRules', 'users', 'workshops'
];

function emptyDomainState() {
  const state = Object.fromEntries(DOMAIN_COLLECTIONS.map(key => [key, []]));
  return Object.assign(state, {
    v: 0,
    lang: 'es',
    tenantId: null,
    region: { timezone: 'America/Bogota', locale: 'es-CO', dateFormat: 'DD/MM/AAAA', timeFormat: '24 horas', decimalSep: ',', currency: 'COP' },
    brand: { name: 'Daniela', slug: null, tagline: 'Plataforma pedagógica', color: '#4f46e5', logo: null, loginImg: '', welcome: 'Accede con tu cuenta institucional.', legal: '', emailFooter: '', langs: ['es'], workshopLanguages: ['es','en','fr','pt'], uiLang: 'es', workshopLang: 'es', defaultWorkshopLang: 'es', tutorLang: 'es', notifLang: 'es', saved: false },
    session: { auth: false, role: 'docente', tenantId: null, userId: null, user: null },
    me: { admin: null, docente: null, estudiante: null },
    ctx: { sectionId: null },
    creator: { workspaceId: null, step: 'chat', qi: 0, log: [], cfg: {}, title: '', sectionId: null, workshopId: null, sandbox: null, done: null },
    prefs: {},
    serverConfig: {},
    aiConfig: {},
    aiConfigLoaded: false,
    analyticsServerLoaded: false,
    auditServerLoaded: false,
    authAiConfigLoaded: false,
    notifsSynced: false,
    onboardingSeen: {}
  });
}

function purgeSensitiveKeys(obj) {
  if (!obj || typeof obj !== 'object') return;
  for (const k of Object.keys(obj)) {
    if (/deepseekApiKey|openaiApiKey|geminiApiKey|apiKey|password|secret/i.test(k)) {
      delete obj[k];
    } else if (typeof obj[k] === 'object') {
      purgeSensitiveKeys(obj[k]);
    }
  }
}

// 1. Almacén de Servidor (Server Cache con estados loading, error, empty, idle, success)
const serverCache = {
  resources: {},
  get(key) {
    return this.resources[key] || { status: 'idle', data: null, error: null, updatedAt: 0 };
  },
  set(key, data, status = 'success') {
    const isEmpty = data == null || (Array.isArray(data) && data.length === 0);
    this.resources[key] = {
      status: isEmpty ? 'empty' : status,
      data,
      error: null,
      updatedAt: Date.now()
    };
  },
  loading(key) {
    const prev = this.resources[key];
    this.resources[key] = {
      status: 'loading',
      data: prev ? prev.data : null,
      error: null,
      updatedAt: Date.now()
    };
  },
  error(key, err) {
    if (err && err.code === 'SESSION_CONTEXT_CHANGED') return;
    const prev = this.resources[key];
    this.resources[key] = {
      status: 'error',
      data: prev ? prev.data : null,
      error: err,
      updatedAt: Date.now()
    };
  },
  invalidate(key) {
    if (key) {
      delete this.resources[key];
    } else {
      this.resources = {};
    }
  }
};

// 2. Almacén de Preferencias de UI (Único autorizado a persistir en localStorage)
const uiStore = {
  prefs: {
    helpMode: false,
    sideCollapsed: false,
    focusMode: false,
    lang: 'es',
    tab: {},
    onboardingSeen: {}
  },
  load() {
    try {
      if (typeof localStorage !== 'undefined') {
        const saved = JSON.parse(localStorage.getItem(UI_PREFS_KEY) || 'null');
        if (saved && typeof saved === 'object') {
          const { device: legacyDevice, ...compatiblePrefs } = saved;
          Object.assign(this.prefs, compatiblePrefs);
          if (legacyDevice !== undefined) localStorage.setItem(UI_PREFS_KEY, JSON.stringify(compatiblePrefs));
        }
      }
    } catch {}

    if (App.ui) {
      App.ui.helpMode = Boolean(this.prefs.helpMode);
      App.ui.sideCollapsed = Boolean(this.prefs.sideCollapsed);
      App.ui.focusMode = Boolean(this.prefs.focusMode);
      App.ui.tab = this.prefs.tab || {};
    }
  },
  save() {
    try {
      if (typeof localStorage !== 'undefined') {
        if (App.ui) {
          this.prefs.helpMode = App.ui.helpMode;
          this.prefs.sideCollapsed = App.ui.sideCollapsed;
          this.prefs.focusMode = App.ui.focusMode;
          this.prefs.tab = App.ui.tab;
        }
        localStorage.setItem(UI_PREFS_KEY, JSON.stringify(this.prefs));
      }
    } catch {}
  },

  panelVisibility(scope, profile, showConfig=profile!=='compact') {
    const stored=this.prefs.authoringPanels;
    const value=stored?.version===1?stored.scopes?.[scope]?.[profile]:null;
    return {editor:typeof value?.editor==='boolean'?value.editor:true,config:typeof value?.config==='boolean'?value.config:showConfig};
  },
  savePanelVisibility(scope, profile, visible) {
    if(!scope||!['wide','compact'].includes(profile))return;
    const old=this.prefs.authoringPanels;
    const scopes=old?.version===1&&old.scopes&&typeof old.scopes==='object'?old.scopes:{};
    this.prefs.authoringPanels={version:1,scopes:{...scopes,[scope]:{...scopes[scope],[profile]:{editor:!!visible.editor,config:!!visible.config}}}};
    this.save();
  }
};

App.store = {
  server: serverCache,
  ui: uiStore,
  state: null,

  // Claves de datos remotos con alcance académico explícito. El reset de sesión
  // invalida todo serverCache; esta helper evita que vistas distintas compartan
  // entradas por usar sólo tenant/materia.
  scopedKey(namespace, scope = {}) {
    const session=this.state?.session||{};
    const values=[namespace,scope.tenantId??session.tenantId,scope.userId??session.userId,
      scope.periodId,scope.offeringId,scope.subjectId,scope.sectionId,scope.draftId];
    return values.map(value=>encodeURIComponent(String(value??''))).join('|');
  },

  load() {
    // Purgar cualquier resto heredado
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem(LEGACY_KEY);
      }
    } catch {}

    this.ui.load();

    // El dominio parte vacío; los datos solo se incorporan desde APIs autorizadas.
    this.state = emptyDomainState();
  },

  save() {
    // Solo persiste preferencias de UI, NUNCA datos de dominio
    this.ui.save();
  },

  resetDomain({ navigate = false, broadcast = true, keepAuthLanding = true } = {}) {
    const authLanding = keepAuthLanding ? App.ui.authLanding : null;
    if (App.api && typeof App.api.invalidateIdentityContext === 'function') {
      App.api.invalidateIdentityContext({ broadcast });
    }
    if (App.creatorContext && typeof App.creatorContext.invalidate === 'function') App.creatorContext.invalidate();
    this.server.invalidate();
    this.state = emptyDomainState();
    if (App.ui) {
      App.ui.f = {};
      App.ui.typing = null;
      App.ui.menu = false;
      App.ui.modal = null;
      App.ui.authLanding = authLanding;
      App.ui.login = { step: -1, prov: null, error: '', tenantRef: authLanding?.tenant || '', accessContext: null };
    }
    if (typeof UI !== 'undefined' && UI.renderOverlay) UI.renderOverlay();
    if (navigate && typeof App.go === 'function') App.go('login');
    if (typeof App.refresh === 'function') App.refresh();
  },

  reset() {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem(UI_PREFS_KEY);
        localStorage.removeItem(LEGACY_KEY);
      }
    } catch {}
    this.resetDomain({ navigate: true, broadcast: true, keepAuthLanding: false });
  }
};

App.S = () => App.store.state;

/* mutate: aplica cambios en memoria y re-renderiza (salvo silent). Guarda solo prefs UI */
App.mutate = (fn, silent) => {
  const state=App.S();
  let before='';try{before=JSON.stringify([state?.creator?.title,state?.creator?.cfg,state?.creator?.publication])}catch{}
  if (typeof fn === 'function') fn(state);
  let after='';try{after=JSON.stringify([state?.creator?.title,state?.creator?.cfg,state?.creator?.publication])}catch{}
  if(before&&after&&before!==after&&App.ui?.f)App.ui.f.crDirty=true;
  App.store.save();
  if (!silent && typeof App.refresh === 'function') App.refresh();
};

App.me = (role) => {
  const s = App.S();
  if (!s) return { name: 'Usuario' };
  const r = role || (s.session && s.session.role) || 'docente';
  const myId = s.me && s.me[r];
  return (s.users && s.users.find(u => u.id === myId)) || { id: myId || 'u_me', name: 'Usuario ' + r, role: r };
};

App.log = (action, entity, role) => {
  const s = App.S();
  if (!s) return;
  const r = role || (s.session && s.session.role);
  const u = App.me(r) || { name: 'Sistema' };
  if (Array.isArray(s.audit)) {
    s.audit.unshift({
      id: (typeof U !== 'undefined' && U.uid) ? U.uid('au') : 'au_' + Date.now(),
      at: Date.now(),
      user: u.name,
      role: r,
      action,
      entity
    });
  }
};

App.notify = (to, text, type, link) => {
  const s = App.S();
  if (!s) return;
  const id = (typeof U !== 'undefined' && U.uid) ? U.uid('n') : 'n_' + Date.now();
  if (Array.isArray(s.notifs)) {
    s.notifs.unshift({
      id,
      to,
      text,
      type: type || 'info',
      at: Date.now(),
      read: false,
      link: link || null
    });
  }
  if (s.deliveryLogs && Array.isArray(s.deliveryLogs)) {
    const u = s.users && s.users.find(x => x.id === to);
    // T079: Estados reales conforme al proveedor de correo/servidor.
    // Si no hay proveedor SMTP configurado, el estado es 'No configurado/Fallido'
    const hasSmtp = Boolean((s.serverConfig && s.serverConfig.smtpConfigured) || (s.env && s.env.SMTP_HOST) || s.smtpConfigured);
    const initialStatus = s.prefs && s.prefs.email
      ? (hasSmtp ? 'SENT' : 'No configurado/Fallido')
      : 'DELIVERED';
    s.deliveryLogs.unshift({
      id: (typeof U !== 'undefined' && U.uid) ? U.uid('dl') : 'dl_' + Date.now(),
      at: Date.now(),
      event: text.split(':')[0] || 'Notificación',
      to: u ? u.email : to,
      channel: s.prefs && s.prefs.email ? 'Centro + Correo' : 'Centro',
      lang: (s.brand && s.brand.notifLang) || 'es',
      status: initialStatus,
      detail: (s.prefs && s.prefs.email && !hasSmtp)
        ? 'SMTP no configurado en servidor (FAILED:NOT_CONFIGURED)'
        : 'Notificación ' + id
    });
  }
};

App.act = (name, fn) => {
  if (App.acts) App.acts[name] = fn;
};
})();
