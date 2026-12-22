/* Acceso institucional guiado por el contexto público del tenant. */
(()=>{
const e=U.esc,S=()=>App.S();
const STEPS=['Conectando de forma segura…','Validando el acceso institucional…','Cargando tus recursos académicos…'];
App.ui.login={step:-1,prov:null,error:'',tenantRef:'',accessContext:null,contextLoading:false,redeemUncertain:false,redeemRejected:false,invitationError:'',invitationComplete:false,manualMode:false,emailStage:'EMAIL',email:'',emailFlowId:'',emailContextId:'',emailCsrfToken:'',emailMemberships:[],emailSelectedTenantId:'',emailError:'',emailMessage:'',emailBusy:false};

function hashParams(){
 const hash=String(location.hash||'');
 const query=hash.includes('?')?hash.slice(hash.indexOf('?')+1):'';
 return new URLSearchParams(query);
}

App.captureAuthLanding=()=>{
 const params=hashParams(),tenant=params.get('tenant')||params.get('tenantId')||'';
 const invitationId=params.get('invitationId')||'';
 const purpose=['LOCAL_SETUP','OIDC_LINK'].includes(params.get('purpose'))?params.get('purpose'):'';
 const emailLinkFlowId=params.get('emailLinkFlowId')||'';
 const emailLinkToken=params.get('emailLinkToken')||'';
 const emailLinkValid=/^[A-Za-z0-9_-]{8,128}$/.test(emailLinkFlowId)&&/^[A-Za-z0-9_-]{43}$/.test(emailLinkToken);
 const hasLoginQuery=String(location.hash||'').startsWith('#/login?');
 if(hasLoginQuery){
  App.ui.authLanding={tenant:tenant.trim(),invitationId:invitationId.trim(),...(purpose?{purpose}:{}),...(emailLinkValid?{emailLinkFlowId,emailLinkToken}:{})};
  App.ui.login.tenantRef=tenant.trim();
  if(invitationId.trim())App.ui.login.manualMode=true;
  // Preserve only safe routing metadata across reload. Email-link bearer material is memory-only.
  const safe=new URLSearchParams();if(tenant.trim())safe.set('tenant',tenant.trim());if(invitationId.trim())safe.set('invitationId',invitationId.trim());if(purpose)safe.set('purpose',purpose);
  const safeQuery=safe.toString(),safeHash='#/login'+(safeQuery?'?'+safeQuery:'');
  if(location.hash!==safeHash)history.replaceState(history.state,'',location.pathname+location.search+safeHash);
 }
 return App.ui.authLanding||null;
};

function selectedLoginTenant(){
 const L=App.ui.login;
 return String(App.ui.authLanding?.tenant||L.tenantRef||'').trim();
}

App.prepareLoginContext=async(tenantOverride)=>{
 const L=App.ui.login;
 if(!L.manualMode&&!App.ui.authLanding?.invitationId)return null;
 const tenant=String(tenantOverride||selectedLoginTenant()).trim();
 if(!tenant||!App.api)return null;
 if(L.contextLoading)return L.contextPromise||null;
 L.tenantRef=tenant;L.contextLoading=true;L.error='';L.contextPromise=(async()=>{
  try{
   const context=await App.api.get('/api/v1/auth/access-context?tenant='+encodeURIComponent(tenant),{
    authPublic:true,noRefresh:true,noRetry:true,identityBound:false
   });
   if(L.tenantRef!==tenant)return null;
   L.accessContext=context;L.contextLoading=false;L.contextPromise=null;L.redeemRejected=false;L.redeemUncertain=false;
   return context;
  }catch(error){
   if(L.tenantRef===tenant){L.accessContext=null;L.contextLoading=false;L.contextPromise=null;L.error=error.message||'No se pudo consultar el acceso de la institución.'}
   return null;
  }
 })();
 return L.contextPromise;
};

function accessMethods(context){return new Set(Array.isArray(context?.methods)?context.methods:[])}
function contextCard(context,busy){return `<div class="callout info" role="status"><div><b>${e(context.name)}</b><br><small>Acceso disponible según la configuración vigente de esta institución.</small></div><button type="button" class="btn sec sm" data-act="loginChangeInstitution" ${busy?'disabled':''}>Cambiar institución</button></div>`}

function emailFirstView(L,current){
 const hint=String(App.ui.authLanding?.tenant||'').trim();
 const back=`<button type="button" class="btn sec sm" data-act="loginManualMode">Usar acceso institucional</button>`;
 if(L.emailStage==='EMAIL')return `<section class="login-email-first" aria-labelledby="email-access-title"><h2 id="email-access-title">Ingresa con tu correo</h2><p>Daniela buscará tus instituciones y recursos después de verificar tu correo.</p><form data-submit="emailAccessRequest" class="stack"><label class="field"><span>Correo electrónico</span><input type="email" name="email" data-in="emailAccessEmailChanged" autocomplete="email" inputmode="email" maxlength="320" required value="${e(L.email)}" placeholder="nombre@institucion.edu"></label><button type="submit" class="btn pri lg" ${L.emailBusy?'disabled':''}>${L.emailBusy?'Solicitando código…':'Continuar con código'}</button></form><button type="button" class="btn sec lg" data-act="emailAccessRequestLink" ${L.emailBusy?'disabled':''}>Enviar enlace seguro</button>${L.emailError?`<p class="callout err" role="alert">${e(L.emailError)}</p>`:''}${L.emailMessage?`<p class="callout info" role="status">${e(L.emailMessage)}</p>`:''}${back}</section>`;
 if(L.emailStage==='CODE')return `<section class="login-email-first" aria-labelledby="email-code-title"><h2 id="email-code-title">Revisa tu correo</h2><p>Si puedes continuar, recibirás un código en <b>${e(L.email)}</b>. Ingresa el código de 8 dígitos para encontrar tus instituciones.</p>${L.emailError?`<p class="callout err" role="alert">${e(L.emailError)}</p>`:''}<form data-submit="emailAccessVerify" class="stack"><label class="field"><span>Código de acceso</span><input type="text" name="otp" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{8}" minlength="8" maxlength="8" required aria-describedby="email-otp-help"></label><small id="email-otp-help">El código es de un solo uso y vence pronto.</small><button type="submit" class="btn pri lg" ${L.emailBusy?'disabled':''}>${L.emailBusy?'Verificando…':'Verificar correo'}</button></form><div class="row"><button type="button" class="btn sec sm" data-act="emailAccessStartOver" ${L.emailBusy?'disabled':''}>Solicitar otro código</button>${back}</div></section>`;
 if(L.emailStage==='LINK_SENT')return `<section class="login-email-first" aria-labelledby="email-link-sent-title"><h2 id="email-link-sent-title">Revisa tu correo</h2><p>Si puedes continuar, recibirás un enlace de un solo uso. Al abrirlo, Daniela te pedirá confirmar antes de verificar el acceso.</p>${L.emailError?`<p class="callout err" role="alert">${e(L.emailError)}</p>`:''}${L.emailMessage?`<p class="callout info" role="status">${e(L.emailMessage)}</p>`:''}<div class="row"><button type="button" class="btn sec" data-act="emailAccessStartOver" ${L.emailBusy?'disabled':''}>Usar otro método</button>${back}</div></section>`;
 const memberships=Array.isArray(L.emailMemberships)?L.emailMemberships:[];
  const session=S().session||{};
  const currentTenantId=String(current?.tenantId||session.tenantId||'');
  const currentTenant=memberships.find(item=>String(item.tenantId||'')===currentTenantId);
  const currentTenantLabel=currentTenant?.tenantName||currentTenantId||'la institución actual';
  const currentIdentityLabel=current?.name||current?.email||'tu cuenta';
  const isSameCurrent=membership=>Boolean(current&&String(current.email||'').toLowerCase()===String(L.email||'').toLowerCase()&&currentTenantId===String(membership.tenantId||''));
 const selectedTenantId=String(L.emailSelectedTenantId||memberships[0]?.tenantId||'');
 const selectedMembership=memberships.find(item=>String(item.tenantId||'')===selectedTenantId);
 const conflict=Boolean(current&&selectedMembership&&!isSameCurrent(selectedMembership));
 if(!memberships.length)return `<section class="login-email-first" aria-labelledby="email-memberships-title"><h2 id="email-memberships-title">No encontramos una institución disponible</h2><p>El correo se verificó, pero no hay una cuenta activa habilitada para acceso piloto. Pide al administrador que registre tu cuenta o usa el mecanismo institucional.</p>${L.emailError?`<p class="callout err" role="alert">${e(L.emailError)}</p>`:''}<div class="row"><button type="button" class="btn sec" data-act="emailAccessStartOver">Intentar con otro correo</button>${back}</div></section>`;
 const sorted=[...memberships].sort((a,b)=>Number(b.tenantId===hint)-Number(a.tenantId===hint));
 const options=sorted.map(item=>`<label class="login-membership"><input type="radio" name="emailTenant" data-in="emailTenantChanged" value="${e(item.tenantId)}" ${String(L.emailSelectedTenantId||sorted[0]?.tenantId)===String(item.tenantId)?'checked':''}><span><b>${e(item.tenantName)}</b><small>${e(item.role)} · ${e(item.tenantSlug)}</small></span></label>`).join('');
  return `<section class="login-email-first" aria-labelledby="email-memberships-title"><h2 id="email-memberships-title">${memberships.length===1?'Institución disponible':'Elige una institución'}</h2><p>Tu correo verificado tiene acceso a ${memberships.length===1?'esta institución':'estas instituciones'}. Tus permisos y materias se cargan desde esa institución.</p>${conflict?`<div class="callout warn" role="alert"><div><b>Vas a cambiar de cuenta o institución.</b><br>Se cerrará la sesión actual de ${e(currentIdentityLabel)} en ${e(currentTenantLabel)} antes de continuar.</div></div>`:''}${L.emailError?`<p class="callout err" role="alert">${e(L.emailError)}</p>`:''}<form data-submit="emailAccessSelect" class="stack"><fieldset class="login-memberships"><legend class="mut">Instituciones verificadas</legend>${options}</fieldset><button type="submit" class="btn pri lg" ${L.emailBusy?'disabled':''}>${L.emailBusy?'Abriendo tu espacio…':conflict?'Continuar y cambiar de cuenta':'Continuar'}</button></form><div class="row"><button type="button" class="btn sec sm" data-act="emailAccessStartOver">Empezar de nuevo</button>${back}</div></section>`;
}

function emailLinkLandingView(L){
 return `<section class="login-email-first" aria-labelledby="email-link-confirm-title"><h2 id="email-link-confirm-title">Confirma el acceso a Daniela</h2><p>Este enlace es de un solo uso y sólo funciona en el navegador donde se solicitó. Continuar verificará el correo; todavía podrás revisar las instituciones antes de abrir una sesión.</p>${L.emailError?`<p class="callout err" role="alert">${e(L.emailError)}</p>`:''}<div class="row"><button type="button" class="btn pri lg" data-act="emailLinkContinue" ${L.emailBusy?'disabled':''}>${L.emailBusy?'Verificando enlace…':'Continuar con el enlace'}</button><button type="button" class="btn sec" data-act="emailLinkUseOtp" ${L.emailBusy?'disabled':''}>Solicitar un código aquí</button></div></section>`;
}

App.loginView=()=>{
 const s=S(),L=App.ui.login,landing=App.ui.authLanding,ctx=L.accessContext,b=s.brand||{},busy=L.step>=0;
 if(!['EMAIL','CODE','LINK_SENT','MEMBERSHIPS'].includes(L.emailStage))L.emailStage='EMAIL';
 if(!Array.isArray(L.emailMemberships))L.emailMemberships=[];
 const methods=accessMethods(ctx),current=s.session?.auth? s.session.user||{}:null;
 const heroTitle='Hola, soy Daniela: la plataforma donde la IA enseña a pensar y el docente tiene la última palabra.';
 const heroText='Convierte cada materia en un espacio de aprendizaje personalizado y verificable: acompaño al estudiante paso a paso con pistas graduales, transformo cada intento en evidencia trazable y potencio la labor docente sin complejidad técnica.';
 let accessHtml='';
 if(landing?.emailLinkFlowId&&landing?.emailLinkToken){
  accessHtml=emailLinkLandingView(L);
 }else if(current&&landing?.invitationId){
  accessHtml=`<section class="callout warn" role="alert"><div><b>Ya hay una sesión iniciada</b><br>${e(current.name||current.email||'Usuario')} · ${e(current.tenantId||s.session.tenantId||'Institución actual')}<p>El enlace corresponde a ${e(ctx?.name||landing.tenant||'otra institución')}. Para continuar con esta invitación, se cerrará la sesión actual y se abrirá el acceso correspondiente.</p><div class="row"><button type="button" class="btn pri" data-act="pilotGrantSwitch">Cambiar y continuar</button><button type="button" class="btn sec" data-act="pilotGrantCancel">Cancelar y conservar sesión</button></div></div></section>`;
 }else if(!ctx&&!L.manualMode){
  accessHtml=emailFirstView(L,current);
 }else if(!ctx){
  accessHtml=`<form data-submit="loginTenant" class="stack"><label class="field"><span>Institución</span><input type="text" name="tenant" data-in="loginTenantChanged" autocomplete="organization" required value="${e(L.tenantRef||selectedLoginTenant())}" placeholder="Código o enlace de la institución"></label><button type="submit" class="btn pri lg" ${busy||L.contextLoading?'disabled':''}>${L.contextLoading?'Consultando…':'Continuar'}</button><button type="button" class="btn sec sm" data-act="loginUseEmail">Volver al acceso por correo</button></form>`;
 }else{
  accessHtml=contextCard(ctx,busy);
  if(L.invitationComplete)accessHtml+=`<div class="callout info" role="status">Contraseña configurada. Ya puedes iniciar sesión con tu correo institucional y la nueva contraseña.</div>`;
  if(L.invitationError)accessHtml+=`<div class="callout err" role="alert"><b>No se pudo completar la invitación.</b><br>${e(L.invitationError)}<div class="row" style="margin-top:10px"><button type="button" class="btn sec sm" data-act="loginInvitationReset">Volver al inicio de sesión</button></div></div>`;
  if(busy){accessHtml+=`<div class="callout" role="status" aria-live="polite"><div><b>${e(L.prov||'Iniciando sesión…')}</b>${STEPS.map((x,i)=>`<div style="opacity:${i<=L.step?1:.35}">${i<L.step?'✓':i===L.step?'⏳':'·'} ${x}</div>`).join('')}</div></div>`}
  else{
   if(landing?.invitationId&&landing.purpose==='LOCAL_SETUP'&&!L.invitationComplete&&!L.invitationError){
    accessHtml+=methods.has('LOCAL')?`<form data-submit="localSetupRedeem" class="stack" autocomplete="off"><p>Configura la contraseña para la cuenta registrada. El código de un solo uso no inicia sesión; después de activarlo ingresarás por el acceso habitual.</p><label class="field"><span>Código de un solo uso</span><input type="password" name="token" autocomplete="off" minlength="43" maxlength="43" required></label><label class="field"><span>Nueva contraseña</span><input type="password" name="password" autocomplete="new-password" minlength="12" maxlength="1024" required></label><label class="field"><span>Confirmar contraseña</span><input type="password" name="confirmPassword" autocomplete="new-password" minlength="12" maxlength="1024" required></label><button type="submit" class="btn pri lg">Activar contraseña</button></form>`:`<div class="callout warn" role="alert">La institución ya no tiene habilitada la configuración de contraseña. Solicita al administrador una invitación para el método vigente.</div>`;
   }
   if(landing?.invitationId&&landing.purpose==='OIDC_LINK'&&!L.invitationError){
    accessHtml+=methods.has('OIDC')?`<form data-submit="oidcInvitationStart" class="stack" autocomplete="off"><p>Ingresa el código de un solo uso que te compartió el administrador. Daniela abrirá el proveedor institucional configurado y volverá a la cuenta ya registrada.</p><label class="field"><span>Código de un solo uso</span><input type="password" name="token" autocomplete="off" minlength="43" maxlength="43" required></label><button type="submit" class="btn pri lg">Vincular con identidad institucional</button></form>`:`<div class="callout warn" role="alert">El acceso institucional OIDC ya no está habilitado. Solicita una invitación nueva al administrador.</div>`;
   }
   if(methods.has('LOCAL'))accessHtml+=`<form data-submit="loginLocal" class="stack"><label class="field"><span>Correo institucional</span><input type="email" name="email" autocomplete="username" required></label><label class="field"><span>Contraseña</span><input type="password" name="password" autocomplete="current-password" required></label><button type="submit" class="btn pri lg">Iniciar sesión</button></form>`;
   if(methods.has('OIDC'))accessHtml+=`<div class="stack"><button type="button" class="btn sec lg" data-act="loginGo">Continuar con identidad institucional</button></div>`;
   if(methods.has('ADMIN_HANDOFF')&&!landing?.purpose){
    if(landing?.invitationId){
     accessHtml+=L.redeemUncertain
      ?`<section class="callout warn" role="status"><div><b>No se pudo confirmar la respuesta</b><br>No repetiremos el código porque el servidor pudo haberlo consumido.<div class="row" style="margin-top:12px"><button type="button" class="btn pri" data-act="pilotGrantCheck">Verificar si el acceso quedó activo</button><button type="button" class="btn sec" data-act="pilotGrantCancel">Cancelar</button></div></div></section>`
      :L.redeemRejected
       ?`<section class="callout warn" role="alert"><div><b>El acceso no fue confirmado</b><br>Solicita al administrador institucional que emita una nueva concesión y abre el nuevo enlace. El código manual no verifica tu correo.<div class="row" style="margin-top:12px"><button type="button" class="btn sec" data-act="loginContextRetry">Actualizar contexto</button><button type="button" class="btn sec" data-act="pilotGrantCancel">Cancelar</button></div></div></section>`
       :`<form data-submit="pilotGrantRedeem" class="stack" autocomplete="off"><p class="mut">Acceso temporal entregado por el administrador institucional. No se envía correo y este código no verifica la propiedad del buzón.</p><label class="field"><span>Correo registrado</span><input type="email" name="email" autocomplete="email" required></label><label class="field"><span>Código de acceso de un solo uso</span><input type="password" name="token" autocomplete="off" inputmode="text" minlength="43" maxlength="128" required></label><button type="submit" class="btn pri lg">Validar y entrar</button></form>`;
    }else accessHtml+=`<div class="callout info" role="status">El acceso temporal requiere abrir el enlace que incluye el identificador de la concesión, junto con el código entregado por el administrador.</div>`;
   }
   if(!methods.has('LOCAL')&&!methods.has('OIDC')&&!methods.has('ADMIN_HANDOFF'))accessHtml+=`<div class="callout warn" role="status">Esta institución no tiene un mecanismo de acceso habilitado ahora.</div>`;
  }
 }
 return `<div class="login-grid" style="display:grid;grid-template-columns:1.12fr .88fr;width:100%;height:100%;overflow:auto">
  <section class="pv-hero login-hero"><div class="lh-top">${UI.daniela('tutor',{size:'lg',decorative:true,style:'width:54px;height:54px;border-radius:14px'})}<div><b>Daniela · ${e(ctx?.name||b.name||'Plataforma pedagógica')}</b><br><small>${e(b.tagline||'Plataforma pedagógica')}</small></div></div><div class="lh-mid"><h1 class="lh-title">${heroTitle}</h1><p class="lh-lead">${heroText}</p><div class="lh-cards"><div class="lh-card"><div class="lh-ic">✦</div><div><b>Para el Docente · Diseño sin código y control total</b><div>Crea talleres, revísalos y conserva la última palabra sobre la evaluación.</div></div></div><div class="lh-card"><div class="lh-ic">▢</div><div><b>Para el Estudiante · Acompañamiento socrático</b><div>Un tutor paciente ofrece pistas graduales y registra el progreso.</div></div></div><div class="lh-card"><div class="lh-ic">⌂</div><div><b>Para la Institución · Administración y seguimiento</b><div>Espacios aislados, configuración de acceso y trazabilidad.</div></div></div></div></div><div class="lh-bot">Acceso seguro · Institución, rol y recursos se validan en el servidor.</div></section>
  <section class="login-form-pane"><div class="row" style="margin-bottom:4px"><h1 style="margin:0">${e(t('signin'))}</h1><span class="sp"></span>${UI.btn('¿Cómo funciona?','openTour',{size:'sm',kind:'sec',icon:'spark'})}</div><p class="mut">${e(ctx?.branding?.tagline||b.welcome||'Accede con tu cuenta institucional.')}</p>${s.bootstrapError?`<div class="callout err" role="alert"><b>No fue posible validar la sesión.</b><br>${e(s.bootstrapError)}<br><button type="button" class="btn sec sm" data-act="authRetry">Reintentar conexión</button></div>`:''}${L.error?`<div class="callout err" role="alert">${e(L.error)}</div>`:''}${accessHtml}<hr><small class="mut">${e(b.legal||'')}</small><small class="platform-admin-entry"><a href="/platform-admin.html">Administración de plataforma</a></small></section>
 </div>`;
};

async function finishLogin(loginRes,providerLabel){
 const L=App.ui.login,provided=loginRes&&loginRes.user||{};
 let verified=null;
 try{verified=await App.api.get('/api/v1/auth/me',{authPublic:true,noRefresh:true,noRetry:true,identityTransition:true,identityBound:false})}catch{}
 const me={...provided,...(verified||{})},roleMap={TEACHER:'docente',STUDENT:'estudiante',ADMIN:'admin'};
 const role=roleMap[String(me.role||'').toUpperCase()]||String(me.role||'').toLowerCase();
 const tenantId=me.tenantId||me.tenant_id||(loginRes&&loginRes.tenantId);
 if(!me.id||!tenantId||!['admin','docente','estudiante'].includes(role))throw new Error('El servidor no confirmó usuario, institución y rol válidos.');
 const profile={...me,role,tenantId,name:me.name||`Usuario ${role}`};
 App.mutate(s=>{
  s.session={...s.session,auth:true,role,userId:profile.id,tenantId,user:profile};s.tenantId=tenantId;s.me[role]=profile.id;
  const existing=s.users.find(user=>user.id===profile.id);if(existing)Object.assign(existing,profile);else s.users.push(profile);
  delete s.bootstrapError;App.log('Inició sesión','vía '+providerLabel,role);
 },true);
 App.ui.authLanding=null;L.step=-1;L.error='';L.accessContext=null;L.redeemUncertain=false;L.redeemRejected=false;L.emailStage='EMAIL';L.emailFlowId='';L.emailContextId='';L.emailCsrfToken='';L.emailMemberships=[];L.emailSelectedTenantId='';
 if(App.loadInstitutionBranding)await App.loadInstitutionBranding();
 App.go(role,App.START[role]);
 const seen=(S().onboardingSeen||{})[role];if(!seen&&App.help)setTimeout(()=>App.help.openOnboarding(role),120);
}

async function submitLogin(endpoint,payload,label){
 const L=App.ui.login;L.prov=label;L.step=0;L.error='';App.refresh();
 try{
  await App.api.runAuthTransition('login',async()=>{
   App.api.invalidateIdentityContext({broadcast:false});
   const result=await App.api.post(endpoint,payload,{authPublic:true,noRefresh:true,noRetry:true,identityTransition:true});
   await finishLogin(result,label);App.api.notifyIdentityChanged();
  });
 }catch(error){L.step=-1;L.error=error.message||'No fue posible iniciar sesión.';App.refresh()}
}

async function requestEmailAccess(channel,email){
 const L=App.ui.login;if(L.emailBusy)return;L.email=String(email||'').trim();L.emailError='';L.emailMessage='';L.emailBusy=true;App.refresh();
 try{
  if(!L.emailCsrfToken){const context=await App.api.get('/api/v1/auth/email/context',{authPublic:true,noRefresh:true,noRetry:true,identityBound:false});L.emailCsrfToken=String(context?.csrfToken||'');}
  if(!L.emailCsrfToken)throw new Error('No se pudo preparar el acceso seguro. Inténtalo de nuevo.');
  const body={email:L.email,channel,...(App.ui.authLanding?.tenant?{tenantHint:App.ui.authLanding.tenant}:{})};
  const accepted=await App.api.post('/api/v1/auth/email/request',body,{authPublic:true,noRefresh:true,noRetry:true,identityBound:false,headers:{'x-csrf-token':L.emailCsrfToken}});
  L.emailFlowId=String(accepted?.flowId||'');L.emailStage=channel==='EMAIL_LINK'?'LINK_SENT':'CODE';
  L.emailMessage=channel==='EMAIL_LINK'
   ?'Si puedes continuar, recibirás un enlace. Debes abrirlo y confirmar el acceso en el mismo navegador.'
   :'Si puedes continuar, recibirás un código. Si no llega, consulta con tu institución o usa el acceso institucional.';
  L.emailError='';
 }catch(error){L.emailError=error.message||'No fue posible iniciar el acceso por correo.'}
 finally{L.emailBusy=false;App.refresh()}
}

App.act('loginTenant',async data=>{
 const L=App.ui.login;L.tenantRef=String(data.tenant||'').trim();L.accessContext=null;L.error='';
 if(!L.tenantRef){L.error='Escribe el código o identificador de la institución.';App.refresh();return}
 await App.prepareLoginContext(L.tenantRef);App.refresh();
});
App.act('loginTenantChanged',el=>{const L=App.ui.login;const next=String(el.value||'').trim();if(next!==L.tenantRef){L.tenantRef=next;L.accessContext=null;L.error=''}});
App.act('loginManualMode',()=>{const L=App.ui.login;L.manualMode=true;L.error='';L.emailError='';L.accessContext=null;L.tenantRef=App.ui.authLanding?.tenant||L.tenantRef||App.config?.tenantSlug||App.config?.tenantId||'';App.refresh()});
App.act('loginUseEmail',()=>{const L=App.ui.login;L.manualMode=false;L.accessContext=null;L.error='';L.emailError='';L.emailStage='EMAIL';L.emailFlowId='';L.emailContextId='';L.emailMemberships=[];App.refresh()});
App.act('loginChangeInstitution',()=>{if(App.ui.login.step>=0)return;App.ui.authLanding=null;App.ui.login.accessContext=null;App.ui.login.tenantRef='';App.ui.login.error='';App.refresh()});
App.act('loginContextRetry',async()=>{App.ui.login.accessContext=null;await App.prepareLoginContext();App.refresh()});
App.act('loginInvitationReset',()=>{
 const L=App.ui.login;App.ui.authLanding=null;L.invitationError='';L.invitationComplete=false;L.accessContext=null;L.error='';
 history.replaceState(history.state,'',location.pathname+location.search+'#/login');App.refresh();
});
App.act('emailAccessEmailChanged',el=>{App.ui.login.email=String(el?.value||'')});
App.act('emailAccessRequest',data=>requestEmailAccess('EMAIL_OTP',data.email));
App.act('emailAccessRequestLink',el=>{
 const input=document.querySelector('.login-email-first input[name="email"]');
 if(input&&!input.reportValidity())return;
 requestEmailAccess('EMAIL_LINK',input?.value||App.ui.login.email);
});
App.act('emailLinkUseOtp',()=>{
 const L=App.ui.login,landing=App.ui.authLanding||{};
 L.emailStage='EMAIL';L.emailFlowId='';L.emailContextId='';L.emailCsrfToken='';L.emailMemberships=[];L.emailSelectedTenantId='';L.emailError='';
 L.emailMessage='Ingresa tu correo para solicitar un código de un solo uso.';
 App.ui.authLanding={tenant:landing.tenant||'',invitationId:landing.invitationId||''};
 App.refresh();
});
App.act('emailLinkContinue',async()=>{
 const L=App.ui.login,landing=App.ui.authLanding||{};
 if(L.emailBusy||!landing.emailLinkFlowId||!landing.emailLinkToken)return;
 const flowId=landing.emailLinkFlowId,token=landing.emailLinkToken;
 App.ui.authLanding={tenant:landing.tenant||'',invitationId:landing.invitationId||''};
 L.emailFlowId='';L.emailContextId='';L.emailCsrfToken='';L.emailMemberships=[];L.emailSelectedTenantId='';L.emailStage='EMAIL';L.emailError='';L.emailMessage='';L.emailBusy=true;App.refresh();
 let proofVerified=false;
 try{
  const verified=await App.api.post('/api/v1/auth/email/verify-link',{flowId,token},{authPublic:true,noRefresh:true,noRetry:true,identityBound:false});
  proofVerified=true;L.emailFlowId=flowId;L.emailContextId=String(verified?.contextId||'');L.emailCsrfToken=String(verified?.csrfToken||'');
  if(!L.emailContextId||!L.emailCsrfToken)throw new Error('El enlace se verificó, pero no fue posible continuar. Solicita asistencia o intenta con un código.');
  const result=await App.api.get('/api/v1/auth/email/memberships?'+new URLSearchParams({flowId:L.emailFlowId,contextId:L.emailContextId}).toString(),{authPublic:true,noRefresh:true,noRetry:true,identityBound:false,headers:{'x-csrf-token':L.emailCsrfToken}});
  L.emailMemberships=Array.isArray(result?.memberships)?result.memberships:[];
  const hinted=String(App.ui.authLanding?.tenant||'').trim();
  L.emailSelectedTenantId=L.emailMemberships.find(item=>item.tenantId===hinted)?.tenantId||L.emailMemberships[0]?.tenantId||'';
  L.emailStage='MEMBERSHIPS';L.emailError='';
 }catch(error){
  L.emailStage='EMAIL';L.emailError=proofVerified
   ?'El enlace se verificó, pero no se pudieron cargar las instituciones. Puedes solicitar un código para continuar.'
   :(error.message||'El enlace no se pudo verificar en este navegador o ya venció. Solicita un código para continuar.');
  L.emailMessage='El enlace no inicia sesión automáticamente. Puedes usar el código de un solo uso como alternativa.';
 }
 finally{L.emailBusy=false;App.refresh()}
});
App.act('emailAccessVerify',async data=>{
 const L=App.ui.login;if(L.emailBusy||!L.emailFlowId||!L.emailCsrfToken)return;L.emailBusy=true;L.emailError='';App.refresh();
 try{
  const verified=await App.api.post('/api/v1/auth/email/verify',{flowId:L.emailFlowId,otp:String(data.otp||'').trim()},{authPublic:true,noRefresh:true,noRetry:true,identityBound:false,headers:{'x-csrf-token':L.emailCsrfToken}});
  L.emailContextId=String(verified?.contextId||'');
  const result=await App.api.get('/api/v1/auth/email/memberships?'+new URLSearchParams({flowId:L.emailFlowId,contextId:L.emailContextId}).toString(),{authPublic:true,noRefresh:true,noRetry:true,identityBound:false,headers:{'x-csrf-token':L.emailCsrfToken}});
  L.emailMemberships=Array.isArray(result?.memberships)?result.memberships:[];const hinted=String(App.ui.authLanding?.tenant||'');L.emailSelectedTenantId=L.emailMemberships.find(item=>item.tenantId===hinted)?.tenantId||L.emailMemberships[0]?.tenantId||'';L.emailStage='MEMBERSHIPS';L.emailError='';
 }catch(error){L.emailError=error.message||'No se pudo verificar el código. Puedes corregirlo o solicitar otro.'}
 finally{L.emailBusy=false;App.refresh()}
});
App.act('emailAccessStartOver',()=>{const L=App.ui.login;L.emailStage='EMAIL';L.emailFlowId='';L.emailContextId='';L.emailCsrfToken='';L.emailMemberships=[];L.emailSelectedTenantId='';L.emailError='';L.emailMessage='';App.refresh()});
App.act('emailTenantChanged',(el)=>{App.ui.login.emailSelectedTenantId=String(el?.value||'')});
App.act('emailAccessSelect',async data=>{
 const L=App.ui.login,tenantId=String(data.emailTenant||L.emailSelectedTenantId||'');
 if(L.emailBusy||!tenantId||!L.emailMemberships.some(item=>item.tenantId===tenantId)){L.emailError='Selecciona una institución verificada para continuar.';App.refresh();return}
 const current=S().session?.auth?S().session.user||{}:null,selected=L.emailMemberships.find(item=>item.tenantId===tenantId);
 const identityMatches=Boolean(current&&String(current.email||'').toLowerCase()===String(L.email||'').toLowerCase()&&String(current.tenantId||S().session.tenantId||'')===tenantId);
 if(current&&identityMatches){const role=String(current.role||selected?.role||'estudiante').toLowerCase();App.ui.authLanding=null;L.emailStage='EMAIL';L.emailFlowId='';L.emailContextId='';L.emailMemberships=[];App.go(role,App.START[role]);return}
 L.emailSelectedTenantId=tenantId;L.emailBusy=true;L.emailError='';App.refresh();
 try{
  const select=()=>App.api.post('/api/v1/auth/email/select',{tenantId,flowId:L.emailFlowId,contextId:L.emailContextId},{authPublic:true,noRefresh:true,noRetry:true,identityBound:false,identityTransition:true,headers:{'x-csrf-token':L.emailCsrfToken}});
  await App.api.runAuthTransition(current&&!identityMatches?'email-identity-switch':'email-login',async()=>{
   if(current&&!identityMatches){App.api.invalidateIdentityContext({broadcast:false});await App.api.post('/api/v1/auth/logout',{}, {authPublic:true,noRefresh:true,noRetry:true,identityTransition:true});App.store.resetDomain({navigate:false,broadcast:false,keepAuthLanding:true})}
   const result=await select();await finishLogin(result,'Acceso por correo');App.api.notifyIdentityChanged();
  });
 }catch(error){L.emailError=error.message||'No fue posible abrir la institución seleccionada. Verifica de nuevo el correo si el acceso venció.'}
 finally{L.emailBusy=false;App.refresh()}
});
App.act('loginLocal',data=>{
 const context=App.ui.login.accessContext;if(!context||!accessMethods(context).has('LOCAL')){App.ui.login.error='El acceso con contraseña no está habilitado para esta institución.';App.refresh();return}
 submitLogin('/api/v1/auth/local/login',{email:String(data.email||'').trim(),password:String(data.password||''),tenantId:context.tenantId},'Cuenta institucional');
});
App.act('authRetry',async()=>{App.mutate(s=>{delete s.bootstrapError},true);await App.initSession()});
App.act('loginGo',async()=>{
 const L=App.ui.login,context=L.accessContext;if(!context||!accessMethods(context).has('OIDC')){L.error='El acceso institucional todavía no habilita OIDC.';App.refresh();return}
 try{
  await App.api.runAuthTransition('oidc-start',async()=>{
   const response=await App.api.get('/api/v1/auth/oidc/start?tenant='+encodeURIComponent(context.tenantId),{authPublic:true,noRefresh:true,noRetry:true,identityTransition:true});
   if(!response?.authUrl)throw new Error('El proveedor institucional no devolvió la dirección de acceso.');
   location.assign(response.authUrl);
  });
 }catch(error){L.error=error.message||'No fue posible iniciar el acceso institucional.';App.refresh()}
});

App.act('localSetupRedeem',async data=>{
 const L=App.ui.login,landing=App.ui.authLanding,context=L.accessContext;
 if(!landing?.invitationId||landing.purpose!=='LOCAL_SETUP'||!context){L.invitationError='El enlace está incompleto o venció. Solicita una invitación nueva al administrador.';App.refresh();return}
 const token=String(data.token||''),password=String(data.password||''),confirmation=String(data.confirmPassword||'');
 if(password!==confirmation){L.invitationError='Las contraseñas no coinciden.';App.refresh();return}
 L.invitationError='';L.prov='Configurando la contraseña…';L.step=0;App.refresh();
 try{
  const result=await App.api.post('/api/v1/auth/access-invitations/redeem',{
   tenantId:context.tenantId,invitationId:landing.invitationId,token,password
  },{authPublic:true,noRefresh:true,noRetry:true,identityBound:false});
  if(!result?.accepted||result.next!=='/login')throw new Error('El servidor no confirmó la activación.');
  L.step=-1;L.invitationComplete=true;L.invitationError='';
  App.ui.authLanding=null;history.replaceState(history.state,'',location.pathname+location.search+'#/login');
 }catch(error){
  L.step=-1;L.invitationError='El código expiró, fue revocado o ya se utilizó. No se repetirá automáticamente; solicita al administrador una invitación vigente.';
 }finally{L.prov=null;App.refresh()}
});

App.act('oidcInvitationStart',async data=>{
 const L=App.ui.login,landing=App.ui.authLanding,context=L.accessContext;
 if(!landing?.invitationId||landing.purpose!=='OIDC_LINK'||!context){L.invitationError='El enlace está incompleto o venció. Solicita una invitación nueva al administrador.';App.refresh();return}
 const token=String(data.token||'');L.invitationError='';L.prov='Abriendo identidad institucional…';L.step=0;App.refresh();
 try{
  await App.api.runAuthTransition('institutional-oidc-link',async()=>{
   const result=await App.api.post('/api/v1/auth/oidc/link/start',{
    tenantId:context.tenantId,invitationId:landing.invitationId,token
   },{authPublic:true,noRefresh:true,noRetry:true,identityTransition:true,identityBound:false});
   if(!result?.authUrl)throw new Error('El proveedor no devolvió el enlace de autenticación.');
   location.assign(result.authUrl);
  });
 }catch(error){L.step=-1;L.prov=null;L.invitationError='No se pudo iniciar la vinculación. El código puede haberse vencido, revocado o no corresponder al proveedor vigente. Solicita una invitación nueva al administrador.';App.refresh()}
});

App.act('pilotGrantSwitch',async()=>{
 const L=App.ui.login;
 try{
  await App.api.runAuthTransition('tenant-switch',async()=>{
   App.api.invalidateIdentityContext({broadcast:false});
   await App.api.post('/api/v1/auth/logout',{}, {authPublic:true,noRefresh:true,noRetry:true,identityTransition:true});
   App.store.resetDomain({navigate:false,broadcast:false,keepAuthLanding:true});
   App.ui.login.tenantRef=App.ui.authLanding?.tenant||L.tenantRef;App.ui.login.accessContext=null;
   await App.prepareLoginContext();App.api.notifyIdentityChanged();App.refresh();
  });
 }catch(error){L.error=error.message||'No se pudo cambiar de sesión. La sesión anterior se conserva si el servidor no la cerró.';App.refresh()}
});
App.act('pilotGrantCancel',()=>{
 const role=S().session?.role;App.ui.authLanding=null;App.ui.login.accessContext=null;App.ui.login.redeemUncertain=false;App.ui.login.redeemRejected=false;
 if(S().session?.auth&&role)App.go(role,App.START[role]);else{App.ui.login.error='';App.refresh()}
});
App.act('pilotGrantRedeem',async data=>{
 const L=App.ui.login,context=L.accessContext,landing=App.ui.authLanding;
 if(S().session?.auth){L.error='Confirma el cambio de sesión antes de canjear el acceso.';App.refresh();return}
 if(L.redeemUncertain||L.redeemRejected||L.step>=0)return;
 if(!context||!landing?.invitationId||!accessMethods(context).has('ADMIN_HANDOFF')){L.error='El enlace o la concesión ya no está disponible. Solicita un enlace vigente al administrador.';App.refresh();return}
 const csrfToken=String(context.csrfToken||''),token=String(data.token||'');
 L.step=0;L.prov='Validando acceso temporal…';L.error='';App.refresh();
 try{
  await App.api.runAuthTransition('pilot-grant-redeem',async()=>{
   App.api.invalidateIdentityContext({broadcast:false});
   const result=await App.api.post('/api/v1/auth/pilot-grants/redeem',{
    tenantId:context.tenantId,invitationId:landing.invitationId,email:String(data.email||'').trim(),token,csrfToken
   },{authPublic:true,noRefresh:true,noRetry:true,identityTransition:true,headers:{'x-csrf-token':csrfToken}});
   await finishLogin(result,'Acceso temporal institucional');App.api.notifyIdentityChanged();
  });
 }catch(error){
  // Both recovery actions live inside the institution card. Keep its display
  // data but never reuse the old grant or its CSRF token.
  if(App.ui.login!==L || App.ui.authLanding!==landing || L.accessContext!==context)return;
  L.step=-1;
  L.accessContext={name:context.name,tenantId:context.tenantId,methods:['ADMIN_HANDOFF']};
  if(['NETWORK_ERROR','TIMEOUT','SESSION_CONTEXT_CHANGED'].includes(error?.code)){
   L.redeemUncertain=true;L.error='';
  }else{L.redeemRejected=true;L.error=''}
  App.refresh();
 }
});
App.act('pilotGrantCheck',async()=>{
 const L=App.ui.login;L.error='';L.step=0;L.prov='Comprobando la sesión…';App.refresh();
 try{
  await App.api.runAuthTransition('pilot-grant-result-check',async()=>{
   const me=await App.api.get('/api/v1/auth/me',{authPublic:true,noRefresh:true,noRetry:true,identityTransition:true,identityBound:false});
   if(me?.id&&me?.tenantId){await finishLogin({user:me},'Acceso temporal institucional');App.api.notifyIdentityChanged();return}
   throw new App.api.ErrorInfo(401,'PILOT_ACCESS_NOT_CONFIRMED','No hay una sesión activa. Solicita una nueva concesión; el código anterior no se repetirá.');
  });
 }catch(error){L.step=-1;L.redeemUncertain=false;L.redeemRejected=true;L.error='';App.refresh()}
});
})();
