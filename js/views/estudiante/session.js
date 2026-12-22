/* Estudiante · Sesión de aprendizaje adaptativa (Fase 7 · §28.1): separación estricta entre TutorAgent (acompaña sin calificar) y EvaluatorAgent (evalúa evidencias por rúbrica) + Espacio de Trabajo Conversacional UX/UI Avanzado. */
(()=>{
const e=U.esc,S=()=>App.S(),Q=App.q;
const canvasTabId=(aid,version)=>`sestab:${aid}:v${version}`;

// A budget belongs to one session/owner. Rendering never creates another budget.
App.createEvaluationPoll=({load,isActive,onResult,onError,schedule=setTimeout,cancelTimer=clearTimeout,maxAttempts=5,intervalMs=1000})=>{
 let attempts=0,timer=null,stopped=false;
 const stop=()=>{stopped=true;if(timer!=null){cancelTimer(timer);timer=null}};
 const step=async()=>{
  if(stopped||!isActive())return stop();
  attempts++;
  try{
   const result=await load();
   if(stopped||!isActive())return stop();
   onResult(result);
   if(result.status==='PENDING'&&attempts<maxAttempts&&!stopped&&isActive())timer=schedule(()=>{timer=null;return step()},intervalMs);
   else stop();
  }catch(error){if(!stopped&&isActive())onError(error);stop()}
 };
 return {start:()=>attempts===0&&!stopped?step():Promise.resolve(),stop,get attempts(){return attempts}};
};
const evaluationPolls=new Map();
const evaluationOwner=()=>JSON.stringify([S().session.tenantId,App.me('estudiante')?.id]);
window.addEventListener('hashchange',()=>{for(const poll of evaluationPolls.values())if(!poll.isActive())poll.controller.stop()});

const bootstrapKey=aid=>'learning_session_'+S().session.tenantId+'_'+App.me('estudiante').id+'_'+aid;
const itemStates={AWAITING_INITIAL_RESPONSE:'Responde esta pregunta',AWAITING_REVISION:'Puedes completar o corregir tu respuesta',HELP_REQUESTED:'Ayuda solicitada',AWAITING_ASSISTED_RESPONSE:'Puedes volver a responder',CORRECT:'Respuesta verificada',INCORRECT_EXHAUSTED:'Ciclos de ayuda completados',REVIEW_REQUIRED:'Pendiente de revisión docente',CLOSED_ASSESSED:'Pregunta calificada con avances parciales'};
const draftKey=ses=>'workshop_draft_'+S().session.tenantId+'_'+App.me('estudiante').id+'_'+ses.id+'_'+ses.cur;
function saveDraft(ses,text){try{sessionStorage.setItem(draftKey(ses),text);return true}catch{return false}}
function savedDraft(ses){try{return sessionStorage.getItem(draftKey(ses))||''}catch{return ''}}
function publicProgress(server){return {scoringPolicy:server.scoringPolicy,currentItemResult:server.currentItemResult||null,itemResults:server.itemResults||[],permittedIntents:server.permittedIntents||[],revision:server.version??server.revision}}
function applyServerSession(ses,server,cfg){
 const flat=App.tutor.flat(cfg),index=flat.findIndex(x=>x.pi===server.currentPhaseIndex&&x.ii===server.currentItemIndex);
 Object.assign(ses,publicProgress(server),{status:server.status==='COMPLETED'?'Completada':server.status==='PAUSED'?'Pausada':'En curso',cur:index>=0?index:flat.length,curItem:server.currentItemIndex,
  tA:server.totalAttempts,tH:server.totalHints,hints:server.hintsCount,hintsCount:server.hintsCount,wrong:server.attemptsCount,last:server.lastActivityAt,
  log:(server.log||[]).map(m=>({r:['ai','assistant'].includes(m.role)?'ai':['me','student'].includes(m.role)?'me':m.role==='hint'?'hint':'sys',t:m.text??m.content??'',messageType:m.messageType||m.type||null,assessmentStatus:m.assessmentStatus||null,publicRules:m.publicRules||null,
   itemId:m.itemId||null,phaseIndex:Number.isInteger(m.phaseIndex)?m.phaseIndex:null,itemIndex:Number.isInteger(m.itemIndex)?m.itemIndex:null,
   isFeedback:(m.messageType||m.type)==='FEEDBACK'||m.isFeedback===true,isQuestion:m.messageType==='QUESTION'||m.isQuestion===true,isWelcome:['WELCOME','GREETING'].includes(m.messageType||m.type)||m.isWelcome===true,at:m.timestamp||m.at}))});
 if(ses.status!=='Completada'&&flat[ses.cur])ses.log.push({r:'ai',t:flat[ses.cur].item.q,isQuestion:true,itemId:flat[ses.cur].item.id||null,phaseIndex:flat[ses.cur].pi,itemIndex:flat[ses.cur].ii,phaseName:flat[ses.cur].phase});
}
async function fetchActiveGraph(aid,pack,requested=false){
 const {ses,cfg}=pack,index=ses.cur,row=App.tutor.flat(cfg)[index],item=row?.item,owner=evaluationOwner();
 if(!item?.hasGraph||ses.status==='Completada'||!requested&&(item.supportPlan||item.graphAvailable))return;
 const key=ses.id,version=ses.v;
 const query=requested?'?graphItem='+encodeURIComponent(item.id)+'&graphSession='+encodeURIComponent(key):'';
 const {workshop}=await App.api.get('/api/v1/student/assignments/'+encodeURIComponent(aid)+query,{routeScoped:true});
 const current=ensureSession(aid),entry=workshop?.phases?.[row.pi]?.items?.[row.ii];
 if(evaluationOwner()!==owner||current?.ses.id!==key||current.ses.cur!==index||current.ses.v!==version||
    workshop?.versionNumber!==version||entry?.id!==item.id||workshop.currentPhaseIndex!==row.pi||workshop.currentItemIndex!==row.ii)return;
 if(requested&&!entry.supportPlan?.scene)throw new Error('La ayuda aún no está disponible.');
 App.mutate(()=>{
  const target=App.tutor.flat(current.cfg)[index].item;
  Object.assign(target,{supportPlan:entry.supportPlan,materialUnavailable:entry.materialUnavailable,graphAvailable:entry.graphAvailable});
 });
}
App.act('sesRevealGraph',async el=>{
 const aid=el.dataset.aid,pack=ensureSession(aid);if(!pack||el.disabled)return;
 el.disabled=true;
 try{await fetchActiveGraph(aid,pack,true)}
 catch(error){UI.toast(error.message||'Vuelve a solicitar la gráfica.','err')}
 finally{el.disabled=false}
});
async function refreshWorkshop(aid){
 const pack=ensureSession(aid);if(!pack)return;
 const res=await App.api.get('/api/v1/tutor/sessions/'+encodeURIComponent(pack.ses.id));
 App.mutate(()=>applyServerSession(pack.ses,res.session,pack.cfg));
 await fetchActiveGraph(aid,pack).catch(()=>UI.toast('Recarga la pregunta para consultar el material.','warn'));
 if(pack.ses.status==='Completada')await refreshEvaluation(aid);
}
async function refreshEvaluation(aid,manual=false){
 const pack=ensureSession(aid);if(!pack)return;
 const owner=evaluationOwner(),sessionId=pack.ses.id,key=JSON.stringify([owner,sessionId]);
 let poll=evaluationPolls.get(key);
 if(manual&&poll){poll.controller.stop();evaluationPolls.delete(key);poll=null}
 if(!poll){
  const isActive=()=>{const route=App.parse();return evaluationOwner()===owner&&S().session.role==='estudiante'&&route.role==='estudiante'&&route.key==='workshop'&&route.param===aid&&ensureSession(aid)?.ses.id===sessionId};
  const controller=App.createEvaluationPoll({isActive,load:()=>App.api.get('/api/v1/evaluator/sessions/'+encodeURIComponent(sessionId)+'/status'),
   onResult:result=>{pack.ses.evaluationStatus=result;pack.ses.evaluationError=null;App.refresh()},
   onError:error=>{pack.ses.evaluationError=error.message;App.refresh()}});
  poll={controller,isActive};evaluationPolls.set(key,poll);
 }
 return poll.controller.start();
}
function ensureSession(aid){
 const s=S(),me=App.me('estudiante'),a=Q.asg(aid);if(!a)return null;
 const w=Q.ws(a.workshopId),ses=Q.sessionOf(me.id,aid);if(!w||!ses||!Array.isArray(w.config?.phases))return null;
 return {ses,a,w,cfg:w.config};
}

/* Desglosa un enunciado con múltiples interrogantes o instrucciones en {intro, parts[]} para lectura y respuesta guiada */
function parseSubQuestions(rawText){
 const txt=String(App.socratic?App.socratic.sanitizeQuestion(rawText):rawText||'').trim();
 if(!txt)return {intro:'',parts:[]};
 const qMatches=[...txt.matchAll(/¿[^?]+\?/g)];
 if(qMatches.length>=2){
  const firstIdx=qMatches[0].index||0;
  const intro=txt.slice(0,firstIdx).replace(/^[:\s—–-]+|[:\s—–-]+$/g,'').trim();
  const parts=qMatches.map(m=>m[0].trim());
  const lastEnd=(qMatches[qMatches.length-1].index||0)+qMatches[qMatches.length-1][0].length;
  const tail=txt.slice(lastEnd).replace(/^[\s.,;]+/,'').trim();
  if(tail.length>15)parts.push(tail);
  return {intro,parts};
 }
 if(qMatches.length===1){
  const q0=qMatches[0][0].trim();
  const firstIdx=qMatches[0].index||0;
  const intro=txt.slice(0,firstIdx).replace(/^[:\s—–-]+|[:\s—–-]+$/g,'').trim();
  const lastEnd=firstIdx+q0.length;
  const tail=txt.slice(lastEnd).replace(/^[\s.,;]+/,'').trim();
  if(tail.length>18&&/^(finalmente|adem[aá]s|luego|por [uú]ltimo|explica|justifica|redacta|calcula|indica|dise[ñn]a)/i.test(tail)){
   return {intro,parts:[q0,tail]};
  }
  /* Si la única pregunta tiene dos cláusulas separadas por " y ¿por qué " o " y cómo " */
  const compound=q0.match(/^(¿.+?)\s+y\s+((?:¿)?(?:por qu[eé]|c[oó]mo|cu[aá]l|qu[eé])\b.+?\?)$/i);
  if(compound&&compound[1].length>25&&compound[2].length>18){
   const p1=compound[1].endsWith('?')?compound[1]:compound[1]+'?';
   const p2=compound[2].startsWith('¿')?compound[2]:'¿'+compound[2].charAt(0).toUpperCase()+compound[2].slice(1);
   return {intro,parts:[p1,p2]};
  }
 }
 return {intro:'',parts:[txt]};
}

/* Formatea respuestas del estudiante admitiendo notación estructurada y renderizado limpio de fórmulas */
function formatMathFormulas(text){
 if(!text)return '';
 let s=e(text);
 s=s.replace(/\b([a-zA-Z0-9)]+)\^2\b/g,'$1²').replace(/\b([a-zA-Z0-9)]+)\^3\b/g,'$1³').replace(/\^(\d+)/g,'<sup>$1</sup>');
 s=s.replace(/(\d+)\/(\d+)/g,'<span style="font-family:monospace;font-weight:600">$1/$2</span>');
 return s;
}

