/* Docente · Talleres: biblioteca, detalle (configuración, versiones, asignaciones, flujo) y helpers App.ws. */
(()=>{
const e=U.esc,S=()=>App.S(),Q=App.q;
const FLOW=['Borrador','En revisión','Publicado','Archivado'];
const CFGROWS=[['objective','Objetivo'],['compIds','Competencias'],['concepts','Conceptos'],['prereq','Requisitos previos'],['outOfScope','Fuera de alcance'],['interaction','Interacción del tutor'],['explainWhen','Cuándo explicar'],['hintsPolicy','Pistas'],['maxHints','Máx. pistas'],['visualStyle','Apoyos visuales (tablas/gráficos)'],['feedback','Retroalimentación'],['adapt','Adaptación'],['evidences','Evidencias'],['recheck','Nueva comprobación'],['achievement','Criterio de logro'],['sources','Fuentes'],['lang','Idioma']];
const fmt=(k,v)=>k==='compIds'?(v||[]).map(id=>Q.comp(id)?Q.comp(id).name:id).join(', '):k==='lang'?(v==='en'?'English':'Español'):v;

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
const libraryContextKey=()=>{const {tenantId,userId,subjectId,periodId,offeringId}=libraryContext();return App.store.scopedKey('workshop-library',{tenantId,userId,subjectId,periodId,offeringId});};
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
  ...workshops.map(w=>({...w,libraryKind:'WORKSHOP'})),
  ...drafts.map(d=>({...d,libraryKind:'DRAFT',publishedV:d.basePublishedVersion||null,statusLabel:({DRAFT:'Borrador',IN_REVIEW:'En revisión',APPROVED:'Aprobado'}[d.status]||d.status)})),
  ...deletedDrafts.map(d=>({...d,libraryKind:'DELETED',publishedV:d.basePublishedVersion||null,statusLabel:'Eliminado'}))
 ];
 const list=rows.filter(w=>!f||(f==='Eliminados'?w.libraryKind==='DELETED':(w.statusLabel||w.status)===f));
 const filters=[['','Todos los estados'],['Borrador','Borrador'],['En revisión','En revisión'],['Aprobado','Aprobado'],['Publicado','Publicado'],['Archivado','Archivado'],['Eliminados','Eliminados']];
 return UI.page('Biblioteca de talleres',`Talleres de «${e(Q.subject(sec.subjectId)?.name||sec.subjectId)}» · ${e(sec.name||sec.group||'Grupo')} · ${e(Q.period(sec.periodId)?.name||'Período académico')}. Cada sesión conserva la versión exacta del taller utilizado.`,
 `<div class="card"><div class="row" style="margin-bottom:10px"><label class="sr-only" for="f-wsf">Filtrar talleres por estado</label>${UI.sel('f',filters,f,{chg:'wsFilter',id:'f-wsf'})}<span class="sp"></span>${UI.btn('Crear taller','goCreate',{icon:'spark'})}</div>
 ${libraryError?UI.callout('No fue posible cargar la biblioteca. Puedes volver a intentarlo.','warn','alert')+UI.btn('Reintentar','reloadWorkshopLibrary',{size:'sm',kind:'sec'}):''}
 ${!library&&!libraryError?UI.callout('Cargando talleres y borradores de esta asignatura…','info','info'):''}
 ${library?`<div class="tbl"><table><thead><tr><th>Taller</th><th>Estado</th><th class="hide-sm">Versión publicada</th><th class="hide-sm">Secciones</th><th></th></tr></thead><tbody>${list.map(w=>{
  const isDraft=w.libraryKind==='DRAFT',isDeleted=w.libraryKind==='DELETED',assignmentId=isDraft?(w.sourceWorkshopId||w.id):w.id;
  const n=s.assignments.filter(a=>a.workshopId===assignmentId&&a.status!=='Archivado').length;
  const subject=Q.subject(w.subjectId),subjectName=subject?.name||w.subjectId||'Asignatura';
  const label=w.statusLabel||w.status||'Borrador',tag=label==='Publicado'?'ok':['Borrador','Eliminado'].includes(label)?'warn':['En revisión','Aprobado'].includes(label)?'info':'gr';
  const detail=isDraft?`Borrador · revisión ${Number(w.revision)||1}`:isDeleted?`Eliminado · revisión ${Number(w.revision)||1}`:`${e(subjectName)} · ${e((w.config?.objective||'').slice(0,60))}${(w.config?.objective||'').length>60?'…':''}`;
  const action=isDeleted?UI.btn('Restaurar','restoreDraft',{size:'sm',kind:'sec',data:{id:w.id,revision:w.revision,title:w.title}}):isDraft?
   UI.btn('Abrir borrador','openLibraryDraft',{size:'sm',kind:'sec',data:{id:w.id}})+UI.btn('Eliminar','deleteDraft',{size:'sm',kind:'danger',data:{id:w.id,revision:w.revision,title:w.title,previews:w.previewCount}}):
   UI.btn('Abrir','goWs',{size:'sm',data:{id:w.id}});
  return `<tr data-testid="library-row" data-kind="${w.libraryKind}" data-id="${e(w.id)}"><td><b>${e(w.title||'Taller sin título')}</b><br><small>${detail}</small></td><td>${UI.tag(label,tag)}</td><td class="hide-sm">${w.publishedV?'v'+w.publishedV:'—'}</td><td class="hide-sm">${isDraft||isDeleted?'—':n}</td><td style="text-align:right;white-space:nowrap">${action}</td></tr>`;
 }).join('')||`<tr><td colspan="5">${UI.empty(f==='Eliminados'?'No hay borradores eliminados en esta asignatura':'No hay talleres ni borradores con ese estado en esta asignatura')}</td></tr>`}</tbody></table></div>`:''}</div>`);
}});
App.act('wsFilter',el=>{App.ui.f.wsf=el.value;App.refresh()});
App.act('reloadWorkshopLibrary',()=>{App.ui.f.workshopLibrary=null;App.ui.f.workshopLibraryLoaded=false;App.ui.f.workshopLibraryError='';App.loadWorkshopsData(true)});
App.act('goWs',el=>App.go('docente','workshop',el.dataset.id));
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
 const current=App.ui.f.workshopDetail;
 if(current?.id===id&&(current.status==='loading'||current.status==='success'||(current.status==='error'&&!force)))return;
 App.ui.f.workshopDetail={id,status:'loading',error:null};
 try{
  const result=await App.api.get('/api/v1/authoring/workshops/'+encodeURIComponent(id));
  const raw=result?.workshop;if(!raw?.id)throw new Error('El servidor no devolvió el detalle del taller.');
  const workshop={id:raw.id,subjectId:raw.subjectId,title:raw.title,status:({DRAFT:'Borrador',IN_REVIEW:'En revisión',APPROVED:'Aprobado',PUBLISHED:'Publicado',ARCHIVED:'Archivado'}[raw.status]||raw.status),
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
  if(App.ui.f.workshopLibrary)App.ui.f.workshopLibrary.workshops=[...App.ui.f.workshopLibrary.workshops.filter(row=>row.id!==workshop.id),Q.ws(workshop.id)];
  App.ui.f.workshopDetail={id,status:'success',error:null};
 }catch(error){App.ui.f.workshopDetail={id,status:'error',error:error?.message||'No se pudo cargar el taller.',notFound:Number(error?.status)===404};}
 finally{if(typeof App.refresh==='function')App.refresh()}
};

