/* Plantillas y canales persistentes; las entregas se consultan en el servidor. */
(()=>{
const e=U.esc,S=()=>App.S(),key=()=>`admin_templates_${S().session?.tenantId}`,logKey=()=>`admin_deliveries_${S().session?.tenantId}`;
const EVENTS=[['grade_published','Calificación publicada'],['reminder_due','Recordatorio de vencimiento'],['intervention_recommended','Intervención recomendada'],['general_info','Información general']];
async function load(force=false){const k=key(),owner=S(),state=App.store.server.get(k);if(state.status==='loading'||(!force&&state.status!=='idle'))return;
 App.store.server.loading(k);try{const res=await App.api.get('/api/v1/settings/templates');if(S()!==owner)return;if(!Array.isArray(res.templates))throw Error('Respuesta de plantillas inválida');owner.notifRules=res.templates;App.store.server.set(k,res)}catch(err){if(S()===owner)App.store.server.error(k,err)}if(S()===owner&&App.parse().role==='admin'&&App.parse().key==='templates')App.refresh();
}
async function logs(force=false){const k=logKey(),owner=S(),state=App.store.server.get(k);if(state.status==='loading'||(!force&&state.status!=='idle'))return;
 App.store.server.loading(k);try{const res=await App.api.get('/api/v1/settings/notification-deliveries');if(S()!==owner)return;App.store.server.set(k,res)}catch(err){if(S()===owner)App.store.server.error(k,err)}if(S()===owner&&App.parse().role==='admin'&&App.parse().key==='templates')App.refresh();
}
App.reg('admin','templates',{label:'nav.templates',icon:'mail',nav:1,order:8,mount(){load()},render(){
 const state=App.store.server.get(key()),tab=UI.tabOf('ntab','rules');if(tab==='logs')logs();
 const rules=S().notifRules||[],logState=App.store.server.get(logKey());
 const rulesView=state.status==='error'?UI.callout(e(state.error?.message),'err')+UI.btn('Reintentar','templatesReload'):state.status!=='success'?UI.loading('Consultando plantillas…'):
 UI.callout('Las plantillas personalizan los eventos generados por la plataforma. Los canales respetan también las preferencias del destinatario. Sin personalización se utiliza el mensaje predeterminado.')+
 `<div class="card"><div class="chead"><h3>Reglas y plantillas</h3><span class="sp"></span>${UI.btn('Añadir plantilla','tplNew',{icon:'plus'})}</div><div class="tbl"><table><thead><tr><th>Evento</th><th>Centro</th><th>Correo</th><th></th></tr></thead><tbody>${rules.map(r=>`<tr><td>${e(r.event)}</td><td>${UI.sw('inApp',r.inApp!==false,{chg:'ruleToggle',data:{id:r.id,k:'inApp'},label:'Centro'})}</td><td>${UI.sw('email',r.email!==false,{chg:'ruleToggle',data:{id:r.id,k:'email'},label:'Correo'})}</td><td>${UI.btn('Plantilla','tplEdit',{kind:'sec',data:{id:r.id}})}</td></tr>`).join('')||'<tr><td colspan="4">Aún no hay plantillas personalizadas.</td></tr>'}</tbody></table></div></div>`;
 const logsView=UI.card('Registro de entregas',UI.btn('Actualizar','deliveriesReload',{kind:'sec'})+(logState.status==='error'?UI.callout(e(logState.error?.message),'err'):logState.status!=='success'?UI.loading('Consultando entregas…'):`<div class="tbl"><table><thead><tr><th>Fecha</th><th>Mensaje</th><th>Destino</th><th>Canal</th><th>Estado</th></tr></thead><tbody>${(logState.data?.deliveries||[]).map(d=>`<tr><td>${U.dt(Number(d.created_at))}</td><td>${e(d.title)}</td><td>${e(d.recipient)}</td><td>${e(d.channel)}</td><td>${e(d.status)} ${e(d.last_error||'')}</td></tr>`).join('')||'<tr><td colspan="5">Sin entregas registradas.</td></tr>'}</tbody></table></div>`));
 return UI.page('Notificaciones y recordatorios','Plantillas, canales y entregas institucionales.',UI.tabs('ntab',[{k:'rules',l:'Reglas y plantillas',n:rules.length},{k:'sched',l:'Programación'},{k:'logs',l:'Registro de entregas'}],'rules')+(tab==='rules'?rulesView:tab==='logs'?logsView:UI.callout('La programación manual de envíos no está disponible. Los eventos automáticos de la plataforma utilizan el servicio de notificaciones y aparecen en el registro de entregas.')));
}});
async function save(templates){await App.api.put('/api/v1/settings/templates',{templates});S().notifRules=templates;App.store.server.set(key(),{templates});App.refresh();UI.toast('Plantilla y canales guardados')}
function edit(r={id:U.uid('tpl'),templateKey:'general_info',event:'Información general',inApp:true,email:true}){
 const tp=r.tpl||{},fallback={subject:r.event,body:'Hola {{nombre}}, tienes una novedad en {{materia}}.'};
 UI.drawer({title:'Plantilla · '+e(r.event),submit:'Guardar',body:UI.field('Evento',UI.sel('templateKey',EVENTS,r.templateKey||'general_info'))+
 ['es','en'].map(l=>`<h3>${l==='es'?'Español':'English'}</h3>${UI.field('Asunto',UI.input('s_'+l,tp[l]?.subject||fallback.subject,{req:1}))}${UI.field('Mensaje',UI.area('b_'+l,tp[l]?.body||fallback.body,{rows:4}))}`).join('')+
 UI.callout('Variables: {{nombre}} / {{name}}, {{materia}} / {{subject}}, {{workshopTitle}}, {{grade}}, {{reason}}. Los textos se tratan como texto plano.'),onSubmit:async d=>{
  if(['s_es','s_en','b_es','b_en'].some(k=>!d[k].trim())){UI.toast('Completa ambos idiomas','err');return false}
  if(S().notifRules.some(x=>x.id!==r.id&&x.templateKey===d.templateKey)){UI.toast('Ya hay una plantilla para ese evento. Edita la existente.','err');return false}
  const next={...r,templateKey:d.templateKey,event:EVENTS.find(x=>x[0]===d.templateKey)[1],tpl:{es:{subject:d.s_es,body:d.b_es},en:{subject:d.s_en,body:d.b_en}}};
  const list=S().notifRules.filter(x=>x.id!==r.id).concat(next);
  try{await save(list)}catch(err){UI.toast(err.message,'err');return false}
 }});
}
App.act('templatesReload',()=>load(true));App.act('deliveriesReload',()=>logs(true));
App.act('tplNew',()=>edit());App.act('tplEdit',el=>edit(S().notifRules.find(x=>x.id===el.dataset.id)));
App.act('ruleToggle',async el=>{const rule=S().notifRules.find(x=>x.id===el.dataset.id),field=el.dataset.k;
 if(S().templateSaving){el.checked=rule[field]!==false;return}S().templateSaving=true;el.disabled=true;
 try{await save(S().notifRules.map(r=>r.id===rule.id?{...r,[field]:el.checked}:r))}
 catch(err){el.checked=rule[field]!==false;UI.toast(err.message,'err')}finally{S().templateSaving=false;el.disabled=false}
});
})();
