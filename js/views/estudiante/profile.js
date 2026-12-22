/* Estudiante · Mi perfil de aprendizaje (Fase 8 y 11 · §26.15): competencias, niveles de dominio, origen del estado (Confirmado por docente vs Propuesta IA pendiente, Logro independiente vs asistido), evidencias y siguiente recomendación. Conectado a /api/v1/insight/student/:id (T077). */
(()=>{
const e=U.esc,S=()=>App.S(),Q=App.q;

const resources=new Map();
const academic=App.studentAcademicContext;
const profileKey=(enrollment=academic?.selected())=>App.store.scopedKey('student-profile',enrollment?{periodId:enrollment.period_id,offeringId:enrollment.offering_id,subjectId:enrollment.subject_id,sectionId:enrollment.section_id,draftId:enrollment.enrollment_id}:{});
const refreshProfile=key=>{if(profileKey()===key&&typeof App.refresh==='function')App.refresh()};
async function loadRemediationPlans(resource,cursor=null){
 if(!resource?.enrollment||resource.plansLoading)return;
 resource.plansLoading=true;resource.plansError='';
 try{
  const query=new URLSearchParams({sectionId:resource.enrollment.section_id,subjectId:resource.enrollment.subject_id,limit:'20'});
  if(cursor)query.set('cursor',cursor);
  const response=await App.api.getResource('/api/v1/remediation/plans?'+query,{ttlMs:15000,routeScoped:true});
  if(!response?.success||!Array.isArray(response.plans)||!response.page)throw new Error('Los planes no quedaron confirmados.');
  if(cursor){const known=new Set((resource.remediationPlans||[]).map(plan=>plan.id));resource.remediationPlans.push(...response.plans.filter(plan=>!known.has(plan.id)))}
  else resource.remediationPlans=response.plans;
  resource.plansPage=response.page;resource.plansStatus='success';
 }catch(error){resource.plansStatus='error';resource.plansError=error.message||'No fue posible consultar los planes de refuerzo.'}
 finally{resource.plansLoading=false;refreshProfile(resource.key)}
}
App.invalidateStudentGradeProfile=({tenantId,sectionId}={})=>{
 for(const key of resources.keys()){
  const parts=key.split('|');
  if(parts[0]==='student-profile'&&(!tenantId||decodeURIComponent(parts[1]||'')===tenantId)&&(!sectionId||decodeURIComponent(parts[6]||'')===sectionId))resources.delete(key);
 }
};
const COURSE_STATES={READY:'Nota de asignatura disponible',PENDING_GRADES:'Pendiente de calificaciones publicadas',PENDING_CONFIGURATION:'Cortes guardados; pendiente de asignar talleres o completar su distribución',
 INVALID_WEIGHTS:'Los pesos de evaluación requieren revisión docente',NO_GRADED_ITEMS:'Aún no hay actividades calificadas',PARTIAL_COMPONENTS:'Aporte de talleres al período; faltan los demás componentes de evaluación'};
function closureDetails(c){
 if(!c||(!c.total&&c.state==='approved'))return '';
 const status=c.total?`Brechas cerradas · ${e(c.closed)} de ${e(c.total)}`:'Revisión del taller';
 const floor=['auto','teacher','observe'].includes(c.mode)?' Mínimo '+e(Number(c.target).toLocaleString('es-CO'))+' / 5.':'';
 const next=c.state==='pending'?' Practica con pistas y demuestra el criterio en un caso nuevo o con tu docente.':'';
 return `<div class="s"><b>Aprendizaje · ${status}</b><br>${e(c.message)}${floor}${next}</div>`;
}
function recoveryDetails(grade){
 const credits=Array.isArray(grade.recoveryCredits)?grade.recoveryCredits:[],policy=grade.recoveryPolicy||{},compensated=new Set(credits.map(row=>row.compensatesId).filter(Boolean));
 if(!credits.length&&!Object.keys(policy).length)return '';
 const caps=[
  policy.workshopGradeCeiling!=null?`Tope del taller: ${e(String(policy.workshopGradeCeiling))}/5.0`:null,
  policy.maxExactPointsPerItem!=null?`Máximo por ítem: ${e(String(policy.maxExactPointsPerItem))} puntos`:null,
  policy.maxExactPointsPerSource!=null?`Máximo por taller origen: ${e(String(policy.maxExactPointsPerSource))} puntos`:null,
  policy.maxCourseExactDelta!=null?`Tope de crédito en asignatura: ${e(String(policy.maxCourseExactDelta))}`:null,
  policy.maxPeriodExactDelta!=null?`Tope de crédito en periodo: ${e(String(policy.maxPeriodExactDelta))}`:null,
  policy.minAchievementRatioBps!=null?`Logro mínimo requerido: ${e(String(policy.minAchievementRatioBps/100))}%`:null,
  policy.requireIndependentAchievement===true?'Se exige logro independiente':null,
  policy.expiresAt!=null?`Vigencia hasta ${e(new Date(Number(policy.expiresAt)).toLocaleDateString())}`:null
 ].filter(Boolean);
 const ledger=credits.length?credits.map(row=>{
  const reversal=Boolean(row.compensatesId),reverted=compensated.has(row.id);
  return `<li data-credit-id="${e(row.id)}" data-credit-status="${reversal?'REVERSAL':reverted?'REVERTED':'ACTIVE'}">${reversal?'Reversión':reverted?'Crédito revertido':'Crédito publicado'} · ${e(row.sourceItemId)} · ${e(String(row.exactPoints))} puntos exactos · delta oficial ${e(String(row.publishedDelta))}${row.compensatesId?` · compensa ${e(row.compensatesId)}`:''}</li>`;
 }).join(''):'<li>Sin créditos publicados; se conserva la nota base.</li>';
 return `<div class="s" data-testid="recovery-ledger"><b>Recuperación publicada</b><ul>${ledger}</ul>${caps.length?`<small class="mut">Parámetros aplicados: ${caps.join(' · ')}</small>`:''}</div>`;
}

App.loadStudentProfile=async(force=false)=>{
 const me=App.me('estudiante');
 try{await academic.load(force)}catch{return}
 const enrollment=academic.selected(),key=profileKey(enrollment),previous=resources.get(key);
 if(!enrollment){resources.set(key,{key,loading:false,selectionRequired:academic.rows().length>1,profile:null,profileError:null,grades:[],gradesStatus:'idle',sections:[],assignments:[],metadataError:null,courses:{}});return}
 const section={id:enrollment.section_id,subjectId:enrollment.subject_id,subjectName:enrollment.subject_name,groupName:enrollment.group_name,periodId:enrollment.period_id,periodName:enrollment.period_name,enrollmentId:enrollment.enrollment_id,isCurrent:enrollment.is_current};
 if(previous&&(previous.loading||(!force&&Object.hasOwn(previous.courses,section.id))))return;
 const resource={key,loading:true,selectionRequired:false,enrollment,profile:null,profileError:null,grades:[],gradesStatus:'loading',remediationPlans:[],plansStatus:'loading',plansLoading:false,sections:[section],assignments:[],metadataError:null,courses:{[section.id]:{loading:true}}};
 resources.set(key,resource);
 if(!App.api?.get){resource.loading=false;resource.profileError='No se puede consultar el perfil en este momento.';resource.metadataError='No se puede consultar la edición seleccionada.';resource.gradesStatus='error';resource.courses[section.id]={error:'No se puede consultar la nota de asignatura.'};refreshProfile(key);return}
 const requests=[(async()=>{
  try{
   const qs=new URLSearchParams({sectionId:section.id,subjectId:section.subjectId,view:'summary'});
   const res=await App.api.getResource('/api/v1/insight/student/'+encodeURIComponent(me.id)+'?'+qs.toString(),{ttlMs:15000,force,routeScoped:true});
   if(!res?.success)throw new Error('Perfil no confirmado.');
   resource.profile=res;
  }catch(_error){resource.profileError='No fue posible cargar las recomendaciones del perfil.'}
 })().finally(()=>refreshProfile(key)),(async()=>{
  try{
   const res=await App.api.get('/api/v1/evaluator/my-grades?'+new URLSearchParams({sectionId:section.id,limit:'20'}),{routeScoped:true});
   if(!res?.success||!Array.isArray(res.grades))throw new Error('Calificaciones no confirmadas.');
   resource.grades=res.grades;resource.gradesPage=res.page||null;resource.gradesStatus='success';
  }catch(_error){resource.gradesStatus='error'}
 })().finally(()=>refreshProfile(key)),(async()=>{
  // The selected enrollment supplies the only section whose grade is requested.
  try{
   const res=await App.api.get('/api/v1/student/assignments?'+new URLSearchParams({sectionId:section.id,limit:'1'}),{routeScoped:true});
   if(!res?.success||!Array.isArray(res.assignments))throw new Error('Asignaturas no confirmadas.');
   resource.assignments=res.assignments.filter(row=>row.section_id===section.id&&row.subject_id===section.subjectId);
  }catch(_error){resource.metadataError='No fue posible cargar tus asignaturas. Puedes volver a intentarlo.'}
  refreshProfile(key);
  try{
   const res=await App.api.get('/api/v1/evaluator/sections/'+encodeURIComponent(section.id)+'/students/'+encodeURIComponent(me.id)+'/course-grade',{routeScoped:true});
   if(!res?.success||!Object.hasOwn(COURSE_STATES,res.status)||(res.status==='READY'&&(res.exactScore==null&&res.score==null)))throw new Error('Nota de asignatura no confirmada.');
   resource.courses[section.id]={data:res};
  }catch(_error){resource.courses[section.id]={error:'No fue posible cargar la nota de esta asignatura.'}}
  finally{refreshProfile(key)}
 })(),loadRemediationPlans(resource)];
 await Promise.allSettled(requests);
 resource.loading=false;
 refreshProfile(key);
};

// Keep the initial profile on the lightweight summary. Only request this student's
// history on demand and pair it with the official grades in the current section.
App.act('profileHistory',async()=>{
 const key=profileKey(),resource=resources.get(key),enrollment=resource?.enrollment;
 if(!enrollment||resource.historyLoading)return;
 if(resource.history){
  resource.historyOpen=!resource.historyOpen;
  refreshProfile(key);
  return;
 }
 const student=App.me('estudiante').id;
 resource.historyLoading=true;
 resource.historyError=false;
 refreshProfile(key);
 try{
  const query=new URLSearchParams({sectionId:enrollment.section_id,subjectId:enrollment.subject_id,view:'full'});
  const response=await App.api.get('/api/v1/insight/student/'+encodeURIComponent(student)+'?'+query,{routeScoped:true});
  const profile=response?.profile;
  if(!response?.success||profile?.studentId!==student||profile?.subjectId!==enrollment.subject_id||
      profile?.sectionId!==enrollment.section_id||!Array.isArray(profile.competencies))throw new Error('No se pudo confirmar el perfil seleccionado.');
  resource.history=profile.competencies.flatMap(comp=>{
   // Revisions for the same evaluation update one piece of evidence per competency.
   const latest=new Map();
   for(const row of Array.isArray(comp.history)?comp.history:[]){
    if(row?.status!=='CONFIRMED_TEACHER'||!row.evaluationId||!row.assignmentId||!Number.isInteger(row.level)||!UI.LEVELS[row.level])continue;
    const prior=latest.get(row.evaluationId);
    if(prior&&Number(prior.at)>Number(row.confirmedAt))continue;
    latest.set(row.evaluationId,{name:comp.competencyName||comp.competencyCode||'Competencia',level:row.level,mode:row.independenceMode,
     at:row.confirmedAt,evaluationId:row.evaluationId,assignmentId:row.assignmentId});
   }
   return [...latest.values()];
  }).sort((a,b)=>b.at-a.at);
  resource.historyOpen=true;
 }catch(_error){resource.historyError=true}
 finally{resource.historyLoading=false;refreshProfile(key)}
});

function confirmedHistory(resource){
 if(resource?.gradesStatus!=='success'||!resource.grades.length)return '';
 if(resource.historyLoading)return UI.loading('Consultando el historial de evidencias…');
 if(resource.historyError)return '<p role="alert">No se pudo consultar el historial de esta materia.</p>'+UI.btn('Reintentar historial','profileHistory',{size:'sm',kind:'sec'});
 const toggle=UI.btn(resource.historyOpen?'Ocultar historial':'Ver historial de evidencias','profileHistory',{size:'sm',kind:'sec'});
 if(!resource.historyOpen)return toggle;
 const grades=new Map(resource.grades.map(grade=>[grade.id,grade]));
 const rows=resource.history.filter(row=>grades.get(row.evaluationId)?.assignmentId===row.assignmentId);
 const items=rows.map(row=>{
  const mode=row.mode==='ASSISTED'?'Con ayuda':row.mode==='INDEPENDENT'?'Sin ayuda':'';
  const when=new Date(Number(row.at));
  const date=row.at&&Number.isFinite(when.getTime())?when.toLocaleDateString('es-CO'):'';
  return `<li data-history-grade="${e(row.evaluationId)}"><b>${e(grades.get(row.evaluationId).workshopTitle)}</b>
   <div>${e(row.name)} · ${e(UI.LEVELS[row.level].n)}</div>
   <small class="mut">${e([mode,date].filter(Boolean).join(' · '))}</small></li>`;
 }).join('');
 return `${toggle}<section data-testid="profile-evidence-history"><h3>Evidencias confirmadas por tu docente</h3>
  ${items?`<ul>${items}</ul>`:'<p>No hay evidencias confirmadas para las notas cargadas.</p>'}
  ${resource.gradesPage?.hasMore?'<p>Usa «Cargar más calificaciones» para consultar las evidencias de otras notas.</p>':''}</section>`;
}

function publishedFeedback(resource){
 let content;
 if(!resource||resource.gradesStatus==='loading')content=UI.loading('Consultando comentarios de las notas…');
 else if(resource.gradesStatus==='error')content='<p>No se pudieron consultar los comentarios. Reintenta en «Calificaciones oficiales publicadas».</p>';
 else if(resource.gradesStatus==='success'){
  const feedback=resource.grades.filter(grade=>grade.teacherNote?.trim());
  content=feedback.length?feedback.map(grade=>`<p><b>${e(grade.workshopTitle)}</b><br>${e(grade.teacherNote)}</p>`).join('')
   :'<p>Las notas cargadas no incluyen comentarios.</p>';
  if(resource.gradesMoreLoading)content+=UI.loading('Consultando más notas…');
  else if(resource.gradesMoreError)content+='<p>No se pudieron cargar más notas. Vuelve a pulsar «Cargar más calificaciones».</p>';
  else if(resource.gradesPage?.hasMore)content+='<p>Quedan notas por consultar. Usa «Cargar más calificaciones» para ver si tienen comentarios.</p>';
 }else return '';
 return `${confirmedHistory(resource)}<section data-testid="profile-published-feedback"><h3>Comentarios de notas publicadas</h3>
  ${content}</section>`;
}

function officialGrades(resource){
 let content;
 if(!resource||resource.gradesStatus==='loading')content=UI.loading('Cargando calificaciones publicadas…');
 else if(resource.gradesStatus==='error')content=`<div role="alert">No fue posible cargar tus calificaciones. ${UI.btn('Reintentar','profileRetry',{kind:'sec',size:'sm'})}</div>`;
 else content=resource.grades.length?`<div class="list">${resource.grades.map(g=>{
  const score=g.finalScoreExact??g.finalScore;
  const base=g.baseScoreExact??g.baseScore;
  const sources=[];if(g.closure?.state==='applied')sources.push('recuperación por aprendizaje demostrado');
  if((g.recoveryCredits||[]).length)sources.push('créditos de recuperación publicados');if(g.calibration?.adjusted)sources.push(`${Number(g.calibration.activeAdjustmentCount)||0} ajuste(s) de cohorte (+${e(String(g.calibration.activeDeltaExact))} puntos)`);
  const attribution=sources.length?` · incluye ${sources.join(' y ')}`:'';
  const scoreLabel=base!=null&&String(base)!==String(score)?`<b>Nota efectiva: ${e(String(score))}/5.0</b><br><small class="mut">Nota base publicada: ${e(String(base))}/5.0${attribution||' · conserva los componentes publicados vigentes'}.</small>`:`<b>Nota final: ${score!=null?e(String(score))+'/5.0':'Sin nota numérica'}</b>${g.calibration?.adjusted?`<br><small class="mut">Ajuste de cohorte docente: +${e(String(g.calibration.activeDeltaExact))} puntos.</small>`:''}`;
  return `<div class="li" data-official-grade="${e(g.id)}"><div class="grow"><div class="t">${e(g.workshopTitle)} · ${e(g.subjectName)}</div><div class="s">${g.isGraded===false?'Práctica formativa · sin peso en la nota':scoreLabel}${g.teacherNote?`<br><small class="mut">Comentario docente: “${e(g.teacherNote)}”</small>`:''}${g.revisionPending?'<br><small class="mut">Corrección pendiente de publicación; se conserva la nota publicada.</small>':''}</div>${closureDetails(g.closure)}${recoveryDetails(g)}</div><span class="tag ok">Publicada</span></div>`;
 }).join('')}</div>`:UI.empty('Aún no tienes calificaciones publicadas','file');
 const paging=resource?.gradesPage?.hasMore?`${resource.gradesMoreError?`<div role="alert">${e(resource.gradesMoreError)}</div>`:''}${UI.btn(resource.gradesMoreLoading?'Cargando…':'Cargar más calificaciones','profileGradesMore',{kind:'sec',size:'sm',disabled:resource.gradesMoreLoading})}`:'';
 return `<div data-profile-grades data-state="${e(resource?.gradesStatus||'loading')}">${UI.card('Calificaciones oficiales publicadas',content+paging)}</div>`;
}
const PLAN_STATUS={WAITING_REVIEW:'Pendiente de revisión docente',ACTIVE:'Plan activo',AWAITING_APPROVAL:'Taller de refuerzo pendiente de aprobación',COMPLETED:'Completado',SUPERSEDED:'Reemplazado por una revisión nueva'};
function remediationPlans(resource){
 const plans=resource?.remediationPlans||[];
 if(!resource||resource.plansStatus==='loading'&&!plans.length)return UI.card('Planes de refuerzo individuales',UI.loading('Consultando diagnóstico y planes…'));
 if(resource.plansStatus==='error'&&!plans.length)return UI.card('Planes de refuerzo individuales',UI.callout('No se pudo confirmar el estado de los planes de refuerzo. '+e(resource.plansError||''),'warn','alert')+UI.btn('Reintentar','profilePlansRetry',{kind:'sec',size:'sm'}));
 if(!plans.length)return UI.card('Planes de refuerzo individuales',UI.empty('Todavía no hay un plan de refuerzo asociado a tus talleres.','book'));
 const paging=resource.plansPage?.hasMore?`${resource.plansError?`<div role="alert">${e(resource.plansError)}</div>`:''}${UI.btn(resource.plansLoading?'Cargando…':'Cargar más planes','profilePlansMore',{kind:'sec',size:'sm',disabled:resource.plansLoading})}`:'';
 return UI.card('Planes de refuerzo individuales',`<div class="list">${plans.map(plan=>{
  const active=plan.status==='ACTIVE',canTutor=active||plan.status==='AWAITING_APPROVAL'||(plan.status==='WAITING_REVIEW'&&Array.isArray(plan.gaps)&&plan.gaps.length>0),learningStates=Array.isArray(plan.learningStates)?plan.learningStates:[];
  const gaps=(plan.gaps||[]).map(g=>`<li><b>${e((g.competencyIds||[]).map(id=>Q.comp(id)?.name||id).join(', ')||'Brecha confirmada')}</b>${g.reason?` · ${e(g.reason)}`:''}</li>`).join('');
  const learningProgress=learningStates.length?`<div class="card" style="margin-top:8px;padding:10px" data-testid="reinforcement-learning-progress"><b>Avance formativo · no modifica tu nota</b>${learningStates.map(state=>`<div class="s">Objetivo ${e(state.objectiveId)} · ${state.stage==='READY'?'Preparación alcanzada':state.stage==='DIAGNOSE'?'Diagnóstico en curso':'Práctica en curso'} · comprensión formativa ${Math.round(Number(state.comprehensionBps||0)/100)}% · ${Number(state.independentChecks||0)} comprobaciones independientes${state.transferPassed?' · transferencia lograda':''}</div>`).join('')}</div>`:'';
  const chat=canTutor&&plan.chatOpen?App.renderPracticeChat(plan,plan.practice):'';
  const openChat=canTutor&&!plan.chatOpen?(plan.chatLoading?UI.loading('Consultando la conversación…'):UI.btn(plan.chatError?'Reintentar conversación':'Abrir conversación','profileOpenRemediation',{kind:'sec',size:'sm',data:{'plan-id':plan.id}})+(plan.chatError?`<div role="alert">${e(plan.chatError)}</div>`:'')):'';
  return `<div class="li" data-remediation-plan="${e(plan.id)}" data-plan-status="${e(plan.status)}"><div class="grow"><div class="row"><div class="t">Refuerzo de ${e(plan.practice?.concept||Q.subject(plan.subjectId)?.name||'la asignatura')}</div><span class="tag ${active?'ok':plan.status==='WAITING_REVIEW'?'warn':'info'}">${e(PLAN_STATUS[plan.status]||'Estado pendiente')}</span></div><div class="s">Revisión del taller: ${e(String(plan.sourceRevision))}${gaps?`<ul>${gaps}</ul>`:''}${plan.pendingItems?.length?`<small class="mut">${e(String(plan.pendingItems.length))} ítem(s) esperan revisión docente; no se agregan al refuerzo hasta quedar confirmados.</small>`:''}</div>${learningProgress}${openChat} ${!plan.chatOpen&&plan.remediationWorkshop?.publishedAssignmentId?UI.btn('Abrir taller de refuerzo','estOpenWs',{kind:'sec',size:'sm',data:{aid:plan.remediationWorkshop.publishedAssignmentId}}):''}${chat}</div></div>`;
 }).join('')}</div>${paging}`);
}
function courseGrades(resource,sections){
 if(!sections.length)return UI.card('Nota de asignatura',resource?.metadataError?
  `<div role="alert" data-profile-sections-error>${e(resource.metadataError)} ${UI.btn('Reintentar','profileRetry',{size:'sm',kind:'sec'})}</div>`:
  (!resource||resource.loading)?'<span role="status" data-course-grade-status="LOADING">Cargando asignaturas…</span>':UI.empty('No hay asignaturas con talleres publicados.','book'));
 return UI.card('Nota de asignatura',`<div class="list">${sections.map(section=>{
  const entry=resource?.courses[section.id],data=entry?.data;
  let content;
  if(entry?.error)content=`<div role="alert">${e(entry.error)} ${UI.btn('Reintentar','profileRetry',{size:'sm',kind:'sec'})}</div>`;
  else if(!data)content='<span role="status">Consultando nota…</span>';
  else content=`<span>${e(COURSE_STATES[data.status]||data.status)}</span>${data.status==='READY'?`<b class="tag ok">${e(String(data.exactScore??data.score))}/5.0</b>`:data.status==='PARTIAL_COMPONENTS'?`<b class="tag">${e(String(data.exactWorkshopContribution))} de ${e(String(data.maximumWorkshopContribution))} puntos posibles de talleres</b><span> Otros componentes: ${e(String(data.remainingComponentPercent))} %.</span>`:''}`;
  return `<div class="li" data-course-grade-status="${e(data?.status||(entry?.error?'ERROR':'LOADING'))}" data-section-id="${e(section.id)}"><div class="grow"><div class="t">${e(section.subjectName||Q.subject(section.subjectId)?.name||'Asignatura')}${section.groupName?' · '+e(section.groupName):''}</div><div class="s">${content}</div></div></div>`;
 }).join('')}</div>`);
}

App.renderPracticeChat=(plan,practice)=>{
 const history=Array.isArray(plan.tutorHistory)?plan.tutorHistory:[];
 const introduction=practice?`<div class="card" lang="${e(practice.language)}" style="margin-top:14px;padding:16px">
  <p>${e(practice.scenario)}</p><strong>${e(practice.opening)}</strong>
  ${practice.workshopAssignmentId?`<div style="margin-top:12px">${UI.btn('Abrir taller de refuerzo','estOpenWs',{kind:'sec',size:'sm',data:{aid:practice.workshopAssignmentId}})}</div>`:''}</div>`:'';
 return introduction+`<div class="card" style="margin-top:10px;padding:12px" data-remediation-chat="${e(plan.id)}"><div class="list" data-testid="remediation-history">${history.length?history.map(message=>`<div class="msg ${message.role==='me'?'me':'ai'}">${message.role==='me'?'<span class="who">Tú</span>':UI.danielaIdentity('tutor','Daniela · Tutor de refuerzo')}${e(message.text)}</div>`).join(''):'<small class="mut">Daniela te guiará con preguntas y pistas sobre estas brechas. El chat no asigna puntos.</small>'}${plan.turnPending?`<div class="msg ai" role="status" aria-live="polite">${UI.danielaIdentity('thinking','Daniela está analizando tu consulta…')}</div>`:''}</div><form data-submit="remTutorTurn" data-testid="remediation-turn-form"><input type="hidden" name="planId" value="${e(plan.id)}"><div class="row" style="gap:8px;margin-top:10px;align-items:flex-end"><textarea name="studentMessage" rows="2" maxlength="4000" required placeholder="Escribe una duda o explica cómo resolverías un ejercicio…" data-testid="remediation-message" style="flex:1"></textarea><button class="btn btn-pri" type="submit" data-testid="remediation-send" ${plan.turnPending?'disabled':''}>${plan.turnPending?'Daniela está pensando…':'Preguntar a Daniela'}</button></div></form></div>`;
};
App.reg('estudiante','profile',{
 label:'nav.profile',
 icon:'chart',
 nav:1,
 order:2,
 mountOnChange:true,
 mountContextKey:()=>academic.selected()?.enrollment_id||'sin-seleccion',
 mount(){
  App.loadStudentProfile();
 },
 render(){
  const s=S(),me=App.me('estudiante');
  const enrollmentState=App.store.server.get(academic.key());
  const resource=resources.get(profileKey());
  const secs=resource?.sections||[];
  const selected=academic.selected(),subjId=selected?.subject_id;
  const suggested=(resource?.profile?.insight?.recommendations||[]).find(item=>item.target==='STUDENT');
  const serverRec=resource?.profile?.recommendation|| (suggested?{text:suggested.suggestedAction}:null);
  const pr=subjId?Q.profile(me.id,subjId):[],rec=serverRec?.text?serverRec:{text:resource?.loading?'Consultando tus recomendaciones…':'Aún no hay una recomendación disponible.'};
  const mastery=resource?.profile?.profile?.competencies;
  const progress=Array.isArray(mastery)?mastery.map(item=>({comp:{name:item.competencyName||item.competencyCode},level:item.status==='CONFIRMED_TEACHER'?item.currentLevel:null,
   pendingLevel:item.status==='AI_PROPOSAL_PENDING'?item.currentLevel:null,independentCount:item.independentEvidenceCount,
   assistedCount:item.assistedEvidenceCount,levelForUi:item.currentLevel,status:item.status})):pr;
  const sectionId=selected?.section_id;
  const myEv=Q.evOf(x=>sectionId!=null&&x.studentId===me.id&&x.review?.status!=='dis'&&Q.asg(x.assignmentId)?.sectionId===sectionId);
  const summary=resource?.profile?.profile?.summary,totH=summary?.totalHints??null,totA=summary?.totalAttempts??null;
  const nextAsg=(resource?.assignments||[]).find(a=>a.session_status!=='COMPLETED')||(resource?.assignments||[])[0];

  return UI.page('Mi perfil de aprendizaje','Qué estás desarrollando, con qué evidencias y cuál es el siguiente paso.',
  `<div style="margin-bottom:14px">${academic.selector()}</div>
   ${selected?`<div class="mut" data-testid="student-profile-context">${e(academic.label(selected))}</div>`:''}
   <div class="row" style="margin:8px 0 14px"><span class="sp"></span>${UI.btn('Actualizar','profileRetry',{kind:'sec',size:'sm',disabled:resource?.loading})}<span class="tag gr">Intentos totales: ${totA==null?'—':totA}</span><span class="tag gr">Ayudas recibidas: ${totH==null?'—':totH}</span></div>
  ${!selected?(enrollmentState.status==='error'?`${UI.callout('No fue posible consultar tus matrículas; no se puede confirmar que estén vacías.','warn','alert')}${UI.btn('Reintentar','profileRetry',{kind:'sec',size:'sm'})}`:
   ['idle','loading'].includes(enrollmentState.status)?UI.loading('Consultando tus matrículas…'):
   UI.empty(academic.rows().length?'Selecciona una materia y su período para consultar un perfil aislado.':'No hay matrículas disponibles para esta cuenta.','book')):''}
  ${resource?.profileError?`<div role="alert">${e(resource.profileError)} ${UI.btn('Reintentar','profileRetry',{kind:'sec',size:'sm'})}</div>`:''}
  ${resource?.metadataError&&secs.length?`<div role="alert" data-profile-sections-error>${e(resource.metadataError)} ${UI.btn('Reintentar','profileRetry',{kind:'sec',size:'sm'})}</div>`:''}
  <div class="card" style="border-color:var(--brand)"><div class="row"><div><span class="tag">Siguiente recomendación</span><h3 style="margin:6px 0 2px">${e(rec.text)}</h3><small class="mut">La nota numérica no reemplaza tu perfil de aprendizaje.</small></div><span class="sp"></span>${nextAsg?UI.btn('Ir a practicar','estOpenWs',{icon:'play',data:{aid:nextAsg.assignment_id}}):''}</div></div>
  ${officialGrades(resource)}
  ${remediationPlans(resource)}
  ${courseGrades(resource,secs.filter(section=>section.subjectId===subjId))}
  <div class="split" style="margin-top:16px">
   ${UI.card('Competencias en desarrollo y origen del estado (§26.15)',`<div class="list">${progress.map(p=>{
    const l=p.level??null,pend=p.level==null&&p.pendingLevel!=null;
    const origin=p.level!=null?'Confirmado por docente':pend?'Propuesta IA pendiente':'Evidencia insuficiente';
    const cond=l!=null&&[p.independentCount,p.assistedCount].every(n=>Number.isSafeInteger(n)&&n>=0)
     ?`<br><small class="mut" data-testid="profile-evidence-counts">Evidencias sin ayuda (${p.independentCount}) · Con ayuda (${p.assistedCount})</small>`:'';
    return `<div class="li"><div class="grow"><div class="t">${e(p.comp.name)}</div><div class="s">${l==null?'Aún sin evidencias':UI.LEVELS[l].n}${cond}<br><small class="mut">Origen: <b>${origin}</b></small></div></div>${UI.lvl(l,pend)}${UI.levelTag(l,pend)}</div>`;
   }).join('')}</div>
    <hr><small class="mut"><b>Origen del estado:</b> Confirmado por docente · Propuesta IA pendiente · Evidencia insuficiente · Logro bajo condiciones asistidas · Logro independiente.</small>`)}
   ${UI.card('Evidencias y retroalimentación',myEv.length?`<div class="timeline">${myEv.map(ev=>{const c=Q.comp(ev.compId),assignment=Q.asg(ev.assignmentId),w=assignment&&Q.ws(assignment.workshopId),rv=ev.review||{},ai=ev.ai||{},lvl=rv.status==='mod'?rv.level:ai.level;
    const indep=ai.independenceMode==='INDEPENDENT';
    return `<div><div class="row"><b>${e(c?c.name:ev.activity)}</b>${UI.levelTag(lvl,rv.status==='pend')}${UI.tag(indep?'Logro independiente':'Logro asistido',indep?'ok':'info')}<span class="sp"></span><small class="mut">${U.ago(ev.at)}</small></div>
     <small class="mut">${e(w?.title||'Taller')} · ${e(ev.activity)} · ${e(ev.help)}</small>
     <div style="margin:4px 0">“${e(ev.response)}”</div>
     ${rv.status==='ok'?`<small style="color:var(--ok)">✔ Confirmado por tu docente${rv.note?': “'+e(rv.note)+'”':''}</small>`:rv.status==='mod'?`<small style="color:var(--info)">👩‍🏫 Docente ajustó el nivel${rv.note?': “'+e(rv.note)+'”':''}</small>`:rv.status==='more'?`<small style="color:var(--warn)">👩‍🏫 Tu docente pide un ejercicio adicional${rv.note?': “'+e(rv.note)+'”':''}</small>`:`<small class="mut">Propuesta IA pendiente${ai.conf!=null?' · '+e(String(ai.conf))+'% conf.':''}${ai.suggestedScore!=null?' · sugerido '+e(String(ai.suggestedScore))+'/5.0':' · sin propuesta numérica'} · en espera de revisión docente</small>`}
    </div>`}).join('')}</div>`:selected?publishedFeedback(resource):'')}
  </div>`);
}});
App.act('profSub',el=>{App.ui.f.psub=el.value;App.refresh()});
App.act('profileRetry',()=>App.loadStudentProfile(true));
App.act('profileGradesMore',async()=>{
 const key=profileKey(),resource=resources.get(key),page=resource?.gradesPage;
 if(!resource||!page?.hasMore||resource.gradesMoreLoading)return;
 resource.gradesMoreLoading=true;resource.gradesMoreError='';refreshProfile(key);
 try{
  const query=new URLSearchParams({sectionId:resource.enrollment.section_id,limit:String(page.limit||20),cursor:page.nextCursor});
  const response=await App.api.get('/api/v1/evaluator/my-grades?'+query,{routeScoped:true});
  if(!response?.success||!Array.isArray(response.grades)||!response.page)throw new Error('La página de calificaciones no quedó confirmada.');
  const known=new Set(resource.grades.map(grade=>grade.id));resource.grades.push(...response.grades.filter(grade=>!known.has(grade.id)));
  resource.gradesPage=response.page;
 }catch(error){resource.gradesMoreError=error.message||'No fue posible cargar más calificaciones.'}
 finally{resource.gradesMoreLoading=false;refreshProfile(key)}
});
App.act('profilePlansRetry',()=>loadRemediationPlans(resources.get(profileKey())));
App.act('profilePlansMore',()=>{const resource=resources.get(profileKey()),cursor=resource?.plansPage?.nextCursor;if(cursor)loadRemediationPlans(resource,cursor)});
App.act('profileOpenRemediation',async el=>{
 const key=profileKey(),resource=resources.get(key),plan=(resource?.remediationPlans||[]).find(item=>item.id===el.dataset.planId);
 if(!plan||plan.chatLoading)return;
 plan.chatLoading=true;plan.chatError='';refreshProfile(key);
 try{
  const result=await App.api.get('/api/v1/remediation/plans/'+encodeURIComponent(plan.id),{routeScoped:true});
  if(!result?.success||result.plan?.id!==plan.id)throw new Error('No fue posible confirmar el historial de esta conversación.');
  plan.tutorHistory=Array.isArray(result.plan.tutorHistory)?result.plan.tutorHistory:[];
  plan.chatOpen=true;
 }catch(error){plan.chatError=error.message||'No fue posible cargar la conversación.'}
 finally{plan.chatLoading=false;refreshProfile(key)}
});
App.act('remTutorTurn',async(data,form)=>{
 const practice=App.currentAssignedPractice?.();
 const resource=resources.get(profileKey()),plan=practice?.id===data.planId?practice:(resource?.remediationPlans||[]).find(item=>item.id===data.planId);
 const message=String(data.studentMessage||'').trim();
 if(!plan||!(['ACTIVE','AWAITING_APPROVAL'].includes(plan.status)||(plan.status==='WAITING_REVIEW'&&Array.isArray(plan.gaps)&&plan.gaps.length>0))){UI.toast('Este plan no tiene una brecha confirmada disponible para conversar con el tutor.','err');return}
 if(!message){UI.toast('Escribe una duda o respuesta para Daniela.','err');return}
 if(plan.turnPending)return;
 plan.turnPending=true;form?.reset?.();refreshProfile(profileKey());
 try{
  const requestId=plan.turnRequestId||(plan.turnRequestId=U.uid('rem_turn'));
  const result=await App.api.post('/api/v1/remediation/plans/'+encodeURIComponent(plan.id)+'/tutor/turn',{studentMessage:message,requestId,sourceItemId:plan.practice?.sourceItemId||plan.sourceItemId},{timeoutProfile:'aiInteractive'});
  if(!result?.success||!Array.isArray(result.history))throw new Error('La respuesta del tutor no quedó confirmada.');
  plan.tutorHistory=result.history;
  if(practice===plan){
   for(const other of resource?.remediationPlans||[])if(other.id===plan.id)other.tutorHistory=result.history;
  }
  if(result.learningState){const states=Array.isArray(plan.learningStates)?plan.learningStates:[];const index=states.findIndex(state=>state.objectiveId===result.learningState.objectiveId);if(index<0)states.push(result.learningState);else states[index]=result.learningState;plan.learningStates=states}
  plan.turnRequestId=null;
 }catch(error){if(form?.elements?.studentMessage)form.elements.studentMessage.value=message;UI.toast(error.message||'No fue posible enviar el mensaje al tutor de refuerzo.','err')}
 finally{plan.turnPending=false;refreshProfile(profileKey())}
});
})();