/* ---- detalle ---- */
App.reg('docente','workshop',{label:'nav.workshops',icon:'layers',smoke:['w7'],mount(id){if(id)App.loadWorkshopDetail(id)},render(id){
 const detail=App.ui.f.workshopDetail;
 if(!detail||detail.id!==id||detail.status==='loading')return UI.page('Cargando taller','',UI.loading('Cargando taller, asignatura, versiones y asignaciones…'));
 if(detail.status==='error')return UI.page(detail.notFound?'Taller no encontrado':'No se pudo cargar el taller',detail.error,
  UI.callout(detail.error,'err','alert')+UI.btn('Reintentar','reloadWorkshopDetail',{size:'sm',kind:'sec',data:{id}}));
 const w=Q.ws(id);if(!w)return UI.page('Taller no disponible','',UI.callout('No fue posible preparar los datos del taller. Vuelve a cargarlo.','warn','alert')+UI.btn('Reintentar','reloadWorkshopDetail',{size:'sm',kind:'sec',data:{id}}));
 const s=S(),tab=UI.tabOf('wt','cfg'),c=w.config||{},versions=w.versions||[],subject=Q.subject(w.subjectId);
 if(!subject)return UI.page('Contexto incompleto','',UI.callout('El servidor no devolvió la asignatura asociada al taller. Recarga el detalle.','warn','alert')+UI.btn('Reintentar','reloadWorkshopDetail',{size:'sm',kind:'sec',data:{id}}));
 const stepIdx=FLOW.indexOf(w.status);
 const flow=`<div class="stepper d7-lifecycle" role="group" tabindex="0" aria-label="Etapas del taller">${FLOW.map((x,i)=>`<span class="step ${i<stepIdx?'done':i===stepIdx?'on':''}"><i>${i<stepIdx?'✓':i+1}</i>${x}</span>`).join('')}</div>`;
 const actions={Borrador:UI.btn('Enviar a revisión','wsTo',{data:{id,to:'En revisión'}}),'En revisión':UI.btn('Publicar versión','wsTo',{kind:'ok',data:{id,to:'Publicado'}})+UI.btn('Devolver a borrador','wsTo',{kind:'sec',data:{id,to:'Borrador'}}),Publicado:UI.btn('Archivar','wsTo',{kind:'sec',data:{id,to:'Archivado'}}),Archivado:UI.btn('Restaurar como borrador','wsTo',{kind:'sec',data:{id,to:'Borrador'}})}[w.status];
 const cfg=`<div class="card"><div class="chead"><h3>Configuración pedagógica</h3><span class="sp"></span>${UI.btn('📊 Gestionar tablas y gráficos','wsGoVis',{size:'sm',kind:'sec',data:{id}})} ${UI.btn('Abrir editor completo','wsEdit',{size:'sm',kind:'sec',icon:'edit',data:{id}})}</div>${CFGROWS.map(([k,l])=>{const value=k==='compIds'?App.workshopCompetencySelection(c).ids:c[k];return `<div class="cfgrow"><div class="k">${l}</div><div class="v ${value===''||value==null?'empty-v':''}">${e(fmt(k,value)||'Sin definir')}</div></div>`}).join('')}
  <div class="cfgrow"><div class="k">Ejercicio ejemplo</div><div class="v">${e(c.exampleQ||'—')} <b>→ ${e(c.exampleA||'—')}</b></div></div>
  <div class="cfgrow"><div class="k">Fases</div><div class="v">${(c.phases||[]).map(p=>UI.tag(p.name,'gr')).join(' ')||'<span class="empty-v">Se generan al enviar a revisión</span>'}</div></div></div>`;
 const vis=UI.card('Apoyos visuales publicados',`<p>Abre el editor completo para configurar los apoyos de cada pregunta en un borrador.</p>${UI.btn('Editar apoyos en borrador','wsEdit',{data:{id,tab:'visuals'}})}${(c.phases||[]).map(ph=>`<h3>${e(ph.name)}</h3>${(ph.items||[]).map(it=>`<div class="card"><p>${e(it.question||it.q||it.prompt||'')}</p>${App.visualSupportForItem(ph,it)?.type==='FUNCTION_GRAPH'?UI.graph.inline(it,App.visualSupportForItem(ph,it),c.language||c.lang):App.visualSupportForItem(ph,it)?UI.questionSupport({plan:App.visualSupportForItem(ph,it),language:c.language}):it.visual?U.renderVisualSafe(it.visual):'<span class="mut">Sin visual guardado en esta pregunta.</span>'}</div>`).join('')}`).join('')}`);
 const vers=`<div class="card">${versions.length?`<div class="list">${versions.slice().reverse().map(v=>`<div class="li"><span class="avatar">v${v.v}</span><div class="grow"><div class="t">${e(v.note)} ${w.publishedV===v.v?UI.tag('Publicada','ok'):''}</div><div class="s">${U.dt(v.at)} · ${e(v.by)} · ${Number(v.sessionsCount||0)} sesiones usaron esta versión</div></div>${UI.btn('Prompt','wsPrompt',{size:'sm',kind:'sec',data:{id,v:v.v}})}${w.publishedV===v.v?UI.btn('Editar en borrador','wsEdit',{size:'sm',kind:'sec',data:{id}}):''}</div>`).join('')}</div>`:UI.empty('Aún no hay versiones. Se crean al enviar a revisión o publicar.','layers')}</div>`;
 const as=s.assignments.filter(a=>a.workshopId===id&&a.status!=='Archivado');
 const asg=`<div class="card"><div class="chead"><h3>Asignaciones a secciones</h3><span class="sp"></span>${UI.btn('Asignar a sección','wsAssign',{size:'sm',icon:'plus',data:{id}})}</div>${as.length?`<div class="list">${as.map(a=>{const sec=Q.section(a.sectionId);return `<div class="li"><div class="grow"><div class="t">${e(Q.secName(sec))}</div><div class="s">${a.type==='Formativo'?'Formativo · 0 %':'Calificable · '+a.weight+' %'} · vence ${U.d(a.due)}</div></div>${UI.tag(a.status,Q.asgStatusTag(a))}</div>`}).join('')}</div><p><a data-go="docente/weights">Ir a pesos y publicación →</a></p>`:UI.empty('Sin asignaciones')}</div>`;
 const sess=s.sessions.filter(x=>Q.asg(x.assignmentId)&&Q.asg(x.assignmentId).workshopId===id),sessionCount=Number(w.sessionCount??sess.length),completedSessionCount=Number(w.completedSessionCount??sess.filter(x=>x.status==='Completada').length);
 return UI.page(e(w.title),`${e(subject.name)} · ${UI.tag(w.status,{Publicado:'ok','En revisión':'info',Borrador:'warn',Archivado:'gr'}[w.status])} ${w.publishedV?'· v'+w.publishedV:''}`,
 `${flow}<div class="row" style="margin-bottom:14px">${UI.btn(App.ui.f.openingWorkshopEditor===id?'Abriendo editor…':'Editar todos los parámetros','wsEdit',{icon:'edit',data:{id},dis:App.ui.f.openingWorkshopEditor===id})}${actions||''}<span class="sp"></span><span class="mut">${sessionCount} sesiones · ${completedSessionCount} completadas</span></div>
 ${UI.tabs('wt',[{k:'cfg',l:'Configuración'},{k:'vis',l:'📊 Tablas y Gráficos',n:(c.phases||[]).length},{k:'ver',l:'Versiones',n:w.versions.length},{k:'asg',l:'Asignaciones',n:as.length}],'cfg')}${tab==='cfg'?cfg:tab==='vis'?vis:tab==='ver'?vers:asg}`,UI.btn('Volver','goWsList',{kind:'sec',size:'sm'}));
}});
App.act('reloadWorkshopDetail',el=>App.loadWorkshopDetail(el.dataset.id,true));
App.act('goWsList',()=>App.go('docente','workshops'));
App.act('wsGoVis',()=>{App.ui.tab.wt='vis';App.refresh()});
App.act('wsTo',el=>{const to=el.dataset.to,id=el.dataset.id;const run=()=>{if(!ws.transition(id,to))throw new Error('No se pudo cambiar el estado del taller. Revisa su estado actual e inténtalo de nuevo.');UI.toast('Estado: '+to);return true};if(to==='Archivado')UI.confirm('Al archivar, las asignaciones en secciones también se archivan. Las sesiones existentes se conservan.',run,{ok:'Archivar',danger:true});else run()});
App.act('wsPrompt',el=>{const v=Q.ws(el.dataset.id).versions.find(x=>x.v==el.dataset.v);const evP=v.evaluatorPrompt||App.buildEvaluatorPrompt(v.config||{});UI.modal({title:'Especificaciones de Prompt · v'+v.v,wide:true,cancel:false,body:`<div class="split"><div><h3>1. TutorPromptVersion (TutorAgent)</h3><pre class="prompt">${e(v.prompt)}</pre></div><div><h3>2. EvaluatorPromptVersion (EvaluatorAgent)</h3><pre class="prompt">${e(evP)}</pre></div></div>`})});
App.act('wsAssign',el=>{const w=Q.ws(el.dataset.id),my=Q.mySections(App.me('docente').id).filter(x=>x.subjectId===w.subjectId&&!S().assignments.some(a=>a.workshopId===w.id&&a.sectionId===x.id&&a.status!=='Archivado'));
 if(!my.length)return UI.toast('Ya está asignado a todas tus secciones','err');
 UI.modal({title:'Asignar a sección',submit:'Asignar como borrador',body:`${UI.field('Sección',UI.sel('sec',my.map(x=>[x.id,Q.secName(x)]),my[0].id))}${UI.field('Tipo',UI.sel('type',[['Calificable','Calificable'],['Formativo','Formativo (0 %)']],'Calificable'))}${UI.field('Peso %',UI.input('weight',10,{type:'number',min:0,max:100}))}${UI.field('Fecha límite',UI.input('due',new Date(Date.now()+12096e5).toISOString().slice(0,10),{type:'date'}))}`,
 onSubmit:d=>{ws.assign(w.id,d.sec,{type:d.type==='Formativo'?'Formativo':'Calificable',weight:d.weight,due:new Date(d.due).getTime()});App.mutate(()=>App.log('Asignó taller',`${w.title} → ${Q.secName(Q.section(d.sec))}`));UI.toast('Asignado como borrador. Publícalo en Pesos y publicación.')}})});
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
