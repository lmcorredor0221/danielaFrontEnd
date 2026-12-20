/* Panel docente con diagnóstico pedagógico y resultados académicos. */
(()=>{
const e=U.esc,S=()=>App.S(),Q=App.q;
const contextKey=()=>`teacher_tutor_context_${S().session.tenantId}_${App.me('docente')?.id}`;
const resultKey=sectionId=>`teacher_section_results_${S().session.tenantId}_${App.me('docente')?.id}_${sectionId}`;
const diagnosisActive=()=>App.parse().param!=='results';
function panelTools(sec){
 const diag=diagnosisActive();
 return `<div class="dg-header">${App.secSelector()}<span class="sp"></span>${UI.btn(diag?'Actualizar diagnóstico':'Actualizar resultados',diag?'dgReload':'groupResultsReload',{kind:'sec',size:'sm',data:{id:sec.id}})}</div>
 <div class="tabs dg-tabs" role="group" aria-label="Vista del grupo">
  <button type="button" class="tab ${diag?'on':''}" aria-pressed="${diag}" data-act="dgTab" data-view="diagnosis">Diagnóstico pedagógico</button>
  <button type="button" class="tab ${!diag?'on':''}" aria-pressed="${!diag}" data-act="dgTab" data-view="results">Resultados</button>
 </div>`;
}
App.act('dgTab',el=>App.go('docente','group',el.dataset.view==='results'?'results':undefined));
async function loadGroupResults(force=false){
 try{await App.loadTeacherTutorContext(force)}catch(error){App.refresh();return}
 const section=Q.sectionOfTeacher();
 if(!section||App.parse().key!=='group')return;
 if(diagnosisActive())await App.groupDiagnosis.load(section,true);
 else await loadSectionResults(section.id,true);
}
App.readTeacherResultsPage=async(sectionId,cursor=null)=>{
  const query=new URLSearchParams({limit:'25'});if(cursor)query.set('cursor',cursor);
  const result=await App.api.get('/api/v1/evaluator/sections/'+encodeURIComponent(sectionId)+'/results?'+query,{routeScoped:true});
  if(!Array.isArray(result?.students)||!Array.isArray(result?.assignments)||!result.page)throw new Error('La página de resultados no quedó confirmada.');
  return result;
};
async function loadSectionResults(sectionId,force=false,cursor=null){
 const key=resultKey(sectionId),cache=App.store.server.get(key);
 if(cursor){
  if(cache.data?.pageLoading)return;
  App.store.server.set(key,{...cache.data,pageLoading:true,pageError:null});App.refresh();
 }else{
  if(!force&&['loading','success'].includes(cache.status))return;
  App.store.server.loading(key);
 }
 try{
  const result=await App.readTeacherResultsPage(sectionId,cursor);
  if(cursor){
   const current=App.store.server.get(key).data||{},old=current.dashboard||{},knownStudents=new Set((old.students||[]).map(row=>row.id)),knownAssignments=new Set((old.assignments||[]).map(row=>row.id));
   App.store.server.set(key,{...current,dashboard:{...old,...result,students:[...(old.students||[]),...result.students.filter(row=>!knownStudents.has(row.id))],assignments:[...(old.assignments||[]),...result.assignments.filter(row=>!knownAssignments.has(row.id))]},pageLoading:false,pageError:null});
  }else{
   const analytics=await App.api.get('/api/v1/analytics/section/'+encodeURIComponent(sectionId),{routeScoped:true}).catch(error=>({error:{message:error.message||'Analítica no disponible'}}));
   App.store.server.set(key,{dashboard:result,analytics,pageLoading:false,pageError:null});
  }
 }catch(error){
  if(cursor){const current=App.store.server.get(key).data||{};App.store.server.set(key,{...current,pageLoading:false,pageError:error.message||'No fue posible cargar más estudiantes.'})}
  else App.store.server.error(key,error)
 }
 App.refresh();
}

App.reg('docente','group',{label:'nav.group',icon:'chart',nav:1,order:8,mountOnChange:true,mountContextKey:()=>Q.sectionOfTeacher()?.id||'',mount(){loadGroupResults()},render(){
 const s=S(),sec=Q.sectionOfTeacher();
 if(!sec){const context=App.store.server.get(contextKey());
  if(context.status==='idle'||context.status==='loading')return UI.page('Panel del grupo','',UI.loading('Cargando tus secciones desde el servidor…'));
  if(context.status==='error')return UI.page('Panel del grupo','',UI.callout(e(context.error?.message||'No se pudieron cargar tus secciones.'),'err','alert')+UI.btn('Reintentar','groupResultsReload',{kind:'sec'}));
  return UI.page('Panel del grupo','',UI.empty('No tienes secciones asignadas'));
 }
 const tools=panelTools(sec);
 if(diagnosisActive())return UI.page('Panel del grupo',e(Q.secName(sec)),tools+App.groupDiagnosis.render(sec));
 const key=resultKey(sec.id),state=App.store.server.get(key);

 if(state.status==='idle'||state.status==='loading')return UI.page('Panel del grupo',e(Q.secName(sec)),tools+UI.card('Resultados del grupo',UI.loading('Cargando matrículas, talleres y notas oficiales…'),{sub:'Consultando los registros autorizados de esta sección.'}));
 if(state.status==='error')return UI.page('Panel del grupo',e(Q.secName(sec)),tools+UI.callout(e(state.error?.message||'No fue posible cargar los resultados de esta sección.'),'err','alert')+UI.btn('Reintentar','groupResultsReload',{kind:'sec',data:{id:sec.id}}));
 const dashboard=state.data?.dashboard||{},report=dashboard.section||{},students=dashboard.students||[],assignments=dashboard.assignments||[];
 const analytics=state.data?.analytics||{},mastery=Array.isArray(analytics.competencies)?analytics.competencies:[];
 const totalSlots=students.reduce((sum,student)=>sum+(student.assignments||[]).length,0);
 const completed=students.reduce((sum,student)=>sum+(student.assignments||[]).filter(item=>item.sessionStatus==='COMPLETED').length,0);
 const publishedGrades=students.flatMap(student=>student.assignments||[]).filter(item=>item.publishedGrade!=null);
 const average=publishedGrades.length?publishedGrades.reduce((sum,item)=>sum+Number(item.publishedGrade),0)/publishedGrades.length:null;
 const pendingReviews=students.flatMap(student=>student.assignments||[]).filter(item=>item.evaluationStatus&&item.evaluationStatus!=='PUBLISHED').length;
 const studentRows=students.map(student=>{
  const list=student.assignments||[],done=list.filter(item=>item.sessionStatus==='COMPLETED').length,grades=list.filter(item=>item.publishedGrade!=null).map(item=>Number(item.publishedGrade));
  const mean=grades.length?grades.reduce((a,b)=>a+b,0)/grades.length:null,last=Math.max(0,...list.map(item=>Number(item.lastActivityAt||0)));
  const adjustedGrades=list.filter(item=>item.publishedGrade!=null&&item.calibration?.adjusted).length;
  const isActive=list.some(item=>item.sessionStatus==='ACTIVE'||item.sessionStatus==='PAUSED');
  const reviewLinks=list.filter(item=>item.evaluationId&&item.assignmentId).map(item=>UI.btn('Revisar · '+e(item.title||'Taller'),'openStudentReview',{size:'sm',kind:'sec',data:{id:item.evaluationId,assignment:item.assignmentId,testid:'group-open-review'}})).join(' ');
  return `<tr><td><b>${e(student.name)}</b><br><small class="mut">${e(student.email||'')}</small></td><td>${done}/${list.length}</td><td>${mean==null?'<span class="mut">Sin nota publicada</span>':mean.toFixed(2)+' / 5'}${adjustedGrades?`<br><small class="mut">${adjustedGrades} nota(s) con ajuste de cohorte</small>`:''}</td><td class="hide-sm">${last?U.ago(last):'—'}</td><td>${isActive?UI.tag('En curso','info'):done?UI.tag('Completó talleres','ok'):UI.tag('Sin iniciar','gr')}</td><td>${UI.btn('Abrir resultados','openStudent',{size:'sm',kind:'sec',data:{id:student.id}})}${reviewLinks?'<div class="row" style="margin-top:6px">'+reviewLinks+'</div>':''}</td></tr>`;
 }).join('');
 const workshopRows=assignments.map(assignment=>{
  const items=students.flatMap(student=>(student.assignments||[]).filter(item=>item.assignmentId===assignment.id));
  const done=items.filter(item=>item.sessionStatus==='COMPLETED').length,grades=items.filter(item=>item.publishedGrade!=null).map(item=>Number(item.publishedGrade));
  const mean=grades.length?grades.reduce((a,b)=>a+b,0)/grades.length:null;
  const adjusted=items.filter(item=>item.publishedGrade!=null&&item.calibration?.adjusted).length;
  return `<tr><td><b>${e(assignment.title)}</b><br><small class="mut">v${e(assignment.publishedVersion)} · ${assignment.isGraded?'Calificable':'Formativo'}</small></td><td>${done}/${items.length}</td><td>${mean==null?'<span class="mut">Sin notas publicadas</span>':mean.toFixed(2)+' / 5'}${grades.length?` <small class="mut">(${grades.length} notas)</small>`:''}${adjusted?`<br><small class="mut">${adjusted} con ajuste de cohorte</small>`:''}</td></tr>`;
 }).join('');
 const masteryBody=analytics.isSuppressed?UI.callout('El grupo no alcanza el umbral institucional para mostrar analítica agregada por competencia. Las notas individuales autorizadas siguen disponibles abajo.','info'):
  analytics.error?UI.callout(e(analytics.error.message),'warn'):
  mastery.length?`<div class="list">${mastery.map(row=>`<div class="li"><div class="grow"><b>${e(row.name||row.competencyName||'Competencia')}</b><div class="s">${row.evaluatedStudents??row.evidenceCount??0} con evidencia</div></div><b>${!row.evaluatedStudents||row.averageMasteryPercentage==null?'Sin evidencia':Number(row.averageMasteryPercentage)+' %'}</b></div>`).join('')}</div>`:UI.empty('Todavía no hay evidencia agregada por competencia.');
 const paging=dashboard.page?.hasMore?`${state.data?.pageError?`<div role="alert">${e(state.data.pageError)}</div>`:''}${UI.btn(state.data?.pageLoading?'Cargando…':'Cargar más estudiantes','groupResultsMore',{kind:'sec',size:'sm',disabled:state.data?.pageLoading,data:{id:sec.id}})}`:'';
 return UI.page('Panel del grupo',e(report.subjectName||sec.subjectId)+' · '+e(report.groupName||sec.groupName||sec.group)+' · '+students.length+' estudiantes cargados',
  tools+`
   <div class="grid g4">${UI.kpi('Talleres completados',`${completed}/${totalSlots}`,{foot:totalSlots?'en estudiantes cargados':'Sin asignaciones publicadas'})}${UI.kpi('Revisión pendiente',pendingReviews,{foot:'evaluaciones no publicadas · datos cargados'})}${UI.kpi('Notas oficiales',publishedGrades.length,{foot:'solo calificaciones oficiales cargadas'})}${UI.kpi('Promedio publicado',average==null?'—':average.toFixed(2)+' / 5',{foot:average==null?'Aún no hay notas visibles':'promedio de notas oficiales cargadas'})}</div>
   <div class="split" style="margin-top:16px">${UI.card('Avance por competencia',masteryBody,{sub:analytics.isSuppressed?'Resumen sujeto al umbral de privacidad':'Promedio del grupo por competencia'})}${UI.card('Cobertura académica',`<p>${assignments.length} talleres publicados en la sección.</p><p>${Number(report.activeEnrollments||students.length)} matrículas activas · cupo ${report.capacity==null?'—':report.capacity} · disponibles ${report.capacity==null?'—':Math.max(0,Number(report.capacity)-Number(report.activeEnrollments||students.length))}.</p><small class="mut">El cupo no representa participación ni resultados.</small>`)}</div>
   <div class="card" style="margin-top:16px"><div class="chead"><h3>Resultados por estudiante</h3><span class="sub">Las notas corresponden a publicaciones oficiales</span></div><div class="tbl"><table><thead><tr><th>Estudiante</th><th>Talleres</th><th>Promedio publicado</th><th class="hide-sm">Última actividad</th><th>Estado</th><th></th></tr></thead><tbody>${studentRows||'<tr><td colspan="6">'+UI.empty('No hay matrículas activas en esta sección.')+'</td></tr>'}</tbody></table></div>${paging}</div>
   <div class="card" style="margin-top:16px"><h3>Rendimiento por taller</h3><div class="tbl"><table><thead><tr><th>Taller</th><th>Completaron</th><th>Nota media publicada</th></tr></thead><tbody>${workshopRows||'<tr><td colspan="3">'+UI.empty('No hay talleres publicados para esta sección.')+'</td></tr>'}</tbody></table></div><small class="mut">Las evaluaciones pendientes no se convierten en notas y no se incluyen en el promedio.</small></div>`);

}});
App.act('openStudent',el=>App.go('docente','student',el.dataset.id));
App.act('openStudentReview',el=>{const rowId=el.dataset.id,assignmentId=el.dataset.assignment;if(!rowId||!assignmentId)return;App.ui.f.diagnosisReview=null;App.ui.f.rv=rowId;App.go('docente','review',rowId,assignmentId)});
App.act('groupResultsReload',el=>{const sectionId=el.dataset.id||Q.sectionOfTeacher()?.id;sectionId?loadSectionResults(sectionId,true):loadGroupResults(true)});
App.act('groupResultsMore',el=>{const state=App.store.server.get(resultKey(el.dataset.id)),cursor=state.data?.dashboard?.page?.nextCursor;if(cursor)loadSectionResults(el.dataset.id,false,cursor)});
})();