/* Formatea la respuesta del estudiante resaltando sub-puntos numerados si existen */
function formatStudentResponse(text){
 const lines=String(text||'').split(/\n+/).map(x=>x.trim()).filter(Boolean);
 const numbered=lines.filter(l=>/^(\d+[\).\]]|Parte\s*\d+|Punto\s*\d+)/i.test(l));
 if(numbered.length>=2){
  return lines.map(l=>{
   const m=l.match(/^(\d+)[\).\]:\s-]+(.*)$/);
   if(m)return `<div class="me-subpart"><b>Punto ${e(m[1])}:</b> ${formatMathFormulas(m[2])}</div>`;
   return `<div class="me-subpart">${formatMathFormulas(l)}</div>`;
  }).join('');
 }
 return `<div>${formatMathFormulas(text)}</div>`;
}

/* Calcula metadatos de trazabilidad (Fase e Intento) para cada turno del log */
function buildTurnTrace(log,fl,myEv){
 let curPhaseIdx=0,attemptInPhase=0;
 return log.map((m,idx)=>{
  if(m.r==='sys'){
   const pm=String(m.t||'').match(/Fase\s+(\d+)/i);
   if(pm){curPhaseIdx=Math.max(0,parseInt(pm[1],10)-1);attemptInPhase=0}
   return {phaseIdx:curPhaseIdx};
  }
  if(m.r==='ai'){
   const qMatchIdx=fl.findIndex(x=>x.item.q===m.t);
   const namedPhase=m.phaseName?fl.find(x=>x.phase===m.phaseName):null;
   if(Number.isInteger(m.phaseIndex)){curPhaseIdx=m.phaseIndex;attemptInPhase=0}
   else if(namedPhase){curPhaseIdx=namedPhase.pi;attemptInPhase=0}
   else if(qMatchIdx>=0){curPhaseIdx=fl[qMatchIdx].pi;attemptInPhase=0}
   const isQ=m.isQuestion||qMatchIdx>=0;
   const isWelcome=m.isWelcome===true||['WELCOME','GREETING'].includes(m.messageType);
   const isFb=m.messageType==='FEEDBACK'||m.isFeedback===true;
   const isHint=m.messageType==='HINT'||m.r==='hint';
   const isClarification=m.messageType==='CLARIFICATION';
   const assessmentStatus=['CORRECT','PARTIAL','INCORRECT','NEEDS_CLARIFICATION','REVIEW_REQUIRED','CLOSED_ASSESSED'].includes(m.assessmentStatus)?m.assessmentStatus:null;
   const isOk=assessmentStatus==='CORRECT';
   // Only associate evidence through its canonical item identifier; history order is not identity.
   const linkedEv=isOk&&m.itemId?myEv.find(ev=>ev.itemId===m.itemId||ev.payload?.itemId===m.itemId)||null:null;
    const phaseName=m.phaseName||fl.find(x=>x.pi===curPhaseIdx)?.phase||('Fase '+(curPhaseIdx+1));
    return {phaseIdx:curPhaseIdx,phaseName,isQ,isWelcome,isFb,isHint,isClarification,isOk,assessmentStatus,linkedEv};
  }
  if(m.r==='me'){
   attemptInPhase++;
   return {phaseIdx:m.phaseIdx!=null?m.phaseIdx:curPhaseIdx,phaseName:m.phaseName||fl.find(x=>x.pi===curPhaseIdx)?.phase||('Fase '+(curPhaseIdx+1)),attempt:m.attempt||attemptInPhase};
  }
  return {phaseIdx:curPhaseIdx};
 });
}

