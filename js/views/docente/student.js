/* Docente · Resultados persistidos de un estudiante dentro de una sección autorizada. */
(()=>{
const e=U.esc,S=()=>App.S(),Q=App.q;
const keyFor=(sectionId,studentId)=>`teacher_student_results_${S().session.tenantId}_${App.me('docente')?.id}_${sectionId}_${studentId}`;
const statusLabel={COMPLETED:['Completada','ok'],ACTIVE:['En curso','info'],PAUSED:['Pausada','info'],NOT_STARTED:['Sin iniciar','gr']};
async function loadStudent(id,sectionId,force=false){
 if(!id||!sectionId)return;
 const key=keyFor(sectionId,id),cache=App.store.server.get(key);
 if(!force&&['loading','success'].includes(cache.status))return;
 App.store.server.loading(key);
 try{
  const [dashboard,insight]=await Promise.all([
   App.api.get('/api/v1/evaluator/sections/'+encodeURIComponent(sectionId)+'/results?studentId='+encodeURIComponent(id),{routeScoped:true}),
   App.api.get('/api/v1/insight/student/'+encodeURIComponent(id)+'?sectionId='+encodeURIComponent(sectionId)).catch(error=>({error:{message:error.message||'Perfil no disponible'}}))
  ]);
  const student=(dashboard.students||[]).find(row=>row.id===id);
  if(!student)throw Object.assign(new Error('El estudiante no tiene una matrícula activa en esta sección.'),{status:404});
  App.store.server.set(key,{student,section:dashboard.section,assignments:dashboard.assignments||[],insight});
 }catch(error){App.store.server.error(key,error)}
 App.refresh();
}
App.reg('docente','student',{label:'nav.group',icon:'user',smoke:['s1'],async mount(id){
 try{await App.loadTeacherTutorContext()}catch(error){return}
 const section=Q.sectionOfTeacher(),sections=(S().sections||[]).filter(row=>(row.teacherId||row.teacher_id)===App.me('docente')?.id);
 if(section)loadStudent(id,section.id);
 else if(sections[0])loadStudent(id,sections[0].id);
},render(id){
 const section=Q.sectionOfTeacher(),sections=(S().sections||[]).filter(row=>(row.teacherId||row.teacher_id)===App.me('docente')?.id);
 const selected=section||sections[0];
 if(!selected)return UI.page('Resultados del estudiante','',UI.empty('No hay una sección docente disponible.'));
 const key=keyFor(selected.id,id),state=App.store.server.get(key);
 if(state.status==='idle')loadStudent(id,selected.id);
 if(state.status==='idle'||state.status==='loading')return UI.page('Resultados del estudiante','',UI.loading('Consultando matrícula, progreso y notas publicadas…'));
 if(state.status==='error')return UI.page('Resultados del estudiante','',UI.callout(e(state.error?.message||'No fue posible cargar los resultados.'),'err','alert')+UI.btn('Reintentar','studentResultsReload',{kind:'sec',data:{id,sectionId:selected.id}}),UI.btn('Volver al panel','goGroup',{kind:'sec'}));
 const data=state.data,student=data.student,report=data.section,assignments=student.assignments||[];
 const profile=data.insight?.profile||null,competencies=profile?.competencies||[];
 const completed=assignments.filter(item=>item.sessionStatus==='COMPLETED').length,graded=assignments.filter(item=>item.publishedGrade!=null);
 const avg=graded.length?graded.reduce((sum,item)=>sum+Number(item.publishedGrade),0)/graded.length:null;
 const byAssignment=new Map(data.assignments.map(row=>[row.id,row]));
 const rows=assignments.map(item=>{
  const source=byAssignment.get(item.assignmentId);
  const version=item.publishedVersion??source?.publishedVersion;
  const graded=item.isGraded??source?.isGraded;
  const metadata=[version?'v'+version:'',graded==null?'':graded?'Calificable':'Formativo'].filter(Boolean).join(' · ');
  const status=statusLabel[item.sessionStatus]||[String(item.sessionStatus||'Sin iniciar'),'gr'];
  const result=item.publishedGrade==null?'<span class="mut">Sin nota oficial publicada</span>':`<b>${Number(item.publishedGrade).toFixed(2)} / 5</b>`;
  const progress=item.totalItems?`${item.resolvedItems}/${item.totalItems} preguntas resueltas`:'Progreso detallado no disponible para esta versión';
  const evaluation=item.evaluationStatus?` · ${e(item.evaluationStatus==='PUBLISHED'?'Nota publicada':item.evaluationStatus==='PENDING'?'Pendiente de revisión':item.evaluationStatus)}`:'';
  return `<tr><td><b>${e(item.title)}</b><br><small class="mut">${e(metadata)}</small></td><td>${UI.tag(e(status[0]),status[1])}<br><small class="mut">${e(progress)}</small></td><td>${result}${evaluation?`<br><small class="mut">${evaluation}</small>`:''}</td><td>${item.totalAttempts} respuestas · ${item.totalHints} ayudas</td><td>${item.evaluationId?UI.btn('Ver evaluación','stReview',{size:'sm',kind:'sec',data:{id:item.evaluationId}}):'—'}</td></tr>`;
 }).join('');
 const competenceBody=data.insight?.error?UI.callout(e(data.insight.error.message),'warn'):competencies.length?`<div class="list">${competencies.map(item=>{
  const level=item.currentLevel??item.level,evCount=Number(item.independentEvidenceCount||0)+Number(item.assistedEvidenceCount||0);
  return `<div class="li"><div class="grow"><b>${e(item.competencyName||item.name||item.competencyId||'Competencia')}</b><div class="s">${evCount} evidencia(s) · ${item.independentEvidenceCount||0} independiente(s), ${item.assistedEvidenceCount||0} asistida(s)</div></div>${level==null?UI.tag('Sin evidencia','gr'):UI.tag(`${level}/3`,level>=2?'ok':'warn')}</div>`;
 }).join('')}</div>`:UI.empty('Todavía no hay evidencia de dominio por competencia. No se interpreta como nivel cero.');
 return UI.page(e(student.name),`${e(student.email||'')} · ${e(report.subjectName)} · ${e(report.groupName)}`,
  `<div class="grid g3">${UI.kpi('Talleres completados',`${completed}/${assignments.length}`)}${UI.kpi('Notas oficiales publicadas',graded.length)}${UI.kpi('Promedio publicado',avg==null?'—':avg.toFixed(2)+' / 5',{foot:avg==null?'Sin calificaciones publicadas':'Solo incluye notas oficiales'})}</div>
   <div class="split" style="margin-top:16px">${UI.card('Progreso por competencia',competenceBody,{sub:'Fuente de perfil institucional; evidencia ausente se presenta como tal.'})}${UI.card('Resumen de participación',`<p>${completed} de ${assignments.length} talleres asignados aparecen completados.</p><p>${assignments.reduce((sum,item)=>sum+Number(item.totalAttempts||0),0)} respuestas evaluables · ${assignments.reduce((sum,item)=>sum+Number(item.totalHints||0),0)} ayudas registradas.</p><small class="mut">Las ayudas no se convierten aquí en penalizaciones calculadas por la interfaz.</small>`)}</div>
   <div class="card" style="margin-top:16px"><div class="chead"><h3>Resultados por taller</h3><span class="sub">Notas y estados consultados en el servidor</span></div><div class="tbl"><table><thead><tr><th>Taller</th><th>Participación</th><th>Calificación</th><th>Actividad</th><th></th></tr></thead><tbody>${rows||'<tr><td colspan="5">'+UI.empty('No hay talleres asignados a esta matrícula.')+'</td></tr>'}</tbody></table></div></div>`,
  UI.btn('Volver al panel','goGroup',{kind:'sec',size:'sm'}));
}});
App.act('goGroup',()=>App.go('docente','group'));
App.act('studentResultsReload',el=>loadStudent(el.dataset.id,el.dataset.sectionId,true));
App.act('stReview',el=>{App.ui.f.rv=el.dataset.id;App.ui.f.rvs='pend';App.go('docente','review')});
})();
