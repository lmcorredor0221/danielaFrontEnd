/* Revisión docente con resultados persistidos y publicación explícita. */
(()=>{
const e=U.esc,S=()=>App.S(),Q=App.q;
const labels={PENDING_REVIEW:'Pendiente de revisión',FAILED_TECHNICAL:'Fallo técnico',APPROVED:'Aprobada',MODIFIED:'Corregida',PUBLISHED:'Publicada',CONFIRMED:'Confirmada'};
const key=()=>{const sec=Q.sectionOfTeacher();return 'teacher_reviews_'+S().session.tenantId+'_'+App.me('docente').id+'_'+(sec?.id||'none')};
const cache=()=>App.store.server.get(key());
const reviewDetails=new Map(),detailRequests=new Map(),detailErrors=new Map();
const evaluation=id=>reviewDetails.get(id);
const remediationKey=studentId=>App.store.scopedKey('teacher_remediation',{sectionId:Q.sectionOfTeacher()?.id,subjectId:Q.sectionOfTeacher()?.subjectId})+'|'+studentId;
const recoveryKey=sessionId=>'teacher_recovery_'+S().session.tenantId+'_'+App.me('docente').id+'_'+sessionId;
App.invalidateDiagnosisReview=(id,student)=>{
 reviewDetails.delete(id);detailErrors.delete(id);
 App.store.server.invalidate(remediationKey(student));
};
function mathClarificationContext(row){
 const details=row?.verification?.details;
 if(details?.mathClarificationOnly!==true)return '';
 const audit=details.mathNormalization||{};
 const reason=String(row.reason||row.verification?.reasons?.[0]||'La notación necesita una revisión docente.')==='MATH_NOTATION_REMAINS_AMBIGUOUS'
  ?'La notación continuó ambigua después de solicitar una reformulación.'
  :String(row.reason||row.verification?.reasons?.[0]||'La notación necesita una revisión docente.');
 return '<div class="callout warn math-clarification-context" data-testid="math-clarification-context"><b>Transcripción:</b> <span data-testid="math-transcript-preview">'+e(audit.transcriptPreview||'No se aceptó una transcripción segura; el normalizador se abstuvo.')+'</span><br><b>Motivo:</b> <span data-testid="math-clarification-reason">'+e(reason)+'</span></div>';
}
function loadRemediationPlans(studentId,force=false){
 if(!studentId||!App.api?.get)return;
 const sec=Q.sectionOfTeacher();if(!sec)return;
 const target=remediationKey(studentId),cache=App.store.server.get(target);
 if(!force&&['loading','success','error'].includes(cache.status))return;
 App.store.server.loading(target);
 return App.api.get('/api/v1/remediation/plans?'+new URLSearchParams({studentId,sectionId:sec.id,subjectId:sec.subjectId}))
  .then(result=>{App.store.server.set(target,{plans:result.plans||[]});App.refresh()})
  .catch(error=>{App.store.server.error(target,error);App.refresh()});
}
function loadRecovery(sessionId,force=false){
 if(!sessionId||!App.api?.get)return Promise.resolve(null);
 const resource=App.store.server.get(recoveryKey(sessionId));
 if(!force&&['loading','success','error'].includes(resource.status))return Promise.resolve(resource.data);
 App.store.server.loading(recoveryKey(sessionId));
 return App.api.get('/api/v1/evaluator/sessions/'+encodeURIComponent(sessionId)+'/recovery')
  .then(result=>{App.store.server.set(recoveryKey(sessionId),result);App.refresh();return result})
  .catch(error=>{App.store.server.error(recoveryKey(sessionId),error);App.refresh();return null});
}
const point=value=>value==null?'Pendiente':e(String(value));
let reviewLoading=false;
async function loadReviews(force=false){
 if(reviewLoading||(!force&&['loading','success','error'].includes(cache().status)))return;
 reviewLoading=true;if(force){reviewDetails.clear();detailRequests.clear();detailErrors.clear()}App.store.server.loading(key());App.refresh();
 try{
  await App.loadTeacherTutorContext(force);
  const sec=Q.sectionOfTeacher();if(!sec){App.store.server.set(key(),{evaluations:[],interventions:[],mathTraces:[],supportLoading:false,supportReady:true});return}
  const target=key();App.store.server.loading(target);
  const reviews=await App.api.get('/api/v1/evaluator/reviews/section/'+encodeURIComponent(sec.id)+'?limit=20',{routeScoped:true});
  App.store.server.set(target,{evaluations:reviews.evaluations||[],page:reviews.page||null,interventions:[],mathTraces:[],supportLoading:false,supportReady:false});
  loadReviewSupport(sec.id,target);
 }catch(error){App.store.server.error(key(),error)}
 finally{reviewLoading=false;App.refresh()}
}
async function loadReviewSupport(sectionId,target=key()){
 const current=App.store.server.get(target).data;if(!current||current.supportLoading)return;
 App.store.server.set(target,{...current,supportLoading:true,interventionsFailed:false,tracesFailed:false});App.refresh();
 const [interventions,mathTraces]=await Promise.allSettled([
  App.api.get('/api/v1/tutor/interventions',{routeScoped:true}),
  App.api.get('/api/v1/tutor/math-traces?sectionId='+encodeURIComponent(sectionId),{routeScoped:true})
 ]);
 const latest=App.store.server.get(target).data||{};
 App.store.server.set(target,{...latest,supportLoading:false,supportReady:true,
  interventions:interventions.status==='fulfilled'?(interventions.value.interventions||[]).filter(row=>row.status==='OPEN'):[],
  mathTraces:mathTraces.status==='fulfilled'?(mathTraces.value.traces||[]):[],
  interventionsFailed:interventions.status==='rejected',tracesFailed:mathTraces.status==='rejected'});
 App.refresh();
}
async function loadReviewDetail(id,force=false){
 if(!id||detailRequests.has(id)||(!force&&reviewDetails.has(id)))return detailRequests.get(id);
 detailErrors.delete(id);
 const pending=App.api.get('/api/v1/evaluator/evaluations/'+encodeURIComponent(id),{routeScoped:true})
  .then(result=>{if(!result?.success||result.evaluation?.id!==id)throw new Error('El servidor no confirmó el detalle de la evaluación.');reviewDetails.set(id,result.evaluation);detailErrors.delete(id);return result.evaluation})
  .catch(error=>{if(error?.code==='ROUTE_CONTEXT_CHANGED')return null;detailErrors.set(id,error?.message||'No fue posible cargar esta evaluación.');return null})
  .finally(()=>{detailRequests.delete(id);App.refresh()});
 detailRequests.set(id,pending);App.refresh();return pending;
}
async function loadMoreReviews(){
 const state=cache(),page=state.data?.page;if(!page?.hasMore||state.data.pageLoading)return;
 App.store.server.set(key(),{...state.data,pageLoading:true,pageError:null});App.refresh();
 try{
  const query=new URLSearchParams({limit:String(page.limit||20),cursor:page.nextCursor});
  const result=await App.api.get('/api/v1/evaluator/reviews/section/'+encodeURIComponent(Q.sectionOfTeacher()?.id||'')+'?'+query,{routeScoped:true});
  if(!Array.isArray(result?.evaluations)||!result.page)throw new Error('La página de evaluaciones no quedó confirmada.');
  const current=cache().data||{},known=new Set((current.evaluations||[]).map(row=>row.id));
  App.store.server.set(key(),{...current,evaluations:[...(current.evaluations||[]),...result.evaluations.filter(row=>!known.has(row.id))],page:result.page,pageLoading:false,pageError:null});
 }catch(error){const current=cache().data||{};App.store.server.set(key(),{...current,pageLoading:false,pageError:error.message||'No fue posible cargar más evaluaciones.'})}
 App.refresh();
}
App.loadTeacherReviews=loadReviews;
App.reg('docente','review',{label:'nav.review',icon:'eye',nav:1,order:7,mount(){loadReviews()},render(){
 const sec=Q.sectionOfTeacher();if(!sec){const state=cache();return UI.page('Revisión docente','',state.status==='error'?UI.callout(e(state.error?.message||'No se pudieron cargar tus secciones.'),'err'):state.status==='success'?UI.empty('No tienes secciones asignadas.'):UI.loading('Cargando tus secciones…'),state.status==='error'?UI.btn('Reintentar','rvRefresh'):'')}
 const state=cache(),rows=state.data?.evaluations||[],interventions=state.data?.interventions||[],mathTraces=state.data?.mathTraces||[];
 if(state.status==='error')return UI.page('Revisión docente','',UI.callout(e(state.error?.message||'No se pudo cargar la bandeja.'),'err'),UI.btn('Reintentar','rvRefresh'));
 if(state.status!=='success')return UI.page('Revisión docente','',UI.loading('Cargando evaluaciones e intervenciones…'));
 const route=App.parse(),routeSelection=rows.find(row=>row.id===route.param&&(!route.subparam||row.assignmentId===route.subparam));
 if(state.data&&!state.data.supportReady&&!state.data.supportLoading)loadReviewSupport(sec.id);
 const fromDiagnosis=App.ui.f.diagnosisReview?.id===route.param&&App.ui.f.diagnosisReview?.section===sec.id;
 const selectedSummary=routeSelection||rows.find(row=>row.id===App.ui.f.rv)||rows[0],selectedId=fromDiagnosis?route.param:(selectedSummary?.id||route.param||'');
 if(selectedId&&!reviewDetails.has(selectedId)&&!detailRequests.has(selectedId)&&!detailErrors.has(selectedId))loadReviewDetail(selectedId);
 const selected=selectedId?reviewDetails.get(selectedId):null;
 const unavailable=resource=>UI.callout('No se pudieron consultar las '+resource+'. Reintenta o verifica tu acceso a esta sección.','warn','alert')+
  UI.btn('Reintentar recursos','rvSupportRetry',{kind:'sec',size:'sm'});
 const inboxBody=state.data?.supportLoading?UI.loading('Consultando intervenciones pendientes…'):interventions.length?'<div class="list">'+interventions.map(row=>'<div class="li" data-intervention-id="'+e(row.id)+'"><div class="grow"><b>'+e(row.title||'Taller')+' · '+e(Q.user(row.studentId)?.name||row.studentId)+'</b><p>'+e(row.studentResponse||'Sin respuesta textual')+'</p>'+mathClarificationContext(row)+'<small>'+e(row.reason||'Requiere una decisión docente')+'</small></div>'+UI.btn('Resolver','rvResolve',{data:{id:row.id,testid:'intervention-resolve'}})+'</div>').join('')+'</div>':UI.empty('No hay intervenciones pendientes.');
 const inbox=UI.card('Intervenciones pendientes',state.data?.interventionsFailed?unavailable('intervenciones'):inboxBody);
 const traceDetail=App.ui.mathTraceDetail?.sectionId===sec.id?App.ui.mathTraceDetail:null;
 const traceBody=state.data?.supportLoading?UI.loading('Consultando trazas disponibles…'):mathTraces.length?'<div class="list">'+mathTraces.map(row=>'<div class="li" data-math-trace-id="'+e(row.traceId)+'"><div class="grow"><b>'+e(row.itemId)+' · intento '+e(String(row.attemptNumber))+'</b><p>'+e(row.traceId)+'</p><small>'+e(row.createdAt)+' · '+e(String(row.eventCount))+' eventos · revisión técnica: '+e(row.reviewStatus||'OPEN')+(row.truncated?' · traza truncada':'')+'</small></div>'+UI.btn('Ver etapas','rvMathTrace',{data:{id:row.traceId,section:sec.id,testid:'math-trace-open'}})+'</div>').join('')+'</div>':UI.empty('No hay fallos matemáticos retenidos para esta sección.');
 const mathTraceCard=UI.card('Trazas de fallos matemáticos',state.data?.tracesFailed?unavailable('trazas matemáticas'):traceBody);
 const traceReviewStatus=traceDetail?.review?.status||'OPEN';
 const traceReviewAction=traceReviewStatus==='OPEN'?UI.btn('Registrar revisión técnica','rvMathTraceReview',{data:{id:traceDetail?.trace.traceId,section:sec.id,status:'REVIEWED',testid:'math-trace-review'}})
  :traceReviewStatus==='REVIEWED'?UI.btn('Cerrar revisión técnica','rvMathTraceReview',{data:{id:traceDetail?.trace.traceId,section:sec.id,status:'CLOSED',testid:'math-trace-close'}})
  :'<span class="tag ok" data-testid="math-trace-closed">Cierre técnico registrado</span>';
 const mathTraceDetail=traceDetail?UI.card('Detalle de traza · '+e(traceDetail.trace.traceId),'<dl class="kv"><dt>Resultado</dt><dd>'+e(traceDetail.trace.terminalStatus)+'</dd><dt>Sesión / ítem</dt><dd>'+e(traceDetail.trace.binding.sessionId)+' / '+e(traceDetail.trace.binding.itemId)+'</dd><dt>Intento</dt><dd>'+e(String(traceDetail.trace.binding.attemptNumber))+'</dd><dt>Duración</dt><dd>'+e(String(traceDetail.trace.durationMs))+' ms</dd><dt>Revisión técnica</dt><dd data-testid="math-trace-review-status">'+e(traceReviewStatus)+'</dd></dl><ol data-testid="math-trace-events">'+(traceDetail.trace.events||[]).map(event=>'<li><b>'+e(event.stage)+' · '+e(event.event)+'</b> · '+e(String(event.elapsedMs))+' ms<pre>'+e(JSON.stringify(event.data||{},null,2))+'</pre></li>').join('')+'</ol><details><summary>Entrada privada para replay</summary><pre>'+e(JSON.stringify(traceDetail.replayInput||{},null,2))+'</pre></details><label>Nota técnica opcional (máximo 500 caracteres)<textarea data-testid=\"math-trace-review-note\" maxlength=\"500\" placeholder=\"Hallazgo técnico o motivo de cierre\">'+e(traceDetail.review?.note||'')+'</textarea></label><p>El registro técnico es independiente y no modifica respuestas ni calificaciones.</p>'+traceReviewAction+UI.btn('Exportar JSON','rvMathTraceExport',{kind:'sec',data:{id:traceDetail.trace.traceId,testid:'math-trace-export'}}),{sub:'Visible solo para el docente autorizado de esta sección.'}):'';
 const paging=state.data?.page?.hasMore?`${state.data.pageError?`<div role="alert">${e(state.data.pageError)}</div>`:''}${UI.btn(state.data.pageLoading?'Cargando…':'Cargar más evaluaciones','rvMore',{kind:'sec',size:'sm',disabled:state.data.pageLoading})}`:'';
 const list=UI.card('Evaluaciones del taller',rows.length?'<div class="list">'+rows.map(row=>'<div class="li" data-evaluation-id="'+e(row.id)+'"><div class="grow"><b>'+e(row.studentName||row.studentId)+'</b><div>'+e(row.workshopTitle||'Taller')+'</div><small>'+e(labels[row.status]||row.status)+' · Revisión '+(row.revision??'—')+'</small></div>'+UI.btn('Abrir revisión','rvPick',{kind:'sec',size:'sm',data:{id:row.id,testid:'review-open'}})+'</div>').join('')+'</div>'+paging:UI.empty('Todavía no hay evaluaciones globales. Las entregas aparecerán cuando se procesen.')+paging);
 if(selected){loadRemediationPlans(selected.studentId);loadRecovery(selected.sessionId)}
 const remediation=selected?App.store.server.get(remediationKey(selected.studentId)):null;
 const recovery=selected?App.store.server.get(recoveryKey(selected.sessionId)):null;
 const detailPanel=selected?renderEvaluation(selected,remediation,recovery):selectedId?(detailRequests.has(selectedId)?UI.card('Detalle de evaluación',UI.loading('Consultando una evaluación…')):UI.card('Detalle de evaluación',UI.callout(e(detailErrors.get(selectedId)||'No fue posible consultar esta evaluación.'),'warn','alert')+UI.btn('Reintentar','rvDetailRetry',{kind:'sec',data:{id:selectedId}}))):'';
 const back=fromDiagnosis?UI.btn('Volver al diagnóstico','goGroup',{kind:'sec',size:'sm'}):'';
 const body=fromDiagnosis?detailPanel+inbox+mathTraceCard+mathTraceDetail+list:inbox+mathTraceCard+mathTraceDetail+'<div class="split" style="margin-top:16px">'+list+detailPanel+'</div>';
 return UI.page('Revisión docente',Q.secName(sec),body,back+App.secSelector()+UI.btn('Actualizar bandeja','rvRefresh',{kind:'sec'}));
}});
function renderEvaluation(row,remediationState,recoveryState){
 const proposal=row.proposal,qhelp=row.scoringPolicy==='QUESTION_HELP_V1',suggested=proposal?.publishedGradeExact??proposal?.suggestedScore??row.aiSuggestedScore;
 const official=row.publishedGrade?.score??row.publishedGrade?.finalScore??row.publishedGrade??(row.status==='PUBLISHED'?row.finalScore:null),base=row.baseScore;
 const items=row.itemResults||proposal?.items||[],reviewed=['APPROVED','MODIFIED','CONFIRMED'].includes(row.status),note=App.ui.reviewNotes?.[row.id]||'';
 let body='<div data-testid="review-detail" data-evaluation-id="'+e(row.id)+'"><p><b>'+e(row.studentName||'Estudiante')+'</b></p><p>'+UI.tag(e(labels[row.status]||row.status),row.status==='PUBLISHED'?'ok':'warn')+' · Revisión '+(row.revision??'—')+'</p><dl class="kv"><dt>Propuesta</dt><dd>'+(suggested==null?'Sin propuesta numérica':point(suggested)+' / 5')+'</dd><dt>Confianza registrada</dt><dd>'+(row.aiConfidence==null?'Sin dato':e(String(row.aiConfidence))+' %')+'</dd><dt>Nota oficial</dt><dd data-testid="review-official-grade">'+(official==null?'Sin publicación':point(official)+' / 5')+'</dd>'+(base!=null&&String(base)!==String(official)?'<dt>Nota base</dt><dd data-testid="review-base-grade">'+point(base)+' / 5</dd>':'')+(row.calibration?.adjusted?'<dt>Ajuste de cohorte</dt><dd data-testid="review-cohort-adjustment">'+e(String(row.calibration.activeAdjustmentCount))+' ajuste(s) vigentes · +'+e(String(row.calibration.activeDeltaExact))+' puntos</dd>':'')+'</dl>';
 if(row.reasons?.length)body+='<p class="mut">'+e(row.reasons.join(' · '))+'</p>';
 if(row.aiRationale)body+='<p>'+e(row.aiRationale)+'</p>';
 if(qhelp)body+='<div class="tbl"><table><thead><tr><th>Ítem</th><th>Estado</th><th>Ayudas</th><th>Puntos</th><th>Detalle</th><th></th></tr></thead><tbody>'+items.map(item=>'<tr data-item-id="'+e(item.itemId)+'"><td>'+e(item.itemId)+'</td><td>'+e(item.status)+'</td><td>'+(item.highestDeliveredLevel??'—')+'</td><td>'+point(item.points??item.exactPoints)+' / '+point(item.maxPoints)+'</td><td>'+(item.componentScoring?.components?.length?'<details><summary>Componentes</summary><ul>'+item.componentScoring.components.map(c=>'<li>'+e(c.label)+': '+e(c.earnedPoints)+' / '+e(c.maxPoints)+' · '+Math.round(c.achievementBps/100)+' % logrado · factor '+Math.round(c.helpFactorBps/100)+' %</li>').join('')+'</ul></details>':'—')+'</td><td>'+(row.revision!=null&&item.revision!=null?UI.btn('Corregir resultado','rvReviseItem',{kind:'sec',size:'sm',data:{id:row.id,item:item.itemId,testid:'review-correct-item'}}):'')+'</td></tr>').join('')+'</tbody></table></div>';
 else if(row.criterionResults?.length)body+='<div class="list">'+row.criterionResults.map(item=>'<div class="li">'+e(item.criterionName||item.criterionId||item.criterion_id||'Criterio')+' · '+point(item.score)+'</div>').join('')+'</div>';
 body+=renderRemediation(row,remediationState,recoveryState);
 if(row.status!=='PUBLISHED')body+='<label>Nota del docente<textarea rows="3" data-in="rvNote" data-id="'+e(row.id)+'" id="review-note">'+e(note)+'</textarea></label>';
 body+='<div class="row" style="margin-top:12px">';
 if(['PENDING_REVIEW','FAILED_TECHNICAL'].includes(row.status))body+=UI.btn('Aprobar propuesta','rvApprove',{data:{id:row.id,testid:'review-approve'},disabled:suggested==null||row.status==='FAILED_TECHNICAL'});
 if(!qhelp)body+=UI.btn(row.status==='PUBLISHED'?'Crear revisión':'Registrar decisión manual','rvModify',{kind:'sec',data:{id:row.id,testid:'review-modify'}});
 if(reviewed)body+=UI.btn('Publicar nota','rvPublish',{kind:'ok',data:{id:row.id,testid:'review-publish'}});
 return UI.card(e(row.workshopTitle||'Evaluación'),body+'</div><small class="mut">Aprobar y publicar son acciones distintas. Las correcciones conservan la publicación anterior hasta publicar la nueva revisión.</small></div>');
}
function renderRemediation(row,state,recoveryState){
 const plans=state?.data?.plans||[],plan=plans.find(item=>item.sourceSessionId===row.sessionId&&item.status!=='SUPERSEDED'&&(row.reviewedSessionRevision==null||Number(item.sourceRevision)===Number(row.reviewedSessionRevision)));
 let content;
 if(state?.status==='error')content='<div role="alert">No fue posible consultar el plan de refuerzo. '+UI.btn('Reintentar','rvLoadRemediation',{kind:'sec',size:'sm',data:{student:row.studentId}})+'</div>';
 else if(!state||state.status==='loading'||state.status==='idle')content='<span role="status">Consultando diagnóstico y plan de refuerzo…</span>';
 else if(!plan)content='<p class="mut">No hay diagnóstico registrado para este cierre. El plan se deriva de los resultados determinísticos y puede incluir ítems pendientes de revisión.</p>'+UI.btn('Actualizar diagnóstico','rvDiagnose',{kind:'sec',size:'sm',data:{session:row.sessionId,student:row.studentId,testid:'remediation-diagnose'}});
 else{
  const status={WAITING_REVIEW:'Pendiente de revisión docente',ACTIVE:'Activo',AWAITING_APPROVAL:'Taller pendiente de aprobación',COMPLETED:'Completado',SUPERSEDED:'Reemplazado'}[plan.status]||plan.status;
  const gaps=(plan.gaps||[]).map(g=>e(g.sourceItemId)+' · '+e(g.diagnosis==='ACHIEVED_ASSISTED'?'Logro con ayuda. Comprobar autonomía en una tarea nueva.':g.gapType==='PARTIAL'?'Logro parcial. Revisar el componente pendiente.':g.reason||g.diagnosis)).join(' · ')||'Sin brechas confirmadas';
  content='<div data-testid="teacher-remediation-plan" data-plan-id="'+e(plan.id)+'" data-plan-status="'+e(plan.status)+'"><b>'+e(status)+'</b><p class="mut">'+gaps+'</p>';
  if(plan.status==='WAITING_REVIEW')content+='<small class="mut">Los resultados no confirmados no generan brechas hasta que termine la revisión.</small>';
  if(plan.status==='ACTIVE')content+=UI.btn('Preparar taller de refuerzo','rvPrepareRemediation',{kind:'pri',size:'sm',disabled:App.ui.remediationBusyPlan===plan.id,data:{id:plan.id,testid:'remediation-prepare-workshop'}});
  if(plan.status==='AWAITING_APPROVAL'&&plan.remediationWorkshop?.draftId)content+=UI.btn('Continuar edición y aprobación','rvOpenRemediationDraft',{kind:'sec',size:'sm',data:{draft:plan.remediationWorkshop.draftId,testid:'remediation-open-draft'}});
  content+='</div>';
 }
 let ledger='';
 if(recoveryState?.status==='error')ledger='<p role="alert">No fue posible consultar el historial de créditos publicados. '+UI.btn('Reintentar','rvLoadRecovery',{kind:'sec',size:'sm',data:{session:row.sessionId}})+'</p>';
 else if(recoveryState?.status==='loading'||recoveryState?.status==='idle')ledger='<span role="status">Consultando créditos publicados…</span>';
 else if(recoveryState?.status==='success'){
  const credits=recoveryState.data?.credits||[],policy=recoveryState.data?.recoveryPolicy||{},compensated=new Set(credits.map(item=>item.compensatesId).filter(Boolean));
  const rows=credits.length?'<ul>'+credits.map(item=>{
   const reverted=compensated.has(item.id),status=item.compensatesId?'REVERSAL':reverted?'REVERTED':'ACTIVE';
   const revertAction=status==='ACTIVE'?UI.btn('Revertir crédito','rvRevertRecoveryCredit',{kind:'sec',size:'sm',data:{id:item.id,session:row.sessionId,testid:'recovery-credit-revert'}}):'';
   return '<li data-credit-id="'+e(item.id)+'" data-credit-status="'+status+'">'+(item.compensatesId?'Reversión':reverted?'Crédito revertido':'Crédito publicado')+' · '+e(item.sourceItemId)+' · '+e(String(item.exactPoints))+' puntos · delta '+e(String(item.publishedDelta))+(item.compensatesId?' · compensa '+e(item.compensatesId):'')+' '+revertAction+'</li>';
  }).join('')+'</ul>':'<small class="mut">Sin créditos publicados para esta revisión origen.</small>';
  const caps=[['Tope del taller',policy.workshopGradeCeiling],['Máximo por ítem',policy.maxExactPointsPerItem],['Máximo por origen',policy.maxExactPointsPerSource],['Tope asignatura',policy.maxCourseExactDelta],['Tope periodo',policy.maxPeriodExactDelta]].filter(([,value])=>value!=null).map(([label,value])=>e(label)+': '+e(String(value)));
  ledger='<div data-testid="teacher-recovery-ledger"><b>Historial de créditos y reversiones</b>'+rows+(caps.length?'<small class="mut">'+caps.join(' · ')+'</small>':'')+'</div>';
 }
 return UI.card('Diagnóstico y refuerzo individual',content+ledger,{sub:'Solo el estudiante titular podrá acceder al tutor y al taller de recuperación'});
}
async function postReview(row,action,payload){
 if(App.ui.reviewBusy)return false;App.ui.reviewBusy=true;
 try{await App.api.post('/api/v1/evaluator/reviews/'+encodeURIComponent(row.id)+'/'+action,{...payload,expectedRevision:row.revision});
  delete App.ui.reviewNotes?.[row.id];
  App.invalidateDiagnosisReview(row.id,row.studentId);await loadReviews(true);UI.toast(action==='publish'?'Nota publicada.':'Decisión guardada.');}
 catch(error){UI.toast(error.message||'No se pudo guardar la decisión.','err');if(error.status===409)await loadReviews(true);return false}
 finally{App.ui.reviewBusy=false}
}
App.act('rvRefresh',()=>loadReviews(true));
App.act('rvMore',()=>loadMoreReviews());
App.act('rvDetailRetry',el=>loadReviewDetail(el.dataset.id,true));
App.act('rvSupportRetry',()=>{const sec=Q.sectionOfTeacher();if(sec)loadReviewSupport(sec.id)});
App.act('rvMathTrace',async el=>{
 const sectionId=el.dataset.section||Q.sectionOfTeacher()?.id;if(!sectionId)return;
 App.ui.mathTraceLoading=el.dataset.id;App.refresh();
 try{const result=await App.api.get('/api/v1/tutor/math-traces/'+encodeURIComponent(el.dataset.id)+'?sectionId='+encodeURIComponent(sectionId));
  App.ui.mathTraceDetail={sectionId,trace:result.trace,replayInput:result.replayInput};App.refresh();}
 catch(error){UI.toast(error.message||'No se pudo consultar la traza.','err')}
 finally{App.ui.mathTraceLoading=null;App.refresh()}
});
App.act('rvMathTraceReview',async el=>{
 const detail=App.ui.mathTraceDetail,sectionId=el.dataset.section||Q.sectionOfTeacher()?.id;
 if(!detail||detail.trace.traceId!==el.dataset.id||!sectionId)return;
 const note=document.querySelector('[data-testid=\"math-trace-review-note\"]')?.value||'';
 try{
  const result=await App.api.post('/api/v1/tutor/math-traces/'+encodeURIComponent(el.dataset.id)+'/review?sectionId='+encodeURIComponent(sectionId),{status:el.dataset.status,note});
  App.ui.mathTraceDetail={...detail,review:result.review};await loadReviews(true);UI.toast(el.dataset.status==='CLOSED'?'Cierre técnico registrado. La calificación no cambió.':'Revisión técnica registrada. La calificación no cambió.');
 }catch(error){UI.toast(error.message||'No se pudo registrar la revisión técnica.','err')}
});
App.act('rvMathTraceExport',el=>{
 const detail=App.ui.mathTraceDetail;if(!detail||detail.trace.traceId!==el.dataset.id)return;
 const blob=new Blob([JSON.stringify({trace:detail.trace,replayInput:detail.replayInput},null,2)],{type:'application/json'});
 const url=URL.createObjectURL(blob),anchor=document.createElement('a');anchor.href=url;anchor.download='math-trace-'+detail.trace.traceId+'.json';anchor.click();
 setTimeout(()=>URL.revokeObjectURL(url),0);
});
App.act('rvPick',el=>{App.ui.f.rv=el.dataset.id;const summary=(cache().data?.evaluations||[]).find(row=>row.id===el.dataset.id);if(summary){detailErrors.delete(summary.id);App.go('docente','review',summary.id,summary.assignmentId)}else App.refresh()});
App.act('rvLoadRemediation',el=>loadRemediationPlans(el.dataset.student,true));
App.act('rvLoadRecovery',el=>loadRecovery(el.dataset.session,true));
App.act('rvRevertRecoveryCredit',el=>{
 UI.modal({title:'Revertir crédito de recuperación',submit:'Revertir crédito',body:'<div data-testid="recovery-credit-revert-form">'+UI.field('Motivo de la reversión',UI.area('reason','',{req:1,rows:3,ph:'Describe por qué debe corregirse este crédito publicado.'}))+'</div>',onSubmit:data=>{
  const reason=String(data.reason||'').trim();
  if(reason.length<5){UI.toast('Escribe un motivo de al menos 5 caracteres.','err');return false}
  (async()=>{
   try{
    const result=await App.api.post('/api/v1/evaluator/recovery-credits/'+encodeURIComponent(el.dataset.id)+'/revert',{reason});
    if(!result?.success||!result.compensatoryCredit)throw new Error('El servidor no confirmó la reversión del crédito.');
    await loadRecovery(el.dataset.session,true);
    UI.close();UI.toast('Crédito revertido mediante un movimiento compensatorio.','ok');
   }catch(error){UI.toast(error.message||'No se pudo revertir el crédito.','err')}
  })();
  return false;
 }});
});
App.act('rvOpenRemediationDraft',el=>App.openAuthoringDraft(el.dataset.draft).catch(()=>{}));
App.act('rvDiagnose',async el=>{
 try{const result=await App.api.post('/api/v1/remediation/sessions/'+encodeURIComponent(el.dataset.session)+'/diagnose',{});if(!result?.success)throw new Error('No se confirmó el diagnóstico.');await loadRemediationPlans(el.dataset.student,true);UI.toast('Diagnóstico actualizado desde el cierre de la sesión.');}
 catch(error){UI.toast(error.message||'No fue posible actualizar el diagnóstico.','err')}
});
App.act('rvPrepareRemediation',async el=>{
 if(App.ui.remediationBusyPlan===el.dataset.id)return;
 App.ui.remediationBusyPlan=el.dataset.id;App.refresh();
 try{
  const result=await App.api.post('/api/v1/remediation/plans/'+encodeURIComponent(el.dataset.id)+'/workshop',{idempotencyKey:U.uid('rem_ui')});
  if(!result?.draft?.id)throw new Error('El servicio no devolvió un borrador para revisión.');
  const learner=App.ui.f.diagnosisReview?.student;if(learner)App.store.server.invalidate(remediationKey(learner));
  await App.openAuthoringDraft(result.draft.id);
  UI.toast('El taller quedó en el editor con sus brechas y blueprint de recuperación preservados.','ok');
 }catch(error){UI.toast(error.message||'No fue posible preparar el taller de refuerzo.','err')}
 finally{App.ui.remediationBusyPlan=null;App.refresh()}
});
App.act('rvNote',el=>{App.ui.reviewNotes=App.ui.reviewNotes||{};App.ui.reviewNotes[el.dataset.id]=el.value});
App.act('rvApprove',el=>{const row=evaluation(el.dataset.id);if(row)postReview(row,'approve',{note:App.ui.reviewNotes?.[row.id]||''})});
App.act('rvPublish',el=>{const row=evaluation(el.dataset.id);if(row)postReview(row,'publish',{})});
App.act('rvModify',el=>{
 const row=evaluation(el.dataset.id);if(!row)return;
 const published=row.status==='PUBLISHED';
 const official=row.publishedGrade?.score??row.publishedGrade?.finalScore??row.publishedGrade??row.finalScore;
 const name=(row.studentName||'Estudiante')+' · '+(row.workshopTitle||'Evaluación');
 const previous=published?'<p><b>'+e(name)+'</b></p><p>Nota publicada '+point(official)+' / 5 · Nivel '+point(row.confirmedLevel)+'</p>':'';
 const levels=[[0,'Sin logro'],[1,'Inicial'],[2,'En desarrollo'],[3,'Consolidado']];
 UI.modal({title:published?'Nueva revisión docente':'Decisión docente',submit:published?'Revisar cambio':'Guardar decisión',confirmation:true,
  body:'<div data-testid="review-modify-form">'+previous+
   UI.field('Nivel',UI.sel('level',levels,row.confirmedLevel??''))+
   UI.field('Nota (0 a 5)',UI.input('score',row.finalScore??'',{type:'number',min:0,max:5,step:'0.0001',req:1}))+
   UI.field('Justificación',UI.area('note',published?'':App.ui.reviewNotes?.[row.id]||'',{req:1}))+'</div>',
  onSubmit:(data,form)=>{
   if(!form.reportValidity()||!data.note?.trim())throw new Error('Indica una nota válida y justifica esta decisión.');
   const change={level:Number(data.level),score:Number(data.score),note:data.note.trim()};
   if(!published)return postReview(row,'modify',change);
   const summary=name+'. Nota '+(official??'pendiente')+' → '+change.score+' / 5. Nivel '+(row.confirmedLevel??'pendiente')+' → '+change.level+
    '. Motivo de la corrección — '+change.note+' La publicación actual seguirá vigente hasta que publiques la nueva decisión.';
   const confirmation=UI.confirm(summary,async()=>{
    if(evaluation(row.id)?.revision!==row.revision)throw new Error('La evaluación cambió. Cierra la revisión y comprueba la decisión vigente.');
    const saved=await postReview(row,'revise',change);
    if(saved===false)return false;
    // Solo la cancelación de la confirmación debe devolver al formulario.
    delete confirmation.returnModal;
   },{title:'Confirmar corrección',ok:'Guardar decisión'});
   return false;
  }});
});
App.act('rvResolve',el=>{
 const row=(cache().data?.interventions||[]).find(item=>item.id===el.dataset.id);if(!row)return;
 UI.modal({title:'Resolver intervención docente',submit:'Resolver intervención',body:'<div data-testid="intervention-form"><b>Respuesta original del estudiante</b><blockquote>'+e(row.studentResponse||'Sin respuesta textual')+'</blockquote>'+mathClarificationContext(row)+UI.field('Resultado',UI.sel('outcome',[['CORRECT','Correcto'],['INCORRECT','Incorrecto']],'CORRECT'))+UI.field('Justificación (mínimo 10 caracteres)',UI.area('note','',{req:1}))+'</div>',onSubmit:data=>{
  if(data.note.trim().length<10){UI.toast('La justificación requiere al menos 10 caracteres.','err');return false}
  (async()=>{try{await App.api.post('/api/v1/tutor/interventions/'+encodeURIComponent(row.id)+'/resolve',{expectedRevision:row.expectedRevision,outcome:data.outcome,note:data.note.trim()});await loadReviews(true);UI.close();UI.toast('Intervención resuelta.');}
  catch(error){UI.toast(error.message,'err');if(error.status===409)await loadReviews(true)}})();return false;
 }});
});
App.act('rvReviseItem',el=>{
 const row=evaluation(el.dataset.id),item=row?.itemResults?.find(item=>item.itemId===el.dataset.item);if(!item)return;
 const components=item.componentScoring?.components||[];
 const componentMode=components.length>0;
 const componentFields=componentMode?components.map(component=>UI.field(component.label+' · '+Math.round(component.weightBps/100)+' % del ítem',
   UI.sel('component_'+component.componentId,(component.levels||[]).map(level=>[level.levelId,level.label+' · '+Math.round(level.achievementBps/100)+' %']),
     (component.levels||[]).find(level=>level.achievementBps===component.achievementBps)?.levelId||''))).join(''):UI.field('Resultado',UI.sel('outcome',[['CORRECT','Correcto'],['INCORRECT','Incorrecto']],'CORRECT'));
 UI.modal({title:componentMode?'Revisar logro por componente':'Corregir resultado del ítem',submit:'Crear revisión',body:componentFields+UI.field('Justificación',UI.area('note','',{req:1})),onSubmit:data=>{
  if(data.note.trim().length<10){UI.toast('Escribe una justificación de al menos 10 caracteres.','err');return false}
  const correction={itemId:item.itemId,expectedRevision:item.revision,note:data.note.trim(),...(componentMode?{componentLevels:components.map(component=>({componentId:component.componentId,levelId:data['component_'+component.componentId]}))}:{outcome:data.outcome})};
  postReview(row,'revise',{itemCorrections:[correction],note:data.note.trim()}).then(result=>{if(result!==false)UI.close()});return false;
 }});
});
App.act('goDocenteReview',()=>App.go('docente','review'));
})();
