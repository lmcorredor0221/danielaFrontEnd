/* Distribución visual de autoría. Nunca modifica el borrador ni llama a la API. */
(()=>{
const ids=['editor','config'],labels={editor:'Editor',config:'Configuración'},e=U.esc;
let observer=null,observedRoot=null,resizeFrame=null;
function identity(){
 const s=App.S(),c=s.creator||{},session=s.session||{};
 const scope=JSON.stringify([session.tenantId||s.tenantId,session.userId,c.step]);
 return {scope,key:JSON.stringify([scope,c.draftId||'new'])};
}
function profile(root){
 const view=document.getElementById('view'),style=view?getComputedStyle(view):null;
 const width=root?.clientWidth||Math.min(1180,view?view.clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight):innerWidth);
 return width<940?'compact':'wide';
}
function context(){
 const {scope,key}=identity();
 const states=App.ui.authoringPanels||(App.ui.authoringPanels={});
 if(!states[key])states[key]={scope,key,profiles:{},focused:null,positions:{},details:{},phases:{}};
 states[key].phases=states[key].phases||{};
 return states[key];
}
function visibility(state,size){
 state.profiles[size]=App.store.ui.panelVisibility(state.scope,size,false);
 return state.focused?{editor:state.focused==='editor',config:state.focused==='config'}:state.profiles[size];
}
function panel(root,id){return root.querySelector('#authoring-panel-'+id)}
function remember(root,state){
 const view=document.getElementById('view');if(!view)return;
 for(const id of ids){
  const node=panel(root,id);if(!node||node.hidden)continue;
  const candidates=[...node.querySelectorAll('[data-work-anchor],[data-bind],[data-in],.cfgrow')];
  const top=view.getBoundingClientRect().top+(root.querySelector('.authoring-panel-toolbar')?.offsetHeight||0);
  const available=candidates.filter(el=>el.getBoundingClientRect().bottom>top);
  const anchor=available.sort((a,b)=>Math.abs(a.getBoundingClientRect().top-top)-Math.abs(b.getBoundingClientRect().top-top))[0]||node;
  if(anchor===node)state.positions[id]={scroll:view.scrollTop};
  else state.positions[id]={scroll:view.scrollTop,index:candidates.indexOf(anchor),key:anchor.dataset.workAnchor||anchor.dataset.bind||anchor.dataset.in||'',offset:anchor.getBoundingClientRect().top-view.getBoundingClientRect().top,tab:root.dataset.panelTab};
  state.details[id]={tab:root.dataset.panelTab,values:[...node.querySelectorAll('details')].map(el=>el.open)};
 }
}
function restorePosition(root,state,id){
 const pos=state.positions[id],view=document.getElementById('view'),node=panel(root,id);
 if(!view||!node)return;
 if(pos){
  const candidates=[...node.querySelectorAll('[data-work-anchor],[data-bind],[data-in],.cfgrow')];
  const target=candidates.find(el=>pos.key&&(el.dataset.workAnchor||el.dataset.bind||el.dataset.in)===pos.key)||(!pos.key?candidates[pos.index]:null);
  if(target&&(!pos.tab||pos.tab===root.dataset.panelTab))view.scrollTop+=target.getBoundingClientRect().top-view.getBoundingClientRect().top-pos.offset;
  else view.scrollTop=pos.scroll;
 }
 node.focus({preventScroll:true});
}
function apply(root){
 if(!root?.isConnected)return;
 const state=context(),size=profile(root),visible=visibility(state,size),focused=document.activeElement;
 root.dataset.profile=size;root.dataset.visible=ids.filter(id=>visible[id]).join('-')||'none';
 for(const id of ids){
  const node=panel(root,id),toggle=root.querySelector('[data-panel-toggle="'+id+'"]');
  if(!visible[id]&&node.contains(focused)){
   const visibleToggle=[...root.querySelectorAll('[data-panel-toggle="'+id+'"]')].find(button=>button.getClientRects().length);
   (visibleToggle||root.querySelector('[data-panel-view="'+id+'"]'))?.focus({preventScroll:true});
  }
  node.hidden=!visible[id];
  if(toggle){toggle.setAttribute('aria-expanded',String(visible[id]));toggle.textContent=(visible[id]?'Ocultar ':'Mostrar ')+labels[id].toLowerCase()}
  const expand=node.querySelector('[data-act="crPanelExpand"]');
  expand.textContent=state.focused===id?'Restaurar vista anterior':'Ampliar panel';
  expand.setAttribute('aria-label',state.focused===id?'Restaurar vista anterior':'Ampliar '+labels[id].toLowerCase());
 }
 root.querySelectorAll('[data-panel-view]').forEach(button=>button.setAttribute('aria-pressed',String(
  button.dataset.panelView==='both'?visible.editor&&visible.config:
  button.dataset.panelView==='editor'?visible.editor&&!visible.config:
  visible.config&&!visible.editor
  )));
 root.querySelector('.authoring-panels-empty').hidden=visible.editor||visible.config;
 root.querySelector('[data-act="crPanelRestore"]').hidden=!state.focused;
}
function persist(state,size){App.store.ui.savePanelVisibility(state.scope,size,state.profiles[size])}
function change(action,id){
 const root=document.querySelector('[data-authoring-workspace]');if(!root||App.ui.modal)return;
 const state=context(),size=profile(root),visible={...visibility(state,size)};
 remember(root,state);
 if(action==='expand'){state.focused=state.focused===id?null:id}
 else if(action==='restore'){state.focused=null}
 else if(action==='view'){
  state.focused=null;
  state.profiles[size]=id==='both'?{editor:true,config:true}:{editor:id==='editor',config:id==='config'};
  persist(state,size);
 }
 else if(action==='none'){
  state.focused=null;state.profiles[size]={editor:false,config:false};persist(state,size);
 }
 else{
  state.focused=null;
  state.profiles[size]=action==='both'?{editor:true,config:true}:{...visible,[id]:action==='show'?true:!visible[id]};
  persist(state,size);
 }
 apply(root);
 if(action==='toggle'&&!visibility(state,size)[id])root.querySelector('[data-panel-view="'+id+'"]')?.focus({preventScroll:true});
 else if(action==='expand'&&state.focused)restorePosition(root,state,id);
 else if(id&&visibility(state,size)[id])restorePosition(root,state,id);
 else if(action==='restore'||action==='both')root.querySelector('[data-panel-toggle="editor"]').focus({preventScroll:true});
}
App.authoringPanels={
 header(id){return `<div class="authoring-panel-heading-actions"><button type="button" class="btn sec sm" data-act="crPanelToggle" data-panel="${id}" aria-controls="authoring-panel-${id}" aria-label="Ocultar ${labels[id].toLowerCase()}">Ocultar panel</button><button type="button" class="btn sec sm" data-act="crPanelExpand" data-panel="${id}" aria-label="Ampliar ${labels[id].toLowerCase()}">Ampliar panel</button></div>`},
 phaseExpanded(key){const phases=context().phases;return Object.prototype.hasOwnProperty.call(phases,key)?phases[key]!==false:true},
 togglePhase(key){const state=context(),phases=state.phases;(Object.prototype.hasOwnProperty.call(phases,key)?phases[key]!==false:true)?phases[key]=false:phases[key]=true;return phases[key]},
 render({editor,config,actions,issueCount}){
  const state=context(),size=profile(),visible=visibility(state,size);
  return `<div class="authoring-workspace" data-authoring-workspace data-panel-context="${e(state.key)}" data-panel-tab="${e(App.ui.tab.crpt||'phases')}" data-profile="${size}" data-visible="${ids.filter(id=>visible[id]).join('-')||'none'}">
   <div class="authoring-panel-toolbar">
    <span class="authoring-view-label">VISTA</span>
    <div class="authoring-view-segment" role="group" aria-label="Vista del taller">
     <button type="button" class="btn sec sm" data-act="crPanelView" data-panel-view="editor" aria-pressed="${visible.editor&&!visible.config}">Editor del taller</button>
     <button type="button" class="btn sec sm" data-act="crPanelView" data-panel-view="config" aria-pressed="${visible.config&&!visible.editor}">Configuración</button>
     <button type="button" class="btn sec sm" data-act="crPanelView" data-panel-view="both" aria-pressed="${visible.editor&&visible.config}">Ver ambos</button>
    </div>
    <details class="authoring-view-options">
     <summary class="btn sec sm">Opciones de vista</summary>
     <div class="authoring-view-options-menu" role="group" aria-label="Más opciones de vista">
      <button type="button" class="btn sec sm" data-act="crPanelToggle" data-panel="editor" data-panel-toggle="editor" aria-controls="authoring-panel-editor" aria-expanded="${visible.editor}">${visible.editor?'Ocultar':'Mostrar'} editor</button>
      <button type="button" class="btn sec sm" data-act="crPanelToggle" data-panel="config" data-panel-toggle="config" aria-controls="authoring-panel-config" aria-expanded="${visible.config}">${visible.config?'Ocultar':'Mostrar'} configuración</button>
      <button type="button" class="btn sec sm" data-act="crPanelNone">Ocultar ambos paneles</button>
      <button type="button" class="btn sec sm" data-act="crPanelRestore" ${state.focused?'':'hidden'}>Restaurar vista anterior</button>
     </div>
    </details>
   </div>
   <div class="authoring-panels-empty callout" ${visible.editor||visible.config?'hidden':''}><div>Los paneles están ocultos. Usa «Mostrar editor», «Mostrar configuración» o «Ver ambos» para continuar.</div></div>
   <div class="authoring-panels-grid"><section id="authoring-panel-editor" class="authoring-panel" tabindex="-1" aria-label="Editor de taller" ${visible.editor?'':'hidden'}>${editor}</section><section id="authoring-panel-config" class="authoring-panel" tabindex="-1" aria-label="Configuración del taller" ${visible.config?'':'hidden'}>${config}</section></div>
   <div class="creator-savebar">${actions}<div class="creator-pending-summary">${issueCount?`<button type="button" class="btn sec sm" data-act="crPanelPending">Ver pendientes y advertencias (${Number(issueCount)})</button>`:'<small class="mut">Sin pendientes ni advertencias.</small>'}</div></div>
  </div>`;
 },
 capture(){const root=document.querySelector('[data-authoring-workspace]'),state=context();if(root&&root.dataset.panelContext===state.key)remember(root,state)},
 // UI.field emits adjacent label and control nodes. Associate only single
 // fields in the authoring route, respecting explicit names and composite widgets.
 labelFields(scope){
  if(!scope||!document.querySelector('.d7'))return;
  let next=0;
  for(const label of scope.querySelectorAll('.field > label:not([for])')){
   const control=label.nextElementSibling;
   if(!control?.matches('select,textarea,input:not([type=hidden])')||
      label.querySelector('input,select,textarea')||control.labels?.length)continue;
   if(!control.id){
    const prefix=scope.id==='overlay'?'cr-dialog-field-':'cr-panel-field-';
    let id;
    do{id=prefix+(++next)}while(document.getElementById(id));
    control.id=id;
   }
   label.htmlFor=control.id;
  }
 },
 mount(){
  const root=document.querySelector('[data-authoring-workspace]');
  App.authoringPanels.labelFields(document.querySelector('.d7'));
  if(observedRoot!==root){
   observer?.disconnect();if(resizeFrame)cancelAnimationFrame(resizeFrame);observedRoot=root;
   if(root){let lastWidth=root.clientWidth;observer=new ResizeObserver(()=>{
    const width=root.clientWidth;if(width===lastWidth)return;lastWidth=width;
    if(resizeFrame)cancelAnimationFrame(resizeFrame);resizeFrame=requestAnimationFrame(()=>{resizeFrame=null;apply(root)});
   });observer.observe(root)}
  }
  if(!root)return;
  const state=context();
  for(const id of ids)panel(root,id).querySelectorAll('details').forEach((el,i)=>{const saved=state.details[id];if(saved?.tab===root.dataset.panelTab&&saved.values[i]!==undefined)el.open=saved.values[i]});
  apply(root);
 }
};
App.act('crPanelView',el=>change('view',el.dataset.panelView));
App.act('crPanelNone',el=>{change('none');el.closest('details')?.removeAttribute('open')});
App.act('crPanelToggle',el=>{change('toggle',el.dataset.panel);el.closest('details')?.removeAttribute('open')});
App.act('crPanelExpand',el=>change('expand',el.dataset.panel));
App.act('crPanelRestore',el=>{change('restore');el.closest('details')?.removeAttribute('open')});
App.act('crPanelBoth',()=>change('both'));
App.act('crPhaseToggle',el=>{App.authoringPanels.togglePhase(el.dataset.phaseKey);App.refresh()});
App.act('crPanelPending',()=>{
 change('show','config');const node=document.getElementById('creator-pending');
 if(node){node.focus({preventScroll:true});node.scrollIntoView({block:'center',behavior:'instant'})}
});
})();
