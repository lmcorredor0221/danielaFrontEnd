/* Docente · Talleres: biblioteca, detalle (configuración, versiones, asignaciones, flujo) y helpers App.ws. */
(()=>{
const e=U.esc,S=()=>App.S(),Q=App.q;
const FLOW=['Borrador','En revisión','Publicado','Archivado'];
const statusLabel=status=>({DRAFT:'Borrador',IN_REVIEW:'En revisión',APPROVED:'Aprobado',PUBLISHED:'Publicado',ARCHIVED:'Archivado'}[status]||status);
const CFGROWS=[['objective','Objetivo'],['compIds','Competencias'],['concepts','Conceptos'],['prereq','Requisitos previos'],['outOfScope','Fuera de alcance'],['interaction','Interacción del tutor'],['explainWhen','Cuándo explicar'],['hintsPolicy','Pistas'],['maxHints','Máx. pistas'],['visualStyle','Apoyos visuales (tablas/gráficos)'],['feedback','Retroalimentación'],['adapt','Adaptación'],['evidences','Evidencias'],['recheck','Nueva comprobación'],['achievement','Criterio de logro'],['sources','Fuentes'],['lang','Idioma']];
const fmt=(k,v,names)=>k==='compIds'?names||(v||[]).map(id=>Q.comp(id)?Q.comp(id).name:id).join(', '):k==='lang'?({es:'Español',en:'English',fr:'Français',pt:'Português'})[v]:v;

/* ---- helpers de dominio compartidos ---- */
const ws=App.ws={
 ensurePhases(cfg){if(!cfg.phases||!cfg.phases.length||cfg.phases.some(p=>!p.items))cfg.phases=App.buildPhases(cfg)},
 snap(w,note){
  ws.ensurePhases(w.config);
  const n=(Q.latest(w)?Q.latest(w).v:0)+1,cfg=U.clone(w.config);
  w.versions.push({v:n,at:Date.now(),by:App.me('docente').name,note,config:cfg,prompt:cfg.promptOverride||App.buildPrompt(cfg),evaluatorPrompt:cfg.evalPromptOverride||App.buildEvaluatorPrompt(cfg)});return n;
 },
 changedSinceSnap(w){const l=Q.latest(w);return !l||JSON.stringify(l.config)!==JSON.stringify(w.config)},
 check(w){const c=w.config,m=[];if(!w.title)m.push('título');if(!c.objective)m.push('objetivo');if(!(c.exampleQ&&c.exampleA)&&!(c.phases&&c.phases.length))m.push('ejercicio ejemplo');return m},
 transition(wid,to){
  const w=Q.ws(wid),miss=ws.check(w);
  if((to==='En revisión'||to==='Publicado')&&miss.length){UI.toast('Falta: '+miss.join(', '),'err');return false}
  App.mutate(s=>{
   if(to==='En revisión'){ws.snap(w,'Enviado a revisión')}
   if(to==='Publicado'){if(ws.changedSinceSnap(w)||!w.versions.length)ws.snap(w,'Publicada');w.publishedV=Q.latest(w).v}
   if(to==='Archivado'){s.assignments.filter(a=>a.workshopId===wid).forEach(a=>a.status='Archivado')}
   if(to==='Borrador'&&w.status==='Publicado'){/* despublicar */}
   w.status=to;App.log('Cambió estado de taller',`${w.title} → ${to}${to==='Publicado'?' v'+w.publishedV:''}`);
  });return true;
 },
 assign(wid,secId,o){
  const s=S(),exists=s.assignments.find(a=>a.workshopId===wid&&a.sectionId===secId&&a.status!=='Archivado');if(exists)return exists;
  const w=Q.ws(wid);
  const a={id:U.uid('a'),workshopId:wid,sectionId:secId,weight:o.type==='Formativo'?0:+o.weight||0,type:o.type||'Calificable',evalMode:o.evalMode||(w&&w.config&&w.config.evalMode)||'Híbrida',minConfidence:o.minConfidence||70,due:o.due||Date.now()+864e5*14,status:o.status||'Borrador'};s.assignments.push(a);return a;
 },
 /* Publica la asignación: visible a estudiantes. Devuelve mensaje de error o null */
 publishAssignment(aid){
  const a=Q.asg(aid),w=Q.ws(a.workshopId);
  if(w.status!=='Publicado')return `El taller «${w.title}» debe estar Publicado antes de asignarlo.`;
  const sum=Q.weightSum(a.sectionId)+(a.status!=='Publicado'&&a.type==='Calificable'?0:0);
  if(a.type==='Calificable'&&sum>100)return `Los talleres calificables suman ${sum} %. No pueden superar 100 %.`;
  if(a.type==='Calificable'&&!(+a.weight>0))return 'Un taller calificable necesita peso mayor que 0 %.';
  if(App.api&&typeof App.api.post==='function'){
   App.api.post('/api/v1/authoring/publish',{
    workshopId:w.id,
    targetSectionIds:[a.sectionId],
    evalMode:a.evalMode||'Híbrida',
    dueDate:a.due||Date.now()+864e5*14,
    changeNote:'Publicación de asignación desde talleres'
   }).catch(()=>{});
  }
  App.mutate(s=>{a.status='Publicado';const sec=Q.section(a.sectionId);Q.secStudents(sec.id).forEach(u=>App.notify(u.id,`Taller publicado: ${w.title}`,'publicado','estudiante/workshop/'+a.id));App.log('Publicó taller en sección',`${w.title} → ${Q.secName(sec)} (${a.type==='Formativo'?'formativo':a.weight+' %'})`)});
  return null;
 }
};

const libraryContext=()=>{const section=Q.sectionOfTeacher(),session=S().session||{};return {tenantId:session.tenantId,userId:App.me('docente')?.id||'',subjectId:section?.subjectId||'',periodId:section?.periodId||null,offeringId:section?.offeringId||null,sectionId:section?.id||''}};
const libraryContextKey=App.workshopLibraryContextKey=()=>App.store.scopedKey('workshop-library',libraryContext());
App.loadWorkshopsData = async (force=false) => {
 if(!App.api||typeof App.api.get!=='function')return false;
 const f=App.ui.f,s=S(),scope=libraryContext(),tenantId=s.session.tenantId,teacherId=App.me('docente')?.id||'',subjectId=scope.subjectId,offeringId=scope.offeringId,ownerKey=libraryContextKey();
 if(f.workshopLibraryOwner!==ownerKey){
  f.workshopLibrary=null;f.workshopLibraryLoaded=false;f.workshopLibraryError='';f.workshopLibraryOwner=ownerKey;
  f.workshopLibraryRequest=Number(f.workshopLibraryRequest||0)+1;f.workshopLibraryLoading=false;f.workshopLibraryPromise=null;
 }
 if(!teacherId||!subjectId)return false;
 if(f.workshopLibraryLoading&&f.workshopLibraryRequestOwner===ownerKey)return f.workshopLibraryPromise||false;
 if(!force&&(f.workshopLibraryLoaded||f.workshopLibraryError))return f.workshopLibraryPromise||true;
 const request=Number(f.workshopLibraryRequest||0)+1;f.workshopLibraryRequest=request;f.workshopLibraryRequestOwner=ownerKey;
 f.workshopLibraryLoading=true;f.workshopLibraryLoaded=false;f.workshopLibraryError='';
 const remoteKey=App.store.scopedKey('workshop-library-data',scope);
 if(App.store&&App.store.server)App.store.server.loading(remoteKey);
 const task=(async()=>{
  try{
   const query=new URLSearchParams({subjectId,...(offeringId?{offeringId}:{})});
   const res=await App.api.get('/api/v1/authoring/library?'+query);
   if(!res||!Array.isArray(res.workshops)||!Array.isArray(res.drafts)||!Array.isArray(res.deletedDrafts))throw new Error('La biblioteca devolvió una respuesta incompleta.');
   if(request!==f.workshopLibraryRequest||ownerKey!==libraryContextKey()||scope.offeringId!==libraryContext().offeringId)return false;
   const current=S();
   const workshops=res.workshops.filter(row=>row.subjectId===subjectId),sameOffering=row=>row.subjectId===subjectId&&String(row.offeringId||'')===String(offeringId||''),drafts=res.drafts.filter(sameOffering),deletedDrafts=res.deletedDrafts.filter(sameOffering);
   workshops.forEach(w=>{
    const exists=current.workshops.find(x=>x.id===w.id);
    if(exists)Object.assign(exists,{title:w.title,subjectId:w.subjectId,status:w.status,publishedV:w.publishedVersionNumber,config:w.config});
    else current.workshops.push({id:w.id,subjectId:w.subjectId,title:w.title,status:w.status,publishedV:w.publishedVersionNumber,config:w.config,versions:[]});
   });
   f.workshopLibrary={tenantId,teacherId,subjectId,periodId:scope.periodId,offeringId,sectionId:scope.sectionId,workshops:workshops.map(w=>current.workshops.find(x=>x.id===w.id)).filter(Boolean),drafts,deletedDrafts};
   f.workshopLibraryLoaded=true;f.workshopLibraryError='';
   if(App.store&&App.store.server)App.store.server.set(remoteKey,{workshops:workshops.map(w=>current.workshops.find(x=>x.id===w.id)).filter(Boolean),drafts,deletedDrafts});
   return true;
  }catch(err){
   if(request===f.workshopLibraryRequest&&ownerKey===libraryContextKey()){
    f.workshopLibrary=null;f.workshopLibraryLoaded=false;f.workshopLibraryError=err?.message||'No se pudo cargar la biblioteca.';
    if(App.store&&App.store.server)App.store.server.error(remoteKey,err);
   }
   return false;
  }finally{
   if(request===f.workshopLibraryRequest&&ownerKey===libraryContextKey()){f.workshopLibraryLoading=false;if(typeof App.refresh==='function')App.refresh()}
  }
 })();
 f.workshopLibraryPromise=task;return task;
};

/* ---- biblioteca ---- */
App.reg('docente','workshops',{
 label:'nav.workshops',
 icon:'layers',
 nav:1,
 order:2,
 smoke:[undefined],
 mount(){
  Promise.resolve(typeof App.loadTeacherTutorContext==='function'?App.loadTeacherTutorContext():null).then(()=>App.loadWorkshopsData()).catch(()=>{});
 },
 render(){
 const s=S(),sec=Q.sectionOfTeacher(),f=App.ui.f.wsf||'';
 if(!sec?.subjectId)return UI.page('Biblioteca de talleres','',UI.empty('Selecciona una asignatura desde Mis secciones para consultar sus talleres.'));
 const cached=App.ui.f.workshopLibrary,ownerKey=libraryContextKey();
 const library=cached&&cached.tenantId===s.session.tenantId&&cached.teacherId===App.me('docente')?.id&&cached.subjectId===sec.subjectId&&cached.offeringId===(sec.offeringId||null)&&cached.periodId===(sec.periodId||null)&&cached.sectionId===sec.id?cached:null;
 const libraryError=App.ui.f.workshopLibraryOwner===ownerKey?App.ui.f.workshopLibraryError:'';
 const workshops=(library?.workshops||[]).filter(row=>row.subjectId===sec.subjectId);
 const drafts=(library?.drafts||[]).filter(row=>row.subjectId===sec.subjectId);
 const deletedDrafts=(library?.deletedDrafts||[]).filter(row=>row.subjectId===sec.subjectId);
 const rows=[
  ...workshops.map(w=>({...w,libraryKind:'WORKSHOP',statusLabel:statusLabel(w.status)})),
  ...drafts.map(d=>({...d,libraryKind:'DRAFT',publishedV:d.basePublishedVersion||null,statusLabel:statusLabel(d.status)})),
  ...deletedDrafts.map(d=>({...d,libraryKind:'DELETED',publishedV:d.basePublishedVersion||null,statusLabel:'Eliminado'}))
 ];
 const list=rows.filter(w=>!f||(f==='Eliminados'?w.libraryKind==='DELETED':(w.statusLabel||w.status)===f));
 const filters=[['','Todos los estados'],['Borrador','Borrador'],['En revisión','En revisión'],['Aprobado','Aprobado'],['Publicado','Publicado'],['Archivado','Archivado'],['Eliminados','Eliminados']];
 return UI.page('Biblioteca de talleres',`${e(Q.subject(sec.subjectId)?.name||sec.subjectId)} · ${e(sec.name||sec.group||'Grupo')} · ${e(Q.period(sec.periodId)?.name||'Período académico')}`,
 `<div class="card d7-library"><div class="row" style="margin-bottom:10px"><label class="sr-only" for="f-wsf">Filtrar talleres por estado</label>${UI.sel('f',filters,f,{chg:'wsFilter',id:'f-wsf'})}<span class="sp"></span>${UI.btn('Crear taller','goCreate',{icon:'spark'})}</div>
 ${libraryError?UI.callout('No fue posible cargar la biblioteca. Puedes volver a intentarlo.','warn','alert')+UI.btn('Reintentar','reloadWorkshopLibrary',{size:'sm',kind:'sec'}):''}
 ${!library&&!libraryError?UI.callout('Cargando talleres y borradores de esta asignatura…','info','info'):''}
 ${library?`<div class="d7-shelf">${['DRAFT','WORKSHOP','DELETED'].map(kind=>{
  const group=list.filter(row=>row.libraryKind===kind);
  if(!group.length)return '';
  const heading={DRAFT:'Continuar un taller',WORKSHOP:'Talleres y resultados',DELETED:'Borradores eliminados'}[kind];
  return `<section><h2>${heading} <small>· ${group.length}</small></h2><div class="d7-collection" role="region" aria-label="${heading}">${group.map(w=>{
  const isDraft=w.libraryKind==='DRAFT',isDeleted=w.libraryKind==='DELETED';
  const sections=w.config?.contextSnapshot?.sections;
  const inGroup=Array.isArray(sections)&&sections.some(row=>row?.id===sec.id);
  const objective=w.config?.objective||App.workshopPresentation.publishedCurriculum(w.config).objective;
  const subject=Q.subject(w.subjectId),subjectName=subject?.name||w.subjectId||'Asignatura';
  const label=w.statusLabel||w.status||'Borrador',tag=label==='Publicado'?'ok':['Borrador','Eliminado'].includes(label)?'warn':['En revisión','Aprobado'].includes(label)?'info':'gr';
  const detail=isDraft?`Borrador · revisión ${Number(w.revision)||1}`:isDeleted?`Eliminado · revisión ${Number(w.revision)||1}`:
   [subjectName,inGroup&&sec.group,objective].filter(Boolean).map(e).join(' · ');
  const action=isDeleted?UI.btn('Restaurar','restoreDraft',{size:'sm',kind:'sec',data:{id:w.id,revision:w.revision,title:w.title}}):isDraft?
   UI.btn('Abrir borrador','openLibraryDraft',{size:'sm',kind:'sec',data:{id:w.id}})+UI.btn('Eliminar','deleteDraft',{size:'sm',kind:'danger',data:{id:w.id,revision:w.revision,title:w.title,previews:w.previewCount}}):
   UI.btn(w.publishedV?'Seguimiento y resultados':'Abrir','goWs',{size:'sm',kind:'sec',data:{id:w.id}})+
   (w.publishedV?UI.btn('Versiones','goWs',{size:'sm',kind:'sec',data:{id:w.id,tab:'ver'}})+UI.btn('Crear nueva versión','wsEdit',{size:'sm',data:{id:w.id}}):'');
  return `<article data-testid="library-row" data-kind="${w.libraryKind}" data-id="${e(w.id)}">
   <div class="grow"><b>${e(w.title||'Taller sin título')}</b> ${UI.tag(e(label),tag)}
    <div>${detail}${w.publishedV?' · v'+Number(w.publishedV):''}</div></div>
   <div class="d7-row">${action}</div></article>`;
 }).join('')}</div></section>`;
 }).join('')}${!list.length?UI.empty(f==='Eliminados'?'No hay borradores eliminados en esta asignatura':'No hay talleres ni borradores para esta asignatura y filtro','layers'):''}</div>`:''}</div>`,'',{banner:false});
}});
App.act('wsFilter',el=>{App.ui.f.wsf=el.value;App.refresh()});
App.act('reloadWorkshopLibrary',()=>{App.ui.f.workshopLibrary=null;App.ui.f.workshopLibraryLoaded=false;App.ui.f.workshopLibraryError='';App.loadWorkshopsData(true)});
App.act('goWs',el=>{App.ui.tab.wt=el.dataset.tab||'';App.go('docente','workshop',el.dataset.id)});
App.act('goCreate',()=>App.go('docente','create'));
App.act('openLibraryDraft',el=>{const id=el.dataset.id;if(typeof App.openAuthoringDraft==='function')App.openAuthoringDraft(id).catch(error=>UI.toast(error.message||'No se pudo abrir el borrador.','err'));else App.go('docente','create')});
App.act('deleteDraft',el=>{
 const {id,revision,title,previews}=el.dataset;
 const hasPreviews=Number(previews)>0;
 const message=`Se retirará «${e(title||'Taller sin título')}» (revisión ${Number(revision)||1}) de la biblioteca activa. Podrás restaurarlo desde el filtro «Eliminados». Si hay una generación pendiente, se cancelará; las llamadas que ya llegaron al proveedor y su consumo se conservarán en el historial.${hasPreviews?` También se conservarán sus ${Number(previews)} pruebas y respuestas de sandbox.`:''} Si es una nueva versión, el taller ya publicado seguirá disponible.`;
 UI.confirm(message,async()=>{
  try{
   const query=new URLSearchParams({expectedRevision:String(revision),requestId:U.uid('delete_draft')});
   const result=await App.api.del('/api/v1/authoring/drafts/'+encodeURIComponent(id)+'?'+query.toString());
   App.ui.f.authoringDraftsLoaded=false;
   UI.toast(Number(result?.cancelledOperations)>0?'Borrador retirado y generación pendiente cancelada. El historial y el consumo se conservaron.':'Borrador retirado. Puedes restaurarlo desde «Eliminados».');
   App.ui.f.workshopLibrary=null;App.ui.f.workshopLibraryLoaded=false;await App.loadWorkshopsData();
  }catch(error){
   if(error?.code==='DRAFT_REVISION_CONFLICT'){
    App.ui.f.authoringDraftsLoaded=false;App.ui.f.workshopLibrary=null;App.ui.f.workshopLibraryLoaded=false;
    await App.loadWorkshopsData(true);
    UI.toast('El borrador cambió mientras confirmabas. Se actualizó la biblioteca; revisa la revisión nueva y vuelve a confirmar si deseas retirarlo.','warn');
    return true;
   }
   throw new Error(error.message||'No se pudo retirar el borrador. Recarga la biblioteca e inténtalo de nuevo.')
  }
 },{title:'Eliminar borrador',ok:'Eliminar borrador',danger:true});
});
App.act('restoreDraft',el=>{
 const {id,revision,title}=el.dataset;
 UI.confirm(`Se restaurará «${e(title||'Taller sin título')}» como borrador. Conservaremos su contenido y pruebas; será necesario revisarlo y aprobarlo de nuevo antes de publicarlo.`,async()=>{
  try{
   await App.api.post('/api/v1/authoring/drafts/'+encodeURIComponent(id)+'/restore',{expectedRevision:Number(revision),requestId:U.uid('restore_draft')});
   App.ui.f.authoringDraftsLoaded=false;
   UI.toast('Borrador restaurado.');
   App.ui.f.workshopLibrary=null;App.ui.f.workshopLibraryLoaded=false;await App.loadWorkshopsData();
  }catch(error){throw new Error(error.message||'No se pudo restaurar el borrador. Recarga la biblioteca e inténtalo de nuevo.')}
 },{title:'Restaurar borrador',ok:'Restaurar'});
});

App.loadWorkshopDetail=async(id,force=false)=>{
 if(!id||!App.api||typeof App.api.get!=='function')return;
 const owner=workshopOwner(),current=App.ui.f.workshopDetail;
 if(current?.owner===owner&&current?.id===id&&(current.status==='loading'||!force))return;
 const loading=App.ui.f.workshopDetail={owner,id,status:'loading',error:null};
 const active=()=>App.ui.f.workshopDetail===loading&&owner===workshopOwner();
 try{
  const result=await App.api.get('/api/v1/authoring/workshops/'+encodeURIComponent(id));
  if(!active())return;
  const raw=result?.workshop;if(!raw?.id)throw new Error('El servidor no devolvió el detalle del taller.');
  const workshop={id:raw.id,subjectId:raw.subjectId,title:raw.title,status:statusLabel(raw.status),
   publishedV:raw.publishedVersionNumber||null,config:raw.config||{},versions:(raw.versions||[]).map(row=>({...row,v:Number(row.version),at:Number(row.at)})),
   sessionCount:Number(raw.sessionCount||0),completedSessionCount:Number(raw.completedSessionCount||0)};
  if(!result.subject?.id||result.subject.id!==workshop.subjectId)throw new Error('No se pudo vincular la asignatura del taller. Recarga e inténtalo de nuevo.');
  App.mutate(state=>{
   state.subjects=[...state.subjects.filter(row=>row.id!==result.subject.id),{...result.subject,subjectId:result.subject.id,gradeLevel:result.subject.gradeLevel||null}];
   const sectionIds=new Set((result.sections||[]).map(row=>row.id));
   state.sections=[...state.sections.filter(row=>!sectionIds.has(row.id)),...(result.sections||[])];
   const index=state.workshops.findIndex(row=>row.id===workshop.id);
   if(index<0)state.workshops.push(workshop);else state.workshops[index]={...state.workshops[index],...workshop};
   state.assignments=[...state.assignments.filter(row=>row.workshopId!==workshop.id),...(result.assignments||[])];
  },true);
  if(App.store?.server)App.store.server.set('workshops',S().workshops);
  const library=App.ui.f.workshopLibrary;
  if(library?.subjectId===workshop.subjectId&&App.ui.f.workshopLibraryOwner===libraryContextKey()){
   library.workshops=library.workshops.map(row=>row.id===workshop.id?Q.ws(workshop.id):row);
  }
  const detail=App.ui.f.workshopDetail={owner,id,status:'success',error:null};
  const published=activeAssignments(id);
  if(published.length&&workshop.publishedV)loadProgress(detail,published[0]);
  else if(['progress','results'].includes(App.ui.tab.wt))App.ui.tab.wt='cfg';
 }catch(error){if(active())App.ui.f.workshopDetail={owner,id,status:'error',error:error?.message||'No se pudo cargar el taller.',notFound:Number(error?.status)===404};}
 finally{if(typeof App.refresh==='function')App.refresh()}
};

// The group endpoint enforces teacher access and membership. Retain only this
// assignment on this detail instance, discarding stale page responses.
const workshopOwner=()=>JSON.stringify([S().session?.tenantId,S().session?.userId,App.me('docente')?.id]);
const activeAssignments=id=>S().assignments.filter(a=>a.workshopId===id&&a.status==='Publicado')
 .sort((a,b)=>Number(b.sectionId===Q.sectionOfTeacher()?.id)-Number(a.sectionId===Q.sectionOfTeacher()?.id));
async function loadProgress(detail,assignment,more=false){
 if(!assignment||detail?.owner!==workshopOwner())return;
 const prev=detail.progress;
 const cursor=more?prev?.cursor:null;
 if(more&&(!cursor||prev.loading||prev.id!==assignment.id))return;
 const state=detail.progress={id:assignment.id,rows:more?prev.rows:[],cursor,loading:true};
 const valid=()=>detail===App.ui.f.workshopDetail&&detail.owner===workshopOwner()&&state===detail.progress;
 try{
  const page=await App.readTeacherResultsPage(assignment.sectionId,cursor);
  if(!valid())return;
  const source=page.assignments.find(a=>a.id===assignment.id);
  if(page.section?.id!==assignment.sectionId||source&&(source.workshopId!==detail.id||Number(source.publishedVersion)!==Number(assignment.publishedVersionNumber)))throw new Error();
  const rows=new Map(state.rows.map(r=>[r.id,r]));
  if(source)for(const student of page.students){
   const row=student.assignments?.find(a=>a.assignmentId===source.id);
   if(row)rows.set(student.id,{id:student.id,name:student.name,status:row.sessionStatus,grade:row.publishedGrade,
    evaluation:row.evaluationId,attempts:row.totalAttempts,hints:row.totalHints,total:row.totalItems,resolved:row.resolvedItems});
  }
  state.rows=[...rows.values()];state.cursor=page.page.nextCursor;
 }catch{if(valid())state.error=true}
 finally{if(valid()){state.loading=false;App.refresh()}}
}
App.act('wsProgress',el=>{
 const detail=App.ui.f.workshopDetail;
 if(!detail||detail.owner!==workshopOwner())return;
 const assignment=activeAssignments(detail.id).find(a=>a.id===(el.value||detail.progress?.id));
 if(assignment){loadProgress(detail,assignment,el.dataset.more==='1');App.refresh()}
});
function showProgress(detail,assignments,results){
 const progress=detail.progress,a=assignments.find(x=>x.id===progress?.id);
 if(!a)return UI.empty('Sin asignaciones publicadas para consultar.');
 const rows=progress.rows,section=Q.section(a.sectionId);
 const done=rows.filter(r=>r.status==='COMPLETED').length,graded=rows.filter(r=>r.grade!=null).length;
 const labels={ACTIVE:'En curso',COMPLETED:'Completada',PAUSED:'En pausa',NOT_STARTED:'Sin iniciar'};
 return `<section class="d7-progress" data-testid="ws-progress">
  <div class="row"><h2 class="grow">${results?'Resultados':'Actividad por estudiante'}</h2>
   ${assignments.length===1?`<b>${e(section?.group||a.sectionId)} · v${Number(a.publishedVersionNumber)}</b>`:
    `<label>Grupo y versión<select data-chg="wsProgress">${assignments.map(x=>`<option value="${e(x.id)}" ${a.id===x.id?'selected':''}>${e(Q.section(x.sectionId)?.group||x.sectionId)} · v${Number(x.publishedVersionNumber)}</option>`).join('')}</select></label>`}
   ${UI.btn('Actualizar','wsProgress',{kind:'sec',size:'sm',dis:progress.loading})}</div>
  ${progress.error?UI.callout('No se pudo confirmar esta página de resultados. Vuelve a intentarlo.','warn','alert'):''}
  ${progress.loading?'<p role="status">Consultando resultados…</p>':''}
  ${rows.length?`<div class="d7-kpis">
   <div>Estudiantes${progress.cursor?' visibles':''}<b>${rows.length}</b></div>
   <div>Completaron<b>${done}</b></div><div>Notas publicadas<b>${graded}</b></div></div>
   ${progress.cursor?'<p>El resumen incluye únicamente los estudiantes cargados de esta asignación.</p>':''}
   ${rows.map(r=>`<article><div class="row"><b class="grow">${e(r.name)}</b>${UI.tag(labels[r.status]||'Por confirmar',r.status==='COMPLETED'?'ok':'info')}
    ${r.evaluation?UI.btn('Revisar entrega','openStudentReview',{kind:'sec',size:'sm',data:{id:r.evaluation,assignment:a.id}}):a.sectionId===Q.sectionOfTeacher()?.id?UI.btn('Ver avance','openStudent',{kind:'sec',size:'sm',data:{id:r.id}}):''}</div>
    ${results?`<p>${r.grade==null?'Sin nota publicada':'Nota publicada · '+Number(r.grade).toFixed(2)} · ${Number(r.attempts||0)} intentos · ${Number(r.hints||0)} ayudas</p>`:
     r.total?`<small>${Number(r.resolved)} de ${Number(r.total)} preguntas resueltas</small><progress value="${Number(r.resolved)}" max="${Number(r.total)}" aria-label="Preguntas resueltas por ${e(r.name)}"></progress>`:''}</article>`).join('')}`:progress.loading||progress.error?'':'<p>Sin actividad disponible para esta asignación en la página consultada.</p>'}
  ${progress.cursor?UI.btn('Cargar más','wsProgress',{kind:'sec',data:{more:1},dis:progress.loading}):''}
 </section>`;
}
/* ---- detalle ---- */
App.reg('docente','workshop',{label:'nav.workshops',icon:'layers',smoke:['w7'],mountOnChange:true,mount(id){if(id)App.loadWorkshopDetail(id,true)},render(id){
 const detail=App.ui.f.workshopDetail;
 if(!detail||detail.owner!==workshopOwner()||detail.id!==id||detail.status==='loading')return UI.page('Cargando taller','',UI.loading('Cargando taller, asignatura, versiones y asignaciones…'));
 if(detail.status==='error')return UI.page(detail.notFound?'Taller no encontrado':'No se pudo cargar el taller',detail.error,
  UI.callout(detail.error,'err','alert')+UI.btn('Reintentar','reloadWorkshopDetail',{size:'sm',kind:'sec',data:{id}}));
 const w=Q.ws(id);if(!w)return UI.page('Taller no disponible','',UI.callout('No fue posible preparar los datos del taller. Vuelve a cargarlo.','warn','alert')+UI.btn('Reintentar','reloadWorkshopDetail',{size:'sm',kind:'sec',data:{id}}));
 const published=activeAssignments(id),initial=w.publishedV&&published.length?'progress':'cfg';
 const s=S(),tab=UI.tabOf('wt',initial),c=App.authoringConfigForDisplay(w.config||{}),versions=w.versions||[],subject=Q.subject(w.subjectId);
 const curriculum=App.workshopPresentation.publishedCurriculum(w.config);
 for(const field of ['objective','concepts','achievement'])if(!c[field])c[field]=curriculum[field];
 if(!subject)return UI.page('Contexto incompleto','',UI.callout('El servidor no devolvió la asignatura asociada al taller. Recarga el detalle.','warn','alert')+UI.btn('Reintentar','reloadWorkshopDetail',{size:'sm',kind:'sec',data:{id}}));
 const stepIdx=FLOW.indexOf(w.status);
 const flow=`<div class="stepper d7-lifecycle" role="group" tabindex="0" aria-label="Etapas del taller">${FLOW.map((x,i)=>`<span class="step ${i<stepIdx?'done':i===stepIdx?'on':''}"><i>${i<stepIdx?'✓':i+1}</i>${x}</span>`).join('')}</div>`;
 const actions={Borrador:UI.btn('Enviar a revisión','wsTo',{data:{id,to:'En revisión'}}),'En revisión':UI.btn('Publicar versión','wsTo',{kind:'ok',data:{id,to:'Publicado'}})+UI.btn('Devolver a borrador','wsTo',{kind:'sec',data:{id,to:'Borrador'}}),Publicado:UI.btn('Archivar','wsTo',{kind:'sec',data:{id,to:'Archivado'}}),Archivado:UI.btn('Restaurar como borrador','wsTo',{kind:'sec',data:{id,to:'Borrador'}})}[w.status];
 const cfg=`<div class="card"><div class="chead"><h3>Configuración pedagógica</h3><span class="sp"></span>${UI.btn('📊 Gestionar tablas y gráficos','wsGoVis',{size:'sm',kind:'sec',data:{id}})} ${UI.btn('Abrir editor completo','wsEdit',{size:'sm',kind:'sec',icon:'edit',data:{id}})}</div>${CFGROWS.map(([k,l])=>{const value=k==='compIds'?curriculum.selection.ids:c[k];return `<div class="cfgrow"><div class="k">${l}</div><div class="v ${value===''||value==null?'empty-v':''}">${e(fmt(k,value,w.config?.contextSnapshot?.curriculum&&curriculum.competencies)||'Sin definir')}</div></div>`}).join('')}
  <div class="cfgrow"><div class="k">Ejercicio ejemplo</div><div class="v">${e(c.exampleQ||'—')} <b>→ ${e(c.exampleA||'—')}</b></div></div>
  <div class="cfgrow"><div class="k">Fases</div><div class="v">${(c.phases||[]).map(p=>UI.tag(p.name,'gr')).join(' ')||'<span class="empty-v">Se generan al enviar a revisión</span>'}</div></div></div>`;
 const vis=UI.card('Apoyos visuales publicados',`<p>Abre el editor completo para configurar los apoyos de cada pregunta en un borrador.</p>${UI.btn('Editar apoyos en borrador','wsEdit',{data:{id,tab:'visuals'}})}${(c.phases||[]).map(ph=>`<h3>${e(ph.name)}</h3>${(ph.items||[]).map(it=>`<div class="card"><p>${e(it.question||it.q||it.prompt||'')}</p>${App.visualSupportForItem(ph,it)?.type==='FUNCTION_GRAPH'?UI.graph.inline(it,App.visualSupportForItem(ph,it),c.language||c.lang):App.visualSupportForItem(ph,it)?UI.questionSupport({plan:App.visualSupportForItem(ph,it),language:c.language}):it.visual?U.renderVisualSafe(it.visual):'<span class="mut">Sin visual guardado en esta pregunta.</span>'}</div>`).join('')}`).join('')}`);
 const vers=`<div class="card">${versions.length?`<div class="list">${versions.slice().reverse().map(v=>`<div class="li"><span class="avatar">v${v.v}</span><div class="grow"><div class="t">${e(v.note)} ${w.publishedV===v.v?UI.tag('Publicada','ok'):''}</div><div class="s">${U.dt(v.at)} · ${e(v.by)} · ${Number(v.sessionsCount||0)} sesiones usaron esta versión</div></div>${UI.btn('Prompt','wsPrompt',{size:'sm',kind:'sec',data:{id,v:v.v}})}${w.publishedV===v.v?UI.btn('Editar en borrador','wsEdit',{size:'sm',kind:'sec',data:{id}}):''}</div>`).join('')}</div>`:UI.empty('Aún no hay versiones. Se crean al enviar a revisión o publicar.','layers')}</div>`;
 const as=s.assignments.filter(a=>a.workshopId===id&&a.status!=='Archivado');
 const asg=`<div class="card"><div class="chead"><h3>Asignaciones a secciones</h3><span class="sp"></span>${UI.btn('Asignar a sección · solo local','wsAssign',{size:'sm',icon:'plus',data:{id}})}</div>${as.length?`<div class="list">${as.map(a=>{const sec=Q.section(a.sectionId);return `<div class="li"><div class="grow"><div class="t">${e(Q.secName(sec))}</div><div class="s">${a.type==='Formativo'?'Formativo · 0 %':'Calificable · '+a.weight+' %'} · vence ${U.d(a.due)}</div></div>${UI.tag(a.status,Q.asgStatusTag(a))}</div>`}).join('')}</div><p><a data-go="docente/weights">Ir a pesos y publicación →</a></p>`:UI.empty('Sin asignaciones')}</div>`;
 const sess=s.sessions.filter(x=>Q.asg(x.assignmentId)&&Q.asg(x.assignmentId).workshopId===id),sessionCount=Number(w.sessionCount??sess.length),completedSessionCount=Number(w.completedSessionCount??sess.filter(x=>x.status==='Completada').length);
 return UI.page(e(w.title),`${e(subject.name)} · ${UI.tag(w.status,{Publicado:'ok','En revisión':'info',Borrador:'warn',Archivado:'gr'}[w.status])} ${w.publishedV?'· v'+w.publishedV:''}`,
 `<div class="d7-workshop-detail"><div class="row" style="margin-bottom:14px">${UI.btn(App.ui.f.openingWorkshopEditor===id?'Abriendo editor…':w.publishedV?'Editar en nueva versión':'Editar todos los parámetros','wsEdit',{icon:'edit',data:{id},dis:App.ui.f.openingWorkshopEditor===id})}<span class="sp"></span><span class="mut">${sessionCount} sesiones · ${completedSessionCount} completadas</span></div>
 ${UI.tabs('wt',[...(initial==='progress'?[{k:'progress',l:'Seguimiento'},{k:'results',l:'Resultados'}]:[]),{k:'cfg',l:'Configuración'},{k:'vis',l:'📊 Tablas y Gráficos',n:(c.phases||[]).length},{k:'ver',l:'Versiones',n:w.versions.length},{k:'asg',l:'Asignaciones',n:as.length}],initial)}${tab==='progress'||tab==='results'?showProgress(detail,published,tab==='results'):tab==='cfg'?cfg:tab==='vis'?vis:tab==='ver'?vers:asg}
 <details class="d7-managed"><summary>Gestión y estado del taller</summary>${flow}
 <p>Los cambios de estado y la asignación directa desde este detalle son locales. Para publicar una nueva versión utiliza el editor.</p>${actions||''}</details></div>`,UI.btn('← Mis talleres','goWsList',{kind:'sec',size:'sm'}),{banner:false});
}});
App.act('reloadWorkshopDetail',el=>App.loadWorkshopDetail(el.dataset.id,true));
App.act('goWsList',()=>App.go('docente','workshops'));
App.act('wsGoVis',()=>{App.ui.tab.wt='vis';App.refresh()});
App.act('wsTo',el=>{const to=el.dataset.to,id=el.dataset.id;const run=()=>{if(!ws.transition(id,to))throw new Error('No se pudo cambiar el estado del taller. Revisa su estado actual e inténtalo de nuevo.');UI.toast('Estado: '+to);return true};if(to==='Archivado')UI.confirm('Al archivar, las asignaciones en secciones también se archivan. Las sesiones existentes se conservan.',run,{ok:'Archivar',danger:true});else run()});
App.act('wsPrompt',el=>{const v=Q.ws(el.dataset.id).versions.find(x=>x.v==el.dataset.v);const evP=v.evaluatorPrompt;UI.modal({title:'Especificaciones de Prompt · v'+v.v,wide:true,cancel:false,body:`<div class="split"><div><h3>1. TutorPromptVersion (TutorAgent)</h3><pre class="prompt">${e(v.prompt||'Sin especificación registrada en esta versión.')}</pre></div><div><h3>2. EvaluatorPromptVersion (EvaluatorAgent)</h3><pre class="prompt">${e(evP||'Sin especificación registrada en esta versión.')}</pre></div></div>`})});
// The local assignment form supplies a calendar day. An ISO instant keeps its offset.
function localAssignmentDeadline(value){
 return new Date(/^\d{4}-\d{2}-\d{2}$/.test(value)?value+'T23:59:59':value).getTime();
}
function defaultAssignmentDay(){
 const date=new Date();
 date.setDate(date.getDate()+14);
 return [date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');
}
App.act('wsAssign',el=>{const w=Q.ws(el.dataset.id),my=Q.mySections(App.me('docente').id).filter(x=>x.subjectId===w.subjectId&&!S().assignments.some(a=>a.workshopId===w.id&&a.sectionId===x.id&&a.status!=='Archivado'));
 if(!my.length)return UI.toast('Ya está asignado a todas tus secciones','err');
 UI.modal({title:'Asignar a sección',submit:'Asignar como borrador',body:`${UI.field('Sección',UI.sel('sec',my.map(x=>[x.id,Q.secName(x)]),my[0].id))}${UI.field('Tipo',UI.sel('type',[['Calificable','Calificable'],['Formativo','Formativo (0 %)']],'Calificable'))}${UI.field('Peso %',UI.input('weight',10,{type:'number',min:0,max:100}))}${UI.field('Fecha límite',UI.input('due',defaultAssignmentDay(),{type:'date'}))}`,
 onSubmit:d=>{ws.assign(w.id,d.sec,{type:d.type==='Formativo'?'Formativo':'Calificable',weight:d.weight,due:localAssignmentDeadline(d.due)});App.mutate(()=>App.log('Asignó taller',`${w.title} → ${Q.secName(Q.section(d.sec))}`));UI.toast('Asignado como borrador. Publícalo en Pesos y publicación.')}})});
App.openWorkshopEditor=async(id,tab='phases')=>{
 if(App.ui.f.openingWorkshopEditor)return;
 App.ui.f.openingWorkshopEditor=id;App.refresh();
 try{
  const result=await App.api.post('/api/v1/authoring/workshops/'+encodeURIComponent(id)+'/drafts',{resumeExisting:true});
  if(!result?.draftId)throw new Error('No se pudo preparar el borrador para editar.');
  App.ui.f.authoringDraftsLoaded=false;App.ui.f.workshopLibraryLoaded=false;
  App.ui.tab.crpt=tab;
  await App.openAuthoringDraft(result.draftId,{step:'proposal'});
 }catch(error){UI.toast(error.message||'No se pudo abrir el editor. Puedes volver a intentarlo.','err')}
 finally{App.ui.f.openingWorkshopEditor=null;App.refresh()}
};
App.act('wsEdit',el=>App.openWorkshopEditor(el.dataset.id,el.dataset.tab||'phases'));
})();
