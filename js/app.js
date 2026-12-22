/* Shell de la aplicación, delegación de eventos y arranque. */
(()=>{
const e=U.esc,S=()=>App.S(),$=s=>document.querySelector(s);
const ROLES=['admin','docente','estudiante'];
let pendingViewRole='';

function navBadge(role,k,s,unread,sec){
 if(k==='notifs'&&unread)return `<span class="tag err cnt">${unread}</span>`;
 if(role==='docente'&&k==='review'&&sec){const pe=App.pendingEv(sec.id);if(pe)return `<span class="tag warn cnt">${pe}</span>`}
 if(role==='admin'&&k==='academic'){const n=s.sections.filter(x=>!x.teacherId).length+s.enrollments.filter(x=>!x.sectionId).length;if(n)return `<span class="tag warn cnt">${n}</span>`}
 return '';
}

function shell(role,key,param){
 const s=S(),def=App.routes[role][key],items=App.navItems(role),u=App.me(role);
 const workshopMode=role==='estudiante'&&key==='workshop';
 const unread=s.notifs.filter(n=>!n.read&&(n.to===u.id||n.to==='role:'+role)).length;
 const sec=role==='docente'?App.q.sectionOfTeacher():null;
 const link=(k,d)=>`<a class="navl ${k===key?'on':''}" href="#/${role}/${k}" ${k===key?'aria-current="page"':''} data-go="${role}/${k}">${UI.i(d.icon,18)}<span>${t(d.label)}</span>${navBadge(role,k,s,unread,sec)}</a>`;
 const groups=(App.help&&App.help.NAV_GROUPS[role])||[{title:'',keys:items.map(x=>x[0])}];
 const sideLinks=groups.map(g=>{
  const gItems=g.keys.filter(k=>App.routes[role][k]&&App.routes[role][k].nav);
  if(!gItems.length)return '';
  return `${g.title?`<div class="navsec">${e(g.title)}</div>`:''}${gItems.map(k=>link(k,App.routes[role][k])).join('')}`;
 }).join('');
 const bot=items.filter(([k])=>k!=='guide').slice(0,4);
 let body;try{body=def.render(param)}catch(err){console.error(err);body=UI.page('Error de render',e(err.message),`<pre>${e(err.stack)}</pre>`)}
 const sideTag=App.ui.menu?'div':'aside';
 const sideCol=!!App.ui.sideCollapsed,foc=!!App.ui.focusMode;
 return `<div id="app" class="role-${role}${sideCol?' side-collapsed':''}${foc?' focus-mode':''}${workshopMode?' workshop-mode':''}">
  <${sideTag} id="side" class="${App.ui.menu?'open':''}" aria-label="Navegación" ${App.ui.menu?'role="dialog" aria-modal="true"':''}>
   <div class="brandbox"><div class="logo">${s.brand.logo?`<img src="${s.brand.logo}" alt="">`:e(s.brand.name[0])}</div><span>${e(s.brand.name)}</span><span class="sp"></span><button type="button" class="btn ghost sm" data-act="${App.ui.menu?'menu':'toggleLeftPanel'}" title="${App.ui.menu?'Cerrar menú lateral':'Ocultar panel izquierdo'}" aria-label="${App.ui.menu?'Cerrar menú lateral':'Ocultar panel izquierdo'}">${App.ui.menu?'✕':'◧'}</button></div>
   ${sec?(()=>{const period=App.q.period(sec.periodId);return `<a class="ctxbox" href="#/docente/sections" data-go="docente/sections" data-testid="active-academic-context"><small>Edición activa · cambiar</small><br><b>${e(App.q.secName(sec))}</b><br><small>${e(App.q.subject(sec.subjectId)?.name||'Materia')} · ${e(period?.name||'Período pendiente')}</small><br><small>${e(sec.days+' '+sec.start)}${period?.lifecycleStatus?` · ${e(period.lifecycleStatus)}`:''}</small></a>`})():''}
   ${sideLinks}
   <div class="sp"></div>
   <button type="button" class="navl" data-act="logout">${UI.i('logout',18)}<span>${t('signout')}</span></button>
  </${sideTag}>
  <div id="scrim" class="${App.ui.menu?'open':''}" data-act="menu"></div>
  <div id="main" ${App.ui.menu?'inert':''}>
   <header id="top">${workshopMode?'':UI.btn('','menu',{kind:'ghost',icon:'menu',title:'Mostrar / ocultar menú lateral'}).replace('class="btn ghost','id="menubtn" class="btn ghost')}
    <span class="ttl">${workshopMode?'Taller':t(def.label)}</span><span class="sp"></span>
    ${workshopMode?`<button class="bell" data-go="estudiante/notifs" aria-label="Notificaciones">${UI.i('bell',20)}${unread?`<b>${unread}</b>`:''}</button>${UI.avatar(u.name)}`:`<details class="product-help-menu">
    <summary class="btn sec sm" aria-label="Ayuda y orientación">${UI.i('info',14)}<span>Ayuda</span></summary>
    <div class="product-help-menu-popover" role="group" aria-label="Opciones de ayuda">
     <button type="button" class="btn ghost sm" data-act="openTour">${UI.i('spark',14)}<span>Tour guiado</span></button>
     <button type="button" class="btn ghost sm" data-act="toggleHelpMode" aria-pressed="${App.ui.helpMode?'true':'false'}">${UI.i('info',14)}<span>Ayuda contextual: ${App.ui.helpMode?'activada':'desactivada'}</span></button>
     <a class="btn ghost sm" href="#/${role}/guide" data-go="${role}/guide">${UI.i('compass',14)}<span>Guía de ${e(t('role.'+role).toLowerCase())}</span></a>
    </div>
    </details>
    <button class="bell" data-go="${role}/notifs" aria-label="Notificaciones">${UI.i('bell',20)}${unread?`<b>${unread}</b>`:''}</button>
    ${UI.avatar(u.name)}<span class="hide-sm"><b>${e(u.name)}</b></span>`}
   </header>
   <main id="view" class="${workshopMode?'workshop-host':''}">${body}</main>
   <nav id="bottom" aria-label="Navegación rápida" class="${workshopMode?'workshop-bottom':''}">${bot.map(([k,d])=>`<a class="${k===key?'on':''}" href="#/${role}/${k}" aria-label="${e(t(d.label))}" ${k===key?'aria-current="page"':''} data-go="${role}/${k}">${UI.i(d.icon,20)}<span>${t(d.label).split(' ')[0]}</span></a>`).join('')}<a href="#/${role}/notifs" data-go="${role}/notifs" ${key==='notifs'?'aria-current="page"':''} class="${key==='notifs'?'on':''}">${UI.i('bell',20)}<span>Avisos</span></a></nav>
  </div></div>`;
}

let refreshInProgress=false,refreshPending=false;
App.refresh=function(){
 if(refreshInProgress){refreshPending=true;return}
 refreshInProgress=true;
 try{
 const activeModal=App.ui.modal;
 if(activeModal?.workshopOrganizer&&typeof activeModal.isContextActive==='function'&&!activeModal.isContextActive())UI.close(true);
 App.authoringPanels?.capture();
 const act=document.activeElement,keep=act&&act.id?{id:act.id,v:act.value,s:act.selectionStart,e:act.selectionEnd}:null;
 const view=$('#view'),prevKey=App.ui.lastKey,prevTop=view?view.scrollTop:0;
 const chatTops={};document.querySelectorAll('.chat[id]').forEach(c=>{chatTops[c.id]=UI.chatPosition(c)});
 const s=S(),p=App.parse();
 document.body.className=(App.ui.helpMode?'help-mode ':'')+(App.parse().role==='estudiante'&&App.parse().key==='workshop'?'workshop-session':'');
 document.documentElement.style.setProperty('--brand',s.brand.color);
 let favicon=document.querySelector('link[data-brand-icon]');
 if(s.brand.favicon&&/^data:image\//.test(s.brand.favicon)){if(!favicon){favicon=document.createElement('link');favicon.rel='icon';favicon.dataset.brandIcon='true';document.head.append(favicon)}favicon.href=s.brand.favicon}else if(favicon)favicon.remove();
 document.documentElement.lang=s.lang;
 let key;
 if(App.ui.authLanding||!s.session.auth){if(prevKey&&prevKey!=='login')App.api?.cancelRouteRequests?.();App.ui.lastKey='login';$('#root').innerHTML=U.html`${U.raw(App.loginView())}`}
 else{
  const role=s.session.role;
  if(p.role!==role){return App.go(role,App.START[role])}
  if(!App.routes[role][p.key]){
   if(!App.routeViewsLoaded?.has(role)){
    $('#root').innerHTML=U.html`${U.raw(UI.page('Preparando Daniela','Cargando las herramientas de tu perfil.',App.routeViewsLoadError?`${UI.callout(e(App.routeViewsLoadError.message||'No se pudieron cargar las pantallas.'),'err','alert')}${UI.btn('Reintentar','routeViewsRetry',{kind:'sec'})}`:UI.loading('Preparando tu espacio…')))}`;
    if(!App.routeViewsLoadError&&pendingViewRole!==role){
     pendingViewRole=role;
     App.loadRoleViews(role).then(()=>{pendingViewRole='';App.refresh()}).catch(()=>{pendingViewRole='';App.refresh()});
    }
    return;
   }
   return App.go(role,App.START[role]);
  }
  key=role+'/'+p.key+'/'+(p.param||'');
   if(prevKey&&prevKey!==key)App.api?.cancelRouteRequests?.();
  $('#root').innerHTML=U.html`${U.raw(shell(role,p.key,p.param))}`;
  App.ui.lastKey=key;
  const d=App.routes[role][p.key];
  if(d.mount){
   const session=S().session||{},mountContext=typeof d.mountContextKey==='function'?d.mountContextKey(p.param):'';
   const mountKey=`${key}|${session.tenantId||''}|${session.userId||''}|${mountContext||''}`;
   const contextChanged=d.mountOnChange&&prevKey===key&&App.ui.lastMountKey&&App.ui.lastMountKey!==mountKey;
   if(contextChanged)App.api?.cancelRouteRequests?.();
   if(!d.mountOnChange||prevKey!==key||App.ui.lastMountKey!==mountKey){d.mount(p.param);App.ui.lastMountKey=mountKey}
  }
 }
 const v2=$('#view');if(v2&&prevKey===App.ui.lastKey)v2.scrollTop=prevTop;
 document.querySelectorAll('.chat').forEach(c=>{const state=c.id?chatTops[c.id]:null;UI.restoreChatPosition(c,prevKey===App.ui.lastKey?state:null,c.dataset.keep)});
 if(keep){const el=document.getElementById(keep.id);if(el){el.focus();try{el.setSelectionRange(keep.s,keep.e)}catch(x){}}}
 document.querySelectorAll('textarea.workshop-answer-textarea').forEach(el=>UI.fitWorkshopTextarea(el));
 App.authoringPanels?.mount();
 if(App.help&&App.ui.tour)App.help.renderTour();
 }finally{
  refreshInProgress=false;
  if(refreshPending){refreshPending=false;queueMicrotask(()=>App.refresh())}
 }
};
App.act('routeViewsRetry',async()=>{
 const role=S().session?.role;if(!ROLES.includes(role)||pendingViewRole)return;
 App.routeViewsLoadError=null;pendingViewRole=role;
 try{await App.loadRoleViews(role)}catch{}
 finally{pendingViewRole='';App.refresh()}
});

/* ---- Delegación de eventos ---- */
document.addEventListener('click',ev=>{
 const a=ev.target.closest('[data-act]');
 if(a){
  if(a.dataset.act==='ovclick'){if(ev.target===a&&App.ui.modal?.dismissible!==false)UI.close();return}
  const fn=App.acts[a.dataset.act];if(fn){ev.preventDefault();fn(a,ev)}return;
 }
 const g=ev.target.closest('[data-go]');
 if(g){ev.preventDefault();App.ui.menu=false;UI.close();const [r,k,p]=g.dataset.go.split('/');if(r==='login'){if(S().session.auth){App.go(S().session.role,'guide')}else App.refresh()}else App.go(r,k,p)}
});
document.addEventListener('keydown',ev=>{
 const tab=ev.target.closest?.('[role="tab"][data-act="tab"]');if(!tab||!['ArrowLeft','ArrowRight','Home','End'].includes(ev.key))return;
 const tabs=[...(tab.closest('[role="tablist"]')?.querySelectorAll('[role="tab"][data-act="tab"]')||[])];if(!tabs.length)return;
 const index=tabs.indexOf(tab),next=ev.key==='Home'?0:ev.key==='End'?tabs.length-1:(index+(ev.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length;
 ev.preventDefault();tabs[next].focus();tabs[next].click();
});
document.addEventListener('submit',async ev=>{
 const f=ev.target.closest('[data-submit]');if(!f)return;ev.preventDefault();
 if(f.dataset.submit==='modalSubmit'){
  const m=App.ui.modal;if(!m||!m.onSubmit)return UI.close();
  if(m.submitting||f.dataset.submitting==='true')return;
  const button=f.querySelector('[type="submit"]'),buttonLabel=button?.querySelector('span'),originalButtonLabel=buttonLabel?.textContent,closeButtons=f.querySelectorAll('[data-act="modalClose"]');
  m.submitting=true;m.submitError=null;f.dataset.submitting='true';f.setAttribute('aria-busy','true');if(button)button.disabled=true;
  if(buttonLabel)buttonLabel.textContent=m.submittingLabel||'Procesando…';
  closeButtons.forEach(control=>control.disabled=true);
  const errorRegion=f.querySelector('[data-modal-submit-error]');if(errorRegion){errorRegion.hidden=true;errorRegion.textContent=''}
  try{
   const result=await m.onSubmit(UI.formData(f),f);
   if(result!==false&&App.ui.modal===m){m.submitting=false;UI.close()}
  }
  catch(error){
   const message=error?.message||'No se pudo completar la operación.';
   if(m.confirmation){
    m.submitError=message;
    if(App.ui.modal===m){const feedback=f.querySelector('[data-modal-submit-error]');if(feedback){feedback.textContent=message;feedback.hidden=false;feedback.focus({preventScroll:true})}}
   }else if(App.ui.modal===m)UI.toast(message,'err');
  }
  finally{
   m.submitting=false;
   if(App.ui.modal===m){
    delete f.dataset.submitting;f.setAttribute('aria-busy','false');
    const currentForm=document.querySelector('#overlay form[data-submit="modalSubmit"]');
    if(currentForm){delete currentForm.dataset.submitting;currentForm.setAttribute('aria-busy','false');const currentButton=currentForm.querySelector('[type="submit"]'),currentLabel=currentButton?.querySelector('span');if(currentButton&&!m.submitDisabled)currentButton.disabled=false;if(currentLabel&&originalButtonLabel!=null)currentLabel.textContent=originalButtonLabel;currentForm.querySelectorAll('[data-act="modalClose"]').forEach(control=>control.disabled=false)}
   }
  }
  return;
 }
 const fn=App.acts[f.dataset.submit];if(fn)fn(UI.formData(f),f);
});

document.addEventListener('scroll',ev=>{
 const chat=ev.target?.matches?.('.chat[data-keep="smart"]')?ev.target:null;
 if(chat&&UI.chatAtBottom(chat))chat.dataset.scrollMode='bottom';
},true);
const markChatReading=ev=>{
 let chat=ev.target?.closest?.('.chat[data-keep="smart"]');
 if(!chat&&ev.target?.matches?.('.chat[data-keep="smart"]'))chat=ev.target;
 if(!chat)return;
 if(ev.type==='pointerdown'){
  const bounds=chat.getBoundingClientRect();
  if(ev.clientX<bounds.right-14)return;
 }
 chat.dataset.scrollMode='reading';
};
document.addEventListener('wheel',markChatReading,{capture:true,passive:true});
document.addEventListener('touchmove',markChatReading,{capture:true,passive:true});
document.addEventListener('pointerdown',markChatReading,true);
document.addEventListener('keydown',ev=>{
 if(['ArrowUp','PageUp','Home'].includes(ev.key))markChatReading(ev);
},true);
window.addEventListener('resize',()=>{
 requestAnimationFrame(()=>{
  document.querySelectorAll('.chat[data-keep="smart"]').forEach(chat=>{
   if(chat.dataset.scrollMode!=='reading'){
    chat.scrollTop=chat.scrollHeight;
    chat.dataset.scrollMode='bottom';
    if(chat.id==='ses-chat')UI.focusActiveWorkshopQuestion(chat);
   }
  });
  document.querySelectorAll('textarea.workshop-answer-textarea').forEach(el=>UI.fitWorkshopTextarea(el));
 });
});
function readVal(el){return el.type==='checkbox'?el.checked:el.type==='number'?(el.value===''?'':Number(el.value)):el.value}
document.addEventListener('input',ev=>{
 const el=ev.target;
 UI.fitWorkshopTextarea(el);
 if(el.closest('#overlay form')&&App.ui.modal?.trackDirty)App.ui.modal.dirty=true;
 if(el.dataset.bind?.startsWith('creator.'))App.ui.f.crDirty=true;
 if(el.closest('[data-authoring-workspace]')&&el.dataset.bind?.startsWith('creator.')&&(!el.dataset.live||ev.isComposing)){App.mutate(s=>U.setPath(s,el.dataset.bind,readVal(el)),true);return}
 if(el.dataset.bind&&el.dataset.live){App.mutate(s=>U.setPath(s,el.dataset.bind,readVal(el)),true);App.store.save();if(el.dataset.after&&App.acts[el.dataset.after])App.acts[el.dataset.after](el);else App.refresh()}
 else if(el.dataset.in&&App.acts[el.dataset.in])App.acts[el.dataset.in](el,ev);
});
document.addEventListener('change',ev=>{
 const el=ev.target;
 if(el.closest('#overlay form')&&App.ui.modal?.trackDirty)App.ui.modal.dirty=true;
 if(el.dataset.bind?.startsWith('creator.'))App.ui.f.crDirty=true;
 if(el.dataset.bind&&!el.dataset.live){App.mutate(s=>U.setPath(s,el.dataset.bind,readVal(el)));return}
 if(el.dataset.chg&&App.acts[el.dataset.chg])App.acts[el.dataset.chg](el,ev);
});
document.addEventListener('keydown',ev=>{
 const el=ev.target;
 if(ev.key==='Enter'&&el.dataset.submitShortcut&&(ev.ctrlKey||ev.metaKey)&&App.acts[el.dataset.submitShortcut]){ev.preventDefault();App.acts[el.dataset.submitShortcut](el,ev);return}
 if(ev.key==='Enter'&&!ev.shiftKey&&el.dataset.enter&&App.acts[el.dataset.enter]){ev.preventDefault();App.acts[el.dataset.enter](el,ev)}
 if(ev.key==='Escape'&&App.ui.modal){ev.preventDefault();if(App.ui.modal.dismissible!==false)UI.close();return}
 if(!App.ui.modal&&App.ui.menu&&document.querySelector('#side.open')){
  if(ev.key==='Escape'){ev.preventDefault();App.acts.menu();return}
  if(ev.key==='Tab'){
   const controls=[...document.querySelectorAll('#side button:not([disabled]),#side a[href]')].filter(node=>node.offsetParent!==null);
   const first=controls[0],last=controls[controls.length-1];
   if(ev.shiftKey&&document.activeElement===first){ev.preventDefault();last?.focus()}
   else if(!ev.shiftKey&&document.activeElement===last){ev.preventDefault();first?.focus()}
   return;
  }
 }
 if(ev.key==='Tab'&&App.ui.modal){
  const dialog=document.querySelector('#overlay [role="dialog"]'),focusable=[...(dialog?.querySelectorAll('button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[href],[tabindex]:not([tabindex="-1"])')||[])].filter(node=>node.offsetParent!==null);
  if(!focusable.length){ev.preventDefault();dialog?.focus();return}
  const first=focusable[0],last=focusable[focusable.length-1];
  if(ev.shiftKey&&document.activeElement===first){ev.preventDefault();last.focus()}
  else if(!ev.shiftKey&&document.activeElement===last){ev.preventDefault();first.focus()}
 }
});
window.addEventListener('hashchange',()=>{
 App.ui.menu=false;if(App.ui.modal?.workshopOrganizer)UI.close(true);
 const landing=typeof App.captureAuthLanding==='function'?App.captureAuthLanding():null;
 if(landing){
  App.ui.login.accessContext=null;App.ui.login.tenantRef=landing.tenant||App.ui.login.tenantRef||'';
  App.refresh();App.initSession().catch(()=>{});return;
 }
 App.refresh();
});

/* ---- Acciones globales ---- */
App.act('tab',el=>{App.ui.tab[el.dataset.id]=el.dataset.tab;App.refresh()});
App.act('modalClose',()=>UI.close());
App.act('menu',()=>{
 const workshopMode=!!document.querySelector('#app.workshop-mode');
 const st=document.getElementById('stage');
 const isMob=st&&st.getBoundingClientRect&&st.getBoundingClientRect().width<=860;
 if(workshopMode||isMob||App.ui.menu)App.ui.menu=!App.ui.menu;
 else App.ui.sideCollapsed=!App.ui.sideCollapsed;
 App.refresh();
 if(App.ui.menu)document.querySelector('#side [data-act="menu"]')?.focus();
 else if(workshopMode){
  const options=document.querySelector('.workshop-options');
  if(options)options.open=true;
  document.getElementById('workshop-menu-toggle')?.focus();
 }else document.getElementById('menubtn')?.focus();
});
App.act('toggleLeftPanel',()=>{App.ui.sideCollapsed=!App.ui.sideCollapsed;App.ui.menu=false;App.refresh()});
App.act('toggleFocusMode',()=>{
 App.ui.focusMode=!App.ui.focusMode;
 if(App.ui.focusMode){App.ui.sideCollapsed=true;App.ui.bannerCollapsed=true}
 else{App.ui.sideCollapsed=false}
 App.refresh();
});
App.act('logout',async ()=>{
 try {
  if (App.api && typeof App.api.post === 'function') await App.api.runAuthTransition('logout',async()=>{
   App.api.invalidateIdentityContext({broadcast:false});
   await App.api.post('/api/v1/auth/logout',{}, {noRefresh:true,noRetry:true,authPublic:true,identityTransition:true});
  });
 } catch {}
 App.store.resetDomain({navigate:false,broadcast:false,keepAuthLanding:false});
 App.api?.notifyIdentityChanged?.();
 App.ui.menu=false;
 location.hash='#/login';
});
App.act('ctxSection',el=>{if(App.creatorContext)App.creatorContext.switchSection(el.value);else App.mutate(s=>{s.ctx.sectionId=el.value})});
/* ---- Smoke test: ?smoke ---- */
App.smoke=()=>{
 const out=[];
 Object.entries(App.routes).forEach(([role,rs])=>Object.entries(rs).forEach(([k,d])=>{
  (d.smoke||[undefined]).forEach(p=>{try{const h=d.render(p);if(typeof h!=='string'||h.length<20)throw new Error('render vacío');out.push('OK   '+role+'/'+k+(p?'/'+p:''))}catch(err){out.push('FAIL '+role+'/'+k+(p?'/'+p:'')+': '+err.message+' @ '+(err.stack||'').split('\n')[1])}});
 }));
 const pre=document.createElement('pre');pre.id='smoke';pre.textContent=out.join('\n');document.body.appendChild(pre);
};

App.loadInstitutionBranding = async (force = false) => {
 const owner = S();
 const tenantId = S() && S().session && S().session.tenantId;
 if (!tenantId || !App.api || typeof App.api.get !== 'function') return false;
 const key = 'institution_branding_' + tenantId;
 const cached = App.store.server.get(key);
 if (cached.status === 'loading') return false;
 if (!force && cached.status === 'success') return true;
 if (!force && cached.status === 'error') return false;
 App.store.server.loading(key);
 try {
  const response = await App.api.get('/api/v1/settings/branding');
  if (S() !== owner || S().session?.tenantId !== tenantId) return false;
  const institution = response && response.settings;
  if (!institution) throw new Error('La institución no devolvió su configuración de marca.');
  App.mutate(s => {
   const current = s.brand || {};
   const branding = institution.branding && typeof institution.branding === 'object' ? institution.branding : {};
   const serverLangs = Array.isArray(branding.langs)
    ? [...new Set(branding.langs.filter(lang => typeof lang === 'string' && lang.trim()))]
    : [];
   const langs = serverLangs.length ? serverLangs : (Array.isArray(current.langs) && current.langs.length ? current.langs : ['es']);
   const supportedWorkshopLanguages = ['es','en','fr','pt'];
   const serverWorkshopLanguages = Array.isArray(branding.workshopLanguages)
    ? [...new Set(branding.workshopLanguages.filter(lang => supportedWorkshopLanguages.includes(lang)))]
    : (Array.isArray(current.workshopLanguages) && current.workshopLanguages.length ? current.workshopLanguages : supportedWorkshopLanguages);
   const workshopLanguages = serverWorkshopLanguages.length ? serverWorkshopLanguages : supportedWorkshopLanguages;
   const fallbackLang = langs.includes(current.uiLang) ? current.uiLang : langs[0];
   const selectedLang = key => langs.includes(branding[key]) ? branding[key] : (langs.includes(current[key]) ? current[key] : fallbackLang);
   const requestedWorkshopLang = branding.workshopLang || branding.defaultWorkshopLang || current.workshopLang || 'es';
   const workshopLang = workshopLanguages.includes(requestedWorkshopLang) ? requestedWorkshopLang : (workshopLanguages.includes('es') ? 'es' : workshopLanguages[0]);
   s.brand = {
    ...current,
    ...branding,
    academicGrouping: branding.academicGrouping === 'GRADE' ? 'GRADE' : 'FACULTY',
    langs,
    workshopLanguages,
    uiLang: selectedLang('uiLang'),
    workshopLang,
    defaultWorkshopLang: workshopLang,
    tutorLang: selectedLang('tutorLang'),
    notifLang: selectedLang('notifLang'),
    emailFooter: typeof branding.emailFooter === 'string' ? branding.emailFooter : (current.emailFooter || ''),
    name: institution.name || current.name,
    domain: institution.domain || null,
    slug: institution.slug || null
   };
   s.region = { ...s.region, ...(institution.regional || {}) };
   s.lang = s.brand.uiLang;
  }, true);
  App.store.server.set(key, institution);
  return true;
 } catch (error) {
  App.store.server.error(key, error);
  return false;
 }
};

App.initSession = async () => {
 if (typeof App.captureAuthLanding === 'function') App.captureAuthLanding();
 if (App.api && typeof App.api.loadConfig === 'function') {
  try {
   await App.api.loadConfig();
  } catch {}
 }
 if (App.api && typeof App.api.get === 'function') {
  try {
   const me = await App.api.get('/api/v1/auth/me');
   const role = me && me.role;
   if (me && me.id && me.tenantId && ROLES.includes(role)) {
    await App.loadRoleViews?.(role);
    App.mutate(s => {
     s.session.auth = true;
     s.session.role = role;
     s.session.userId = me.id;
     s.session.tenantId = me.tenantId;
     s.session.user = { ...me };
     s.tenantId = me.tenantId;
     if (!s.me) s.me = {};
     s.me[role] = me.id;
     const user = s.users.find(row => row.id === me.id) || { id: me.id };
     Object.assign(user, { name: me.name || `Usuario ${role}`, role, email: me.email || '' });
     if (!s.users.includes(user)) s.users.push(user);
     delete s.bootstrapError;
    }, true);
    if (App.ui.authLanding) {
     App.ui.login.tenantRef=App.ui.authLanding.tenant||App.ui.login.tenantRef||'';
     await App.prepareLoginContext?.();
    } else await App.loadInstitutionBranding(); // La marca no bloquea el inicio de sesión.
    if (!App.ui.authLanding && !/^#\/(admin|docente|estudiante)/.test(location.hash)) {
     location.hash = '#/' + role + '/' + App.START[role];
    }
    App.refresh();
    return true;
   }
   throw new Error('La identidad autenticada no incluye un usuario, tenant y rol válidos.');
  } catch (error) {
   App.mutate(s => {
    s.session.auth = false;
    s.session.user = null;
    if (error && error.status !== 401) s.bootstrapError = error.message || 'No se pudo conectar con el servicio de acceso.';
   }, true);
  }
 }
 if (App.ui.login && !App.ui.login.accessContext) await App.prepareLoginContext?.();
 App.mutate(s => {
  s.session.auth = false;
  s.session.user = null;
 }, true);
 App.refresh();
 return false;
};

window.addEventListener('error',ev=>{try{UI.toast('Error: '+ev.message,'err')}catch(x){}});
App.store.load();
if(!location.hash)location.hash='#/login';
if(S().session.auth&&!/^#\/(admin|docente|estudiante)/.test(location.hash))location.hash='#/'+S().session.role+'/'+App.START[S().session.role];
App.refresh();
App.initSession().catch(()=>{});
if(/smoke/.test(location.search))App.smoke();
})();
