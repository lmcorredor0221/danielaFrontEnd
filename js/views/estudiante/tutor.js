/* Estudiante · Tutor Virtual Socrático de Asignatura (Espacio de consulta abierta por materia con RAG y Gobernanza Cognitiva) */
(()=>{
const e=U.esc,S=()=>App.S(),Q=App.q;
const listKey=()=>App.store.scopedKey('student-tutor-subjects');
const routeOfferingId=()=>{const raw=App.parse().subparam;return !raw||raw==='legacy'?null:raw};
const academicLabel=scope=>[scope?.periodName,scope?.groupName?`Grupo ${scope.groupName}`:null].filter(Boolean).join(' · ')||'Edición académica';
const scopeFor=(id,offeringId=routeOfferingId())=>(App.store.server.get(listKey()).data?.subjects||[]).find(row=>row.id===id&&(row.offeringId||null)===(offeringId||null))||null;
const subjectKey=(id,scope=scopeFor(id))=>App.store.scopedKey('subject-tutor-history',{periodId:scope?.periodId,offeringId:scope?.offeringId||'legacy',subjectId:id,sectionId:scope?.sectionId,draftId:scope?.enrollmentId});
const subjectDraftKey=id=>{const c=subjectContext(id),scope=c?.scope||scopeFor(id);return App.store.scopedKey('subject-tutor-draft',{periodId:scope?.periodId,offeringId:scope?.offeringId||'legacy',subjectId:id,sectionId:scope?.sectionId,draftId:`${scope?.enrollmentId||'unscoped'}:${c?.tutor?.id||'new'}:${c?.conversationId||'new'}`})};
const subjectCache=id=>App.store.server.get(subjectKey(id));
const subjectContext=id=>subjectCache(id).data;
const studentNav=App.help?.NAV_GROUPS?.estudiante;
if(studentNav?.length&&!studentNav.some(group=>group.keys.includes('tutor')))studentNav[0].keys.splice(1,0,'tutor');

function ensureSubjectSession(subId,tutorId,conversationId){
 const s=S(),me=App.me('estudiante');
 s.subjectTutoringSessions=s.subjectTutoringSessions||[];
 const scope=subjectContext(subId)?.scope||scopeFor(subId);
 let ses=s.subjectTutoringSessions.find(x=>x.subjectId===subId&&x.studentId===me.id&&x.tutorId===tutorId&&x.conversationId===conversationId&&
  x.enrollmentId===(scope?.enrollmentId||null)&&x.offeringId===(scope?.offeringId||null)&&x.sectionId===(scope?.sectionId||null));
 if(!ses){
  const subj=subjectContext(subId)?.subject;
  if(!subj)return null;
  ses={
   id:U.uid('subses'),
   subjectId:subj.id,
   tutorId,
   conversationId,
   studentId:me.id,
   enrollmentId:scope?.enrollmentId||null,
   offeringId:scope?.offeringId||null,
   sectionId:scope?.sectionId||null,
   periodId:scope?.periodId||null,
   startedAt:Date.now(),
   last:Date.now(),
   log:[
    {
     r:'ai',
     t:`¡Hola, ${me.name.split(' ')[0]}! 👋 Soy <b>Daniela</b>, tu tutora socrática de <b>${e(subj.name)}</b>.\n\nEste es tu espacio personal para resolver dudas de clase, profundizar en conceptos o preparar tus evaluaciones. En lugar de darte respuestas hechas, te ayudaré a razonar paso a paso.\n\n¿Qué concepto o duda de la clase te gustaría explorar hoy?`,
     ts:Date.now()
    }
   ]
  };
  s.subjectTutoringSessions.push(ses);
  App.store.save();
 }
 return ses;
}

async function loadTutorHistory(subId,tutorId,conversationId){
 const scope=scopeFor(subId),key=subjectKey(subId,scope),previous=App.store.server.get(key).data||{};
 const params=new URLSearchParams();if(conversationId)params.set('conversationId',conversationId);else if(tutorId)params.set('tutorId',tutorId);if(scope?.offeringId)params.set('offeringId',scope.offeringId);
 const qs=params.toString();
 const result=await App.api.get('/api/v1/tutor/subjects/'+encodeURIComponent(subId)+'/messages'+(qs?'?'+qs:''));
 App.store.server.set(key,{...result,scope,tutors:previous.tutors||[]});
 const ses=ensureSubjectSession(subId,result.tutor?.id||tutorId,result.conversationId);
 if(ses){
  // Only use the citations authorized for this reply. The course library is not a citation.
  ses.log=(result.messages||[]).map(m=>({
   r:m.role==='student'?'student':'ai',t:m.content,ts:Number(m.created_at),
   sources:m.role==='assistant'&&Array.isArray(m.referencedSources)
    ?m.referencedSources.filter(title=>typeof title==='string'&&title.trim()):[]
  }));
  const pending=scope?.canInteract?await App.api.get('/api/v1/tutor/subjects/'+encodeURIComponent(subId)+'/turns'+(scope.offeringId?'?offeringId='+encodeURIComponent(scope.offeringId):'')):{turns:[]};
  for(const turn of pending.turns||[]){
   if(!ses.log.some(m=>m.r==='student'&&m.t===turn.studentMessage))ses.log.push({r:'student',t:turn.studentMessage,ts:Number(turn.updatedAt),requestId:turn.requestId});
   ses.log.push({r:'sys',t:turn.status==='PENDING'?'La consulta sigue procesándose. Puedes revisar su estado sin reenviarla.':'La consulta no tiene resultado confirmado. Revisa su estado antes de iniciar otro envío.',ts:Number(turn.updatedAt),requestId:turn.requestId,recovery:true});
  }
 }
 App.refresh();
 return result;
}

App.reg('estudiante','tutor',{label:'Tutor de asignatura',icon:'chat',nav:1,order:2,mount(subjectId){
 // A detail URL or reload must hydrate the authorized enrollment list first.
 // Absence from an unloaded cache is not evidence of a missing enrollment.
 const enrollmentKey=listKey(),enrollments=App.store.server.get(enrollmentKey);
 if(!['success','empty'].includes(enrollments.status)){
  if(['loading','error'].includes(enrollments.status))return;
  App.store.server.loading(enrollmentKey);
  App.api.get('/api/v1/tutor/subjects').then(result=>{App.store.server.set(enrollmentKey,result);App.refresh()})
   .catch(err=>{App.store.server.error(enrollmentKey,err);App.refresh()});return;
 }
 if(!subjectId)return;
 const scope=scopeFor(subjectId),key=subjectKey(subjectId,scope);
 if(['loading','success','error'].includes(App.store.server.get(key).status))return;
 App.store.server.loading(key);
 if(!scope){App.store.server.error(key,new Error('No se encontró la matrícula seleccionada.'));App.refresh();return}
 if(!scope.canInteract){
  if(scope.conversationId)loadTutorHistory(subjectId,scope.tutorId,scope.conversationId).catch(err=>{App.store.server.error(key,err);App.refresh()});
  else{App.store.server.error(key,new Error('Esta edición histórica no tiene una conversación previa para consultar.'));App.refresh()}
  return;
 }
 const tutorQuery=scope.offeringId?'?offeringId='+encodeURIComponent(scope.offeringId):'';
 App.api.get('/api/v1/tutor/subjects/'+encodeURIComponent(subjectId)+'/tutors'+tutorQuery).then(async profileData=>{
  const tutors=profileData.tutors||[],preferred=subjectContext(subjectId)?.tutor?.id;
  const tutor=tutors.find(x=>x.id===preferred)||tutors.find(x=>x.assignedPractice)||tutors.find(x=>x.isDefault)||tutors[0];
  if(!tutor)throw new Error('El docente aún no ha habilitado un tutor para esta asignatura.');
  App.store.server.set(key,{...(App.store.server.get(key).data||{}),scope,tutors});
  return loadTutorHistory(subjectId,tutor.id);
 }).catch(err=>{App.store.server.error(key,err);App.refresh();UI.toast(err.message||'No se pudo cargar la conversación','err')});
},render(subjectId){
 const s=S(),me=App.me('estudiante');
 if(!subjectId){
  const cache=App.store.server.get(listKey()),subjects=cache.data?.subjects||[];
  return UI.page('Tutor de asignatura','Cada tarjeta corresponde a una matrícula y período. El historial de ediciones cerradas es de solo lectura.',cache.status==='error'?UI.empty(e(cache.error?.message||'No fue posible cargar tus asignaturas.')):subjects.length?`<div class="grid g2" data-testid="student-tutor-enrollments">${subjects.map(sub=>UI.card(e(sub.name),`<p>${e(sub.code||'')} · ${e(sub.groupName||'Grupo')}</p><p class="mut" data-testid="tutor-period">${e(sub.periodName||'Edición anterior')} · ${sub.canInteract?'Vigente':sub.hasHistory?'Histórica · solo lectura':'Sin acceso de tutor'}</p>${UI.btn(sub.canInteract?'Conversar con Daniela':sub.hasHistory?'Consultar historial':'Sin tutor disponible',sub.canInteract||sub.hasHistory?'estTutorOpen':null,{kind:sub.canInteract?'pri':'sec',data:{id:sub.id,'offering-id':sub.offeringId||'legacy'}})}`)).join('')}</div>`:UI.empty(['success','empty'].includes(cache.status)?'No tienes matrículas con tutor disponible o historial para consultar.':'Cargando tus ediciones…'));
 }
 const enrollmentCache=App.store.server.get(listKey());
 if(enrollmentCache.status==='error')return UI.page('Tutor de asignatura','',UI.empty(e(enrollmentCache.error?.message||'No fue posible cargar tus asignaturas.')),UI.btn('Volver','estBack',{kind:'sec',size:'sm'}));
 const context=subjectContext(subjectId),subj=context?.subject,cache=subjectCache(subjectId),scope=context?.scope||scopeFor(subjectId),readOnly=scope?.canInteract===false;
 if(!subj)return UI.page('Tutor de asignatura','',UI.empty(cache.status==='error'?(cache.error?.message||'Materia no disponible'):'Cargando asignatura y conversación…'),UI.btn('Volver','estBack',{kind:'sec',size:'sm'}));
 const picker=()=>UI.field('Elige el tutor de esta edición',UI.sel('tutorProfile',(context.tutors||[]).map(x=>[x.id,x.assignedPractice?x.name.replace(/ · [0-9a-f]{5}$/,''):x.name]),context.tutor?.id,{chg:'estTutorSelect',id:'est-tutor-select'}),'','est-tutor-select');
 if(!readOnly&&context.practice){
  const plan=context.practice;
  return UI.page('Tutor de refuerzo · '+e(plan.concept),academicLabel(scope),picker()+App.renderPracticeChat(plan,plan),
   UI.btn('Volver','estBack',{kind:'sec',size:'sm'}));
 }
 if(!context.knowledgeMode)return UI.page('Tutor Socrático · '+e(subj.name),'',(!readOnly&&context.tutors?.length>1?picker():'')+UI.empty('El docente aún no ha guardado la configuración de este tutor.'),UI.btn('Volver','estBack',{kind:'sec',size:'sm'}));
 
 const ses=ensureSubjectSession(subj.id,context.tutor?.id,context.conversationId);
 const sources=context.sources||[];
 const kMode=context.knowledgeMode;
 const tp=App.ui.typing==='subject_tutor';

 const kBadge=kMode==='STRICT_DOCS'
  ? `<span class="tag warn" title="Zero-Hallucination estricto: Daniela solo responde con base en las fuentes oficiales del docente">🔒 RAG Exclusivo (Solo fuentes oficiales)</span>`
  : kMode==='AI_ONLY'
  ? `<span class="tag gr" title="Conocimiento general de la disciplina con estilo socrático">🧠 Conocimiento General Disciplinar</span>`
  : `<span class="tag ok" title="Marco conceptual oficial obligatorio + analogías socráticas cotidianas">⚡ Modo Mixto (Fuentes oficiales RAG + Analogías IA)</span>`;

 /* Sugerencias contextuales según la asignatura */
 const suggestions=(()=>{
  const name=subj.name.toLowerCase();
  if(name.includes('big data')) return [
   '¿Cuál es la diferencia entre Volumen y Variedad?',
   '¿Por qué la Veracidad es crítica en Big Data?',
   '¿Qué diferencia a los datos semiestructurados de los no estructurados?'
  ];
  if(name.includes('excel')||name.includes('analítica')) return [
   '¿Por qué una columna ID no se debe promediar?',
   '¿Qué diferencia hay entre una dimensión y una medida en Tablas Dinámicas?',
   '¿Cuándo un dato es cuantitativo de razón vs. de intervalo?'
  ];
  if(name.includes('cálculo')) return [
   '¿Cómo interpretar geométricamente la derivada?',
   '¿Por qué es indispensable sumar la constante + C al integrar?',
   '¿Qué relación existe entre la regla de la cadena y la tasa de cambio?'
  ];
  return [
   '¿Qué conceptos clave vimos en la última clase?',
   '¿Podrías darme un ejemplo práctico de este tema?',
   'Tengo una duda con un ejercicio del syllabus'
  ];
 })();

 const messagesHtml=ses.log.map((m,idx)=>{
  const isAi=m.r==='ai',isSystem=m.r==='sys';
  const roleClass=isAi?'ai':isSystem?'system':'me';
  return `<div class="msg ${roleClass}" style="${isAi?'background:#f8fafc;border-left:4px solid var(--brand);':isSystem?'background:var(--warn-50,#fffbeb);border:1px solid var(--warn-200,#fcd34d);color:var(--ink);':'background:var(--brand-50);border:1px solid var(--brand-100);color:var(--ink);'}margin-bottom:12px;padding:12px 16px;border-radius:10px">
   <div class="row" style="align-items:center;margin-bottom:6px">
     <span class="who" style="display:inline-flex;align-items:center;gap:8px;font-weight:700;color:${isAi?'var(--brand)':'var(--ink)'}">${isAi?UI.danielaIdentity('tutor','Daniela · Tutora socrática'):isSystem?'Aviso':'Tú'}</span>
    <span class="sp"></span>
    ${m.concept?`<span class="tag info" style="font-size:10px">Tema: ${e(m.concept)}</span>`:''}
    <small class="mut">${U.d(m.ts||Date.now())}</small>
   </div>
    <div class="subject-tutor-message-body" style="line-height:1.55;font-size:14px;white-space:pre-wrap">${e(m.t).replace(/\*\*([^*]+)\*\*/g,'<b>$1</b>')}</div>
   ${isSystem&&m.recovery?`<div style="margin-top:8px">${UI.btn('Consultar estado','estTutorRecover',{kind:'sec',size:'sm',disabled:readOnly,data:{'sub-id':subj.id,'request-id':m.requestId}})}</div>`:''}
   ${m.sources&&m.sources.length?`<div class="row" style="margin-top:8px;gap:6px"><small class="mut">Fuentes consultadas:</small>${m.sources.map(src=>`<span class="tag gr" style="font-size:10px">📖 ${e(src)}</span>`).join('')}</div>`:''}
  </div>`;
 }).join('');

 return UI.page(
  `Tutor Socrático · ${e(subj.name)}`,
  `${academicLabel(scope)} · ${readOnly?'historial de solo lectura':'Espacio de consulta con Daniela.'}`,
  `<div class="card" style="border:1px solid var(--brand-100);background:linear-gradient(135deg,rgba(99,102,241,0.04),#fff);margin-bottom:14px">
    ${readOnly?`<div class="callout info" data-testid="tutor-readonly">Edición histórica: puedes consultar la conversación existente. No se aceptan mensajes nuevos.</div>`:`<div class="row" style="gap:10px;align-items:flex-end;flex-wrap:wrap;margin-bottom:12px"><div style="min-width:240px;flex:1">${UI.field('Elige el tutor de esta edición',UI.sel('tutorProfile',(context.tutors||[]).map(x=>[x.id,x.assignedPractice?x.name.replace(/ · [0-9a-f]{5}$/,''):x.name]),context.tutor?.id,{chg:'estTutorSelect',id:'est-tutor-select'}),'','est-tutor-select')}</div>${UI.btn('Nueva conversación','estTutorNew',{kind:'sec',size:'sm',data:{'sub-id':subj.id}})}</div>`}
    <div class="row" style="align-items:center;gap:10px;flex-wrap:wrap">
     <div class="grow">
      <div class="row" style="align-items:center;gap:8px">
       ${UI.danielaIdentity('tutor','Daniela · Tutora de asignatura',{size:'lg'})}
       ${kBadge}
      </div>
      <p class="mut" style="margin:2px 0 0;font-size:12px">
       ${sources.length?`Fuentes seleccionadas por el docente: <b>${sources.length}</b>.`:kMode==='AI_ONLY'?'Conocimiento de la disciplina, sin búsqueda documental.':kMode==='STRICT_DOCS'?'No hay fuentes habilitadas: el tutor no responderá fuera de documentos.':'Sin fuentes habilitadas; se permite conocimiento general de la disciplina.'}
       ${subj.code?`Código: <code>${e(subj.code)}</code>`:''}
      </p>
     </div>
     ${UI.btn('Volver a Materias','estBack',{kind:'sec',size:'sm'})}
    </div>
    ${sources.length?`<div class="row" style="margin-top:10px;gap:6px;align-items:center;flex-wrap:wrap"><small class="mut">Material activo de la materia:</small>${sources.map(k=>`<span class="tag gr" style="font-size:11px">📄 ${e(k.title)}</span>`).join('')}</div>`:''}
   </div>

   <div class="card subject-tutor-chat" style="padding:16px;min-height:300px;display:flex;flex-direction:column;justify-content:space-between;gap:12px">
    <div id="sub-chat-log" style="max-height:480px;overflow-y:auto;padding-right:6px">
     ${messagesHtml}
       ${tp?`<div class="msg ai" role="status" style="display:flex;align-items:center;gap:8px;background:#f8fafc;border-left:4px solid var(--brand);margin-bottom:12px;padding:10px 14px;border-radius:10px">${UI.daniela('thinking',{size:'sm',decorative:true})}<small class="mut">Daniela está analizando el concepto y formulando una pregunta socrática…</small></div>`:''}
    </div>

    <div style="margin-top:14px">
     <div class="row" style="gap:6px;margin-bottom:8px;flex-wrap:wrap">
      <small class="mut" style="font-size:11px">Preguntas sugeridas:</small>
      ${readOnly?'':suggestions.map(sg=>`<button class="chip" data-act="estTutorPickSg" data-text="${e(sg)}" style="font-size:11px;padding:3px 8px">${e(sg)}</button>`).join('')}
     </div>
     <div class="row" style="gap:8px;align-items:flex-end">
      <textarea id="sub-chat-inp" data-subject-id="${e(subj.id)}" rows="2" style="flex:1;resize:vertical;min-height:72px;max-height:240px;font-size:14px;padding:8px 12px;border-radius:8px" ${tp||readOnly?'disabled':''} placeholder="${readOnly?'Esta edición es histórica y no admite mensajes nuevos.':'Escribe tu duda o pregunta sobre la materia… (Daniela te guiará socráticamente)'}">${e(App.ui.f?.[subjectDraftKey(subj.id)]||'')}</textarea>
      ${UI.btn('Preguntar a Daniela','estTutorSend',{kind:'pri',icon:'play',dis:tp||readOnly,data:{'sub-id':subj.id}})}
     </div>
    </div>
   </div>`
 );
}});

App.act('estOpenSubjectTutor',el=>{
 const subId=el.dataset.sub;
 App.go('estudiante','tutor',subId,el.dataset.offeringId||'legacy');
});

document.addEventListener('input',ev=>{
 const input=ev.target;
 if(input?.id==='sub-chat-inp'&&input.dataset.subjectId){App.ui.f=App.ui.f||{};App.ui.f[subjectDraftKey(input.dataset.subjectId)]=input.value}
});
App.currentAssignedPractice=()=>App.parse().key==='tutor'&&App.parse().param?subjectContext(App.parse().param)?.practice:null;
App.act('estTutorOpen',el=>App.go('estudiante','tutor',el.dataset.id,el.dataset.offeringId||'legacy'));
App.act('estTutorSelect',el=>{
 const subId=App.parse().param,tutorId=el.value,key=subjectKey(subId),prior=App.store.server.get(key).data||{};
 App.store.server.set(key,{...prior,tutors:prior.tutors||[]});App.store.server.loading(key);App.refresh();
 const scope=scopeFor(subId),q=scope?.offeringId?'?offeringId='+encodeURIComponent(scope.offeringId):'';
 App.api.get('/api/v1/tutor/subjects/'+encodeURIComponent(subId)+'/tutors'+q).then(d=>App.store.server.set(key,{...prior,scope,tutors:d.tutors||[]})).then(()=>loadTutorHistory(subId,tutorId)).catch(err=>{App.store.server.error(key,err);App.refresh();UI.toast(err.message||'No se pudo abrir el tutor seleccionado','err')});
});
App.act('estTutorNew',async el=>{
 const subId=el.dataset.subId,context=subjectContext(subId),scope=scopeFor(subId);if(!context?.tutor?.id||!scope?.canInteract)return;
 try{const created=await App.api.post('/api/v1/tutor/subjects/'+encodeURIComponent(subId)+'/conversations',{tutorId:context.tutor.id,...(scope.offeringId?{offeringId:scope.offeringId}:{})});await loadTutorHistory(subId,context.tutor.id,created.conversationId);}
 catch(err){UI.toast(err.message||'No se pudo iniciar una nueva conversación','err')}
});

App.act('estTutorPickSg',el=>{
 const inp=document.getElementById('sub-chat-inp');
 if(inp){
  inp.value=el.dataset.text;
  inp.focus();
 }
});

App.act('estTutorRecover',async el=>{
 const subId=el.dataset.subId,requestId=el.dataset.requestId;
 const scope=scopeFor(subId);if(!scope?.canInteract)return;
 try{
  const state=await App.api.get('/api/v1/tutor/subjects/'+encodeURIComponent(subId)+'/turns/'+encodeURIComponent(requestId)+(scope.offeringId?'?offeringId='+encodeURIComponent(scope.offeringId):''));
  if(state.status==='COMPLETED'){
   const draftKey=subjectDraftKey(subId),idKey=draftKey+'_requestId',textKey=draftKey+'_requestText';
   if(App.ui.f?.[idKey]===requestId){delete App.ui.f[idKey];delete App.ui.f[textKey];delete App.ui.f[draftKey]}
   App.ui.typing=null;
   await loadTutorHistory(subId,state.result?.tutorId,state.result?.conversationId);
   UI.toast('Se recuperó la respuesta guardada; no se volvió a consultar al proveedor.','ok');
  }else if(state.status==='PENDING')UI.toast('Daniela sigue procesando esa solicitud. No la reenvíes todavía.','info');
  else UI.toast('El proveedor pudo haber recibido la consulta, pero no hay respuesta confirmada. No se reenvió para evitar un cargo duplicado.','warn');
 }catch(err){
  if(err.code==='TURN_NOT_FOUND')UI.toast('No se encontró esa solicitud de tutoría. No se reenvió tu pregunta.','warn');
  else UI.toast(err.code==='NETWORK_ERROR'?'Comprueba tu conexión y vuelve a consultar el estado.':err.message||'No se pudo consultar el estado de la solicitud.','err');
 }
});

App.act('estTutorSend',el=>{
 const subId=el.dataset.subId;
 const inp=document.getElementById('sub-chat-inp');
 if(!inp)return;
 const text=inp.value.trim();
 if(!text)return;
  App.ui.f=App.ui.f||{};
  const draftKey=subjectDraftKey(subId);
  App.ui.f[draftKey]=text;

 const s=S(),me=App.me('estudiante');
  const context=subjectContext(subId),subj=context?.subject,scope=context?.scope||scopeFor(subId);
  if(!scope?.canInteract){UI.toast('Esta edición es histórica y sólo permite consultar conversaciones anteriores.','warn');return}
  // Resolve through the same tutor/conversation identity used by render().
  // Omitting either identifier creates a second local session after the first reply.
  const ses=ensureSubjectSession(subId,context?.tutor?.id,context?.conversationId);
 if(!ses||!subj){UI.toast('La asignatura no está disponible. Vuelve a cargar la conversación.','err');return}

  const requestIdKey=draftKey+'_requestId',requestTextKey=draftKey+'_requestText';
  const requestId=App.ui.f[requestTextKey]===text&&App.ui.f[requestIdKey]
   ?App.ui.f[requestIdKey]:`turn_${Date.now()}_${Math.random().toString(36).slice(2,10)}`;
  App.ui.f[requestIdKey]=requestId;App.ui.f[requestTextKey]=text;App.store.save();

 if(!ses.log.some(m=>m.r==='student'&&m.requestId===requestId))ses.log.push({r:'student',t:text,ts:Date.now(),requestId});
 App.ui.typing='subject_tutor';
 App.refresh();

 const scrollBottom=()=>{
  setTimeout(()=>{
   const log=document.getElementById('sub-chat-log');
   if(log)log.scrollTop=log.scrollHeight;
  },100);
 };
 scrollBottom();

  if(App.api&&typeof App.api.post==='function'){
   App.api.post('/api/v1/tutor/subject/chat',{
   subjectId:subj.id,
   ...(scope.offeringId?{offeringId:scope.offeringId}:{}),
   studentMessage:text,
   tutorId:subjectContext(subj.id)?.tutor?.id,
   conversationId:subjectContext(subj.id)?.conversationId||undefined,
   requestId
   },{timeoutProfile:'aiInteractive'})
  .then(async d=>{
   if(!d||!d.reply){
    App.ui.typing=null;
    const errorMsg='IA no disponible: el servicio de tutoría no devolvió respuesta.';
    ses.log.push({r:'sys',t:errorMsg,ts:Date.now(),requestId,recovery:true});
    UI.toast(errorMsg,'err');
    App.store.save();
    App.refresh();
    scrollBottom();
    return;
   }
   if(d.replayed){
    if(App.ui.f[requestIdKey]===requestId){delete App.ui.f[requestIdKey];delete App.ui.f[requestTextKey];delete App.ui.f[draftKey]}
    App.ui.typing=null;
    await loadTutorHistory(subj.id,d.tutorId,d.conversationId);
    UI.toast('Se recuperó la respuesta guardada; no se generó otra.','ok');scrollBottom();return;
   }
   ses.log=ses.log.filter(m=>!(m.r==='sys'&&m.requestId===requestId));
   ses.log.push({
    r:'ai',
    t:d.reply,
    concept:d.conceptDetected||'Consulta general',
    sources:d.referencedSources||[],
    ts:Date.now(),requestId
   });
    if(App.ui.f[draftKey]===text)delete App.ui.f[draftKey];
    if(App.ui.f[requestIdKey]===requestId){delete App.ui.f[requestIdKey];delete App.ui.f[requestTextKey]}
   ses.conversationId=d.conversationId;ses.tutorId=d.tutorId;
   const subjectData=App.store.server.get(subjectKey(subj.id,scope)).data||{};
   App.store.server.set(subjectKey(subj.id,scope),{...subjectData,conversationId:d.conversationId,scope,tutor:{...subjectData.tutor,id:d.tutorId,name:d.tutorName,versionNumber:d.versionNumber},knowledgeMode:d.knowledgeMode});

   s.subjectQueries=s.subjectQueries||[];
   s.subjectQueries.unshift({
    id:U.uid('sq'),
    subjectId:subj.id,
    studentId:me.id,
    enrollmentId:scope.enrollmentId||null,
    offeringId:scope.offeringId||null,
    sectionId:scope.sectionId||null,
    periodId:scope.periodId||null,
    studentName:me.name,
    concept:d.conceptDetected||'Consulta general',
    text,
    ts:Date.now()
   });

   App.ui.typing=null;
   App.store.save();
   App.refresh();
   scrollBottom();
  })
  .catch(err=>{
   App.ui.typing=null;
   const errorMsg=err.code==='NETWORK_ERROR'?'Se perdió la conexión. Cuando vuelva, consulta el estado antes de enviar otra vez.':err.message||'IA no disponible: en este momento no es posible procesar tu consulta con el tutor de asignatura.';
    if(!ses.log.some(m=>m.r==='sys'&&m.requestId===requestId))ses.log.push({r:'sys',t:errorMsg,ts:Date.now(),requestId,recovery:true});
   UI.toast(errorMsg,'err');
   App.store.save();
   App.refresh();
   scrollBottom();
  });
 } else {
  App.ui.typing=null;UI.toast('El servicio de tutoría no está disponible. Vuelve a intentarlo.','err');App.refresh();
 }
});
})();
