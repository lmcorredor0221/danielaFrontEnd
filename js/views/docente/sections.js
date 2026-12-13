/* Docente · Mis secciones, limitadas a la identidad y tenant autenticados. */
(()=>{
const e=U.esc,S=()=>App.S(),Q=App.q;
function contextKey(){const session=S().session||{};return 'teacher_tutor_context_'+(session.tenantId||'')+'_'+(session.userId||'')}
async function loadTeacherPeriods(){
 if(!App.api?.get)return;
 const key=App.store.scopedKey('teacher-academic-periods'),owner=S().session;
 const cached=App.store.server.get(key);if(['success','empty','loading'].includes(cached.status))return;
 App.store.server.loading(key);
 try{const result=await App.api.get('/api/v1/academic/periods');if(S().session!==owner)return;S().periods=result.periods||[];App.store.server.set(key,{periods:S().periods});if(App.parse().role==='docente')App.refresh()}
 catch(error){App.store.server.error(key,error)}
}
App.progress=secId=>{
 const assignments=Q.secAssignments(secId).filter(item=>item.status==='Publicado'),students=Q.secStudents(secId).filter(Boolean),sessions=Array.isArray(S().sessions)?S().sessions:[];
 if(!assignments.length||!students.length)return 0;
 const completed=sessions.filter(session=>assignments.some(item=>item.id===session.assignmentId)&&session.status==='Completada'&&students.some(student=>student.id===session.studentId)).length;
 return Math.round(completed/(assignments.length*students.length)*100);
};
App.pendingEv=secId=>{
 const evidences=Array.isArray(S().evidences)?S().evidences:[];
 return evidences.filter(item=>item.review?.status==='pend'&&Q.asg(item.assignmentId)&&Q.asg(item.assignmentId).sectionId===secId).length;
};

App.reg('docente','sections',{
 label:'nav.sections',icon:'book',nav:1,order:1,
 mount(){
  if(App.loadTeacherTutorContext)App.loadTeacherTutorContext().catch(()=>{});
  else App.store.server.error(contextKey(),new Error('El servicio de secciones docentes no está disponible.'));
  loadTeacherPeriods();
 },
 render(){
  const cache=App.store.server.get(contextKey()),me=App.me('docente');
  if(cache.status==='idle'||cache.status==='loading')return UI.page('Mis secciones','Secciones asignadas a tu cuenta.',UI.loading('Cargando tus secciones desde el servidor…'));
  if(cache.status==='error')return UI.page('Mis secciones','No se pudieron cargar tus secciones.',`${UI.callout(e(cache.error?.message||'Error al cargar las secciones.'),'err','alert')}<div style="margin-top:12px"><button type="button" class="btn sec" data-act="teacherSectionsRetry">Reintentar</button></div>`);

  const mine=(cache.data?.sections||[]).filter(section=>(section.teacherId||section.teacher_id)===me.id);
  const active=Q.sectionOfTeacher();
  const cards=mine.map(section=>{
   const subjectId=section.subjectId||section.subject_id;
   const group=section.group||section.groupName||section.group_name||'—';
   const subject=Q.subject(subjectId);
   const period=Q.period(section.periodId||section.period_id);
   const offeringId=section.offeringId||section.offering_id||null;
   const schedule=[section.days,section.start&&section.end?`${section.start}–${section.end}`:section.start,section.room].filter(Boolean).join(' · ');
   return `<article class="card" data-testid="teacher-section" data-section-id="${e(section.id)}" data-offering-id="${e(offeringId||'legacy')}" style="${active&&active.id===section.id?'border-color:var(--brand);box-shadow:0 0 0 3px var(--brand-100)':''}">
    <div class="row"><h2 style="margin:0;font-size:17px">${e(subject?.name?Q.catalogSubjectName(subject):section.subjectName||section.subject_name||'Asignatura')}</h2><span class="tag gr">Grupo ${e(group)}</span><span class="sp"></span>${active&&active.id===section.id?UI.tag('Activa','ok'):''}</div>
    <p class="mut" data-testid="section-academic-period" style="margin:8px 0 0">${e(period?.name||section.periodName||section.period_name||'Período no identificado')} · ${offeringId?'Edición académica vinculada':'Plantilla histórica sin edición'}</p>
    ${schedule?`<p class="mut" style="margin:8px 0 12px">${UI.i('clock',14)} ${e(schedule)}</p>`:''}
    <button type="button" class="btn sec sm" data-act="secPick" data-id="${e(section.id)}">${active&&active.id===section.id?'Sección activa':'Trabajar con esta sección'}</button>
   </article>`;
  }).join('');
  return UI.page('Hola, '+e(me.name.split(' ')[0]),'Secciones docentes obtenidas desde tu contexto institucional.',`<section class="grid g2" data-testid="teacher-sections">${cards||`<div data-testid="teacher-sections-empty">${UI.empty('No tienes secciones docentes asignadas. Contacta a la administración.','book')}</div>`}</section>`);
 }
});

App.act('teacherSectionsRetry',()=>App.loadTeacherTutorContext&&App.loadTeacherTutorContext(true).catch(()=>{}));
App.act('secPick',el=>{if(App.creatorContext)App.creatorContext.switchSection(el.dataset.id);else App.mutate(s=>{s.ctx.sectionId=el.dataset.id});UI.toast('Sección activa actualizada')});
})();