App.reg('estudiante','workshop',{
 label:'nav.subjects',
 icon:'chat',
 smoke:['a10'],
 async mount(aid){
  const key=bootstrapKey(aid);
  if(['loading','success','error'].includes(App.store.server.get(key).status))return;
  App.store.server.loading(key);
  try{
   const known=Q.sessionOf(App.me('estudiante').id,aid);
   const available=await App.api.get('/api/v1/student/assignments?assignmentId='+encodeURIComponent(aid),{routeScoped:true});
   const assignmentSession=available?.assignments?.find(row=>(row.assignment_id||row.assignmentId)===aid);
   const knownId=known?.id||assignmentSession?.session_id||assignmentSession?.sessionId;
   const existing=knownId?await App.api.get('/api/v1/tutor/sessions/'+encodeURIComponent(knownId)).catch(error=>{if(error.status===404)return null;throw error}):null;
   const started=existing?.session?{sessionId:existing.session.id}:await App.api.post('/api/v1/tutor/sessions/start',{assignmentId:aid});
   const sessionId=started.sessionId||started.session?.id;
   if(!sessionId)throw new Error('El servidor no confirmó la sesión de aprendizaje.');
   const [result,sessionResult]=await Promise.all([App.api.get('/api/v1/student/assignments/'+encodeURIComponent(aid)),existing||App.api.get('/api/v1/tutor/sessions/'+encodeURIComponent(sessionId))]);
   const data=result.workshop,server=sessionResult.session;
   if(!data?.workshopId||!server)throw new Error('No fue posible cargar el taller y su sesión.');
   const config={language:data.language||'es',title:data.title,objective:data.objective||'',phases:(data.phases||[]).map(phase=>({...phase,items:(phase.items||[]).map(item=>({...item,q:item.question,hints:item.unlockedHints||[]}))}))};
   const flat=App.tutor.flat(config),index=flat.findIndex(x=>x.pi===server.currentPhaseIndex&&x.ii===server.currentItemIndex);
   const session={id:server.id,studentId:server.studentId,assignmentId:aid,v:server.workshopVersionNumber,status:server.status==='COMPLETED'?'Completada':server.status==='PAUSED'?'Pausada':'En curso',cur:index>=0?index:flat.length,curItem:server.currentItemIndex||0,tA:server.totalAttempts||0,tH:server.totalHints||0,hints:server.hintsCount||0,hintsCount:server.hintsCount||0,wrong:server.attemptsCount||0,answers:[],startedAt:server.startedAt,last:server.lastActivityAt,log:(server.log||[]).map(m=>({r:['ai','assistant'].includes(m.role)?'ai':['me','student'].includes(m.role)?'me':m.role==='hint'?'hint':'sys',t:m.text??m.content??'',messageType:m.messageType||m.type||null,assessmentStatus:m.assessmentStatus||null,publicRules:m.publicRules||null,itemId:m.itemId||null,phaseIndex:Number.isInteger(m.phaseIndex)?m.phaseIndex:null,itemIndex:Number.isInteger(m.itemIndex)?m.itemIndex:null,isFeedback:(m.messageType||m.type)==='FEEDBACK'||m.isFeedback===true,isQuestion:m.messageType==='QUESTION'||m.isQuestion===true,isWelcome:['WELCOME','GREETING'].includes(m.messageType||m.type)||m.isWelcome===true,at:m.timestamp||m.at||Date.now()}))};
   Object.assign(session,publicProgress(server));
   if(session.status!=='Completada'&&flat[session.cur])session.log.push({r:'ai',t:flat[session.cur].item.q,isQuestion:true,itemId:flat[session.cur].item.id||null,phaseIndex:flat[session.cur].pi,itemIndex:flat[session.cur].ii,phaseName:flat[session.cur].phase,at:server.lastActivityAt});
   App.store.server.set(key,{sessionId});
   App.mutate(s=>{
    if(assignmentSession?.section_id&&assignmentSession?.subject_id){
     const subject={id:assignmentSession.subject_id,name:assignmentSession.subject_name};
     const priorSubject=s.subjects.find(row=>row.id===subject.id);if(priorSubject)Object.assign(priorSubject,subject);else s.subjects.push(subject);
     const section={id:assignmentSession.section_id,subjectId:assignmentSession.subject_id,group:assignmentSession.group_name};
     const priorSection=s.sections.find(row=>row.id===section.id);if(priorSection)Object.assign(priorSection,section);else s.sections.push(section);
    }
    const workshop={id:data.workshopId,title:data.title,subjectId:data.subjectId,status:'Publicado',publishedV:data.versionNumber,versions:[],config};
    const oldWorkshop=s.workshops.find(x=>x.id===data.workshopId);if(oldWorkshop)Object.assign(oldWorkshop,workshop);else s.workshops.push(workshop);
    const assignment={id:aid,workshopId:data.workshopId,sectionId:assignmentSession?.section_id||assignmentSession?.sectionId||Q.asg(aid)?.sectionId,status:'Publicado',due:data.dueDate,evalMode:data.evalMode||'Híbrida',type:data.isGraded?'Calificable':'Formativo'};
    const oldAssignment=s.assignments.find(x=>x.id===aid);if(oldAssignment)Object.assign(oldAssignment,assignment);else s.assignments.push(assignment);
    const oldSession=s.sessions.find(x=>x.id===server.id);if(oldSession)Object.assign(oldSession,session);else s.sessions.push(session);
   });
   if(session.status==='Completada')await refreshEvaluation(aid);
  }catch(err){App.store.server.error(key,err);App.refresh();UI.toast(err.message||'No fue posible cargar la sesión.','err')}
 },
 render(aid){
  const pack=ensureSession(aid);
  if(!pack){
   const cache=App.store.server.get(bootstrapKey(aid));
   if(cache.status==='error')return UI.page('Sesión no disponible','',UI.empty(e(cache.error?.message||'No fue posible cargar el taller.')),UI.btn('Volver','estBack',{kind:'sec',size:'sm'}));
   if(App.api&&typeof App.api.get==='function'){
    return UI.page('Cargando taller adaptativo…','',UI.loading('Cargando taller desde el servidor…'));
   }
   return UI.page('Taller no disponible','',UI.empty('No se encontró el taller'),UI.btn('Volver','estBack',{kind:'sec',size:'sm'}));
  }
 const {ses,a,w,cfg}=pack,fl=App.tutor.flat(cfg),done=ses.status==='Completada'||ses.cur>=fl.length;
 const curPhaseIdx=done?cfg.phases.length:fl[ses.cur].pi;
 const maxH=cfg.maxHints==null?3:cfg.maxHints;
 const tp=App.ui.typing==='session';
 const myEv=Q.evOf(x=>x.sessionId===ses.id).slice().reverse();
 const evalMode=a.evalMode||cfg.evalMode||'Híbrida';
 const questionHelp=ses.scoringPolicy==='QUESTION_HELP_V1',currentResult=ses.currentItemResult;
 const permitted=intent=>!tp&&ses.status==='En curso'&&ses.permittedIntents?.includes(intent);
 const evaluation=ses.evaluationStatus;
 const calibrationNote=evaluation?.calibration?.adjusted?' · incluye un ajuste de cohorte aprobado por tu docente':'';
 const evaluationText=ses.evaluationError?'No se pudo consultar la evaluación.':evaluation?.finalScore!=null?`Nota oficial publicada: ${evaluation.finalScore} / 5${calibrationNote}${evaluation.revisionPending?' · Hay una nueva revisión pendiente.':''}`:evaluation?.status==='FAILED_TECHNICAL'?'La evaluación está pendiente por un fallo técnico.':evaluation?.status==='PENDING_REVIEW'?'Tu taller está pendiente de revisión docente.':'Taller entregado. La evaluación está pendiente.';
 const results=ses.itemResults||[],resolved=new Set(['CORRECT','INCORRECT_EXHAUSTED','REVIEW_REQUIRED','CLOSED_ASSESSED']);
 const earlierResults=results.filter(item=>{const index=fl.findIndex(row=>row.item.id===item.itemId);return index>=0&&index<ses.cur&&resolved.has(item.status)});
 const completedCount=results.filter(item=>resolved.has(item.status)).length;
 const progressState=done?'Taller completado':currentResult?itemStates[currentResult.status]||'Responde esta pregunta':'Responde esta pregunta';
 const resultPanel=questionHelp?`<section class="session-progress" aria-live="polite" data-testid="qhelp-item-status">
  <div class="session-progress-current"><strong>${done?'Taller completado':`Pregunta ${Math.min(ses.cur+1,fl.length)} de ${fl.length}`}</strong><span class="tag ${currentResult?.status==='CORRECT'?'ok':'info'}">${e(progressState)}</span></div>
  <div class="session-progress-meta"><span>Progreso: ${completedCount} de ${fl.length} completadas</span>
   ${currentResult?`<span data-testid="qhelp-attempt-count">Intentos de esta pregunta: ${currentResult.attemptsCount??0} de ${currentResult.maxAttemptsPerItem??8}</span><span data-testid="qhelp-help-count">Ayudas: ${currentResult.cycleIndex} de ${currentResult.maxHelpDeliveries??3}</span><span data-testid="qhelp-points">Puntaje de esta pregunta: ${currentResult.points==null?'Pendiente':e(String(currentResult.points))} / ${e(String(currentResult.maxPoints))}</span>`:''}
  </div>
  ${currentResult?.componentScoring?.components?.length?`<details class="session-component-scores" data-testid="component-score-breakdown"><summary>${currentResult.componentScoring.provisional?'Ver avance provisional por componente':'Ver calificación por componente'} · ${e(currentResult.componentScoring.score||'0')} / ${e(String(currentResult.maxPoints))}</summary><ul>${currentResult.componentScoring.components.map(component=>`<li><span>${e(component.label)} · ${Math.round(component.achievementBps/100)} % logrado${component.helpFactorBps<10000?` · factor de ayuda ${Math.round(component.helpFactorBps/100)} %`:''}</span><b>${e(component.earnedPoints)} / ${e(component.maxPoints)}</b></li>`).join('')}</ul><small>El avance de cada parte se conserva; las ayudas sólo afectan los componentes a los que se dirigieron.</small></details>`:''}
  ${earlierResults.length?`<details class="session-progress-history"><summary>Ver resultados anteriores (${earlierResults.length})</summary><ul>${earlierResults.map(item=>`<li data-item-id="${e(item.itemId)}"><span>${e(fl.find(row=>row.item.id===item.itemId)?.phase||'Pregunta')} · ${e(itemStates[item.status]||item.status)}</span><b>${item.points==null?'Pendiente':e(String(item.points))} / ${e(String(item.maxPoints))}</b></li>`).join('')}</ul></details>`:''}
  ${questionHelp&&permitted('REQUEST_REVIEW_AND_CONTINUE')?`<div class="callout info exhausted-help-callout" role="note" data-testid="qhelp-exhausted-help"><div><b>${(currentResult?.maxHelpDeliveries??3)===0?'Esta pregunta no tiene pistas configuradas.':'Ya utilizaste todas las pistas disponibles.'}</b><p>${currentResult?.componentScoring?'Tu avance confirmado se conservará como puntaje parcial; puedes corregir antes de continuar.':'Tus avances se conservan. Puedes seguir corrigiendo sin otra pista o continuar dejando esta pregunta para revisión docente.'}</p>${UI.btn(currentResult?.componentScoring?'Continuar con puntaje parcial':'Continuar y dejar para revisión','sesContinueAfterHelps',{kind:'sec',size:'sm',data:{aid}})}</div></div>`:''}
 </section>`:'';
 const operationKey='workshop_operation_'+S().session.tenantId+'_'+ses.id;
 let savedTurnOperation;try{savedTurnOperation=JSON.parse(sessionStorage.getItem(operationKey)||'null')}catch{}
 ses.turnPending=!!savedTurnOperation?.key;
 const turnError=ses.turnError||(ses.turnPending?'Hay un envío pendiente de confirmar. Recupera su resultado antes de continuar.':'');

 /* Estado de visualización adaptable (Paneles colapsables, proporción y pestañas derechas) */
 const layoutMode=App.ui.sesLayout||'chat';
 const rightCollapsed=App.ui.rightCollapsed==null?layoutMode==='chat':!!App.ui.rightCollapsed;
 const focusMode=!!App.ui.focusMode;
 const inlineVisMap=App.ui.inlineVis||(App.ui.inlineVis={});
 const curItem=!done&&fl[ses.cur]?fl[ses.cur].item:null;
 const curSupportPlan=curItem?.supportPlan||curItem?.assessmentSpec?.supportPlan;
 const curPhaseName=!done&&fl[ses.cur]?fl[ses.cur].phase:'Taller completado';
 const contexts=App.workshopPresentation.contexts(fl,{activeIndex:done?-1:ses.cur,completed:done});
 const activeCase=contexts.active;
 const caseStateKey=`${aid}:v${ses.v}`;
 const caseSelections=App.ui.workshopCaseSelection||(App.ui.workshopCaseSelection={});
 const selectedCaseId=caseSelections[caseStateKey]||activeCase?.id||'';
 const tabId=canvasTabId(aid,ses.v);
 const graph=curSupportPlan?.type==='FUNCTION_GRAPH';
 const graphError=curItem?.materialUnavailable||curItem?.graphRequired&&!graph||graph&&curSupportPlan.usage==='REQUIRED_INPUT'&&!UI.graph.valid(curSupportPlan.scene);
 const graphZoom=graph&&!graphError?`<button type="button" class="ws-tbtn" data-act="sesZoomVisual" data-aid="${e(aid)}">Ampliar gráfica</button>`:'';
 const graphHtml=graphError?'<p role="alert">No se pudo cargar la gráfica. Recarga la página o avisa al docente. Tu intento no se descontará.</p>':
  curItem?.graphAvailable?`<button class="btn sec sm" data-act="sesRevealGraph" data-aid="${e(aid)}">Ver gráfica de apoyo</button>`:
  graph?UI.graph.render({...curSupportPlan,trigger:'INITIAL'},cfg.language||cfg.lang)+graphZoom:'';
 const defaultRightTab=curItem?.visual?'vis':contexts.hasCases?'cases':'guide';
 let rightTab=UI.tabOf(tabId,defaultRightTab);
 const rightTabs=[
  {k:'vis',l:'📊 Recurso Visual'},
  ...(contexts.hasCases?[{k:'cases',l:'🗂️ Casos'}]:[]),
  {k:'guide',l:'🎯 Guía y Rúbrica'},
  {k:'ev',l:'🏅 Evidencias',n:myEv.length||undefined}
 ];
 if(!rightTabs.some(tab=>tab.k===rightTab)){rightTab=defaultRightTab;App.ui.tab[tabId]=rightTab}

 /* Barra superior compacta del espacio de trabajo (Stepper + Controles de Paneles y Modo Enfoque) */
 const stepper=`<div class="stepper">${(cfg.phases||[]).map((p,i)=>`<span class="step ${i<curPhaseIdx?'done':i===curPhaseIdx?'on':''}"><i>${i<curPhaseIdx?'✓':i+1}</i>${e(p.name)}</span>`).join('')}</div>`;
 const workspaceBar=`<div class="ws-toolbar">
  <button type="button" id="workshop-menu-toggle" class="ws-tbtn" data-act="menu" aria-controls="side" aria-expanded="${!!App.ui.menu}">${UI.i('menu',16)} Abrir menú lateral</button>
  ${stepper}
  <div class="ws-tgroup" role="group" aria-label="Modo de visualización">
   <button type="button" class="ws-tbtn ${layoutMode==='split'&&!rightCollapsed?'on':''}" data-act="sesSetLayout" data-m="split" title="Vista dividida equilibrada (Chat + Recurso Visual)">⚖️ Dividida</button>
   <button type="button" class="ws-tbtn ${layoutMode==='wide'&&!rightCollapsed?'on':''}" data-act="sesSetLayout" data-m="wide" title="Ampliar columna de conversación con Daniela">💬 Chat amplio</button>
   <button type="button" class="ws-tbtn ${rightCollapsed?'on':''}" data-act="sesSetLayout" data-m="chat" title="Ocultar panel derecho y dedicar 100% al chat">📝 Solo Chat</button>
  </div>
  <button type="button" class="ws-tbtn ${!rightCollapsed?'on':''}" data-act="sesToggleRight" title="Mostrar u ocultar panel derecho de apoyo">◨ Panel der.</button>
  <button type="button" class="ws-tbtn ${focusMode?'on':''}" data-act="toggleFocusMode" title="Modo Enfoque: oculta barras externas para máxima concentración">${focusMode?'🗗 Salir de enfoque':'⛶ Modo Enfoque'}</button>
  ${focusMode?UI.btn('Salir del taller','estBack',{kind:'sec',size:'sm'}):''}
 </div>`;

 const findVisual=m=>{if(m.visual)return m.visual;if(m.r!=='ai')return null;const f=fl.find(x=>x.item.q===m.t);return f&&f.item.visual?f.item.visual:null};
 const traces=buildTurnTrace(ses.log,fl,myEv);
 const lastSpecialIdx=(()=>{for(let k=ses.log.length-1;k>=0;k--){const x=ses.log[k];if(x.r==='hint'||x.isFeedback||(x.r==='ai'&&k>0&&!x.isQuestion&&!fl.find(f=>f.item.q===x.t)))return k}return -1})();

 const currentGraphIndex=graphHtml?ses.log.findLastIndex((m,i)=>m.r==='ai'&&traces[i]?.isQ&&
   (m.itemId&&curItem.id?m.itemId===curItem.id:m.t===curItem.q)):-1;
 const renderMsg=(m,idx)=>{
  const tr=traces[idx]||{};
  if(m.r==='sys')return `<div class="msg sys"><div>${e(m.t)}</div></div>`;
  if(m.r==='hint'){
   const showSt=idx===lastSpecialIdx&&UI.danielaSticker;
   return `<div class="msg hint" style="background:#fffbeb;border:1px solid #fcd34d;border-left:4px solid #f59e0b">${showSt?UI.danielaSticker('hint','💡 Pista gradual de Daniela'):UI.danielaIdentity('hint','Daniela · Pista socrática',{style:'color:#92400e;font-weight:700;margin-bottom:4px'})}<div class="workshop-message-body">${e(m.t)}</div></div>`;
  }
  if(m.r==='me'){
   return UI.workshopMessage({label:'Tú',metadata:`${tr.phaseName||'Fase activa'} · Intento #${tr.attempt||1}`,bodyHtml:formatStudentResponse(m.t)});
  }
  const vis=findVisual(m);
  const {isQ,isWelcome,isFb,isHint,isClarification,isOk,assessmentStatus,linkedEv}=tr;
  const bubbleStyle=isFb&&assessmentStatus==='CORRECT'
   ?'background:#ecfdf5;border:1px solid #6ee7b7;border-left:4px solid #10b981;color:#064e3b'
   :isFb&&assessmentStatus==='PARTIAL'
    ?'background:#fffbeb;border:1px solid #fcd34d;border-left:4px solid #f59e0b;color:#78350f'
    :isFb&&assessmentStatus==='INCORRECT'
     ?'background:#fef2f2;border:1px solid #fecaca;border-left:4px solid #ef4444;color:#7f1d1d'
     :isFb||isClarification
      ?'background:#f1f5f9;border:1px solid #cbd5e1;border-left:4px solid #64748b;color:#334155'
      :isHint?'background:#eff6ff;border:1px solid #bfdbfe;border-left:4px solid #3b82f6;color:#1e3a8a'
   :isQ?'background:#eff6ff;border:1px solid #bfdbfe;border-left:4px solid #2563eb;color:#1e293b;max-width:94%'
   :'';
  const resolvedCase=isQ?App.workshopPresentation.contextForQuestion(fl,m,contexts):null;
  const caseEntry=resolvedCase?.row||null;
  const caseItem=caseEntry;
  const caseText=String(caseItem?.item?.scenario||'').trim();
  const caseRef=caseText&&resolvedCase?.group&&resolvedCase?.reference?{group:resolvedCase.group,ref:resolvedCase.reference}:null;
  const rawQuestion=String(m.t||'');
  const isActiveQuestion=isQ&&Boolean(curItem)&&(m.itemId&&curItem.id?m.itemId===curItem.id:rawQuestion===curItem.q);
  const questionText=caseText&&rawQuestion.startsWith(caseText)
   ?(rawQuestion.slice(caseText.length).replace(/^[\s:;,.!?—–-]+/u,'').trim()||rawQuestion)
   :rawQuestion;
  const parsedQ=isQ?parseSubQuestions(questionText):null;
  const isMultiQ=parsedQ&&parsedQ.parts.length>1;
  const whoLabel=m.messageType==='GREETING'?'👋 Daniela · Saludo':isFb
   ?(assessmentStatus==='CORRECT'?'✅ Daniela · Respuesta correcta':assessmentStatus==='PARTIAL'?'🟡 Daniela · Avance parcial':assessmentStatus==='INCORRECT'?'🧭 Daniela · Revisa tu razonamiento':assessmentStatus==='REVIEW_REQUIRED'?'🕒 Daniela · Requiere revisión':'Daniela · Retroalimentación')
   :isHint?'💡 Daniela · Pista socrática'
   :isClarification?'ℹ️ Daniela · Aclaración'
   :isQ?`📌 Pregunta activa · ${tr.phaseName||'Fase'}${isMultiQ?` (${parsedQ.parts.length} puntos a responder)`:''}`
   :'👋 Daniela · Bienvenida al taller';
  const whoColor=isFb?(assessmentStatus==='CORRECT'?'#047857':assessmentStatus==='PARTIAL'?'#b45309':assessmentStatus==='INCORRECT'?'#b91c1c':'#475467'):isQ?'#1d4ed8':'#475467';
  const showSticker=isFb&&idx===lastSpecialIdx&&UI.danielaSticker;
  const stickerKind=isOk?'celebrate':m.fbKind==='oos'?'thinking':'hint';
  const identityKind=isWelcome?'warm':isHint?'hint':isFb?(assessmentStatus==='CORRECT'?'celebrate':assessmentStatus==='REVIEW_REQUIRED'?'evaluator':assessmentStatus==='INCORRECT'?'thinking':'tutor'):'tutor';
  const headHtml=showSticker
   ?UI.danielaSticker(stickerKind,whoLabel)
   :UI.danielaIdentity(identityKind,whoLabel,{style:`color:${whoColor};font-weight:700;margin-bottom:4px`});
  const welcomeRules=m.messageType==='WELCOME'&&m.publicRules?m.publicRules:null;
  const welcomeRulesHtml=welcomeRules?`<details class="welcome-public-rules"><summary>Ver reglas de evaluación</summary><ul>
   ${welcomeRules.objective?`<li><b>Propósito:</b> ${e(welcomeRules.objective)}</li>`:''}
   ${welcomeRules.totalPoints!=null?`<li><b>Puntaje total:</b> ${e(welcomeRules.totalPoints)} puntos.</li>`:''}
   ${welcomeRules.scaleMax!=null?`<li><b>Escala:</b> de 0 a ${e(welcomeRules.scaleMax)}.</li>`:''}
   <li><b>Modo:</b> ${e(welcomeRules.evaluationMode||'según la configuración del taller')}.</li>
   ${welcomeRules.attemptText?`<li>${e(welcomeRules.attemptText)}.</li>`:''}
   <li>${welcomeRules.helpLimit>0?`Hasta ${e(welcomeRules.helpLimit)} ${welcomeRules.helpLimit===1?'pista':'pistas'} por pregunta.`:'Este taller no tiene pistas configuradas.'}</li>
   ${welcomeRules.helpFactorText?`<li>${e(welcomeRules.helpFactorText)}</li>`:''}
  </ul></details>`:'';

  /* Si es una pregunta con múltiples interrogantes, las separamos en tarjetas numeradas claras */
  const bodyHtml=isMultiQ
   ?`${parsedQ.intro?`<div class="q-intro">${formatMathFormulas(parsedQ.intro)}</div>`:''}<div class="q-sublist">${parsedQ.parts.map((pt,pi)=>`<div class="q-subitem"><span class="q-subnum">${pi+1}</span><div>${formatMathFormulas(pt)}</div></div>`).join('')}</div>`
   :`<div style="margin-top:2px">${formatMathFormulas(questionText)}</div>`;
  const caseHtml=caseText?`<details class="workshop-text-case" ${isActiveQuestion?'open':''}><summary>Leer el caso · puedes consultarlo cuando quieras</summary><div>${e(caseText)}</div></details>${caseRef?`<button type="button" id="ses-open-case-${caseRef.ref.index}" class="ws-tbtn workshop-open-case" data-act="sesOpenCases" data-aid="${e(aid)}" data-case-id="${e(caseRef.group.id)}" data-return-focus="ses-open-case-${caseRef.ref.index}" aria-label="Consultar en el lienzo el contexto de ${e(caseRef.ref.label)}">🗂️ Consultar en el Lienzo</button>`:''}`:'';

  /* Píldora de auditoría matemática interactiva cuando el mensaje del tutor contiene diagnóstico paso a paso */
  const mathAuditHtml=(m.mathAudit&&m.mathAudit.steps&&m.mathAudit.steps.length>1)
   ?`<div class="card" style="margin-top:8px;background:#ffffff;border:1px solid #cbd5e1;padding:8px 10px;font-size:12px">
      <div style="font-weight:700;color:${m.mathAudit.procedureValidUntilStep===m.mathAudit.totalSteps?'#059669':'#b45309'};margin-bottom:4px;display:flex;align-items:center;justify-content:space-between">
       <span>📐 Auditoría paso a paso: ${m.mathAudit.procedureValidUntilStep===m.mathAudit.totalSteps?'✔ Procedimiento 100% equivalente':'⚠️ Revisión de pasos'}</span>
       ${m.mathAudit.isCalculus?'<span class="tag info" style="font-size:10px">∫ Cálculo / Primitivas</span>':''}
      </div>
      ${m.mathAudit.missingConstantOfIntegration?'<div style="color:#b45309;font-size:11px;margin-bottom:6px">⚠️ <b>Nota:</b> Primitiva correcta, pero omitiste la constante de integración (+ C).</div>':''}
      <div style="display:flex;gap:6px;flex-wrap:wrap">
       ${m.mathAudit.steps.map((st,sIdx)=>`<span class="tag ${st.isEq?'ok':'warn'}" style="font-family:monospace;font-size:11px">Paso ${sIdx+1}: ${e(st.raw)} ${st.isEq?'✔':'⚠️'}</span>`).join('')}
      </div>
     </div>`
   :'';

  /* Gestión inteligente del recurso visual: sin duplicación cortada cuando el panel derecho está abierto */
  const showInline=!!inlineVisMap[idx]||rightCollapsed;
  const visHtml=vis
   ?(showInline
     ?`<div class="ws-visual" style="margin-top:10px">
        <div class="row" style="margin-bottom:6px;justify-content:flex-end;gap:6px">
         <button type="button" class="btn sec sm" data-act="sesZoomVisual" data-aid="${aid}" data-idx="${idx}">🔍 Ampliar con pregunta</button>
         ${!rightCollapsed?`<button type="button" class="btn ghost sm" data-act="sesToggleInlineVis" data-idx="${idx}">Ocultar copia en el chat</button>`:''}
        </div>
        ${vis}
       </div>`
     :`<div class="vis-anchor">
        <span>📊 <b>Recurso visual asociado:</b> Disponible completo en el lienzo derecho para consultarlo mientras respondes.</span>
        <span class="vis-anchor-acts">
         <button type="button" class="btn sec sm" data-act="sesFocusRightVis" data-aid="${e(aid)}">👉 Ver en panel derecho</button>
         <button type="button" class="btn sec sm" data-act="sesZoomVisual" data-aid="${aid}" data-idx="${idx}">🔍 Ampliar tabla/gráfico</button>
         <button type="button" class="btn ghost sm" data-act="sesToggleInlineVis" data-idx="${idx}">Mostrar aquí</button>
        </span>
       </div>`)
   :'';

  /* Sello de trazabilidad de evidencia directamente bajo la retroalimentación de logro */
  const evHtml=linkedEv
   ?`<div><button type="button" class="ev-inline-pill" data-act="sesOpenEvTab" data-aid="${e(aid)}" title="Ver detalle en la pestaña de Evidencias">🏅 Evidencia registrada en ${e(linkedEv.activity)} · ${linkedEv.ai&&linkedEv.ai.independenceMode==='INDEPENDENT'?'Logro Independiente':'Logro Asistido'} · Propuesta IA: <b>${linkedEv.ai&&linkedEv.ai.suggestedScore!=null?linkedEv.ai.suggestedScore:'—'}/5.0</b> →</button></div>`
   :'';

  return `<div class="msg ai${isQ&&!isFb?' question-active':''}"${isQ&&!isFb?' data-current-question="1"':''} style="${bubbleStyle}">${headHtml}${caseHtml}<div class="workshop-message-body">${bodyHtml}</div>${idx===currentGraphIndex?graphHtml:''}${welcomeRulesHtml}${mathAuditHtml}${visHtml}${evHtml}</div>`;
 };

 /* Preparación del Compositor de Respuesta (Modo Por Puntos vs. Modo Multilínea Libre) */
 const activeParsed=curItem?parseSubQuestions(curItem.q):{intro:'',parts:[]};
 const hasMultiParts=activeParsed.parts.length>1;
 const ansMode=hasMultiParts?(App.ui.ansMode||'parts'):'free';
 const partDrafts=App.ui.partDrafts||(App.ui.partDrafts={});
 const curDraftKey=`${ses.id}_${ses.cur}`;
 const curParts=partDrafts[curDraftKey]||(partDrafts[curDraftKey]=activeParsed.parts.map(()=>''));
 const freeDraft=(App.ui.freeDraft&&App.ui.freeDraft[curDraftKey])||savedDraft(ses);

 const composerHtml=done
  ?`<div class="callout info" data-testid="final-evaluation-status" style="margin-top:12px"><div><b>Taller entregado</b><p>${e(evaluationText)}</p></div></div>
    <div class="row">${UI.btn('Actualizar evaluación','sesRefreshEvaluation',{kind:'sec',data:{aid}})}${UI.btn('Ver mi perfil de aprendizaje','estGoProfile',{icon:'chart'})}${questionHelp?'':UI.btn('Reiniciar práctica','sesRestart',{kind:'sec',icon:'refresh',data:{aid}})}</div>`
  :`<div class="ans-box">
     ${hasMultiParts?`<div class="ans-head"><span class="tag info">${activeParsed.parts.length} partes</span><div class="row" style="gap:6px">
       ${curItem&&curItem.visual?`<button type="button" class="ws-tbtn" style="background:#eff6ff;color:#1d4ed8;border:1px solid #bfdbfe" data-act="sesZoomVisual" data-aid="${aid}">🔍 Consultar tabla/gráfico en grande</button>`:''}
       <div class="ws-tgroup">
        <button type="button" class="ws-tbtn ${ansMode==='parts'?'on':''}" data-act="sesSetAnsMode" data-m="parts">📋 Responder por puntos (<span data-parts-count aria-live="polite">${curParts.filter(x=>x&&x.trim()).length}/${activeParsed.parts.length}</span>)</button>
        <button type="button" class="ws-tbtn ${ansMode==='free'?'on':''}" data-act="sesSetAnsMode" data-m="free">✍️ Texto único</button>
       </div></div>`:''}
     ${hasMultiParts&&ansMode==='parts'
      ?`<div class="ans-parts">${activeParsed.parts.map((pt,pi)=>{
         const val=curParts[pi]||'';
         const okPart=!!val.trim();
         return `<div class="ans-part-row ${okPart?'filled':''}">
          <span class="q-subnum" style="background:${okPart?'#10b981':'#2563eb'}">${okPart?'✓':pi+1}</span>
          <div class="ans-part-body">
           <div class="ans-part-lbl"><span>${e(pt)}</span>${okPart?'<span style="color:#059669;font-size:10.5px">Listo ✓</span>':'<span style="color:#64748b;font-size:10.5px">Pendiente</span>'}</div>
          <textarea rows="2" data-in="sesPartIn" data-key="${e(curDraftKey)}" data-pi="${pi}" data-submit-shortcut="sesSend" data-aid="${aid}" placeholder="Escribe aquí tu respuesta al punto ${pi+1}…" ${tp?'disabled':''}>${e(val)}</textarea>
          </div>
         </div>`;
        }).join('')}</div>`
      :`<textarea id="ses-in" class="ans-free-ta workshop-answer-textarea${App.ui.sesEditorExpanded?' is-expanded':''}" rows="2" aria-label="Tu respuesta" data-in="sesFreeIn" data-key="${e(curDraftKey)}" data-submit-shortcut="sesSend" data-aid="${aid}" placeholder="Escribe tu respuesta. Enter añade una fila; Ctrl+Enter envía." ${tp?'disabled':''}>${e(freeDraft)}</textarea>`}
     <div class="workshop-answer-context"><span aria-label="Tu respuesta para ${e(curPhaseName)}">✍️ <b><span class="workshop-answer-caption">Tu respuesta para </span>${e(curPhaseName)}</b></span><span class="workshop-answer-context-actions"><button type="button" class="ws-tbtn workshop-show-question" data-act="sesShowQuestion" data-phase="${e(curPhaseName)}" data-question="${e(curItem?.q||'')}">📌 Ver pregunta</button>${curItem&&curItem.visual?`<button type="button" class="ws-tbtn" data-act="sesZoomVisual" data-aid="${aid}">🔍 Apoyo visual</button>`:''}${!hasMultiParts||ansMode==='free'?`<button type="button" class="chip" data-act="sesToggleEditor" aria-expanded="${!!App.ui.sesEditorExpanded}" aria-label="${App.ui.sesEditorExpanded?'Reducir':'Ampliar'} el editor de respuesta">${App.ui.sesEditorExpanded?'Reducir':'Ampliar'}</button>`:''}</span></div>
     ${graphHtml||graph?'':curSupportPlan?.usage==='REQUIRED_INPUT'||questionHelp&&!['TABLE','RESPONSE_ORGANIZER'].includes(curSupportPlan?.type)?UI.questionSupport({plan:curSupportPlan?{...curSupportPlan,diagnosis:currentResult?.diagnosis}:null,language:cfg.language||cfg.lang}):''}
     ${questionHelp?UI.responseOrganizer({key:draftKey(ses),diagnosis:currentResult?.diagnosis,format:currentResult?.responseFormat,supportPlan:{...(curSupportPlan||{}),diagnosis:currentResult?.diagnosis},question:curItem?.q,action:'sesOrganize',aid,itemId:curItem?.id||currentResult?.itemId,context:`${ses.id}:${currentResult?.itemId||''}:${ses.cur}`,isContextActive:()=>{const live=S().sessions.find(row=>row.id===ses.id),item=live&&App.tutor.flat(cfg)[live.cur]?.item;return App.parse().param===aid&&!!item&&item.id===(curItem?.id||currentResult?.itemId)},disabled:tp,language:cfg.language||cfg.lang}):''}
     ${turnError?`<div class="callout err" role="alert" data-testid="session-turn-error"><div><b>${ses.turnPending?'Resultado pendiente de confirmar':'No se pudo procesar la respuesta'}</b><p>${e(turnError)} Tu texto se conserva.${ses.turnPending?' Consulta el resultado guardado antes de enviar otra respuesta.':' Puedes volver a intentarlo.'}</p>${ses.turnPending?UI.btn('Recuperar resultado','sesRecoverTurn',{kind:'sec',size:'sm',data:{aid}}):''}</div></div>`:''}
     <div class="row" style="margin-top:8px">
      <div class="chips">
       <button class="chip" data-act="sesHint" data-aid="${aid}" ${(questionHelp?!permitted('REQUEST_HELP'):ses.hints>=maxH||tp)?'disabled':''}><span class="only-wide">💡 Solicitar ayuda (${questionHelp?currentResult?.cycleIndex??0:ses.hints}/${questionHelp?currentResult?.maxHelpDeliveries??3:maxH})</span><span class="only-narrow">💡 Pista</span></button>
       ${questionHelp?`<button class="chip" data-act="sesClarify" data-aid="${aid}" ${permitted('CLARIFY_STATEMENT')?'':'disabled'}><span class="only-wide">Aclarar el enunciado</span><span class="only-narrow">Aclarar</span></button>`:`<button class="chip" data-act="sesQuick" data-aid="${aid}" data-k="idk"><span class="only-wide">❓ No sé cómo seguir</span><span class="only-narrow">❓ No sé</span></button>`}
      </div>
      <span class="sp"></span>
      ${UI.btn('Enviar respuesta','sesSend',{icon:'send',data:{aid},disabled:graphError||(questionHelp?!permitted('SUBMIT_ANSWER'):tp||ses.status==='Pausada')})}
     </div>
    </div>`;

 /* Panel Derecho Organizado en 3 Pestañas Limpias (sin doble scroll vertical) */
 const requiredMaterial=curSupportPlan?.usage==='REQUIRED_INPUT'&&!graph?UI.questionSupport({plan:curSupportPlan,language:cfg.language||cfg.lang}):'';
 const rightVisualPane=graphHtml?'La gráfica está junto a la pregunta.':requiredMaterial?requiredMaterial:curItem&&curItem.visual
  ?`<div class="sticky-q-bar">
     <div class="row" style="margin-bottom:4px"><b style="color:#1d4ed8">📌 Pregunta activa que estás respondiendo (${e(curPhaseName)}):</b><span class="sp"></span><button type="button" class="btn sec sm" data-act="sesZoomVisual" data-aid="${aid}">🔍 Pantalla completa</button></div>
     ${hasMultiParts
      ?`<div style="display:flex;flex-direction:column;gap:3px">${activeParsed.parts.map((pt,pi)=>`<div><b>${pi+1}.</b> ${e(pt)}</div>`).join('')}</div>`
      :`<div>${e(curItem.q)}</div>`}
    </div>
    <div id="ses-right-vis" style="font-size:13px;overflow-x:auto">${U.renderVisualSafe(curItem.visual)}</div>`
  :UI.empty('No hay material visual disponible en esta pregunta.','file');

 const rightCasePane=contexts.hasCases?`<section class="workshop-cases" aria-label="Casos y contextos trabajados">
  ${done?`<div class="callout info workshop-cases-status"><div><b>Taller completado</b><p>Puedes volver a consultar los contextos que acompañaron las preguntas.</p></div></div>`:activeCase?`<article class="workshop-case-card is-current" data-testid="active-workshop-case" data-active-case-id="${e(activeCase.id)}"><div class="workshop-case-heading"><span class="tag ok">En uso ahora</span><b>${e(activeCase.references[activeCase.references.length-1]?.label||curPhaseName)}</b></div><div class="workshop-case-text">${e(activeCase.text)}</div><small>Contexto asociado a: ${activeCase.references.map(ref=>e(ref.label)).join(' · ')}</small></article>`:''}
  ${!done&&selectedCaseId&&activeCase&&selectedCaseId!==activeCase.id?`<div class="callout info workshop-case-return"><div>Estás consultando un contexto anterior.</div>${UI.btn('Volver al caso actual','sesReturnCurrentCase',{size:'sm',kind:'sec',data:{aid}})}</div>`:''}
  ${(done?contexts.all:contexts.groups).length?`<div class="workshop-case-history"><h3>${done?'Contextos trabajados':'Contextos anteriores'}</h3>${(done?contexts.all:contexts.groups).map(group=>`<details class="workshop-context-card ${selectedCaseId===group.id?'is-selected':''}" ${selectedCaseId===group.id?'open':''}><summary><span>${e(group.references[0]?.label||'Contexto')}</span><small>${group.references.length>1?`Contexto compartido · ${group.references.length} preguntas`:'Contexto ya presentado'}</small></summary><div class="workshop-case-text">${e(group.text)}</div><small>Preguntas relacionadas: ${group.references.map(ref=>e(ref.label)).join(' · ')}</small>${selectedCaseId!==group.id?UI.btn('Consultar este contexto','sesSelectCase',{size:'sm',kind:'sec',data:{aid,id:group.id}}):UI.tag('En consulta','info')}</details>`).join('')}</div>`:''}
 </section>`:UI.empty(done?'Esta sesión no contiene casos textuales para consultar.':'Esta pregunta no tiene un caso textual asociado.','file');
 const rightGuidePane=`<div class="cfgrow"><div class="k">Objetivo</div><div class="v">${e(cfg.objective||'No disponible en esta vista.')}</div></div>
  <div class="cfgrow"><div class="k">Competencias</div><div class="v">${App.workshopCompetencySelection(cfg).ids.map(id=>UI.tag(e(Q.comp(id)?.name||id),'gr')).join(' ')||'No disponibles en esta vista.'}</div></div>
  ${cfg.achievement?`<div class="cfgrow"><div class="k">Criterio de logro</div><div class="v">${e(cfg.achievement)}</div></div>`:''}
  <div class="cfgrow"><div class="k">Rúbrica</div><div class="v">${e(cfg.rubricSpec||'No disponible en esta vista. Consulta con tu docente los criterios de evaluación.')}</div></div>
  <div class="cfgrow"><div class="k">Modo de evaluación</div><div class="v">${UI.tag(e(evalMode),evalMode==='Automática'?'ok':evalMode==='Híbrida'?'info':'warn')}</div></div>
  <div class="cfgrow"><div class="k">Avance</div><div class="v">${UI.bar(done?100:App.tutor.progress(ses,cfg),done?'ok':'')}<small class="mut">${done?'Completado (100 %)':`Actividad ${ses.cur+1} de ${fl.length}`}</small></div></div>`;

 const ownMessages=ses.log.filter(message=>message.r==='me'&&message.t?.trim());
 const rightEvPane=myEv.length
  ?`<div class="list">${myEv.map((ev,ei)=>{
     const indep=ev.ai&&ev.ai.independenceMode==='INDEPENDENT';
     return `<div class="li"><div class="grow"><div class="t">#${ei+1} · ${e(ev.activity)} — ${e(Q.comp(ev.compId)?Q.comp(ev.compId).name:'Competencia')} ${UI.tag(indep?'Logro independiente':'Logro asistido',indep?'ok':'info')}</div><div class="s" style="margin-top:3px"><b>Respuesta registrada:</b> “${e(ev.response)}”</div><div class="s">${e(ev.help)} · Nota sugerida: <b>${ev.ai&&ev.ai.suggestedScore!=null?ev.ai.suggestedScore:'—'}/5.0</b></div></div>${UI.levelTag(ev.review.status==='mod'?ev.review.level:ev.ai.level,ev.review.status==='pend')}</div>`;
    }).join('')}</div>`
  :ownMessages.length?`<section data-testid="workshop-own-messages"><h3>Tus mensajes de esta sesión</h3>
    <p class="mut">El desglose de evidencias no está disponible. Este historial incluye tus respuestas y solicitudes de ayuda.</p>
    <ol>${ownMessages.map(message=>`<li style="white-space:pre-wrap;overflow-wrap:anywhere">${e(message.t)}</li>`).join('')}</ol></section>`
  :UI.empty('Todavía no hay mensajes tuyos ni evidencias disponibles en esta sesión.','file');

 const gridCls=rightCollapsed?'mode-chat':layoutMode==='wide'?'mode-wide':'mode-split';

 return UI.page(e(w.title),`${e(Q.secName(Q.section(a.sectionId)))} · versión fijada v${ses.v}${a.type==='Formativo'?' · Formativo (0 %)':Number.isFinite(a.weight)?' · Peso '+a.weight+' %':''} · Evaluación ${e(evalMode)}`,
 `<header class="workshop-session-heading"><div class="workshop-session-title"><h1>${e(w.title)}</h1><div><span class="tag info">${e(curPhaseName)}</span><span class="workshop-question-position">${done?'Taller completado':`Pregunta ${Math.min(ses.cur+1,fl.length)} de ${fl.length}`}</span></div></div><button type="button" class="btn sec sm" data-act="estBack">Volver a mis materias</button></header>
 <details class="workshop-options"><summary>Opciones y ayuda</summary><div class="workshop-options-body"><p class="mut">Lee la pregunta de Daniela, responde en el campo inferior y envía cuando quieras que revise tu razonamiento. Puedes solicitar una pista o aclarar el enunciado sin perder lo escrito.</p>${workspaceBar}<div class="workshop-session-meta">${e(Q.secName(Q.section(a.sectionId)))} · v${ses.v} · ${e(evalMode)}</div></div></details>
 <div class="ses-grid ${gridCls}">
  <div class="workshop-primary-col">${UI.card(UI.danielaIdentity('tutor','Daniela · Tutora Socrática'),
   `${App.ui.sesChatUnreadFor===aid?'<button class="chip workshop-new-message" type="button" data-act="sesGoLatest">Hay una respuesta nueva · Ir al final</button>':''}
   <div class="chat workshop-chat" id="ses-chat" data-keep="smart">${ses.log.map((m,idx)=>renderMsg(m,idx)).join('')}${graphHtml&&currentGraphIndex<0?`<div class="msg ai question-active" data-current-question="1"><p>${e(curItem.scenario||'')}</p><p>${e(curItem.q)}</p>${graphHtml}</div>`:''}${tp?`<div class="msg ai typing" style="display:flex;align-items:center;gap:10px">${UI.daniela?UI.daniela('thinking',{size:'sm',decorative:true}):''}<span class="mut" style="font-size:12px">Daniela está analizando tu razonamiento</span><i></i><i></i><i></i></div>`:''}</div>
   ${resultPanel}${composerHtml}`,
   {cls:'workshop-conversation-card',actions:`<span class="tag gr">Intentos: ${ses.tA}</span><span class="tag gr">Ayudas: ${ses.tH}</span>${done?'':ses.status==='Pausada'?UI.btn('Reanudar','sesResume',{size:'sm',kind:'pri',data:{aid}}):UI.btn('Pausar','sesPause',{size:'sm',kind:'sec',icon:'pause',data:{aid}})}${!done&&questionHelp?UI.btn('Entregar taller','sesFinish',{size:'sm',kind:'sec',data:{aid},disabled:tp||ses.status==='Pausada'||!(ses.itemResults||[]).length||ses.itemResults.some(item=>!['CORRECT','INCORRECT_EXHAUSTED','REVIEW_REQUIRED','CLOSED_ASSESSED'].includes(item.status))}):''}`})}</div>
  ${rightCollapsed?'':`<div id="ses-right-col">
   ${UI.card('Lienzo de Apoyo y Trazabilidad',
    `${UI.tabs(tabId,rightTabs,defaultRightTab)}
     <section id="${tabId}-panel-${rightTab}" role="tabpanel" aria-labelledby="${tabId}-tab-${rightTab}" tabindex="0">${rightTab==='vis'?rightVisualPane:rightTab==='cases'?rightCasePane:rightTab==='guide'?rightGuidePane:rightEvPane}</section>`,
    {actions:`<button type="button" class="btn ghost sm" data-act="sesToggleRight" data-aid="${e(aid)}" data-return-focus="${e(App.ui.workshopCaseReturnFocusId||'')}" title="Ocultar panel derecho">◨ Ocultar</button>`})}
  </div>`}
 </div>`, '', {compact:true,banner:false,className:'workshop-page'});
}});

function collectCurrentDraft(ses,cfg){
 const fl=App.tutor.flat(cfg),done=ses.status==='Completada'||ses.cur>=fl.length;
 if(done)return '';
 const curItem=fl[ses.cur]?fl[ses.cur].item:null;
 const activeParsed=curItem?parseSubQuestions(curItem.q):{intro:'',parts:[]};
 const hasMultiParts=activeParsed.parts.length>1;
 const ansMode=hasMultiParts?(App.ui.ansMode||'parts'):'free';
 const curDraftKey=`${ses.id}_${ses.cur}`;
 if(hasMultiParts&&ansMode==='parts'){
  const domAreas=[...document.querySelectorAll(`textarea[data-in="sesPartIn"][data-key="${curDraftKey}"]`)];
  const vals=domAreas.length?domAreas.map(a=>a.value.trim()):((App.ui.partDrafts&&App.ui.partDrafts[curDraftKey])||[]);
  const nonEmpty=vals.filter(Boolean);
  if(!nonEmpty.length)return '';
  return vals.map((v,i)=>`${i+1}) ${v||'(Sin responder)'}`).join('\n');
 }
 const inp=document.getElementById('ses-in');
 if(inp&&inp.value.trim())return inp.value.trim();
 return (App.ui.freeDraft&&App.ui.freeDraft[curDraftKey]||'').trim();
}

function clearCurrentDraft(ses){
 const curDraftKey=`${ses.id}_${ses.cur}`;
 if(App.ui.partDrafts)delete App.ui.partDrafts[curDraftKey];
 if(App.ui.freeDraft)delete App.ui.freeDraft[curDraftKey];
 const inp=document.getElementById('ses-in');if(inp)inp.value='';
 try{sessionStorage.removeItem(draftKey(ses))}catch{}
}

App.act('sesOrganize',(el,options={})=>{
 if(!options.fromOrganizer)return false;
 const pack=ensureSession(el.dataset.aid);if(!pack||App.ui.typing==='session')return false;
 const {ses,cfg}=pack,addition=UI.organizedResponse(el.dataset.key,el.dataset.signature);
 if(!addition){UI.toast('Completa al menos una parte antes de añadirla.','info');return false}
 const labels=JSON.parse(el.dataset.labels||'[]'),signature=el.dataset.signature,item=App.tutor.flat(cfg)[ses.cur]?.item;
 if(item?.id!==el.dataset.itemId||ses.status!=='En curso'){UI.toast('Esta pregunta ya cambió. Tus partes siguen guardadas para la pregunta original.','warn');return false}
 const text=[collectCurrentDraft(ses,cfg)||savedDraft(ses),addition].filter(Boolean).join('\n\n'),prior=UI.organizerState(el.dataset.key,signature);
 if(!UI.clearOrganizer(el.dataset.key,signature,labels)){UI.toast('No se pudieron actualizar las partes guardadas. Revisa el texto antes de continuar.','err');return false}
 if(!saveDraft(ses,text)){UI.restoreOrganizer(el.dataset.key,signature,prior);UI.toast('No se pudo guardar tu respuesta en esta pestaña. Tus partes se conservaron.','err');return false}
 App.ui.ansMode='free';App.ui.freeDraft=App.ui.freeDraft||{};App.ui.freeDraft[`${ses.id}_${ses.cur}`]=text;
 App.refresh();App.ui.modalReturnFocus=document.getElementById('ses-in');
 App.ui.organizerNotice={message:'Añadido a tu respuesta. Revísala antes de enviarla. No se consumieron pistas.',kind:'info'};
 return true;
});

async function sendQuestionIntent(aid,intent,text='',unableToAnswer=false,recover=false){
 const pack=ensureSession(aid);if(!pack||App.ui.typing==='session')return;
 const {ses,cfg}=pack,current=ses.currentItemResult,operationKey='workshop_operation_'+S().session.tenantId+'_'+ses.id;
 let operation;try{operation=JSON.parse(sessionStorage.getItem(operationKey)||'null')}catch{}
 if(recover){if(!operation?.key||!operation?.payload){ses.turnError='No se encontró el envío pendiente. Actualiza el taller para consultar su estado.';App.refresh();return}}
 if((!recover&&ses.status!=='En curso')||(!recover&&!current)||(!recover&&!ses.permittedIntents.includes(intent)))return;
 const followChat=UI.chatAtBottom('ses-chat');
 ses.turnError=null;
 if(!recover)saveDraft(ses,collectCurrentDraft(ses,cfg));
 const payload=recover?operation.payload:{intent,itemId:current.itemId,expectedRevision:current.revision,studentMessage:text,...(unableToAnswer?{unableToAnswer:true}:{})};
 const identity=JSON.stringify(payload);
 if(operation?.key&&!operation.payload&&operation.identity===identity){operation.payload=payload;try{sessionStorage.setItem(operationKey,JSON.stringify(operation))}catch{}}
 if(operation&&!recover&&operation.identity!==identity){ses.turnPending=true;ses.turnError='El envío anterior aún no se ha confirmado. Recupera su resultado antes de enviar una respuesta diferente.';App.refresh();return}
 if(!recover&&operation?.identity!==identity){operation={identity,key:'turn_'+crypto.randomUUID(),payload};try{sessionStorage.setItem(operationKey,JSON.stringify(operation))}catch{}}
 if(recover){intent=payload.intent;text=payload.studentMessage||'';ses.turnPending=true}
 App.ui.typing='session';App.refresh();
 try{
  const result=await App.api.post('/api/v1/tutor/sessions/'+encodeURIComponent(ses.id)+'/turn',payload,{headers:{'x-idempotency-key':operation.key},timeoutProfile:'aiInteractive'});
  if(intent==='SUBMIT_ANSWER'&&result.currentItemResult?.status!=='AWAITING_REVISION')clearCurrentDraft(ses);
  ses.turnPending=false;
  await refreshWorkshop(aid);
  try{sessionStorage.removeItem(operationKey)}catch{}
  if(['SUBMIT_ANSWER','REQUEST_HELP','CLARIFY_STATEMENT'].includes(intent))App.ui.sesChatUnreadFor=followChat?null:aid;
 }catch(error){
  if(error.status===409){ses.turnPending=false;try{sessionStorage.removeItem(operationKey)}catch{};ses.turnError='La pregunta cambió mientras respondías. Actualizamos su estado; revisa tu respuesta y vuelve a enviarla si hace falta.';try{await refreshWorkshop(aid)}catch{};UI.toast('El estado cambió. Recargamos la pregunta; tu borrador se conserva.','err')}
  else if(error.status>0&&error.status<500&&error.status!==408){ses.turnPending=false;try{sessionStorage.removeItem(operationKey)}catch{};ses.turnError=error.message||'No se pudo procesar la operación. Tu texto se conserva.';UI.toast(ses.turnError,'err')}
  else{ses.turnPending=true;ses.turnError=error?.code==='TIMEOUT'||!error?.status||error.status>=500?'La espera terminó antes de recibir confirmación. Estamos conservando el envío; consulta su resultado antes de repetirlo.':(error.message||'El servicio no respondió. Puedes recuperar el envío pendiente.');UI.toast('Se conservó tu texto y la identidad del envío. Recupera su resultado antes de responder otra vez.','warn')}
 }finally{App.ui.typing=null;App.refresh()}
}
App.act('sesRecoverTurn',el=>{
 const pack=ensureSession(el.dataset.aid);if(!pack)return;
 const key='workshop_operation_'+S().session.tenantId+'_'+pack.ses.id;let operation;try{operation=JSON.parse(sessionStorage.getItem(key)||'null')}catch{}
 if(operation?.kind==='legacy')return sendLegacyAnswer(el.dataset.aid,'',true);
 if(operation?.kind==='legacy-hint')return sendLegacyHint(el.dataset.aid,true);
 return sendQuestionIntent(el.dataset.aid,'', '',false,true);
});

function sendAnswer(aid,text){
 const pack=ensureSession(aid);if(!pack)return;
 const {ses,a,w,cfg}=pack;if(ses.status==='Completada')return;
 const item=App.tutor.flat(cfg)[ses.cur]?.item;
 if(item?.materialUnavailable||item?.graphRequired&&!UI.graph.valid(item.supportPlan?.scene)){UI.toast('Espera a que esté disponible la gráfica.','warn');return}
 if(ses.scoringPolicy==='QUESTION_HELP_V1')return sendQuestionIntent(aid,'SUBMIT_ANSWER',text);
 return sendLegacyAnswer(aid,text,false);
}

async function sendLegacyAnswer(aid,text,recover=false){
 const pack=ensureSession(aid);if(!pack)return;
 const {ses,cfg}=pack;if(ses.status==='Completada'&&!recover)return;
 const operationKey='workshop_operation_'+S().session.tenantId+'_'+ses.id;
 let operation;try{operation=JSON.parse(sessionStorage.getItem(operationKey)||'null')}catch{}
 const payload=recover?operation?.payload:{studentMessage:text};
 if(recover&&(!operation?.key||operation.kind!=='legacy'||!payload)){ses.turnError='No se encontró el envío pendiente. Actualiza el taller para consultar su estado.';App.refresh();return}
 const identity=JSON.stringify(payload);
 if(operation&&!recover&&operation.identity!==identity){ses.turnPending=true;ses.turnError='El envío anterior aún no se ha confirmado. Recupera su resultado antes de enviar una respuesta diferente.';App.refresh();return}
 if(!recover&&operation?.identity!==identity){operation={kind:'legacy',identity,key:'turn_'+crypto.randomUUID(),payload};try{sessionStorage.setItem(operationKey,JSON.stringify(operation))}catch{}}
 if(!recover){const fl=App.tutor.flat(cfg),curStep=fl[ses.cur];saveDraft(ses,text);
  App.mutate(()=>{ses.log.push({r:'me',t:text,phaseIdx:curStep?curStep.pi:0,phaseName:curStep?curStep.phase:'Fase',attempt:(ses.wrong||0)+1,at:Date.now()});ses.last=Date.now()},true)}
 App.ui.typing='session';App.refresh();
 try{
  const res=await App.api.post('/api/v1/tutor/sessions/'+encodeURIComponent(ses.id)+'/turn',payload,{headers:{'x-idempotency-key':operation.key},timeoutProfile:'aiInteractive'});
  try{sessionStorage.removeItem(operationKey)}catch{};ses.turnPending=false;clearCurrentDraft(ses);App.ui.typing=null;
  const fl=App.tutor.flat(cfg);
  App.mutate(s=>{
   if(res&&res.reply)ses.log.push({r:'ai',t:res.reply,isFeedback:true,at:Date.now()});
   else if(res&&res.tutorReply)ses.log.push({r:'ai',t:res.tutorReply,isFeedback:true,at:Date.now()});
   if(res&&res.sessionStats){const stats=res.sessionStats,previous=ses.cur,index=fl.findIndex(x=>x.pi===stats.currentPhaseIndex&&x.ii===stats.currentItemIndex);
    if(index>=0)ses.cur=index;ses.curItem=stats.currentItemIndex;ses.hints=stats.hintsCount;ses.hintsCount=stats.hintsCount;
    ses.wrong=stats.attemptsCount;ses.tA=stats.totalAttempts;ses.tH=stats.totalHints;
    ses.status=stats.status==='COMPLETED'?'Completada':stats.status==='PAUSED'?'Pausada':'En curso';
    if(ses.status!=='Completada'&&ses.cur!==previous){const next=fl[ses.cur];ses.log.push({r:'ai',t:next.item.q||next.item.question,visual:next.item.visual||null,phaseName:next.phase,isQuestion:true,itemId:next.item.id||null,phaseIndex:next.pi,itemIndex:next.ii,at:Date.now()})}}
   ses.turnError=null;ses.last=Date.now();
  });
  await fetchActiveGraph(aid,pack).catch(()=>UI.toast('Recarga la pregunta para consultar el material.','warn'));
 }catch(error){
  App.ui.typing=null;
  if(error.status>0&&error.status<500&&error.status!==408){try{sessionStorage.removeItem(operationKey)}catch{};ses.turnPending=false;ses.turnError=error.message||'No se pudo procesar la respuesta.'}
  else{ses.turnPending=true;ses.turnError='La espera terminó antes de recibir confirmación. Se conservó tu respuesta; recupera el resultado antes de repetirla.'}
  UI.toast(ses.turnError,ses.turnPending?'warn':'err');
 }finally{App.refresh()}
}

/* Acciones de control de paneles, modos de respuesta, zoom visual y trazabilidad */
App.act('estBack',()=>{App.ui.focusMode=false;App.go('estudiante','subjects')});
App.act('estGoProfile',()=>{App.ui.focusMode=false;App.go('estudiante','profile')});
App.act('sesSetLayout',el=>{
 const m=el.dataset.m;
 App.ui.sesLayout=m;
 App.ui.rightCollapsed=(m==='chat');
 App.refresh();
});
App.act('sesToggleRight',el=>{
 const currentLayout=App.ui.sesLayout||'chat';
 const currentlyCollapsed=App.ui.rightCollapsed==null?currentLayout==='chat':!!App.ui.rightCollapsed;
 const aid=el?.dataset.aid||App.parse().param;
 const returnFocusId=el?.dataset.returnFocus||App.ui.workshopCaseReturnFocusId;
 App.ui.rightCollapsed=!currentlyCollapsed;
 if(!App.ui.rightCollapsed&&currentLayout==='chat')App.ui.sesLayout='split';
 App.refresh();
 if(currentlyCollapsed===false&&returnFocusId)requestAnimationFrame(()=>document.getElementById(returnFocusId)?.focus({preventScroll:true}));
 if(currentlyCollapsed&&aid)requestAnimationFrame(()=>document.getElementById('ses-right-col')?.scrollIntoView({behavior:'smooth',block:'nearest'}));
});
App.act('sesOpenCases',el=>{
 const aid=el.dataset.aid||App.parse().param,pack=ensureSession(aid);if(!pack)return;
 App.ui.rightCollapsed=false;if((App.ui.sesLayout||'chat')==='chat')App.ui.sesLayout='split';
 App.ui.tab[canvasTabId(aid,pack.ses.v)]='cases';
 App.ui.workshopCaseSelection=App.ui.workshopCaseSelection||{};
 App.ui.workshopCaseSelection[`${aid}:v${pack.ses.v}`]=el.dataset.caseId||'';
 App.ui.workshopCaseReturnFocusId=el.dataset.returnFocus||el.id||'';
 App.refresh();
 requestAnimationFrame(()=>document.getElementById('ses-right-col')?.scrollIntoView({behavior:'smooth',block:'nearest'}));
});
App.act('sesSelectCase',el=>{
 const pack=ensureSession(el.dataset.aid||App.parse().param);if(!pack)return;
 App.ui.workshopCaseSelection=App.ui.workshopCaseSelection||{};
 App.ui.workshopCaseSelection[`${pack.a.id}:v${pack.ses.v}`]=el.dataset.id||'';
 App.refresh();
});
App.act('sesReturnCurrentCase',el=>{
 const pack=ensureSession(el.dataset.aid||App.parse().param);if(!pack)return;
 const fl=App.tutor.flat(pack.cfg);
 const contexts=App.workshopPresentation.contexts(fl,{activeIndex:pack.ses.cur,completed:false});
 App.ui.workshopCaseSelection=App.ui.workshopCaseSelection||{};
 App.ui.workshopCaseSelection[`${pack.a.id}:v${pack.ses.v}`]=contexts.active?.id||'';
 App.refresh();
});
App.act('sesGoLatest',()=>{
 App.ui.sesChatUnreadFor=null;
 App.refresh();
 requestAnimationFrame(()=>{const chat=document.getElementById('ses-chat');if(chat)chat.scrollTop=chat.scrollHeight});
});
App.act('sesToggleEditor',el=>{
 App.ui.sesEditorExpanded=!App.ui.sesEditorExpanded;
 const input=document.getElementById('ses-in');input?.classList.toggle('is-expanded',App.ui.sesEditorExpanded);
 el.setAttribute('aria-expanded',String(App.ui.sesEditorExpanded));el.textContent=App.ui.sesEditorExpanded?'Reducir editor':'Ampliar editor';
 UI.fitWorkshopTextarea(input);input?.focus({preventScroll:true});
});
App.act('sesShowQuestion',el=>{
 UI.modal({title:`Pregunta activa · ${e(el.dataset.phase||'Fase actual')}`,body:`<p style="white-space:pre-wrap;line-height:1.55">${e(el.dataset.question||'')}</p>`,cancelLabel:'Cerrar'});
});
App.act('sesSetAnsMode',el=>{App.ui.ansMode=el.dataset.m;App.refresh()});
App.act('sesPartIn',el=>{
 const k=el.dataset.key,pi=parseInt(el.dataset.pi,10);
 App.ui.partDrafts=App.ui.partDrafts||{};
 App.ui.partDrafts[k]=App.ui.partDrafts[k]||[];
 App.ui.partDrafts[k][pi]=el.value;
 const ses=S().sessions.find(session=>k===`${session.id}_${session.cur}`);if(ses)saveDraft(ses,App.ui.partDrafts[k].map((v,i)=>`${i+1}) ${v}`).join('\n'));
 const row=el.closest('.ans-part-row');
 if(!row)return;
 const filled=!!el.value.trim(),parts=App.ui.partDrafts[k];
 if(row.classList.contains('filled')===filled)return;
 row.classList.toggle('filled',filled);
 const number=row.querySelector('.q-subnum'),status=row.querySelector('.ans-part-lbl span:last-child');
 number.textContent=filled?'✓':String(pi+1);
 number.style.background=filled?'#10b981':'#2563eb';
 status.textContent=filled?'Listo ✓':'Pendiente';
 status.style.color=filled?'#059669':'#64748b';
 const count=row.closest('.ans-box')?.querySelector('[data-parts-count]');
 if(count)count.textContent=parts.filter(value=>value.trim()).length+'/'+parts.length;
});
App.act('sesFreeIn',el=>{
 const k=el.dataset.key;
 App.ui.freeDraft=App.ui.freeDraft||{};
 App.ui.freeDraft[k]=el.value;
 const ses=S().sessions.find(session=>k===`${session.id}_${session.cur}`);if(ses)saveDraft(ses,el.value);
});
App.act('sesToggleInlineVis',el=>{
 const idx=el.dataset.idx;
 App.ui.inlineVis=App.ui.inlineVis||{};
 App.ui.inlineVis[idx]=!App.ui.inlineVis[idx];
 App.refresh();
});
App.act('sesFocusRightVis',el=>{
 const aid=el.dataset.aid||App.parse().param,pack=ensureSession(aid);if(!pack)return;
 App.ui.rightCollapsed=false;
 if(App.ui.sesLayout==='chat')App.ui.sesLayout='split';
 App.ui.tab[canvasTabId(aid,pack.ses.v)]='vis';
 App.refresh();
 const rv=document.getElementById('ses-right-col');
 if(rv&&rv.scrollIntoView)rv.scrollIntoView({behavior:'smooth',block:'nearest'});
});
App.act('sesOpenEvTab',el=>{
 const pack=ensureSession(el.dataset.aid||App.parse().param);if(!pack)return;
 App.ui.rightCollapsed=false;
 if(App.ui.sesLayout==='chat')App.ui.sesLayout='split';
 App.ui.tab[canvasTabId(pack.a.id,pack.ses.v)]='ev';
 App.refresh();
});
App.act('sesZoomVisual',el=>{
 const aid=el.dataset.aid;
 const pack=ensureSession(aid);if(!pack)return;
 const {ses,cfg}=pack,fl=App.tutor.flat(cfg),done=ses.status==='Completada'||ses.cur>=fl.length;
 const curStep=fl[Math.min(ses.cur,fl.length-1)];
 const idx=el.dataset.idx!=null?parseInt(el.dataset.idx,10):-1;
 const support=curStep?.item?.supportPlan;
 if(idx===-1&&support?.type==='FUNCTION_GRAPH'){
  const content=UI.graph.render({...support,trigger:'INITIAL'},cfg.language||cfg.lang);
  if(content)UI.modal({xwide:true,title:'Gráfica de la pregunta',submit:null,cancelLabel:'Cerrar visor',body:`<p>${e(curStep.item.q)}</p>${content}`});
  return;
 }
 const msgVis=idx>=0&&ses.log[idx]?ses.log[idx].visual:null;
 const vis=msgVis||(curStep&&curStep.item.visual)||'';
 const qText=(idx>=0&&ses.log[idx]&&ses.log[idx].isQuestion)?ses.log[idx].t:(curStep?curStep.item.q:'');
 const parsed=parseSubQuestions(qText);
 UI.modal({
  xwide:true,
  title:`📊 Recurso Visual Ampliado · ${curStep?curStep.phase:'Ejercicio'}`,
  cancelLabel:'Cerrar visor',
  submit:done?null:'Enviar respuesta desde el visor →',
  body:`
   <div class="sticky-q-bar" style="margin-bottom:12px">
    <b style="color:#1d4ed8;display:block;margin-bottom:4px">📌 Pregunta activa (puedes consultar la tabla/gráfico arriba y responder aquí mismo):</b>
    ${parsed.parts.length>1
     ?`<div style="display:flex;flex-direction:column;gap:4px">${parsed.parts.map((pt,pi)=>`<div><b>${pi+1}.</b> ${e(pt)}</div>`).join('')}</div>`
     :`<div>${e(qText)}</div>`}
   </div>
   <div style="background:#fff;border:1px solid #cbd5e1;border-radius:10px;padding:12px;overflow-x:auto;margin-bottom:12px">${vis}</div>
   ${done?'':UI.field('✍️ Escribe tu respuesta mientras observas el recurso en pantalla completa',UI.area('zoomAns',collectCurrentDraft(ses,cfg),{rows:3,ph:'Redacta tu respuesta para cada punto de la pregunta…'}))}`,
  onSubmit:d=>{
   if(done)return;
   const ans=(d.zoomAns||'').trim();
   if(!ans){UI.toast('Escribe una respuesta antes de enviar','err');return false}
   UI.close();
   sendAnswer(aid,ans);
  }
 });
});

App.act('sesSend',el=>{
 const aid=el.dataset.aid,pack=ensureSession(aid);if(!pack)return;
 const {ses,cfg}=pack;
 const v=collectCurrentDraft(ses,cfg);
 if(!v){UI.toast('Escribe tu respuesta antes de enviar','err');return}
 sendAnswer(aid,v);
});
App.act('sesHint',el=>{
 const {ses,cfg}=ensureSession(el.dataset.aid);
 if(ses.scoringPolicy==='QUESTION_HELP_V1')return sendQuestionIntent(el.dataset.aid,'REQUEST_HELP');
 return sendLegacyHint(el.dataset.aid,false);
});

async function sendLegacyHint(aid,recover=false){
 const pack=ensureSession(aid);if(!pack)return;const {ses}=pack,key='workshop_operation_'+S().session.tenantId+'_'+ses.id;
 let operation;try{operation=JSON.parse(sessionStorage.getItem(key)||'null')}catch{}
 if(recover&&(!operation?.key||operation.kind!=='legacy-hint'))return;
 if(operation&&!recover){ses.turnPending=true;ses.turnError='Hay un envío pendiente. Recupera su resultado antes de pedir otra pista.';App.refresh();return}
 if(!recover){operation={kind:'legacy-hint',identity:'REQUEST_HELP',key:'hint_'+crypto.randomUUID(),payload:{}};try{sessionStorage.setItem(key,JSON.stringify(operation))}catch{}}
 App.ui.typing='session';App.refresh();
 try{const res=await App.api.post('/api/v1/tutor/sessions/'+encodeURIComponent(ses.id)+'/hint',operation.payload,{headers:{'x-idempotency-key':operation.key},timeoutProfile:'aiInteractive'});
  try{sessionStorage.removeItem(key)}catch{};ses.turnPending=false;ses.turnError=null;
  if(res&&res.hint){App.mutate(()=>{ses.hintsCount=res.hintsCount;ses.hints=res.hintsCount;ses.tH=res.totalHints;ses.log.push({r:'ai',t:'💡 Pista: '+res.hint,isHint:true,at:Date.now()});ses.last=Date.now()})}
 }catch(error){if(error.status>0&&error.status<500&&error.status!==408){try{sessionStorage.removeItem(key)}catch{};ses.turnPending=false;ses.turnError=error.message||'No se pudo solicitar la pista.'}
  else{ses.turnPending=true;ses.turnError='La espera terminó antes de recibir confirmación. Recupera el resultado antes de pedir otra pista.'}}
 finally{App.ui.typing=null;App.refresh()}
}
App.act('sesClarify',el=>sendQuestionIntent(el.dataset.aid,'CLARIFY_STATEMENT','Aclara el enunciado de la pregunta sin resolverla.'));
App.act('sesContinueAfterHelps',el=>{
 const pack=ensureSession(el.dataset.aid);if(!pack)return;
 const {ses,cfg}=pack,draft=collectCurrentDraft(ses,cfg);
 if(draft.trim())saveDraft(ses,draft);
 UI.confirm('Esta pregunta quedará pendiente de revisión docente. Tus respuestas, avances y texto sin enviar se conservan; puedes continuar con la siguiente pregunta.',async()=>{
  const current=ensureSession(el.dataset.aid);if(!current)return;
  const liveDraft=collectCurrentDraft(current.ses,current.cfg);if(liveDraft.trim())saveDraft(current.ses,liveDraft);
  await sendQuestionIntent(el.dataset.aid,'REQUEST_REVIEW_AND_CONTINUE');
 },{title:'Continuar con revisión pendiente',ok:'Continuar'});
});
App.act('sesRefreshEvaluation',el=>refreshEvaluation(el.dataset.aid,true));
App.act('sesResume',async el=>{try{await App.api.post('/api/v1/tutor/sessions/start',{assignmentId:el.dataset.aid});await refreshWorkshop(el.dataset.aid)}catch(error){UI.toast(error.message,'err')}});

App.act('sesQuick',el=>{
 if(el.dataset.k==='idk')return sendAnswer(el.dataset.aid,'No sé cómo resolverlo, ¿me ayudas?');
 sendAnswer(el.dataset.aid,'¿Podrías darme una orientación para abordar este punto?');
});

App.act('sesPause',el=>{
 const {ses,w,cfg}=ensureSession(el.dataset.aid);
 saveDraft(ses,collectCurrentDraft(ses,cfg));
 if(App.api&&typeof App.api.post==='function'&&ses.id){
  App.api.post('/api/v1/tutor/sessions/'+encodeURIComponent(ses.id)+'/pause').then(()=>{
   App.mutate(()=>{ses.status='Pausada';ses.last=Date.now();App.log('Pausó sesión',w.title,'estudiante')},true);
   UI.toast('Sesión pausada. Podrás retomarla desde donde quedaste.');
   App.go('estudiante','subjects');
  }).catch(err=>UI.toast('Error al pausar sesión: '+err.message,'err'));
 }else{
  UI.toast('No se pudo guardar la pausa. Tu borrador se conserva.','err');
 }
});

App.act('sesRestart',el=>UI.confirm('Se reiniciará el chat desde la Fase 1. Tus evidencias anteriores se conservan.',async()=>{
 const pack=ensureSession(el.dataset.aid);if(!pack)throw new Error('No se encontró la sesión que quieres reiniciar.');
 const {ses}=pack;if(!App.api||typeof App.api.post!=='function'||!ses.id)throw new Error('No se pudo iniciar un nuevo intento sin conexión al servidor.');
 const res=await App.api.post('/api/v1/tutor/sessions/'+encodeURIComponent(ses.id)+'/restart');
 clearCurrentDraft(ses);
 App.mutate(()=>{
  ses.id=res.sessionId;ses.hints=0;ses.hintsCount=0;ses.wrong=0;ses.tA=0;ses.tH=0;
  ses.cur=0;
  ses.curItem=0;
  ses.status='En curso';
  if(res&&Array.isArray(res.log)){
   ses.log=res.log.map(m=>({r:m.role==='assistant'?'ai':'me',t:m.content,at:m.at||Date.now()}));
  }
  ses.last=Date.now();
 });
 UI.toast('Sesión reiniciada desde la Fase 1');return true;
},{ok:'Reiniciar desde Fase 1'}));

App.act('sesFinish',el=>UI.confirm('¿Deseas finalizar este taller? Se enviará tu procedimiento para evaluación docente.',async()=>{
 const pack=ensureSession(el.dataset.aid);if(!pack)throw new Error('No se encontró la sesión que quieres finalizar.');
 const {ses}=pack;if(!App.api||typeof App.api.post!=='function'||!ses.id)throw new Error('No se pudo finalizar el taller sin conexión al servidor.');
 await App.api.post('/api/v1/tutor/sessions/'+encodeURIComponent(ses.id)+'/finish');
 await refreshWorkshop(el.dataset.aid);
 UI.toast('Taller entregado. Puedes consultar el estado de la evaluación.');return true;
},{ok:'Finalizar taller'}));
})();
