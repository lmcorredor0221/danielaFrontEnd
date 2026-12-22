/* Librería de componentes UI (devuelven HTML). Sin estado propio salvo App.ui. */
(()=>{
const e=U.esc;
const IC={
home:'M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z|M9 22V12h6v10',
bell:'M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9|M13.7 21a2 2 0 0 1-3.4 0',
check:'M20 6L9 17l-5-5',x:'M18 6L6 18M6 6l12 12',plus:'M12 5v14M5 12h14',
edit:'M12 20h9|M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z',
trash:'M3 6h18|M8 6V4h8v2|M19 6l-1 14H6L5 6',
send:'M22 2L11 13|M22 2l-7 20-4-9-9-4z',
user:'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2|M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8',
users:'M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2|M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8|M23 21v-2a4 4 0 0 0-3-3.9|M16 3.1a4 4 0 0 1 0 7.8',
book:'M4 19.5A2.5 2.5 0 0 1 6.5 17H20V2H6.5A2.5 2.5 0 0 0 4 4.5z|M4 19.5V22h16',
chat:'M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z',
chart:'M18 20V10|M12 20V4|M6 20v-6',
shield:'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z',
key:'M21 2l-2 2m-7.6 7.6a5.5 5.5 0 1 1-7.8 7.8 5.5 5.5 0 0 1 7.8-7.8z|M15.5 7.5l3 3L22 7l-3-3',
grid:'M3 3h7v7H3z|M14 3h7v7h-7z|M14 14h7v7h-7z|M3 14h7v7H3z',
drop:'M12 2.7l5.7 5.6a8 8 0 1 1-11.4 0z',
scale:'M12 3v18|M5 21h14|M3 7h18|M6 7l-3 7a3 3 0 0 0 6 0z|M18 7l-3 7a3 3 0 0 0 6 0z',
eye:'M1 12s4-8 11-8 11 8 11 8-4 8-11 8S1 12 1 12z|M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6',
pause:'M6 4h4v16H6z|M14 4h4v16h-4z',play:'M5 3l14 9-14 9z',
bulb:'M9 18h6|M10 22h4|M12 2a7 7 0 0 0-4 12.7c.6.5 1 1.3 1 2.3h6c0-1 .4-1.8 1-2.3A7 7 0 0 0 12 2z',
flag:'M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z|M4 22v-7',
logout:'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4|M16 17l5-5-5-5|M21 12H9',
menu:'M3 12h18M3 6h18M3 18h18',
upload:'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4|M17 8l-5-5-5 5|M12 3v12',
globe:'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z|M2 12h20|M12 2a15 15 0 0 1 0 20 15 15 0 0 1 0-20',
mail:'M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z|M22 6l-10 7L2 6',
clock:'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z|M12 6v6l4 2',
alert:'M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z|M12 9v4|M12 17h.01',
chev:'M9 18l6-6-6-6',search:'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16z|M21 21l-4.3-4.3',
refresh:'M23 4v6h-6|M1 20v-6h6|M3.5 9a9 9 0 0 1 14.9-3.4L23 10|M1 14l4.6 4.4A9 9 0 0 0 20.5 15',
compass:'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z|M16.2 7.8l-2.1 6.3-6.3 2.1 2.1-6.3z',
file:'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z|M14 2v6h6',
spark:'M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z',
lock:'M5 11h14v10H5z|M8 11V7a4 4 0 0 1 8 0v4',
layers:'M12 2L2 7l10 5 10-5z|M2 17l10 5 10-5|M2 12l10 5 10-5',
copy:'M9 9h11v11H9z|M5 15H4V4h11v1',
link:'M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7|M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7',
info:'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z|M12 16v-4|M12 8h.01'
};
const LEVELS=[
 {n:'Evidencia insuficiente',s:'Insuficiente',k:'gr'},
 {n:'En desarrollo',s:'En desarrollo',k:'warn'},
 {n:'Logro demostrado bajo ciertas condiciones',s:'Con apoyo',k:'info'},
 {n:'Logro demostrado de forma independiente',s:'Independiente',k:'ok'}];

function captureModalState(modal){
 const dialog=document.querySelector('#overlay [role="dialog"]');if(!modal||!dialog)return;
 const counts=new Map(),controls=[...dialog.querySelectorAll('input[name],textarea[name],select[name]')].map(el=>{
  const occurrence=counts.get(el.name)||0;counts.set(el.name,occurrence+1);
  return {name:el.name,occurrence,type:el.type||el.tagName.toLowerCase(),value:el.value,checked:el.type==='checkbox'||el.type==='radio'?el.checked:undefined,selected:el.multiple?[...el.selectedOptions].map(option=>option.value):undefined};
 }).filter(entry=>entry.type!=='file');
 const focused=document.activeElement;let focus=null;
 if(dialog.contains(focused)){
  const name=focused.name||'',act=focused.dataset?.act||'',key=name||act||focused.id||'';
  if(key){const peers=name?[...dialog.querySelectorAll('input[name],textarea[name],select[name]')].filter(el=>el.name===name):act?[...dialog.querySelectorAll('[data-act]')].filter(el=>el.dataset.act===act):[...dialog.querySelectorAll('#'+CSS.escape(focused.id))];const focusIndex=peers.indexOf(focused);focus={name,act,id:focused.id||'',occurrence:Math.max(0,focusIndex)};try{focus.selectionStart=focused.selectionStart;focus.selectionEnd=focused.selectionEnd}catch{}}
 }
 modal.stackState={controls,scrollTop:dialog.querySelector('.mb')?.scrollTop||0,details:[...dialog.querySelectorAll('details')].map((el,index)=>({index,key:el.dataset.detailKey||'',open:el.open})),focus};
}

function restoreModalState(modal,dialog){
 const state=modal?.stackState;if(!state||!dialog)return;
 const grouped=new Map();for(const el of dialog.querySelectorAll('input[name],textarea[name],select[name]')){const list=grouped.get(el.name)||[];list.push(el);grouped.set(el.name,list)}
 for(const entry of state.controls||[]){const el=grouped.get(entry.name)?.[entry.occurrence];if(!el)continue;if(entry.checked!==undefined)el.checked=entry.checked;else if(el.multiple&&entry.selected)for(const option of el.options)option.selected=entry.selected.includes(option.value);else el.value=entry.value}
 for(const entry of state.details||[]){const details=entry.key?dialog.querySelectorAll('details[data-detail-key]'):dialog.querySelectorAll('details'),el=entry.key?[...details].find(node=>node.dataset.detailKey===entry.key):details[entry.index];if(el)el.open=entry.open}
 let focus=null;if(state.focus){if(state.focus.name)focus=grouped.get(state.focus.name)?.[state.focus.occurrence];if(!focus&&state.focus.act)focus=[...dialog.querySelectorAll('[data-act]')].filter(el=>el.dataset.act===state.focus.act)[state.focus.occurrence];if(!focus&&state.focus.id)focus=dialog.querySelector('#'+CSS.escape(state.focus.id))}
 if(focus?.isConnected){focus.focus({preventScroll:true});if(Number.isInteger(state.focus.selectionStart)&&typeof focus.setSelectionRange==='function')try{focus.setSelectionRange(state.focus.selectionStart,state.focus.selectionEnd)}catch{}}
 const body=dialog.querySelector('.mb');if(body)body.scrollTop=state.scrollTop;
 delete modal.stackState;
}

/* Gestor centralizado de identidad visual de Daniela (9 variantes coherentes por rol multi-agente y stickers de chat) */
const DANIELA_VARIANTS={
 warm:{src:'img/daniela-warm.jpg',fb:'img/daniela-warm.jpg',label:'Daniela · Bienvenida',sub:'Acompañamiento cálido e inicio de sesión',border:'#2563eb'},
 authoring:{src:'img/daniela-author.png',fb:'img/daniela-warm.jpg',label:'Daniela · AuthoringAgent',sub:'Co-piloto de diseño pedagógico docente',border:'#2563eb'},
 tutor:{src:'img/daniela-tutor.jpg',fb:'img/daniela-tutor.jpg',label:'Daniela · TutorAgent (d.)',sub:'Tutora socrática 24/7 en vivo',border:'#0ea5e9'},
 thinking:{src:'img/daniela-thinking.png',fb:'img/daniela-tutor.jpg',label:'Daniela · Escucha Socrática',sub:'Analizando tu razonamiento paso a paso',border:'#0284c7'},
 celebrate:{src:'img/daniela-celebrate.png',fb:'img/daniela-warm.jpg',label:'¡Paso superado!',sub:'Logro verificado por Daniela',border:'#10b981'},
 hint:{src:'img/daniela-hint.png',fb:'img/daniela-tutor.jpg',label:'Pista Socrática',sub:'Guía orientadora de Daniela',border:'#f59e0b'},
 trophy:{src:'img/daniela-trophy.png',fb:'img/daniela-celebrate.png',label:'¡Taller Completado!',sub:'Insignia de dominio alcanzada',border:'#eab308'},
 evaluator:{src:'img/daniela-evaluator.png',fb:'img/daniela-warm.jpg',label:'Daniela · EvaluatorAgent',sub:'Pre-evaluación por rúbrica analítica',border:'#6366f1'},
 analytics:{src:'img/daniela-analytics.png',fb:'img/daniela-warm.jpg',label:'Daniela · InsightAgent',sub:'Detección de brechas y recomendaciones',border:'#0d9488'}
};
// Keep image fallbacks compatible with the strict script-src-attr CSP.
document.addEventListener('error',event=>{
 const image=event.target;
 if(image?.tagName!=='IMG'||!image.dataset?.fallbackSrc||image.dataset.fallbackAttempted==='1')return;
 image.dataset.fallbackAttempted='1';
 image.src=image.dataset.fallbackSrc;
},true);

window.UI={
 LEVELS,
 DANIELA_VARIANTS,
 workshopMessage({label='Tú',metadata='',bodyHtml='' }={}){
  return `<div class="msg me workshop-message"><div class="workshop-message-head"><strong>${e(label)}</strong>${metadata?`<span>${e(metadata)}</span>`:''}</div><div class="workshop-message-body">${bodyHtml}</div></div>`;
 },
 chatAtBottom(id,tolerance=48){
  const chat=typeof id==='string'?document.getElementById(id):id;return !chat||chat.scrollHeight-chat.clientHeight-chat.scrollTop<=tolerance;
 },
 chatPosition(chat){
  if(typeof chat==='string')chat=document.getElementById(chat);
  return chat?{top:chat.scrollTop,atBottom:UI.chatAtBottom(chat)}:null;
 },
 restoreChatPosition(chat,state,mode=''){
  if(!chat)return;
  if(mode==='1'&&state)chat.scrollTop=state.top;
  else if(mode==='smart'&&state)chat.scrollTop=state.atBottom?chat.scrollHeight:state.top;
  else chat.scrollTop=chat.scrollHeight;
  chat.dataset.scrollMode=UI.chatAtBottom(chat)?'bottom':'reading';
  if(chat.id==='ses-chat')requestAnimationFrame(()=>UI.focusActiveWorkshopQuestion(chat));
 },
 focusActiveWorkshopQuestion(chat){
  const stageWidth=document.getElementById('stage')?.getBoundingClientRect().width||innerWidth;
  if(!chat||chat.dataset.scrollMode==='reading')return;
  const graph=chat.querySelector('.function-material, [data-act="sesRevealGraph"]');
  if(!graph&&stageWidth>860)return;
  const question=graph?.closest('.msg')||chat.querySelector('[data-current-question="1"]');
  if(graph&&question?.nextElementSibling)return;
  if(!question||question.getBoundingClientRect().height<=chat.clientHeight)return;
  const chatTop=chat.getBoundingClientRect().top;
  const anchor=graph&&question.querySelector('.workshop-message-body')||question;
  const questionTop=anchor.getBoundingClientRect().top-chatTop+chat.scrollTop;
  chat.scrollTop=Math.max(0,questionTop-4);
  chat.dataset.scrollMode='reading';
 },
 fitWorkshopTextarea(el){
  if(!el||!el.matches?.('textarea.workshop-answer-textarea'))return;
  el.style.height='auto';
  const css=getComputedStyle(el),min=parseFloat(css.minHeight)||76,max=parseFloat(css.maxHeight)||240;
  el.style.height=`${Math.max(min,Math.min(el.scrollHeight,max))}px`;
  el.style.overflowY=el.scrollHeight>max?'auto':'hidden';
 },
 daniela(kind='tutor',o={}){
  const v=DANIELA_VARIANTS[kind]||DANIELA_VARIANTS.tutor;
  const sz=o.size==='sm'?28:o.size==='lg'?56:o.size==='xl'?72:o.size==='sticker'?48:38;
  const radius=o.sticker||['celebrate','hint','trophy','thinking'].includes(kind)?'12px':'50%';
  const fallback=v.fb!==v.src?` data-fallback-src="${e(v.fb)}"`:'';
  return `<img src="${e(v.src)}"${fallback} alt="${o.decorative?'':e(v.label)}"${o.decorative?' aria-hidden="true"':''} title="${e(v.label+' — '+v.sub)}" style="width:${sz}px;height:${sz}px;border-radius:${radius};object-fit:cover;object-position:top center;border:2px solid ${o.border||v.border};flex-shrink:0;background:#f8fafc;${o.style||''}">`;
 },
 danielaIdentity(kind='tutor',label='',o={}){
  const v=DANIELA_VARIANTS[kind]||DANIELA_VARIANTS.tutor;
  return `<span class="daniela-identity${o.className?` ${e(o.className)}`:''}"${o.style?` style="${e(o.style)}"`:''}>${UI.daniela(kind,{size:o.size||'sm',decorative:true})}<span>${e(label||v.label)}</span></span>`;
 },
 danielaSticker(kind='celebrate',caption=''){
  const v=DANIELA_VARIANTS[kind]||DANIELA_VARIANTS.celebrate;
  const bg=kind==='celebrate'?'#dcfce7':kind==='hint'?'#fef3c7':kind==='trophy'?'#fef9c3':kind==='thinking'?'#e0f2fe':'#e0e7ff';
  const col=kind==='celebrate'?'#065f46':kind==='hint'?'#92400e':kind==='trophy'?'#854d0e':kind==='thinking'?'#075985':'#3730a3';
  return `<div style="display:inline-flex;align-items:center;gap:8px;background:${bg};border:1px solid ${v.border};border-radius:12px;padding:4px 10px 4px 5px;margin-bottom:6px;box-shadow:0 2px 6px rgba(15,23,42,.06)">
   ${UI.daniela(kind,{size:'sticker',sticker:true,decorative:true})}
   <div style="line-height:1.2"><div style="font-size:11px;font-weight:800;color:${col};text-transform:uppercase;letter-spacing:.03em">${e(caption||v.label)}</div><div style="font-size:10.5px;color:${col};opacity:.85">${e(v.sub)}</div></div>
  </div>`;
 },
 i(n,s=18){return `<svg class="ic" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${(IC[n]||'').split('|').map(d=>`<path d="${d}"/>`).join('')}</svg>`},
 btn(label,act,o={}){
  const d=Object.entries(o.data||{}).map(([k,v])=>` data-${k}="${e(v)}"`).join('');
  return `<button type="${o.type||'button'}" class="btn ${o.kind||''} ${o.size||''}"${act?` data-act="${act}"`:''}${d}${o.title?` title="${e(o.title)}" aria-label="${e(o.title)}"`:''}${o.disabled||o.dis?' disabled':''}>${o.icon?UI.i(o.icon,o.size==='sm'?14:16):''}${label?`<span>${label}</span>`:''}</button>`},
 tag(t,k=''){return `<span class="tag ${k}">${t}</span>`},
 levelTag(n,pending){const L=LEVELS[n];return L?`<span class="tag ${L.k}" title="${e(L.n)}">${pending?'Propuesta IA · ':''}${L.s}</span>`:`<span class="tag gr">Sin evidencia</span>`},
 lvl(n,pending){return `<span class="lvl ${pending?'pend':''}" title="${n==null?'Sin evidencia':LEVELS[n].n}">${[0,1,2].map(i=>`<i class="${n!=null&&i<n?'f':''}"></i>`).join('')}</span>`},
 bar(p,k='',name='Progreso'){return `<div class="bar ${k}" role="progressbar" aria-label="${e(name)}" aria-valuenow="${Math.round(p)}"><i style="width:${Math.max(0,Math.min(100,p))}%"></i></div>`},
 avatar(n,sm){return `<span class="avatar ${sm?'sm':''}" aria-hidden="true">${e(U.initials(n))}</span>`},
 card(title,body,o={}){return `<section class="card ${o.cls||''}">${title||o.actions?`<div class="chead">${title?`<h3>${title} <i class="hbadge" aria-hidden="true">ⓘ</i></h3>`:''}${o.sub?`<span class="sub">${o.sub}</span>`:''}<span class="sp"></span>${o.actions||''}</div>`:''}${o.bodyClass?`<div class="${o.bodyClass}">${body}</div>`:body}</section>`},
 kpi(label,value,o={}){return `<div class="card kpi"><div class="l">${label} <i class="hbadge" aria-hidden="true">ⓘ</i></div><div class="v">${value}</div>${o.delta?`<div class="d ${o.up===false?'down':'up'}">${o.delta}</div>`:''}${o.foot?`<small>${o.foot}</small>`:''}</div>`},
 page(title,sub,body,actions='',options={}){const bn=options.banner===false?'':window.App&&App.help?App.help.pageBanner():'';const pageHead=options.compact?'':`<div class="pagehead"><div><h1>${title}</h1>${sub?`<p>${sub}</p>`:''}</div><span class="sp"></span>${actions}</div>`;return `<div class="page${options.className?` ${options.className}`:''}">${bn}${pageHead}${body}</div>`},
 empty(msg,icon='file'){return `<div class="empty">${UI.i(icon,32)}<div>${msg}</div></div>`},
 loading(msg='Cargando…'){return `<div class="empty" role="status" aria-live="polite">${UI.i('clock',24)}<div>${e(msg)}</div></div>`},
 callout(msg,k='',icon='info'){return `<div class="callout ${k}">${UI.i(icon,16)}<div>${msg}</div></div>`},
 field(label,control,hint,controlId){return `<div class="field"><label${controlId?` for="${e(controlId)}"`:''}>${label}</label>${control}${hint?`<small>${hint}</small>`:''}</div>`},
 input(name,val,o={}){const bind=o.bind?` data-bind="${o.bind}"${o.live?' data-live="1"':''} id="b-${o.bind}"`:'';return `<input name="${name}" type="${o.type||'text'}" value="${e(val)}"${o.ph?` placeholder="${e(o.ph)}"`:''}${o.req?' required':''}${o.min!=null?` min="${o.min}"`:''}${o.max!=null?` max="${o.max}"`:''}${o.step!=null?` step="${o.step}"`:''}${o.dis?' disabled':''}${bind}${o.id&&!o.bind?` id="${o.id}"`:''}>`},
 area(name,val,o={}){const bind=o.bind?` data-bind="${o.bind}"${o.live?' data-live="1"':''} id="b-${o.bind}"`:'';return `<textarea name="${name}" rows="${o.rows||3}"${o.ph?` placeholder="${e(o.ph)}"`:''}${bind}${o.id&&!o.bind?` id="${o.id}"`:''}>${e(val)}</textarea>`},
 sel(name,opts,val,o={}){const bind=o.bind?` data-bind="${o.bind}" id="b-${o.bind}"`:'';const chg=o.chg?` data-chg="${o.chg}"${o.data?Object.entries(o.data).map(([k,v])=>` data-${k}="${e(v)}"`).join(''):''}`:'';return `<select name="${name}"${o.ariaLabel?` aria-label="${e(o.ariaLabel)}"`:''}${bind}${chg}${o.dis?' disabled':''}${o.id?` id="${o.id}"`:''}>${opts.map(x=>`<option value="${e(x[0])}"${String(x[0])===String(val)?' selected':''}>${e(x[1])}</option>`).join('')}</select>`},
 sw(name,on,o={}){const chg=o.chg?` data-chg="${o.chg}"${o.data?Object.entries(o.data).map(([k,v])=>` data-${k}="${e(v)}"`).join(''):''}`:'';const bind=o.bind?` data-bind="${o.bind}"`:'';return `<label class="sw"><input type="checkbox" name="${name}"${on?' checked':''}${chg}${bind} aria-label="${e(o.label||name)}"><span></span></label>`},
 tabs(id,items,def){const cur=UI.tabOf(id,def);return `<div class="tabs" role="tablist">${items.map(t=>`<button class="tab ${t.k===cur?'on':''}" id="${id}-tab-${t.k}" aria-selected="${t.k===cur}" tabindex="${t.k===cur?'0':'-1'}" role="tab" data-act="tab" data-id="${id}" data-tab="${t.k}">${t.l}${t.n!=null?` <span class="tag gr">${t.n}</span>`:''}</button>`).join('')}</div>`},
 tabOf(id,def){return App.ui.tab[id]||def},
 barChart(data){const mx=Math.max(...data.map(d=>d.v),1);return `<div class="barchart">${data.map(d=>`<div class="b" title="${e(d.l)}: ${d.v}"><span>${d.v}</span><i style="height:${d.v/mx*85}%"></i><span>${e(d.l)}</span></div>`).join('')}</div>`},
 stack(parts){const t=U.sum(parts.map(p=>p.v))||1;return `<div class="stackbar">${parts.map(p=>`<i style="width:${p.v/t*100}%;background:${p.c}" title="${e(p.l)} ${p.v}%">${p.v>=8?p.v+'%':''}</i>`).join('')}</div>`},

 /* Modal / drawer: se renderizan en #overlay (fuera de la vista, así sobreviven a refresh()). */
 modal(o){
  if(!App.ui.modal&&document.activeElement&&!document.getElementById('overlay')?.contains(document.activeElement))App.ui.modalReturnFocus=document.activeElement;
  if(App.ui.modal&&!o.returnModal&&o.stack){captureModalState(App.ui.modal);o.returnModal=App.ui.modal;o.returnFocus=document.activeElement;delete o.stack}
  App.ui.modal=o;UI.renderOverlay()
 },
 drawer(o){UI.modal(Object.assign({side:true},o))},
 close(force=false){
  const closing=App.ui.modal;if(!closing)return;
  if(!force&&closing.submitting)return false;
  if(!force&&closing.dirty){
   if(typeof closing.onRequestClose==='function'){closing.onRequestClose();return}
   if(closing.trackDirty){UI.confirm('Hay cambios sin aplicar. ¿Descartarlos?',()=>{UI.close(true);UI.close(true)},{title:'Descartar cambios',ok:'Descartar',danger:true});return}
  }
  if(closing.returnModal){App.ui.modal=closing.returnModal;UI.renderOverlay();const target=closing.returnFocus;if(target?.isConnected)target.focus();return}
  App.ui.modal=null;UI.renderOverlay();const target=App.ui.modalReturnFocus;App.ui.modalReturnFocus=null;if(target?.isConnected)target.focus();if(typeof closing.onClosed==='function')closing.onClosed()
 },
 renderOverlay(){
  const m=App.ui.modal,ov=document.getElementById('overlay');
  if(!m){ov.innerHTML='';return}
  const descriptionAttr=m.descriptionId?U.raw(`aria-describedby="${e(m.descriptionId)}"`):U.raw('');
  ov.innerHTML=U.html`<div class="ov ${m.side?'side':''}" data-act="ovclick"><form class="mod ${m.xwide?'xwide':m.wide?'wide':''} ${e(m.className||'')}" data-submit="modalSubmit" data-organizer-modal="${m.workshopOrganizer?'true':'false'}" role="dialog" aria-modal="true" aria-label="${m.accessibleTitle||m.title||'Diálogo'}" ${descriptionAttr} novalidate>
   <header><h3>${m.titleHtml?U.raw(m.titleHtml):m.title}</h3>${U.raw(UI.btn('', 'modalClose',{kind:'ghost',icon:'x',title:'Cerrar','aria-label':'Cerrar diálogo',disabled:!!m.submitting}))}</header>
   <div class="mb">${U.raw(m.body||'')}</div>${U.raw(m.confirmation?`<div class="callout err" data-modal-submit-error role="alert" aria-live="assertive" tabindex="-1" ${m.submitError?'':'hidden'}>${e(m.submitError||'')}</div>`:'')}
   <footer>${U.raw(m.cancel===false?'':UI.btn(m.cancelLabel||'Cancelar','modalClose',{kind:'sec',disabled:!!m.submitting}))}${U.raw(m.submit?UI.btn(m.submitting?(m.submittingLabel||'Procesando…'):m.submit,'',{type:'submit',kind:'pri',disabled:!!m.submitDisabled||!!m.submitting}):'')}</footer></form></div>`;
  App.authoringPanels?.labelFields?.(ov);
  const dialog=ov.querySelector('[role="dialog"]'),f=ov.querySelector('input:not([type=hidden]),select,textarea,button:not([disabled])');if(f&&!m.noFocus)f.focus();restoreModalState(m,dialog);
 },
 confirm(msg,fn,o={}){const parent=App.ui.modal;if(parent)captureModalState(parent);const modal={title:o.title||'Confirmar',body:U.html`<p>${msg}</p>`,submit:o.ok||'Confirmar',danger:o.danger,confirmation:true,...(parent?{returnModal:parent,returnFocus:document.activeElement}:{}),onSubmit:(...args)=>fn(...args)};UI.modal(modal);return modal},
 toast(msg,k='ok'){const t=document.createElement('div');t.className='toast '+k;t.setAttribute('role',k==='err'||k==='warn'?'alert':'status');t.setAttribute('aria-live',k==='err'||k==='warn'?'assertive':'polite');t.innerHTML=U.html`${U.raw(UI.i(k==='err'||k==='warn'?'alert':'check',16))}<span>${msg}</span>`;const tray=document.getElementById('toasts');
  // Superseded success messages should not cover the current publication decision.
  if(document.querySelector('.d7'))tray.querySelectorAll('.toast.ok').forEach(previous=>previous.remove());
  tray.appendChild(t);setTimeout(()=>t.remove(),k==='warn'?6500:4200)},
 formData(form){const o={};new FormData(form).forEach((v,k)=>{if(Object.prototype.hasOwnProperty.call(o,k))o[k]=Array.isArray(o[k])?[...o[k],v]:[o[k],v];else o[k]=v});form.querySelectorAll('select[multiple]').forEach(select=>{o[select.name]=[...select.selectedOptions].map(option=>option.value)});form.querySelectorAll('input[type=checkbox]').forEach(c=>{o[c.name]=c.checked});return o}
};
})();
