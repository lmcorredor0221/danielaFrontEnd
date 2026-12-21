/* Docente · Catálogo de entidades pedagógicas de primera clase (Fase 4 · §7):
   Competency, Concept, LearningObjective, AchievementCriterion, KnowledgeSource, TutorRule y PromptSpecification. */
(()=>{
const e=U.esc,S=()=>App.S(),Q=App.q;
const tutorConfigKey=id=>'subject_tutor_config_'+S().session.tenantId+'_'+App.me('docente').id+'_'+id;
const tutorSelectionKey=id=>`subjectTutorSelected:v1:${S().session.tenantId}:${App.me('docente')?.id||'docente'}:${id}`;
const localGet=key=>{try{return localStorage.getItem(key)||''}catch{return ''}};
const localSet=(key,value)=>{try{localStorage.setItem(key,value)}catch{}};
let contextLoading=null,contextLoadingKey='',curriculumAccessLoading=null,curriculumAccessKey='',curriculumAccess=null,curriculumAccessRequest=0,curriculumLoading=new Map(),tutorConfigRequest=0,tutorConfigLoadingContext='',curriculumOfferingMode='LEGACY';
let activeTutorId=null,activeTutorSubjectId=null,activeTutorConfig=null,activeTutorDraft={revision:0,baseVersionNumber:1,config:{}},activeTutorSources=[],activeTutorProfiles=[];
let tutorLibrarySubjectId=null;
let curriculumImportKey=0;
const curriculumOperationKey=(subjectId,scope)=>`curriculumImport:${S().session.tenantId}:${App.me('docente')?.id||''}:${subjectId}:${scope.offeringId||'legacy'}`;
const tutorLibraryKey=id=>`tutor_library_${S().session.tenantId}_${App.me('docente')?.id||'docente'}_${id}`;
async function loadTutorLibrary(force=false,cursor=''){
 try{await App.loadTeacherTutorContext(false)}catch(err){return}
 const subjectId=curSubId();if(!subjectId)return;
 const key=tutorLibraryKey(subjectId),cache=App.store.server.get(key);
 if(!force&&tutorLibrarySubjectId===subjectId&&['loading','success','error'].includes(cache.status))return;
 const query={subjectId,limit:'50'},type=App.ui.f.tutorLibraryType||'ALL',status=App.ui.f.tutorLibraryStatus||'ALL',q=String(App.ui.f.tutorLibraryQuery||'').trim();if(type!=='ALL')query.type=type;if(status!=='ALL')query.status=status;if(q)query.q=q;if(cursor)query.cursor=cursor;
 tutorLibrarySubjectId=subjectId;App.store.server.loading(key);App.refresh();
 try{const data=await App.api.get('/api/v1/tutor/library?'+new URLSearchParams(query)),previous=cache.data||{},incoming=data.tutors||[];App.store.server.set(key,{subjectId,tutors:cursor?[...(previous.tutors||[]),...incoming]:incoming,unmanagedReinforcementPlans:data.unmanagedReinforcementPlans||[],nextCursor:data.nextCursor||null,total:data.total??null});App.refresh()}
 catch(err){App.store.server.error(key,err);App.refresh()}
}
App.loadTeacherTutorContext=async function(force=false){
 const me=App.me('docente'),key='teacher_tutor_context_'+S().session.tenantId+'_'+me.id;
 const prior=App.store.server.get(key);
 if(!force&&prior.status==='success'&&Date.now()-(prior.data?.loadedAt||0)<60000)return;
 if(!force&&prior.status==='error')throw prior.error;
 if(contextLoading&&contextLoadingKey===key)return contextLoading;
 App.store.server.loading(key);
 const request=(async()=>{
  try{
   const [subjectData,sectionData]=await Promise.all([
    App.api.getResource('/api/v1/academic/subjects',{ttlMs:60000,force}),
    App.api.getResource('/api/v1/academic/sections',{ttlMs:60000,force})
   ]);
   const sections=(sectionData.sections||[]).filter(x=>(x.teacherId||x.teacher_id)===me.id).map(x=>{
    const schedule=typeof x.schedule==='string'?JSON.parse(x.schedule):x.schedule||{};
    return {...x,subjectId:x.subjectId||x.subject_id,offeringId:x.offeringId||x.offering_id||null,teacherId:x.teacherId||x.teacher_id,group:x.group||x.groupName||x.group_name,periodId:x.periodId||x.period_id,days:schedule.days||'',start:schedule.start||'',end:schedule.end||'',room:schedule.room||''};
   });
   const ids=new Set(sections.map(x=>x.subjectId)),subjects=(subjectData.subjects||[]).filter(x=>ids.has(x.id));
   App.mutate(s=>{
    s.sections=s.sections.filter(x=>x.teacherId!==me.id&&!sections.some(real=>real.id===x.id)).concat(sections);
    s.subjects=s.subjects.filter(x=>!ids.has(x.id)).concat(subjects);
    if(!sections.some(x=>x.id===s.ctx.sectionId))s.ctx.sectionId=sections[0]?.id||null;
   },true);
   App.store.server.set(key,{sections,subjects,curriculumErrors:[],loadedAt:Date.now()});App.refresh();
  }catch(err){App.store.server.error(key,err);App.refresh();throw err}
  finally{if(contextLoadingKey===key){contextLoading=null;contextLoadingKey=''}}
 })();
 contextLoading=request;contextLoadingKey=key;
 return request;
};
// Share the live, authorized snapshot with the editor. No requests during projection.
App.authoringCurriculumCatalog=()=>{
 const section=Q.sectionOfTeacher(),teacher=App.me('docente'),tenantId=S().session.tenantId;
 if(!teacher||!section||section.id!==S().creator?.sectionId||curriculumAccessKey!==tenantId+':'+teacher.id||!curriculumAccess)return null;
 const subjectId=section.subjectId||section.subject_id,mode=curriculumAccess.mode;
 const offeringId=mode==='LEGACY'?null:section.offeringId||section.offering_id||null;
 if(mode!=='LEGACY'&&!curriculumAccess.offerings.has(offeringId))return null;
 const cacheKey=`teacher_curriculum_${tenantId}_${teacher.id}_${subjectId}:${offeringId||'legacy'}:${mode}`;
 if(App.store.server.get(cacheKey).status!=='success')return null;
 return curriculumSnapshot(subjectId,{offeringMode:mode,offeringId},cacheKey);
};
function curriculumSnapshot(subjectId,scope,cacheKey){
 const mode=scope.offeringMode;
  return ({subjectId,offeringId:scope.offeringId||null,offeringMode:mode,
  competencies:(S().competencies||[]).filter(row=>row.subjectId===subjectId&&(row.offeringId||null)===(scope.offeringId||null)&&(row.offeringMode||mode)===mode),
  concepts:(S().concepts||[]).filter(row=>row.subjectId===subjectId&&(row.offeringId||null)===(scope.offeringId||null)&&(row.offeringMode||mode)===mode),
  objectives:(S().learningObjectives||[]).filter(row=>row.subjectId===subjectId&&(row.offeringId||null)===(scope.offeringId||null)&&(row.offeringMode||mode)===mode),
  criteria:(S().curriculumCriteria||[]).filter(row=>row.subjectId===subjectId&&(row.offeringId||null)===(scope.offeringId||null)&&(row.offeringMode||mode)===mode),
  sources:App.store.server.get(cacheKey).data?.sources||[],revision:App.store.server.get(cacheKey).data?.revision||0});
}
App.loadTeacherCurriculumContext=async function(force=false,sectionId=null){
 await App.loadTeacherTutorContext(false);
 const me=App.me('docente'),tenantId=S().session.tenantId,section=(sectionId&&Q.section(sectionId))||Q.sectionOfTeacher();
 if(!section)return false;
 const subjectId=section.subjectId||section.subject_id,offeringId=section.offeringId||section.offering_id||null;
 const accessKey=`${tenantId}:${me.id}`;
 if(force){curriculumAccessRequest++;curriculumAccessLoading=null;curriculumAccess=null;curriculumAccessKey=''}
 if(!curriculumAccess||curriculumAccessKey!==accessKey||Date.now()-(curriculumAccess.loadedAt||0)>=60000){
  if(curriculumAccessLoading&&curriculumAccessKey===accessKey)await curriculumAccessLoading;
  else{
   curriculumAccessKey=accessKey;
   const requestId=++curriculumAccessRequest;
   const accessRequest=(async()=>{
    const [capabilities,offerings]=await Promise.all([
     App.api.getResource('/api/v1/academic/offering-capabilities',{ttlMs:60000,force}),
     App.api.getResource('/api/v1/academic/subject-offerings',{ttlMs:60000,force})
    ]);
    const loaded={mode:capabilities.offeringMode||'LEGACY',offerings:new Map((offerings.offerings||[]).map(item=>[item.id,item])),loadedAt:Date.now()};
    if(requestId===curriculumAccessRequest&&curriculumAccessKey===accessKey){curriculumAccess=loaded;curriculumOfferingMode=loaded.mode}
   })();
   curriculumAccessLoading=accessRequest;
   try{await accessRequest}catch(error){if(requestId===curriculumAccessRequest)curriculumAccessLoading=null;throw error}
   if(requestId===curriculumAccessRequest)curriculumAccessLoading=null;
  }
 }
 if(curriculumAccessKey!==accessKey||!curriculumAccess)return false;
 const mode=curriculumAccess.mode;
 if(mode!=='LEGACY'&&!offeringId)throw new Error('La sección no tiene una edición académica asociada. Selecciona una sección vigente o solicita su configuración.');
 if(mode!=='LEGACY'){
  const offering=curriculumAccess.offerings.get(offeringId),expectedStatus=mode==='PREPARING'?'PREPARING':'ACTIVE';
  if(!offering||offering.status!==expectedStatus)return false;
 }
 const scope={offeringMode:mode,...(mode==='LEGACY'?{}:{offeringId})};
 const scopeKey=`${subjectId}:${scope.offeringId||'legacy'}:${mode}`,cacheKey=`teacher_curriculum_${tenantId}_${me.id}_${scopeKey}`;
 const prior=App.store.server.get(cacheKey);
 const snapshot=()=>curriculumSnapshot(subjectId,scope,cacheKey);
 if(!force&&prior.status==='success'&&Date.now()-(prior.data?.loadedAt||0)<60000)return snapshot();
 // A failed refresh must not restore the last permitted snapshot from the HTTP cache.
 // The authoring view can remount at each refresh. Only the explicit retry may
 // query a denied scope again during the cache window.
 if(!force&&prior.status==='error'&&Date.now()-prior.updatedAt<60000)throw prior.error;
 const refreshCatalog=force||prior.status==='error';
 const loadingKey=`${tenantId}:${me.id}:${scopeKey}`;
 if(curriculumLoading.has(loadingKey))return curriculumLoading.get(loadingKey);
 const contextKey='teacher_tutor_context_'+tenantId+'_'+me.id;
 const request=(async()=>{
  App.store.server.loading(cacheKey);
  try{
   const query=new URLSearchParams({offeringMode:mode,...(scope.offeringId?{offeringId:scope.offeringId}:{})});
   const [curriculum,competencies]=await Promise.all([
    App.api.getResource('/api/v1/academic/subjects/'+encodeURIComponent(subjectId)+'/curriculum?'+query,{ttlMs:60000,force:refreshCatalog}),
    App.api.getResource('/api/v1/academic/competencies?'+new URLSearchParams({subjectId,...(scope.offeringId?{offeringId:scope.offeringId}:{}),offeringMode:mode}),{ttlMs:60000,force:refreshCatalog})
   ]);
   const current=Q.sectionOfTeacher(),currentScope={subjectId:current?.subjectId||current?.subject_id,offeringId:current?.offeringId||current?.offering_id||null};
   if(current?.id!==section.id||currentScope.subjectId!==subjectId||currentScope.offeringId!==offeringId){App.store.server.set(cacheKey,null,'idle');return null}
   const tag={subjectId,offeringId:scope.offeringId||null,offeringMode:mode};
   const comps=(competencies.competencies||[]).map(x=>({...x,...tag,subjectId:x.subjectId||x.subject_id||subjectId}));
   const concepts=(curriculum.concepts||[]).map(x=>({...x,...tag,competencyIds:x.competencyIds||[],name:x.text||x.name,desc:x.description||''}));
   const objectives=(curriculum.objectives||[]).map(x=>({...x,...tag,competencyIds:x.competencyIds||[],conceptIds:x.conceptIds||[]}));
    const criteria=(curriculum.curriculumCriteria||[]).map(x=>({...x,...tag,competencyIds:x.competencyIds||[],objectiveIds:x.objectiveIds||[],conceptIds:x.conceptIds||[],contextConceptIds:x.contextConceptIds||[]}));
   const belongs=row=>row.subjectId===subjectId&&(row.offeringId||null)===(tag.offeringId||null)&&(row.offeringMode||mode)===mode;
   App.mutate(s=>{
    s.competencies=(s.competencies||[]).filter(x=>!belongs(x)).concat(comps);
    s.concepts=(s.concepts||[]).filter(x=>!belongs(x)).concat(concepts);
    s.learningObjectives=(s.learningObjectives||[]).filter(x=>!belongs(x)).concat(objectives);
    s.curriculumCriteria=(s.curriculumCriteria||[]).filter(x=>!belongs(x)).concat(criteria);
   },true);
   const context=App.store.server.get(contextKey).data||{};
   const errors=(context.curriculumErrors||[]).filter(x=>x.subjectId!==subjectId||(x.offeringId||null)!==(tag.offeringId||null));
   App.store.server.set(contextKey,{...context,curriculumErrors:errors});
   App.store.server.set(cacheKey,{subjectId,...scope,sources:curriculum.sources||[],revision:Number(curriculum.revision||0),loadedAt:Date.now()});
   App.refresh();return snapshot();
  }catch(error){
   const context=App.store.server.get(contextKey).data||{};
   const message='No fue posible cargar el currículo y las competencias de esta edición.';
   const errors=(context.curriculumErrors||[]).filter(x=>x.subjectId!==subjectId||(x.offeringId||null)!==(scope.offeringId||null));
   errors.push({subjectId,offeringId:scope.offeringId||null,message});
   App.store.server.set(contextKey,{...context,curriculumErrors:errors});
   App.store.server.error(cacheKey,error);App.refresh();throw error;
  }finally{curriculumLoading.delete(loadingKey)}
 })();
 curriculumLoading.set(loadingKey,request);
 App.refresh();
 return request;
};
async function loadTutorConfig(force,tutorId){
 try{await App.loadTeacherTutorContext(false)}catch(err){UI.toast(err.message||'No fue posible cargar las asignaturas docentes.','err');return}
 const id=curSubId(),key=tutorConfigKey(id),cache=App.store.server.get(key);
 if(!id)return;
 if(!force&&cache.status==='success'&&(!tutorId||activeTutorId===tutorId))return;
 const loadingContext=`${id}:${tutorId||activeTutorId||'auto'}`;
 if(!force&&cache.status==='loading'&&tutorConfigLoadingContext===loadingContext)return;
 const request=++tutorConfigRequest,requestedSubject=id;
 tutorConfigLoadingContext=loadingContext;
 App.store.server.loading(key);
 try{
  if(activeTutorSubjectId!==id){activeTutorSubjectId=id;activeTutorId=null;activeTutorConfig=null;activeTutorDraft={revision:0,baseVersionNumber:1,config:{}};activeTutorSources=[]}
  const profileData=await App.api.get('/api/v1/tutor/subjects/'+encodeURIComponent(id)+'/tutors');
  if(request!==tutorConfigRequest||curSubId()!==requestedSubject)return;
  activeTutorProfiles=profileData.tutors||[];
  const storedTutorId=localGet(tutorSelectionKey(id));
  activeTutorId=tutorId||activeTutorId||(activeTutorProfiles.some(x=>x.id===storedTutorId)?storedTutorId:'')||activeTutorProfiles.find(x=>x.isDefault)?.id||activeTutorProfiles[0]?.id;
  localSet(tutorSelectionKey(id),activeTutorId);
  if(!activeTutorId)throw new Error('No hay un perfil de tutor disponible para esta asignatura.');
  const [d,draft]=await Promise.all([
   App.api.get('/api/v1/tutor/subjects/'+encodeURIComponent(id)+'/tutors/'+encodeURIComponent(activeTutorId)+'/config'),
   App.api.get('/api/v1/tutor/subjects/'+encodeURIComponent(id)+'/tutors/'+encodeURIComponent(activeTutorId)+'/draft')
  ]);
  if(request!==tutorConfigRequest||curSubId()!==requestedSubject||App.parse().param&&App.parse().param!==activeTutorId)return;
  activeTutorDraft=draft.draft||{revision:0,baseVersionNumber:d.profile?.currentVersionNumber||1,config:d.config||{}};
  activeTutorConfig=activeTutorDraft.config||d.config||{};
  activeTutorSources=(d.sources||[]).map(x=>({...x,subjectId:id,ref:x.reference,chunkCount:x.chunk_count}));
  App.mutate(s=>{
   if(d.profile?.isDefault){const sub=s.subjects.find(x=>x.id===id);if(sub){sub.tutorConfig=d.config||{};sub.knowledgeMode=d.config.knowledgeMode||'HYBRID'}
    s.knowledgeSources=(s.knowledgeSources||[]).filter(x=>x.subjectId!==id).concat(activeTutorSources);
    s.tutorRules=(s.tutorRules||[]).filter(x=>x.subjectId!==id).concat((d.config.tutorRules||[]).map((x,i)=>({...x,id:'server_rule_'+i,subjectId:id})));}
  },true);
  App.store.server.set(key,{...d,draft:activeTutorDraft,tutors:activeTutorProfiles});App.refresh();
 }catch(err){if(request===tutorConfigRequest){App.store.server.error(key,err);UI.toast(err.message||'No se pudo cargar la configuración del tutor','err')}}
 finally{if(request===tutorConfigRequest)tutorConfigLoadingContext=''}
}
App.loadSubjectTutorConfig=loadTutorConfig;
let semanticPoll;
async function loadCourseSources(force=false){
 clearTimeout(semanticPoll);
 try{await App.loadTeacherTutorContext(false)}catch(err){UI.toast(err.message||'No fue posible cargar las materias docentes.','err');return}
 const subjectId=curSubId();if(!subjectId)return;
 const key=`course_knowledge_${S().session.tenantId}_${subjectId}`,cache=App.store.server.get(key);
 if(!force&&['loading','success','error'].includes(cache.status))return;
 App.store.server.loading(key);
 try{
  const data=await App.api.get('/api/v1/knowledge/subjects/'+encodeURIComponent(subjectId)+'/sources');
  const sources=(data.sources||[]).map(x=>({...x,subjectId:x.subjectId||subjectId,ref:x.reference,chunkCount:x.chunkCount??x.chunk_count??0,sourceStatus:x.sourceStatus||x.source_status||'ACTIVE'}));
  App.mutate(s=>{s.knowledgeSources=(s.knowledgeSources||[]).filter(x=>x.subjectId!==subjectId).concat(sources)},true);
  const retrievalSettings=await App.api.get('/api/v1/knowledge/subjects/'+encodeURIComponent(subjectId)+'/retrieval-policy');
  App.store.server.set(key,{subjectId,sources,retrievalSettings});App.refresh();
  if(sources.some(s=>['QUEUED','RUNNING'].includes(s.semanticIndex?.status)))semanticPoll=setTimeout(()=>{
   if(App.parse().key==='knowledge'&&curSubId()===subjectId&&!document.querySelector('[role="dialog"]'))loadCourseSources(true);
  },5000);
 }catch(err){App.store.server.error(key,err);App.refresh();UI.toast(err.message||'No se pudo cargar el repositorio del curso.','err')}
}
function currentTutorConfig(){
 const sub=Q.subject(curSubId())||{};
 return Object.assign({knowledgeMode:'HYBRID',knowledgeSourceIds:[],tutorRules:[],hintGenerationMode:'HYBRID',language:'es',objective:'',interactionPolicy:'Una pregunta orientadora por turno.',outOfScope:'',hintsPolicy:'Pistas graduales sin resolver la actividad.'},activeTutorConfig||sub.tutorConfig||{});
}
async function saveTutorConfig(patch){
 const id=curSubId(),key=tutorConfigKey(id);
 if(!id)throw new Error('Selecciona una sección docente válida antes de configurar el tutor.');
 if(App.store.server.get(key).status!=='success')throw new Error('Espera a que termine de cargar la configuración antes de editarla.');
 const profileId=activeTutorId,previous=App.store.server.get(key),config=Object.assign(currentTutorConfig(),patch);App.ui.f.tutorSavePending=true;App.refresh();
 try{
  const endpoint='/api/v1/tutor/subjects/'+encodeURIComponent(id)+'/tutors/'+encodeURIComponent(profileId)+'/draft';
  const result=await App.api.put(endpoint,{config,expectedRevision:Number(activeTutorDraft.revision||0),expectedBaseVersionNumber:Number(activeTutorDraft.baseVersionNumber||1)});
  if(curSubId()!==id||activeTutorId!==profileId)return result;
  activeTutorDraft=result.draft||activeTutorDraft;activeTutorConfig=activeTutorDraft.config||config;
  App.ui.f.tutorConfigDirty=false;App.ui.f.tutorSaveError='';App.store.server.set(key,{...(previous.data||{}),config:activeTutorConfig,profile:activeTutorProfiles.find(x=>x.id===profileId)||previous.data?.profile,draft:activeTutorDraft,tutors:activeTutorProfiles,profileId});App.refresh();
  UI.toast('Borrador del tutor guardado. Sigue sin estar activo para estudiantes.');
 }catch(err){App.ui.f.tutorSaveError=err.message||'No se pudo guardar el borrador.';App.refresh();throw err}
 finally{App.ui.f.tutorSavePending=false;if(App.parse().param===profileId)App.refresh()}
}

App.reg('docente','pedagogy',{label:'nav.pedagogy',icon:'book',nav:1,order:5,mountOnChange:true,mountContextKey:()=>Q.sectionOfTeacher()?.id||'sin-seccion',mount(){
 Promise.resolve(App.loadTeacherTutorContext()).then(()=>Promise.all([App.loadTeacherCurriculumContext(),App.loadWorkshopsData()])).catch(()=>{});
},render(){
 const s=S(),sec=Q.sectionOfTeacher(),subId=sec?.subjectId,sub=Q.subject(subId);
 if(!sec||!sub)return UI.page('Catálogo pedagógico','',UI.empty('No hay una sección docente cargada. Vuelve a Mis secciones para seleccionar una asignatura.'));
 const tab=UI.tabOf('ped','comp');
 const scope=currentCurriculumScope(),comps=s.competencies.filter(c=>c.subjectId===sub.id&&curriculumScopeMatches(c,scope));
 const library=App.ui.f.workshopLibrary,teacherId=App.me('docente')?.id||'',tenantId=s.session.tenantId;
 const contextCache=App.store.server.get('teacher_tutor_context_'+tenantId+'_'+teacherId);
 const curriculumCache=App.store.server.get(`teacher_curriculum_${tenantId}_${teacherId}_${sub.id}:${scope.offeringId||'legacy'}:${scope.offeringMode}`);
 const contextError=(contextCache.data?.curriculumErrors||[]).find(error=>error.subjectId===scope.subjectId&&(error.offeringId||null)===(scope.offeringId||null));
 const curriculumNotice=contextError?`${UI.callout(e(contextError.message),'warn','alert')}${UI.btn('Reintentar currículo','teacherCurriculumRetry',{kind:'sec',size:'sm'})}`:curriculumCache.status==='loading'?UI.loading('Cargando el currículo de esta edición…'):'';
 const concepts=(s.concepts||[]).filter(c=>c.subjectId===sub.id&&curriculumScopeMatches(c,scope));
 const objs=(s.learningObjectives||[]).filter(o=>o.subjectId===sub.id&&curriculumScopeMatches(o,scope));
 const crits=(s.curriculumCriteria||[]).filter(a=>a.subjectId===sub.id&&curriculumScopeMatches(a,scope));
 const currentLibrary=App.ui.f.workshopLibraryOwner===App.workshopLibraryContextKey();
 const libraryReady=!!(currentLibrary&&App.ui.f.workshopLibraryLoaded&&library&&library.tenantId===tenantId&&library.teacherId===teacherId&&library.subjectId===sub.id);
 const libraryError=currentLibrary?App.ui.f.workshopLibraryError:'';
 const wss=libraryReady?(library.workshops||[]).filter(w=>w.subjectId===sub.id&&(w.status==='PUBLISHED'||w.status==='Publicado')):[];
 const competencyDiagnostics=wss.map(w=>({workshop:w,selection:App.workshopPresentation.publishedCurriculum(w.config).selection}));
 const hasCompetencyConflict=competencyDiagnostics.some(({selection})=>selection.conflict||selection.invalidCanonical||selection.invalidLegacy);
 const unresolvedCompetencies=competencyDiagnostics.flatMap(({workshop,selection})=>selection.ids.filter(id=>!comps.some(comp=>comp.id===id)).map(id=>({title:workshop.title,id})));
 const libraryStatus=!libraryReady?(libraryError?UI.callout(`No fue posible verificar las asociaciones de talleres: ${e(libraryError)}. La tabla no interpreta este error como ausencia de vínculos.`,'warn','alert')+UI.btn('Reintentar carga de talleres','reloadWorkshopLibrary',{size:'sm',kind:'sec'}):UI.callout('Cargando las versiones publicadas de la asignatura para verificar sus asociaciones…','info','info')):'';
 const associationDiagnostics=(hasCompetencyConflict||unresolvedCompetencies.length)?UI.callout([
  hasCompetencyConflict?'Hay configuraciones de taller con campos curriculares incompatibles o inválidos. La vista respeta competencyIds cuando está presente y no modifica el contenido guardado.':'',
  unresolvedCompetencies.length?`${unresolvedCompetencies.length} asociación(es) usan identificadores que no aparecen en el catálogo de esta asignatura; no se asignaron a otra competencia.`:''
 ].filter(Boolean).join(' '),'warn','alert'):'';

 const compTab=`${libraryStatus}${associationDiagnostics}<div class="card"><div class="chead"><h3>Competencias (<code>Competency</code>)</h3><span class="sub">Habilidades observables evaluadas en niveles 0–3</span><span class="sp"></span>${UI.btn('Nueva competencia','pedAddComp',{size:'sm',icon:'plus'})}</div>
  <div class="tbl"><table><thead><tr><th>ID</th><th>Competencia</th><th>Conceptos asociados</th><th>Talleres que la trabajan</th><th></th></tr></thead><tbody>
  ${comps.map(c=>{const linked=competencyDiagnostics.filter(row=>row.selection.ids.includes(c.id)).map(row=>row.workshop);const associationLabel=libraryReady?(linked.map(w=>UI.tag(e(w.title),'gr')).join(' ')||'—'):libraryError?'No se pudo verificar':'Cargando…';return `<tr><td><code>${e(c.id)}</code></td><td><b>${e(c.name)}</b>${c.description?`<br><small>${e(c.description)}</small>`:''}</td><td>${concepts.filter(x=>(x.competencyIds||[]).includes(c.id)).length}</td><td>${associationLabel}</td><td>${editCurriculumButton('competencies',c.id)}${UI.btn('','pedDelComp',{size:'sm',kind:'ghost',icon:'trash',title:'Retirar competencia',data:{id:c.id}})}</td></tr>`}).join('')}
  </tbody></table></div></div>`;

 const conceptTab=`<div class="card"><div class="chead"><h3>Conceptos (<code>Concept</code>)</h3><span class="sub">Nociones teóricas vinculadas a cada competencia</span><span class="sp"></span>${UI.btn('Nuevo concepto','pedAddConcept',{size:'sm',icon:'plus'})}</div>
  <div class="tbl"><table><thead><tr><th>Concepto</th><th>Competencia</th><th>Definición pedagógica</th><th></th></tr></thead><tbody>
  ${concepts.map(c=>`<tr><td><b>${e(c.name)}</b></td><td>${curriculumRelationLabel(c.competencyIds,'competencies')}</td><td>${e(c.desc)}</td><td>${editCurriculumButton('concepts',c.id)}${UI.btn('','pedDelItem',{size:'sm',kind:'ghost',icon:'trash',title:'Retirar concepto',data:{col:'concepts',id:c.id}})}</td></tr>`).join('')}
  </tbody></table></div></div>`;

 const objTab=`<div class="split">
  <div class="card"><div class="chead"><h3>Objetivos de aprendizaje (<code>LearningObjective</code>)</h3><span class="sp"></span>${UI.btn('Añadir objetivo','pedAddObj',{size:'sm',icon:'plus'})}</div>
   <div class="list">${objs.map(o=>`<div class="li"><div class="grow"><div class="t">${e(o.text)}</div><div class="s">Competencias: ${curriculumRelationLabel(o.competencyIds,'competencies')} · Conceptos: ${curriculumRelationLabel(o.conceptIds,'concepts')}</div></div>${editCurriculumButton('learningObjectives',o.id)}${UI.btn('','pedDelItem',{size:'sm',kind:'ghost',icon:'trash',title:'Retirar objetivo',data:{col:'learningObjectives',id:o.id}})}</div>`).join('')||UI.empty('Sin objetivos')}</div></div>
  <div class="card"><div class="chead"><h3>Criterios curriculares (<code>CurriculumCriterion</code>)</h3><span class="sp"></span>${UI.btn('Añadir criterio','pedAddCrit',{size:'sm',icon:'plus'})}</div>
   <div class="list">${crits.map(a=>`<div class="li"><div class="grow"><div class="t">${e(a.text)}</div><div class="s">Competencias: ${curriculumRelationLabel(a.competencyIds,'competencies')} · Objetivos: ${curriculumRelationLabel(a.objectiveIds,'learningObjectives')} · Conceptos: ${curriculumRelationLabel([...(a.conceptIds||[]),...(a.contextConceptIds||[])],'concepts')}</div></div>${editCurriculumButton('curriculumCriteria',a.id)}${UI.btn('','pedDelItem',{size:'sm',kind:'ghost',icon:'trash',title:'Retirar criterio',data:{col:'curriculumCriteria',id:a.id}})}</div>`).join('')||UI.empty('Sin criterios')}</div></div>
 </div>`;

 const catalogSources=curriculumCache.data?.sources||[];
 const srcTab=`<div class="split">
  <div class="card"><div class="chead"><h3>Fuentes citadas en el programa</h3><span class="sp"></span>${catalogSources.length}</div>${UI.callout('Estas referencias se extrajeron del programa y fueron aprobadas por el docente. Son citas bibliográficas; Daniela no las trata como libros leídos ni como material indexado.','info','book')}<div class="list">${catalogSources.map(source=>`<div class="li"><div class="grow"><b>${e(source.kind==='COURSE_DOCUMENT'?'Documento del curso':'Bibliografía')}</b><div>${e(source.citation)}</div><small class="mut">${e(source.evidence)} · confianza orientativa ${Math.round(Number(source.confidence||0)*100)}%</small></div></div>`).join('')||UI.empty('El programa todavía no tiene fuentes aprobadas.')}</div><div style="margin-top:12px">${UI.btn('Abrir repositorio de fuentes','goCourseKnowledge',{kind:'pri',icon:'book'})}</div></div>
  <div class="card"><div class="chead"><h3>Reglas propias de cada tutor</h3></div>${UI.callout('Las reglas pedagógicas no se comparten entre todos los tutores ni se cuentan como fuentes del curso. Para consultarlas o editarlas, abre un tutor y entra a Configuración → Reglas específicas.','info','spark')}${UI.btn('Administrar tutores','goTutorLibrary',{kind:'sec',icon:'spark'})}</div>
 </div>`;

 const promptTab=`<div class="card"><div class="chead"><h3>Especificaciones de prompt generadas (<code>PromptSpecification</code>)</h3><span class="sub">Artefactos auditables derivados de la configuración pedagógica (nunca editados como texto libre sin control)</span></div>
  <div class="list">${wss.map(w=>`<div class="li"><div class="grow"><div class="t">${e(w.title)} ${UI.tag(w.status,w.status==='Publicado'?'ok':'warn')} ${w.publishedV?UI.tag('v'+w.publishedV,'info'):''}</div><div class="s">${e(w.config.objective)} · ${(w.versions||[]).length} versión(es) congelada(s)</div></div>${UI.btn('Ver PromptSpecification','pedViewPrompt',{size:'sm',kind:'sec',icon:'eye',data:{id:w.id}})}</div>`).join('')}</div></div>`;

 const pendingImportId=localGet(curriculumOperationKey(sub.id,scope));
 return UI.page('Catálogo pedagógico estructurado',`Competencias, conceptos, objetivos y criterios de logro de «${e(sub.name)}».`,
  `<div class="row" style="margin-bottom:14px;gap:10px;flex-wrap:wrap"><div class="grow">${App.secSelector()}</div>${pendingImportId?UI.btn('Reanudar importación','pedResumeCurriculumImport',{kind:'sec',icon:'clock',data:{id:pendingImportId}}):''}${UI.btn('Importar programa con IA','pedImportCurriculum',{kind:'pri',icon:'upload'})}</div>
   ${curriculumNotice}${UI.callout('El docente trabaja sobre <b>entidades pedagógicas estructuradas</b> (competencias, conceptos, objetivos y criterios). Las fuentes se comparten en el repositorio del curso; las reglas se configuran por tutor. El sistema compila automáticamente la <code>PromptSpecification</code> auditable.')}
   ${UI.tabs('ped',[
    {k:'comp',l:'Competencias',n:comps.length},
    {k:'con',l:'Conceptos',n:concepts.length},
    {k:'obj',l:'Objetivos y Criterios',n:objs.length+crits.length},
    {k:'src',l:'Fuentes del curso'},
    {k:'prm',l:'PromptSpecification',n:wss.length}],'comp')}
   ${tab==='comp'?compTab:tab==='con'?conceptTab:tab==='obj'?objTab:tab==='src'?srcTab:promptTab}`);
}});
App.act('teacherCurriculumRetry',()=>App.loadTeacherCurriculumContext(true).catch(()=>{}));

const TUTOR_TABS=[['configuracion','Configuración'],['fuentes','Fuentes'],['estudiantes','Estudiantes'],['seguimiento','Seguimiento'],['prueba','Prueba y activación']];
function tutorTabMarkup(profileId,current){return `<div class="tutor-tabs" role="tablist" aria-label="Secciones del tutor" id="tutor-tabs">${TUTOR_TABS.map(([key,label])=>`<button type="button" role="tab" id="tutor-tab-${key}" aria-controls="tutor-panel-${key}" aria-selected="${current===key}" tabindex="${current===key?'0':'-1'}" class="tab ${current===key?'on':''}" data-act="pedTutorTab" data-id="${e(profileId)}" data-tab="${key}">${label}</button>`).join('')}</div><label class="tutor-mobile-nav"><span>Sección del tutor</span><select data-chg="pedTutorTabSelect" data-profile-id="${e(profileId)}">${TUTOR_TABS.map(([key,label])=>`<option value="${key}" ${current===key?'selected':''}>${label}</option>`).join('')}</select></label>`}
function tutorTabPanel(key,content){const label=TUTOR_TABS.find(x=>x[0]===key)?.[1]||'Sección del tutor';return `<section role="tabpanel" tabindex="0" id="tutor-panel-${key}" aria-labelledby="tutor-tab-${key}" aria-label="${e(label)}" class="tutor-tab-panel">${content}</section>`}
function tutorStatus(status){return ({ACTIVE:['Activo','ok'],DRAFT:['Borrador','warn'],PAUSED:['Pausado','warn'],ARCHIVED:['Archivado','mut']})[status]||['Estado sin confirmar','mut']}
function tutorDetailKey(kind,subjectId,profileId){return `tutor_detail_${kind}_${subjectId}_${profileId}`}
async function loadTutorDetail(kind,subjectId,profileId,force=false){
 const key=tutorDetailKey(kind,subjectId,profileId),cache=App.store.server.get(key);if(!force&&['loading','success','error'].includes(cache.status))return;
 App.store.server.loading(key);App.refresh();
 try{const path=`/api/v1/tutor/subjects/${encodeURIComponent(subjectId)}/tutors/${encodeURIComponent(profileId)}/${kind==='students'?'assignments':'progress'}`,data=await App.api.get(path);App.store.server.set(key,{...data,subjectId,profileId});if(App.parse().param===profileId&&App.parse().subparam===(kind==='students'?'estudiantes':'seguimiento'))App.refresh()}
 catch(err){App.store.server.error(key,err);if(App.parse().param===profileId)App.refresh()}
}
function renderTutorWorkspace(){
 const sec=Q.sectionOfTeacher(),sub=Q.subject(sec?.subjectId);if(!sec||!sub)return UI.page('Tutores de asignatura','',UI.empty('Selecciona primero una sección docente.'));
 const route=App.parse(),profileId=route.param,libraryCache=App.store.server.get(tutorLibraryKey(sub.id));
 if(!profileId){if(App.ui.f.restoreTutorLibraryScroll){App.ui.f.restoreTutorLibraryScroll=false;requestAnimationFrame(()=>{const view=document.getElementById('view');if(view)view.scrollTop=Number(App.ui.f.tutorLibraryScroll||0)})}
  return UI.page('Biblioteca de tutores',`Tutores generales y de refuerzo de «${e(sub.name)}». Selecciona uno para editar su configuración, fuentes, asignaciones o seguimiento.`,
   `<div class="row tutor-library-head"><div class="grow">${App.secSelector()}</div>${UI.btn('Crear tutor','pedCreateTutor',{kind:'pri',icon:'plus'})}</div>${renderTutorLibrary(sub)}`)
 }
 const cfgCache=App.store.server.get(tutorConfigKey(sub.id));
 const selectedProfile=(activeTutorId===profileId?activeTutorProfiles.find(x=>x.id===profileId):null)||libraryCache.data?.tutors?.find(x=>x.id===profileId)||{};
 const [status,statusTone]=tutorStatus(selectedProfile.status),profileName=selectedProfile.name||'Tutor';
 if(cfgCache.status!=='success'||activeTutorId!==profileId){const err=cfgCache.status==='error'?e(cfgCache.error?.message||'No se pudo cargar este tutor.'):'Cargando la ficha del tutor…';return UI.page('Ficha del tutor',`${e(sub.name)} · ${e(profileName)}`,`<div class="card">${UI.btn('Volver a tutores','goTutorLibrary',{kind:'sec',icon:'arrow-left'})}${UI.callout(err,cfgCache.status==='error'?'warn':'info',cfgCache.status==='error'?'alert':'clock')}${cfgCache.status==='error'?UI.btn('Reintentar','pedReloadTutorConfig',{kind:'sec'}):''}</div>`)}
 const profile=activeTutorProfiles.find(x=>x.id===profileId)||selectedProfile,draft=activeTutorDraft||{},cfg=currentTutorConfig(),rules=(cfg.tutorRules||[]).map((r,i)=>({...r,id:'active_rule_'+i})),sources=activeTutorSources||[],selected=new Set(cfg.knowledgeSourceIds||[]),tab=TUTOR_TABS.some(x=>x[0]===route.subparam)?route.subparam:'configuracion';
 const dirty=!!App.ui.f.tutorConfigDirty,saving=!!(App.ui.f.pedTutorSaving||App.ui.f.tutorSavePending),lifecycleBlocked=['PAUSED','ARCHIVED'].includes(profile.status),hasPreviewToResume=!!localGet(tutorPreviewKey(sub.id,profileId));
 const config=`<div class="card"><div class="chead"><div><h3>Configuración pedagógica</h3><p class="s">Define cómo acompaña Daniela. Los cambios se guardan solo al pulsar «Guardar borrador».</p></div><span class="sp"></span>${dirty?UI.tag('Cambios sin guardar','warn'):UI.tag('Sin cambios locales','ok')}</div>
  <div class="tutor-config-grid"><label class="field"><span>Objetivo del acompañamiento</span><textarea rows="3" data-in="pedTutorFieldEdit" data-field="objective" ${lifecycleBlocked?'disabled':''}>${e(cfg.objective||'')}</textarea></label><label class="field"><span>Cómo debe interactuar Daniela</span><textarea rows="4" data-in="pedTutorFieldEdit" data-field="interactionPolicy" ${lifecycleBlocked?'disabled':''}>${e(cfg.interactionPolicy||'')}</textarea></label><label class="field"><span>Temas fuera de alcance</span><textarea rows="3" data-in="pedTutorFieldEdit" data-field="outOfScope" ${lifecycleBlocked?'disabled':''}>${e(cfg.outOfScope||'')}</textarea></label><label class="field"><span>Política de pistas</span><textarea rows="3" data-in="pedTutorFieldEdit" data-field="hintsPolicy" ${lifecycleBlocked?'disabled':''}>${e(cfg.hintsPolicy||'')}</textarea></label><label class="field"><span>Idioma</span><select data-chg="pedTutorFieldEdit" data-field="language" ${lifecycleBlocked?'disabled':''}><option value="es" ${cfg.language==='es'?'selected':''}>Español</option><option value="en" ${cfg.language==='en'?'selected':''}>English</option></select></label></div>
  <div class="tutor-rules"><div class="chead"><h4>Reglas específicas</h4><span class="sp"></span>${UI.btn('Añadir regla','pedAddRule',{size:'sm',kind:'sec',icon:'plus'})}</div><div class="list">${rules.map(r=>`<div class="li"><span class="tag info">${e(r.kind)}</span><div class="grow">${e(r.rule)}</div>${UI.btn('','pedDelItem',{size:'sm',kind:'ghost',icon:'trash',title:'Eliminar regla',data:{col:'tutorRules',id:r.id}})}</div>`).join('')||UI.empty('No hay reglas adicionales. El tutor conserva su política pedagógica general.')}</div></div></div>`;
 const source=`<div class="card"><div class="chead"><div><h3>Fuentes de conocimiento</h3><div class="s">El repositorio pertenece al curso; esta selección solo aplica a este tutor.</div></div><span class="sp"></span>${UI.btn('Abrir repositorio','goCourseKnowledge',{size:'sm',kind:'sec',icon:'book'})} ${UI.btn('Añadir fuente','pedAddSrc',{size:'sm',kind:'sec',icon:'plus'})}</div>
  <label class="field tutor-mode-field"><span>Modo de conocimiento</span><select data-chg="pedSubKMode" aria-label="Modo de conocimiento" ${lifecycleBlocked?'disabled':''}>${(App.knowledge?App.knowledge.MODES:[['STRICT_DOCS','Sólo documentos'],['HYBRID','Documentos e IA'],['AI_ONLY','Sólo IA']]).map(x=>`<option value="${e(x[0])}" ${String(x[0])===String(cfg.knowledgeMode||'HYBRID')?'selected':''}>${e(x[1])}</option>`).join('')}</select></label>
  <div class="list">${sources.map(k=>`<label class="li tutor-source-row"><input type="checkbox" aria-label="Usar ${e(k.title)} en este tutor" data-chg="pedSourceToggle" data-id="${e(k.id)}" ${selected.has(k.id)?'checked':''} ${lifecycleBlocked||k.sourceStatus==='ARCHIVED'||k.tutorSelectable===false?'disabled':''}><span class="grow"><b>${e(k.title)}</b><span class="s">${e(k.type)} · ${Number(k.chunk_count||k.chunkCount||0)} fragmentos · ${k.sourceStatus==='ARCHIVED'?'Archivada':k.tutorSelectable===false?'Referencia privada de un taller':'Repositorio del curso'}</span></span>${k.sourceStatus==='ARCHIVED'||k.tutorSelectable===false?UI.tag(k.sourceStatus==='ARCHIVED'?'Archivada':'Uso privado','warn'):k.verified?UI.tag('Verificada','ok'):UI.tag('Pendiente','warn')}</label>`).join('')||UI.empty('El repositorio del curso aún no tiene fuentes. Puedes añadir una desde aquí.')}</div></div>`;
 const assignmentKey=tutorDetailKey('students',sub.id,profileId),assignmentCache=App.store.server.get(assignmentKey),assignments=assignmentCache.data?.assignments||[];
 const assignmentLabels={PENDING_REVIEW:'Pendiente de revisión',ASSIGNED:'Asignado',IN_PROGRESS:'En curso',PAUSED:'Pausado',REVOKED:'Revocado',COMPLETED:'Completado',SUPERSEDED:'Reemplazado'};
 const students=`<div class="card"><div class="chead"><div><h3>Estudiantes y disponibilidad</h3><div class="s">${profile.audienceScope==='ALL_SUBJECT'?'Disponible para toda la materia. Las asignaciones individuales se administran aparte.':'Disponible solo para estudiantes asignados.'}</div></div><span class="sp"></span>${profile.status==='ACTIVE'&&profile.type==='SUBJECT'?UI.btn('Asignar estudiantes','pedTutorAssign',{kind:'pri',icon:'plus',data:{id:profileId}}):''}${UI.btn('Actualizar','pedTutorDetailReload',{kind:'sec',size:'sm',data:{kind:'students',id:profileId}})}</div>
  ${assignmentCache.status==='loading'?UI.loading('Cargando asignaciones…'):assignmentCache.status==='error'?UI.callout(e(assignmentCache.error?.message||'No se pudieron cargar las asignaciones.'),'warn','alert'):`<div class="list">${assignments.map(a=>{const next=a.status==='PENDING_REVIEW'?'ASSIGNED':a.status==='ASSIGNED'||a.status==='IN_PROGRESS'?'PAUSED':a.status==='PAUSED'?'IN_PROGRESS':null;return `<div class="li"><div class="grow"><b>${e(a.studentName)}</b><div class="s">${e(a.groupName||'Sin sección')} · ${e(assignmentLabels[a.status]||a.status)} · ${Number(a.checkedObjectives||0)} objetivos con evidencia</div></div>${next?UI.btn(next==='ASSIGNED'?'Aprobar asignación':next==='PAUSED'?'Pausar':'Reanudar','pedTutorAssignmentStatus',{size:'sm',kind:'sec',data:{'assignment-id':a.id,status:next,'updated-at':a.updatedAt,name:profileName,'profile-id':profileId}}):''}${['ASSIGNED','IN_PROGRESS','PAUSED'].includes(a.status)?UI.btn('Registrar evidencia','pedRecordTutorProgress',{size:'sm',kind:'sec',data:{'assignment-id':a.id,'offering-id':a.offeringId||'',name:profileName,'profile-id':profileId,revision:a.sourceRevision||1,scope:encodeURIComponent(JSON.stringify(a.scopeSnapshot||{}))}}):''}${!['REVOKED','COMPLETED','SUPERSEDED'].includes(a.status)?UI.btn('Revocar','pedTutorAssignmentStatus',{size:'sm',kind:'danger',data:{'assignment-id':a.id,status:'REVOKED','updated-at':a.updatedAt,name:profileName,'profile-id':profileId}}):''}</div>`}).join('')||UI.empty('Todavía no hay asignaciones individuales.','users')}</div>`}</div>`;
 const progressKey=tutorDetailKey('progress',sub.id,profileId),progressCache=App.store.server.get(progressKey),progressRows=progressCache.data?.progress||[],objectiveName=id=>S().learningObjectives?.find(x=>x.id===id)?.text||S().objectives?.find(x=>x.id===id)?.text||id||'Objetivo sin identificar';
 const progress=`<div class="card"><div class="chead"><div><h3>Seguimiento del aprendizaje</h3><div class="s">Solo se muestran evidencias trazables; mensajes de chat no se cuentan como logros.</div></div><span class="sp"></span>${UI.btn('Actualizar','pedTutorDetailReload',{kind:'sec',size:'sm',data:{kind:'progress',id:profileId}})}</div>
  ${progressCache.status==='loading'?UI.loading('Cargando evidencias…'):progressCache.status==='error'?UI.callout(e(progressCache.error?.message||'No se pudo cargar el seguimiento.'),'warn','alert'):`<p>${Number(progressCache.data?.summary?.assigned||0)} asignaciones · ${Number(progressCache.data?.summary?.withEvidence||0)} estudiantes con evidencia.</p><div class="list">${progressRows.map(x=>`<div class="li"><div class="grow"><b>${e(x.studentName)}</b><div>${e(objectiveName(x.objectiveId))}</div><div class="s">${Number(x.achievementBps||0)/100}% · ${x.independence==='INDEPENDENT'?'Independiente':x.independence==='ASSISTED'?'Con apoyo':x.independence==='UNCONFIRMED'?'Pendiente de confirmar':'Sin evidencia'} · ${x.eventSource==='TEACHER_REVIEW'?'Revisión docente':e(x.eventSource||'')} · ${x.observedAt?new Date(Number(x.observedAt)).toLocaleString():'Sin fecha'}</div></div>${x.assignmentId?UI.btn('Registrar comprobación','pedRecordTutorProgress',{size:'sm',kind:'sec',data:{'assignment-id':x.assignmentId,name:profileName,'profile-id':profileId,revision:x.sourceRevision||1,scope:encodeURIComponent(JSON.stringify({objectiveIds:[x.objectiveId]}))}}):''}</div>`).join('')||UI.empty('Aún no hay evidencias de aprendizaje registradas. La ausencia de evidencia no equivale a dominio cero.','chart')}</div>`}</div>`;
 const readiness=App.ui.f.tutorReadiness?.profileId===profileId?App.ui.f.tutorReadiness:null;
 const testing=`<div class="card"><div class="chead"><div><h3>Prueba y activación</h3><div class="s">La ficha no genera llamadas al LLM. La prueba solo lo hace cuando envías un mensaje.</div></div></div>
  ${lifecycleBlocked?UI.callout(profile.status==='PAUSED'?'El tutor está pausado. Reanúdalo desde «Más acciones» en la biblioteca para probarlo o activarlo.':'El tutor está archivado. Restáuralo desde «Más acciones» en la biblioteca antes de editarlo o probarlo.','warn','alert'):''}${draft.revision?UI.callout(`Borrador guardado · revisión ${Number(draft.revision)} · basado en v${Number(draft.baseVersionNumber||1)}. Las conversaciones existentes conservan su versión.`,'info','info'):UI.callout('No hay cambios guardados pendientes. Guardar crea un borrador; todavía no lo activa.','info','info')}
  <div class="row tutor-test-actions">${UI.btn('Consultar requisitos','pedTutorReadiness',{kind:'sec',icon:'check'})}${UI.btn(hasPreviewToResume?'Continuar prueba':'Probar tutor','pedTutorPreview',{kind:'sec',icon:'play',disabled:saving||lifecycleBlocked})}${UI.btn('Activar cambios para estudiantes','pedActivateTutor',{kind:'pri',icon:'check',disabled:saving||lifecycleBlocked||!draft.revision||App.ui.f.pedTutorActivating})}${draft.revision?UI.btn('Descartar borrador guardado','pedDiscardTutorDraft',{kind:'danger',icon:'trash',disabled:saving||lifecycleBlocked}):''}</div>
  ${readiness?UI.callout(readiness.error||((readiness.blockers||[]).length?`Requisitos pendientes: ${(readiness.blockers||[]).join(' ')}`:'Requisitos cumplidos para activar.'),readiness.error||readiness.blockers?.length?'warn':'ok',readiness.error||readiness.blockers?.length?'alert':'check') :''}</div>`;
 const panels={configuracion:config,fuentes:source,estudiantes:students,seguimiento:progress,prueba:testing},content=panels[tab];
 const heading=`<div class="tutor-detail-heading"><div>${UI.btn('Volver a tutores','goTutorLibrary',{kind:'sec',icon:'arrow-left'})}</div><div class="tutor-detail-name"><h2 id="tutor-detail-title" tabindex="-1">${e(profileName)}</h2><p>${e(sub.name)} · ${profile.type==='REINFORCEMENT'?'Refuerzo personalizado':'Tutor general por materia'} · ${e(profile.audienceScope==='ALL_SUBJECT'?'Disponible para toda la materia':'Por asignación')}</p></div><div class="tutor-detail-status">${UI.tag(status,statusTone)} ${UI.tag(`Versión activa ${Number(profile.currentVersionNumber||1)}`,'info')}</div></div>`;
 if(App.ui.f.focusTutorDetail){App.ui.f.focusTutorDetail=false;requestAnimationFrame(()=>document.getElementById('tutor-detail-title')?.focus())}
 return UI.page('Ficha del tutor',`${e(sub.name)} · administración por tarea`,`${heading}${tutorTabMarkup(profileId,tab)}${tutorTabPanel(tab,content)}<div class="tutor-savebar" role="region" aria-label="Guardar cambios del tutor"><span id="tutor-dirty-state" role="status" aria-live="polite">${App.ui.f.tutorSaveError?e(App.ui.f.tutorSaveError):dirty?'Hay cambios sin guardar.':saving?'Guardando borrador…':'Sin cambios sin guardar.'}</span><span class="sp"></span>${UI.btn('Guardar borrador','pedSaveTutorDraft',{kind:'pri',icon:'save',disabled:saving||!dirty})}</div>`);
}
App.reg('docente','tutors',{label:'nav.tutors',icon:'spark',nav:1,order:4,mount(param){loadTutorLibrary();if(param){loadTutorConfig(false,param);const t=App.parse().subparam;if(t==='estudiantes')loadTutorDetail('students',curSubId(),param);if(t==='seguimiento')loadTutorDetail('progress',curSubId(),param)}},render:renderTutorWorkspace});
App.act('goTutorLibrary',()=>{if(App.ui.f.tutorConfigDirty&&!window.confirm('Los cambios locales aún no están guardados. Si vuelves a la biblioteca y eliges otro tutor se descartarán. ¿Quieres salir?'))return;App.ui.f.tutorConfigDirty=false;App.ui.f.restoreTutorLibraryScroll=true;App.go('docente','tutors')});
App.act('pedTutorTab',el=>App.go('docente','tutors',el.dataset.id,el.dataset.tab));
App.act('pedTutorTabSelect',el=>App.go('docente','tutors',el.dataset.profileId,el.value));
App.act('pedTutorFieldEdit',el=>{activeTutorConfig={...currentTutorConfig(),[el.dataset.field]:el.value};App.ui.f.tutorConfigDirty=true;const state=document.getElementById('tutor-dirty-state');if(state)state.textContent='Hay cambios sin guardar.';const save=document.querySelector('.tutor-savebar [data-act="pedSaveTutorDraft"]');if(save)save.disabled=false});
App.act('pedTutorDetailReload',el=>loadTutorDetail(el.dataset.kind,curSubId(),el.dataset.id,true));
App.act('pedTutorReadiness',async()=>{const profileId=activeTutorId,subjectId=curSubId();if(App.ui.f.tutorConfigDirty){UI.toast('Guarda primero el borrador para revisar exactamente esa configuración.','warn');return}try{const readiness=await App.api.get(`/api/v1/tutor/subjects/${encodeURIComponent(subjectId)}/tutors/${encodeURIComponent(profileId)}/readiness`);App.ui.f.tutorReadiness={...readiness,profileId};App.refresh()}catch(err){App.ui.f.tutorReadiness={profileId,error:err.message||'No fue posible revisar los requisitos.'};App.refresh()}});
document.addEventListener('keydown',ev=>{const tab=ev.target?.closest?.('#tutor-tabs [role="tab"]');if(!tab)return;const tabs=[...document.querySelectorAll('#tutor-tabs [role="tab"]')],index=tabs.indexOf(tab);let next=null;if(ev.key==='ArrowRight')next=tabs[(index+1)%tabs.length];else if(ev.key==='ArrowLeft')next=tabs[(index-1+tabs.length)%tabs.length];else if(ev.key==='Home')next=tabs[0];else if(ev.key==='End')next=tabs[tabs.length-1];if(next){ev.preventDefault();next.focus()}else if(ev.key==='Enter'||ev.key===' '){ev.preventDefault();App.acts.pedTutorTab?.(tab)}});

function renderTutorLibrary(sub){
 const cache=App.store.server.get(tutorLibraryKey(sub.id));
 if(cache.status!=='success')return `<div class="card"><div class="chead"><h3>Biblioteca de tutores</h3><span class="sp"></span>${UI.btn('Actualizar','pedTutorLibraryReload',{kind:'sec',size:'sm'})}</div>${UI.callout(cache.status==='error'?e(cache.error?.message||'No se pudo cargar la biblioteca.'):'Cargando perfiles, asignaciones y actividad…',cache.status==='error'?'warn':'info',cache.status==='error'?'alert':'clock')}</div>`;
 const all=cache.data?.tutors||[],plans=cache.data?.unmanagedReinforcementPlans||[],kind=App.ui.f.tutorLibraryType||'ALL',state=App.ui.f.tutorLibraryStatus||'ALL',query=(App.ui.f.tutorLibraryQuery||'').trim().toLocaleLowerCase();
 const rows=all.filter(x=>(kind==='ALL'||x.type===kind)&&(state==='ALL'||x.status===state)&&(!query||`${x.name} ${x.objective||x.draftObjective||''}`.toLocaleLowerCase().includes(query)));
 const cards=rows.map(x=>{
  const type=x.type==='REINFORCEMENT'?'Refuerzo personalizado':'General por materia',typeTone=x.type==='REINFORCEMENT'?'warn':'info';
  const statusLabels={DRAFT:'Borrador',ACTIVE:'Activo',PAUSED:'Pausado',ARCHIVED:'Archivado'},statusTone=x.status==='ACTIVE'?'ok':x.status==='ARCHIVED'?'mut':'warn';
  const origin=x.origin==='AUTOMATIC'?'Generado desde evidencia':x.origin==='TEACHER'?'Creado por docente':'Perfil existente';
  const secondary=`${UI.btn('Renombrar','pedTutorRename',{size:'sm',kind:'sec',data:{id:x.id,name:x.name,'updated-at':x.updatedAt}})} ${x.status==='ACTIVE'&&x.type==='SUBJECT'?UI.btn('Asignar estudiantes','pedTutorAssign',{size:'sm',kind:'sec',data:{id:x.id}}):''} ${UI.btn('Asignaciones','pedTutorAssignments',{size:'sm',kind:'sec',data:{id:x.id,name:x.name}})} ${UI.btn('Progreso','pedTutorProgress',{size:'sm',kind:'sec',data:{id:x.id,name:x.name}})} ${x.status==='ACTIVE'?UI.btn('Pausar','pedTutorLifecycle',{size:'sm',kind:'sec',data:{id:x.id,action:'pause'}}):x.status==='PAUSED'?UI.btn('Reanudar','pedTutorLifecycle',{size:'sm',kind:'sec',data:{id:x.id,action:'resume'}}):''} ${x.status==='ARCHIVED'?UI.btn('Restaurar como pausado','pedTutorLifecycle',{size:'sm',kind:'sec',data:{id:x.id,action:'restore'}}):UI.btn('Archivar','pedTutorLifecycle',{size:'sm',kind:'sec',data:{id:x.id,action:'archive'}})} ${x.status==='DRAFT'&&!x.isDefault?UI.btn('Eliminar borrador','pedTutorDelete',{size:'sm',kind:'danger',data:{id:x.id}}):''}`;
  const controls=`${UI.btn('Abrir tutor','pedLibrarySelectTutor',{size:'sm',kind:'pri',icon:'edit',data:{id:x.id}})} <details class="tutor-more-actions"><summary>Más acciones</summary><div class="tutor-more-menu">${secondary}</div></details>`;
  return `<article class="card" style="padding:14px"><div class="row" style="gap:8px;flex-wrap:wrap"><b class="grow">${e(x.name)}</b>${UI.tag(type,typeTone)}${UI.tag(statusLabels[x.status]||x.status,statusTone)}${x.isDefault?UI.tag('Predeterminado','gr'):''}</div><div class="s" style="margin:6px 0">${e(origin)} · versión activa ${Number(x.currentVersionNumber||1)} · ${Number(x.assignedStudents||0)} asignados · ${Number(x.participants||0)} estudiantes con conversación${x.lastActivityAt?` · última actividad ${new Date(Number(x.lastActivityAt)).toLocaleDateString()}`:''}</div><div class="s">${e(x.draftObjective||x.objective||'Objetivo pendiente de configurar')}</div><div class="row" style="gap:6px;flex-wrap:wrap;margin-top:10px">${controls}</div></article>`;
 }).join('');
 const legacy=plans.map(p=>`<div class="li"><div class="grow"><b>Refuerzo pendiente · ${e(p.studentName||'Estudiante')}</b><div class="s">${e(p.status)} · revisión ${Number(p.sourceRevision)} · ${(p.gaps||[]).length} brecha(s) confirmada(s)</div>${(p.gaps||[]).slice(0,3).map(g=>`<div class="s">${e(g.reason||g.sourceItemId)}</div>`).join('')}</div>${UI.btn('Crear tutor de refuerzo','pedCreateReinforcement',{size:'sm',kind:'pri',data:{'plan-id':p.id}})}</div>`).join('');
 return `<section class="card" aria-labelledby="tutor-library-title"><div class="chead"><div><h3 id="tutor-library-title">Biblioteca y administración integral</h3><div class="s">Tutores generales y refuerzos comparten configuración versionada, fuentes del curso y seguimiento; las conversaciones y evidencias de refuerzo permanecen privadas por estudiante.</div></div><span class="sp"></span>${UI.btn('Política de refuerzo','pedReinforcementPolicy',{kind:'sec',size:'sm'})} ${UI.btn('Actualizar','pedTutorLibraryReload',{kind:'sec',size:'sm'})}</div>
   <form data-submit="tutorLibrarySearch" class="tutor-library-search"><select name="type" aria-label="Filtrar por tipo"><option value="ALL" ${kind==='ALL'?'selected':''}>Todos los tipos</option><option value="SUBJECT" ${kind==='SUBJECT'?'selected':''}>Generales por materia</option><option value="REINFORCEMENT" ${kind==='REINFORCEMENT'?'selected':''}>Refuerzo personalizado</option></select><select name="status" aria-label="Filtrar por estado"><option value="ALL" ${state==='ALL'?'selected':''}>Todos los estados</option><option value="ACTIVE" ${state==='ACTIVE'?'selected':''}>Activos</option><option value="DRAFT" ${state==='DRAFT'?'selected':''}>Borradores</option><option value="PAUSED" ${state==='PAUSED'?'selected':''}>Pausados</option><option value="ARCHIVED" ${state==='ARCHIVED'?'selected':''}>Archivados</option></select><input name="query" value="${e(App.ui.f.tutorLibraryQuery||'')}" placeholder="Buscar tutor u objetivo" aria-label="Buscar tutor u objetivo"><button class="btn sec sm" type="submit">Filtrar</button></form>
   <div class="list">${cards||UI.empty('No hay tutores que coincidan con estos filtros.','spark')}</div>${cache.data?.nextCursor?`<div class="row" style="justify-content:center;margin-top:12px">${UI.btn('Cargar más tutores','pedTutorLibraryMore',{kind:'sec',data:{cursor:cache.data.nextCursor}})}</div>`:''}
  ${kind==='ALL'||kind==='REINFORCEMENT'?`<div style="margin-top:14px"><h4>Diagnósticos que requieren tutor de refuerzo</h4><div class="list">${legacy||UI.empty('No hay refuerzos pendientes con brechas confirmadas.','check')}</div></div>`:''}</section>`;
}

App.act('tutorLibrarySearch',async(data)=>{App.ui.f.tutorLibraryType=String(data.type||'ALL');App.ui.f.tutorLibraryStatus=String(data.status||'ALL');App.ui.f.tutorLibraryQuery=String(data.query||'');loadTutorLibrary(true)});
App.act('pedTutorLibraryReload',()=>loadTutorLibrary(true));
App.act('pedTutorLibraryMore',el=>loadTutorLibrary(true,el.dataset.cursor));
App.act('pedLibrarySelectTutor',el=>{if(App.ui.f.tutorConfigDirty&&!window.confirm('Hay cambios locales sin guardar. Al salir de esta ficha se descartarán. ¿Deseas continuar?'))return;App.ui.f.tutorConfigDirty=false;App.ui.f.tutorLibraryScroll=document.getElementById('view')?.scrollTop||0;App.ui.f.focusTutorDetail=true;App.go('docente','tutors',el.dataset.id,'configuracion')});
App.act('pedTutorRename',el=>UI.modal({title:'Renombrar tutor',submit:'Guardar nombre',body:UI.field('Nombre visible',UI.input('name',el.dataset.name,{req:true,maxlength:120})),onSubmit:async d=>{await App.api.patch(`/api/v1/tutor/subjects/${encodeURIComponent(curSubId())}/tutors/${encodeURIComponent(el.dataset.id)}`,{name:String(d.name||'').trim(),expectedUpdatedAt:Number(el.dataset.updatedAt)});await loadTutorLibrary(true);if(el.dataset.id===activeTutorId)await loadTutorConfig(true,activeTutorId);UI.toast('Nombre del tutor actualizado.');return true}}));
App.act('pedTutorLifecycle',el=>UI.modal({title:el.dataset.action==='archive'?'Archivar tutor':el.dataset.action==='pause'?'Pausar tutor':el.dataset.action==='resume'?'Reanudar tutor':'Restaurar tutor',submit:el.dataset.action==='archive'?'Archivar conservando historial':el.dataset.action==='pause'?'Pausar tutor':el.dataset.action==='resume'?'Reanudar disponibilidad':'Restaurar como pausado',body:`<p>Se conservarán versiones, fuentes, conversaciones y evidencias. Archivar revoca asignaciones activas. Reanudar vuelve a activar el perfil, pero mantiene sus asignaciones pausadas para que las revises por separado.</p>${UI.field('Motivo',UI.area('reason','',{req:true,rows:2,ph:'Describe brevemente el motivo (mínimo 5 caracteres).'}))}`,onSubmit:async d=>{await App.api.post(`/api/v1/tutor/subjects/${encodeURIComponent(curSubId())}/tutors/${encodeURIComponent(el.dataset.id)}/${el.dataset.action}`,{reason:String(d.reason||'').trim()});await loadTutorLibrary(true);if(el.dataset.id===activeTutorId)await loadTutorConfig(true,activeTutorId);UI.toast('Estado del tutor actualizado.');return true}}));
App.act('pedTutorDelete',el=>UI.modal({title:'Eliminar borrador sin uso',submit:'Eliminar borrador',body:`<p>Solo se eliminará este borrador si no tiene versiones activas, asignaciones, conversaciones ni pruebas. Los perfiles con historial deben archivarse.</p>${UI.field('Motivo',UI.area('reason','',{req:true,rows:2,ph:'Describe brevemente el motivo.'}))}`,onSubmit:async d=>{await App.api.request('DELETE',`/api/v1/tutor/subjects/${encodeURIComponent(curSubId())}/tutors/${encodeURIComponent(el.dataset.id)}`,{reason:String(d.reason||'').trim()});await loadTutorLibrary(true);UI.toast('Borrador eliminado; el historial académico no se modificó.');return true}}));
App.act('pedTutorAssign',async el=>{
 const subjectId=curSubId(),sectionId=Q.sectionOfTeacher()?.id;try{const data=await App.api.get(`/api/v1/tutor/subjects/${encodeURIComponent(subjectId)}/tutors/eligible-students${sectionId?'?sectionId='+encodeURIComponent(sectionId):''}`),students=data.students||[];
  if(!students.length)return UI.toast('No hay estudiantes activos en una sección autorizada para asignar.','warn');
  UI.modal({title:'Asignar tutor a estudiantes',submit:'Crear asignaciones',wide:true,body:`<p>La asignación no crea una sesión ni altera respuestas, progreso o notas. Solo los estudiantes seleccionados verán este tutor.</p><div class="list" style="max-height:50vh;overflow:auto">${students.map(s=>`<label class="li"><input type="checkbox" name="studentId" value="${e(s.studentId)}"><span class="grow"><b>${e(s.studentName)}</b><div class="s">${e(s.groupName||'Sección')} · ${e(s.studentEmail)}</div></span></label>`).join('')}</div>`,onSubmit:async(_d,form)=>{const studentIds=[...form.querySelectorAll('input[name="studentId"]:checked')].map(x=>x.value);if(!studentIds.length){UI.toast('Selecciona al menos un estudiante.','warn');return false}await App.api.post(`/api/v1/tutor/subjects/${encodeURIComponent(subjectId)}/tutors/${encodeURIComponent(el.dataset.id)}/assignments`,{studentIds,sectionId});await loadTutorLibrary(true);UI.toast(`Tutor asignado a ${studentIds.length} estudiante(s).`);return true}});
 }catch(err){UI.toast(err.message||'No se pudieron consultar los estudiantes elegibles.','err')}
});
async function openTutorAssignments(profileId,name){
 const subjectId=curSubId();try{const data=await App.api.get(`/api/v1/tutor/subjects/${encodeURIComponent(subjectId)}/tutors/${encodeURIComponent(profileId)}/assignments`),rows=data.assignments||[];
  const body=`<p>Las asignaciones son individuales. El resumen no muestra respuestas de los estudiantes.</p><div class="list">${rows.map(a=>{const next=a.status==='PENDING_REVIEW'?'ASSIGNED':a.status==='ASSIGNED'||a.status==='IN_PROGRESS'?'PAUSED':a.status==='PAUSED'?'IN_PROGRESS':null;return `<div class="li"><div class="grow"><b>${e(a.studentName)}</b><div class="s">${e(a.groupName||'Sin sección')} · ${e(a.status)} · ${Number(a.checkedObjectives||0)} objetivos con evidencia · ${Number(a.averageAchievementBps||0)/100}% promedio registrado</div></div>${next?UI.btn(next==='ASSIGNED'?'Aprobar asignación':next==='PAUSED'?'Pausar':'Reanudar','pedTutorAssignmentStatus',{size:'sm',kind:'sec',data:{'assignment-id':a.id,status:next,'updated-at':a.updatedAt,name,'profile-id':profileId}}):''}${['ASSIGNED','IN_PROGRESS','PAUSED'].includes(a.status)?UI.btn('Registrar evidencia','pedRecordTutorProgress',{size:'sm',kind:'sec',data:{'assignment-id':a.id,'offering-id':a.offeringId||'',name,'profile-id':profileId,revision:a.sourceRevision||1,scope:encodeURIComponent(JSON.stringify(a.scopeSnapshot||{}))}}):''}${!['REVOKED','COMPLETED','SUPERSEDED'].includes(a.status)?UI.btn('Revocar','pedTutorAssignmentStatus',{size:'sm',kind:'danger',data:{'assignment-id':a.id,status:'REVOKED','updated-at':a.updatedAt,name,'profile-id':profileId}}):''}</div>`}).join('')||UI.empty('Todavía no hay estudiantes asignados.')}</div>`;
  UI.modal({title:`Asignaciones · ${e(name)}`,wide:true,body,submit:'Actualizar',onSubmit:async()=>{await openTutorAssignments(profileId,name);return false}});
 }catch(err){UI.toast(err.message||'No se pudieron cargar las asignaciones.','err')}
}
App.act('pedTutorAssignments',el=>openTutorAssignments(el.dataset.id,el.dataset.name));
App.act('pedTutorAssignmentStatus',async el=>{try{await App.api.patch(`/api/v1/tutor/subjects/${encodeURIComponent(curSubId())}/tutor-assignments/${encodeURIComponent(el.dataset.assignmentId)}`,{status:el.dataset.status,expectedUpdatedAt:Number(el.dataset.updatedAt)});await loadTutorLibrary(true);if(App.parse().param===el.dataset.profileId&&App.parse().subparam==='estudiantes'){await loadTutorDetail('students',curSubId(),el.dataset.profileId,true);UI.toast('Asignación actualizada.')}else await openTutorAssignments(el.dataset.profileId,el.dataset.name)}catch(err){UI.toast(err.message||'No se pudo cambiar la asignación.','err')}});
App.act('pedTutorProgress',async el=>{try{const data=await App.api.get(`/api/v1/tutor/subjects/${encodeURIComponent(curSubId())}/tutors/${encodeURIComponent(el.dataset.id)}/progress`),progress=data.progress||[];const rows=progress.map(x=>`<div class="li"><div class="grow"><b>${e(x.studentName)}</b><div class="s">Objetivo ${e(x.objectiveId||'—')} · ${Number(x.achievementBps||0)/100}% · ${e(x.independence||'Sin evidencia')} · ${e(x.eventSource||'')} · ${x.observedAt?new Date(Number(x.observedAt)).toLocaleString():''}</div></div></div>`).join('');UI.modal({title:`Progreso · ${e(el.dataset.name)}`,body:`<p>${Number(data.summary?.assigned||0)} asignaciones · ${Number(data.summary?.withEvidence||0)} con evidencia. Solo se cuentan evidencias trazables, no el número de mensajes.</p><div class="list">${rows||UI.empty('Aún no hay evidencias registradas.')}</div>`,submit:'Cerrar',onSubmit:()=>true})}catch(err){UI.toast(err.message||'No se pudo consultar el progreso.','err')}});
App.act('pedRecordTutorProgress',async el=>{
 const {assignmentId,profileId,revision,name}=el.dataset;
 const subjectId=curSubId(),sectionId=Q.sectionOfTeacher()?.id,tenant=S().session.tenantId,teacher=App.me('docente')?.id;
 const inContext=()=>curSubId()===subjectId&&Q.sectionOfTeacher()?.id===sectionId&&S().session.tenantId===tenant&&App.me('docente')?.id===teacher;
 let scope;
 try{scope=JSON.parse(decodeURIComponent(el.dataset.scope||'%7B%7D'))}
 catch{UI.toast('No se pudo leer el alcance de la asignación. Actualiza la lista.','err');return}
 const fixed=Array.isArray(scope?.objectiveIds)?scope.objectiveIds.filter(Boolean):[];
 let rows=[],notice='';
 if(!fixed.length){
  const parent=App.ui.modal,route=location.hash;
  el.disabled=true;
  try{
   const catalog=await App.loadTeacherCurriculumContext(false,sectionId);
   if(catalog?.subjectId===subjectId&&String(catalog.offeringId||'')===String(el.dataset.offeringId||'')){
    rows=catalog.objectives||[];
   }else if(catalog){
    notice='El catálogo activo es de otra edición. Usa un identificador de la edición asignada.';
   }
   if(!notice&&!rows.length)notice=catalog?'El catálogo de esta sección aún no tiene objetivos.':'No se pudo consultar el catálogo de esta sección.';
  }catch{notice='No se pudo consultar el catálogo de esta sección.'}
  finally{el.disabled=false}
  if(!inContext()||App.ui.modal!==parent||location.hash!==route)return;
 }
 const options=fixed.length?fixed.map(id=>[id,id]):rows.map(row=>[row.id,row.text||row.name||row.id]);
 const picker=options.length?UI.field('Objetivo',UI.sel('objectiveId',[['','Selecciona un objetivo'],...options],'')):'';
 const manual=UI.field('ID del objetivo',UI.input('manualObjective','',{req:!picker,ph:'Identificador curricular'}));
 const objective=fixed.length?picker:picker?picker+'<details><summary>Usar un identificador manual</summary>'+manual+'</details>':UI.callout(notice,'warn','alert')+manual;
 const conditions=[['','Selecciona una condición'],['INDEPENDENT','Independiente'],['ASSISTED','Con apoyo'],['UNCONFIRMED','Pendiente de confirmar']];
 UI.modal({title:'Registrar evidencia · '+e(name),submit:'Registrar evidencia',body:
  '<p>Vincula la comprobación a un objetivo y una evidencia. El registro no modifica las notas del taller.</p>'+objective+
  UI.field('ID o referencia de evidencia',UI.input('evidenceId','',{req:true,ph:'Evidencia observable revisada'}))+
  UI.field('Logro (%)',UI.input('achievementPercent','',{type:'number',min:0,max:100,step:1,req:true}))+
  UI.field('Condición del logro',UI.sel('independence',conditions,'')),
  onSubmit:async d=>{
   const manualId=String(d.manualObjective||'').trim(),objectiveId=d.objectiveId||manualId;
   const evidenceId=String(d.evidenceId||'').trim();
   if(!inContext()){UI.toast('La sección cambió. Vuelve a abrir la asignación.','err');return false}
   if(d.objectiveId&&manualId){UI.toast('Elige un objetivo o escribe su ID. Usa una sola de las dos opciones.','warn');return false}
   if(!objectiveId||objectiveId.length>64||(fixed.length&&!fixed.includes(objectiveId))){UI.toast('Indica un objetivo válido de la asignación.','warn');return false}
   if(!evidenceId||evidenceId.length>128){UI.toast('Indica una evidencia de hasta 128 caracteres.','warn');return false}
   if(!String(d.achievementPercent??'').trim()||!d.independence){UI.toast('Completa el porcentaje y la condición del logro.','warn');return false}
   const result=await App.api.post('/api/v1/tutor/subjects/'+encodeURIComponent(subjectId)+'/tutor-assignments/'+encodeURIComponent(assignmentId)+'/progress',
    {objectiveId,evidenceId,sourceRevision:Number(revision||1),achievementBps:Math.round(Number(d.achievementPercent)*100),independence:d.independence,eventSource:'TEACHER_REVIEW'});
   if(!inContext())return true;
   await loadTutorLibrary(true);
   if(App.parse().param===profileId)await Promise.all(['students','progress'].map(kind=>loadTutorDetail(kind,subjectId,profileId,true)));
   UI.toast(result?.reused?'La evidencia ya estaba registrada. Se conservó el registro anterior.':'Evidencia agregada al progreso del tutor.');
   return true;
  }
 });
});
App.act('pedCreateReinforcement',el=>UI.modal({title:'Crear tutor de refuerzo desde diagnóstico',submit:'Crear borrador y asignación pendiente',body:`<p>El tutor heredará únicamente las fuentes y objetivos del diagnóstico. Su asignación quedará pendiente hasta revisar la configuración y aprobarla; no altera la nota original.</p>${UI.field('Nombre',UI.input('name','Refuerzo personalizado',{req:true,maxlength:120}))}`,onSubmit:async d=>{const result=await App.api.post(`/api/v1/tutor/subjects/${encodeURIComponent(curSubId())}/reinforcement`,{planId:el.dataset.planId,name:String(d.name||'').trim()});await loadTutorLibrary(true);await loadTutorConfig(true,result.profile.id);UI.toast('Borrador creado. Configura, prueba y activa el tutor; la asignación individual sigue pendiente de aprobación.');return true}}));
App.act('pedReinforcementPolicy',async()=>{
 try{
  const state=await App.api.get(`/api/v1/tutor/subjects/${encodeURIComponent(curSubId())}/reinforcement-policy`),c=state.config;
  UI.modal({title:'Política de tutores de refuerzo',submit:'Guardar política',wide:true,body:`
   <p>La automatización usa brechas confirmadas. Estas reglas miden preparación formativa; no cambian calificaciones ni el taller original.</p>
   ${UI.field('Habilitar administración de refuerzos',UI.sel('enabled',[['true','Sí'],['false','No']],String(c.enabled)))}
   ${UI.field('Crear asignaciones automáticamente desde brechas confirmadas',UI.sel('autoAssignConfirmedGaps',[['false','No'],['true','Sí']],String(c.autoAssignConfirmedGaps)))}
   ${UI.field('Exigir revisión docente antes de asignar',UI.sel('requireTeacherReview',[['true','Sí'],['false','No']],String(c.requireTeacherReview)))}
   ${UI.field('Máximo de refuerzos activos por estudiante',UI.input('maxActivePerStudent',c.maxActivePerStudent,{type:'number',min:1,max:20}))}
   ${UI.field('Reutilizar el tutor si coinciden objetivos, idioma y fuentes',UI.sel('shareProfileByScope',[['true','Sí'],['false','No']],String(c.shareProfileByScope)))}
   <h3>Preparación para la actividad de validación</h3>
   <p class="mut">El umbral se calcula sobre comprobaciones formativas del mismo objetivo y se mantiene separado de la nota académica.</p>
   <div class="grid g2">${UI.field('Comprensión mínima para preparar el taller (%)',UI.input('readinessThresholdPercent',Number(c.readinessThresholdBps||8000)/100,{type:'number',min:50,max:100,step:1,req:true}))}${UI.field('Comprobaciones independientes requeridas',UI.input('minIndependentChecks',c.minIndependentChecks||2,{type:'number',min:1,max:10,req:true}))}</div>
   ${UI.field('Exigir transferencia a un caso nuevo',UI.sel('requireTransferCheck',[['false','No'],['true','Sí']],String(Boolean(c.requireTransferCheck))))}
   <h3>Cuándo se considera común una brecha</h3>
   <div class="grid g2">${UI.field('Estudiantes mínimos con esta brecha',UI.input('cohortMinLearners',c.cohortMinLearners||2,{type:'number',min:2,max:100,req:true}))}${UI.field('Prevalencia mínima en estudiantes evaluables (%)',UI.input('cohortMinPrevalencePercent',Number(c.cohortMinPrevalenceBps||2000)/100,{type:'number',min:5,max:100,step:1,req:true}))}</div>
   <p class="mut">La prevalencia usa estudiantes con evidencia evaluable del objetivo; estudiantes sin entrega no se cuentan como si hubieran fallado.</p>`,
   onSubmit:async d=>{
    const config={enabled:d.enabled==='true',autoAssignConfirmedGaps:d.autoAssignConfirmedGaps==='true',requireTeacherReview:d.requireTeacherReview==='true',maxActivePerStudent:Number(d.maxActivePerStudent),shareProfileByScope:d.shareProfileByScope==='true',readinessThresholdBps:Math.round(Number(d.readinessThresholdPercent)*100),minIndependentChecks:Number(d.minIndependentChecks),requireTransferCheck:d.requireTransferCheck==='true',cohortMinLearners:Number(d.cohortMinLearners),cohortMinPrevalenceBps:Math.round(Number(d.cohortMinPrevalencePercent)*100)};
    await App.api.put(`/api/v1/tutor/subjects/${encodeURIComponent(curSubId())}/reinforcement-policy`,{expectedRevision:state.revision,config});
    await loadTutorLibrary(true);UI.toast('Política de refuerzo y preparación actualizada.');return true
   }
  });
 }catch(err){UI.toast(err.message||'No se pudo cargar la política de refuerzo.','err')}
});

function renderCourseKnowledge(){
 const sec=Q.sectionOfTeacher(),sub=Q.subject(sec?.subjectId);if(!sec||!sub)return UI.page('Fuentes del curso','',UI.empty('Selecciona primero una sección docente.'));
 const key=`course_knowledge_${S().session.tenantId}_${sub.id}`,cache=App.store.server.get(key);
 if(cache.status!=='success')return UI.page('Fuentes del curso · '+e(sub.name),'Repositorio documental compartido por los tutores y talleres autorizados de esta asignatura.',`<div class="card">${UI.callout(cache.status==='error'?e(cache.error?.message||'No se pudo cargar el repositorio.'):'Cargando fuentes del curso…',cache.status==='error'?'warn':'info',cache.status==='error'?'alert':'clock')}${cache.status==='error'?UI.btn('Reintentar','courseKnowledgeReload',{kind:'sec'}):''}</div>`);
 const sources=cache.data?.sources||[];
 const rows=sources.map(source=>`<div class="li"><div class="grow"><div class="t">${e(source.title||source.reference||'Fuente sin título')} ${UI.tag(source.sourceStatus==='ARCHIVED'?'Archivada':'Activa',source.sourceStatus==='ARCHIVED'?'warn':'ok')}</div><div class="s">${e(source.type||'Documento')} · ${Number(source.chunkCount||0)} fragmentos · ${Number(source.consumerCount||0)} selecciones · ${e(source.reference||'Sin referencia')}${source.legacyTutorName?` · Cargada originalmente desde ${e(source.legacyTutorName)}`:''}</div>${renderSemanticIndex(source)}</div><div class="row" style="gap:6px;flex-wrap:wrap">${source.fileId?UI.tag('Archivo reutilizable','info'):''}${source.sourceStatus==='ARCHIVED'?UI.btn('Restaurar','courseSourceStatus',{size:'sm',kind:'sec',data:{id:source.id,status:'ACTIVE'}}):UI.btn('Archivar','courseSourceStatus',{size:'sm',kind:'sec',data:{id:source.id,status:'ARCHIVED'}})}</div></div>`).join('');
 return UI.page('Fuentes del curso',`Repositorio centralizado de «${e(sub.name)}». Cada tutor y taller elige sus propias fuentes sin duplicar archivos ni fragmentos.`,
  `<div class="row" style="margin-bottom:14px;gap:10px;flex-wrap:wrap"><div class="grow">${App.secSelector()}</div>${UI.btn('Configurar búsqueda','courseRetrievalPolicy',{kind:'sec'})}${UI.btn('Probar búsqueda','courseRetrievalCompare',{kind:'sec'})}${UI.btn('Actualizar estado','courseKnowledgeReload',{kind:'sec'})}${UI.btn('Recuperar incorporaciones','pedRecoverDocuments',{kind:'sec'})}${UI.btn('Añadir fuente','pedAddSrc',{kind:'pri',icon:'plus'})}</div>
   <div class="card">${UI.callout('El documento se extrae localmente, se guarda una sola vez por asignatura y no genera llamadas al LLM. La fuente solo queda disponible para nuevas selecciones después de que confirmes el contenido extraído. Archivar conserva los usos históricos.','info','info')}<div class="list">${rows||UI.empty('Aún no hay fuentes cargadas para este curso.')}</div></div>`);
}
function renderSemanticIndex(source){
 const index=source.semanticIndex,status=index?.status||'NOT_INDEXED';
 const labels={READY:'Búsqueda textual y semántica disponible',QUEUED:'Preparando búsqueda semántica',RUNNING:'Indexando significado',PAUSED:'Indexación pausada',CANCELLED:'Preparación cancelada; búsqueda textual disponible',FAILED:'Indexación pendiente de recuperación',NOT_INDEXED:'Búsqueda textual disponible'};
 const running=['QUEUED','RUNNING'].includes(status),done=Number(index?.completed||0),total=Number(index?.total||0);
 return `<div class="s" role="status" aria-live="polite">${e(labels[status]||status)}${running?` · ${done}/${total||'…'} fragmentos <progress aria-label="Avance de indexación semántica" value="${done}" max="${Math.max(total,1)}"></progress>`:''}</div>${source.verified&&source.sourceStatus!=='ARCHIVED'&&status!=='READY'?UI.btn(running?'Pausar indexación':status==='NOT_INDEXED'?'Preparar búsqueda semántica':'Reanudar indexación','courseSemanticIndex',{size:'sm',kind:'sec',data:{id:source.id,action:running?'pause':'index'}}):''}${running||status==='PAUSED'?UI.btn('Cancelar preparación','courseSemanticIndex',{size:'sm',kind:'sec',data:{id:source.id,action:'cancel'}}):''}`;
}
App.act('courseSemanticIndex',async el=>{
 el.disabled=true;
 try{await App.api.post('/api/v1/knowledge/subjects/'+encodeURIComponent(curSubId())+'/sources/'+encodeURIComponent(el.dataset.id)+'/semantic/'+el.dataset.action,{});await loadCourseSources(true);UI.toast(el.dataset.action==='cancel'?'Preparación cancelada. El documento y sus fragmentos se conservan.':el.dataset.action==='pause'?'Indexación pausada. La fuente conserva su búsqueda textual.':'Indexación local en cola. Puedes actualizar el estado sin volver a cargar el archivo.');}catch(err){UI.toast(err.message||'No se pudo actualizar la indexación.','err')}finally{el.disabled=false;}
});
App.act('courseRetrievalPolicy',()=>{
 const subjectId=curSubId(),settings=App.store.server.get(`course_knowledge_${S().session.tenantId}_${subjectId}`).data?.retrievalSettings;
 if(!settings)return UI.toast('Carga primero el repositorio.','err');const p=settings.policy;
 UI.modal({title:'Búsqueda del curso',submit:'Guardar configuración',body:`<p>Se aplica a nuevas sesiones de tutores y talleres. Las sesiones en curso conservan su configuración. Los documentos se comparten y la búsqueda semántica se procesa localmente.</p>
 ${UI.field('Método de búsqueda',UI.sel('strategy',[['LEXICAL_V1','Por palabras'],['HYBRID_V1','Por palabras y significado']],p.strategy))}
 ${UI.field('Preparar automáticamente nuevas fuentes confirmadas',UI.sel('autoIndex',[['true','Sí'],['false','No']],String(p.autoIndex)))}
 <details><summary>Ajustes de recuperación</summary>${UI.field('Máximo de fragmentos por consulta (1 a 6)',UI.input('maxChunks',p.maxChunks,{type:'number',min:1,max:6}))}${UI.field('Presupuesto de contexto (300 a 3000 tokens estimados)',UI.input('contextTokens',p.contextTokens,{type:'number',min:300,max:3000}))}<p>Si la búsqueda semántica no responde dentro de dos segundos, se consulta el índice textual. Los intentos, las pistas y las calificaciones no cambian.</p></details>`,onSubmit:async data=>{
  await App.api.put('/api/v1/knowledge/subjects/'+encodeURIComponent(subjectId)+'/retrieval-policy',{revision:settings.scope===subjectId?settings.revision:0,policy:{...p,strategy:data.strategy,autoIndex:data.autoIndex==='true',maxChunks:Number(data.maxChunks),contextTokens:Number(data.contextTokens)}});
  await loadCourseSources(true);UI.toast('Configuración guardada para nuevas sesiones.');
 }});
});
App.act('courseRetrievalCompare',()=>{
 const subjectId=curSubId();
 UI.modal({title:'Probar búsqueda en las fuentes del curso',wide:true,submit:'Comparar sin LLM',body:`<p>Compara los pasajes recuperados por palabras y por significado. Esta prueba no envía texto a DeepSeek ni modifica talleres, sesiones o notas.</p>${UI.field('Consulta',UI.input('query','',{req:true,maxlength:1000}))}<div id="retrieval-comparison" aria-live="polite"></div>`,onSubmit:async data=>{
  const result=document.getElementById('retrieval-comparison');result.textContent='Buscando en las fuentes autorizadas…';
  try{const response=await App.api.post('/api/v1/knowledge/subjects/'+encodeURIComponent(subjectId)+'/retrieval-compare',{query:data.query});
   result.innerHTML=['textual','hybrid'].map(key=>{
    const found=response[key],partial=found.reason==='PARTIAL_INDEX_COVERAGE',fallback=found.mode==='LEXICAL_FALLBACK';
    const title=key==='textual'?'Por palabras':fallback?'Por palabras · respaldo temporal':'Textual y por significado';
    const availability=partial?`${Number(found.coverage?.pendingSourceIds?.length||0)} fuente(s) aún se consultan por palabras mientras se prepara su búsqueda por significado. No necesitas volver a cargarlas.`:
     fallback?'La búsqueda por significado no está disponible temporalmente. Se muestran los resultados por palabras.':'';
    const empty=partial||fallback?'No hay coincidencias textuales suficientes. Vuelve a consultar cuando la búsqueda por significado esté disponible.':'No se encontró respaldo suficiente.';
    return `<section><h3>${title} · ${Number(found.elapsedMs)} ms</h3>${availability?`<p role="status">${availability}</p>`:''}${found.chunks.map(c=>`<article><b>${e(c.sourceTitle)}</b>${c.pageStart?` · página ${Number(c.pageStart)}`:''}<p>${e(c.content)}</p></article>`).join('')||`<p>${empty}</p>`}</section>`;
   }).join('');
  }catch(err){result.textContent=err.message||'No fue posible comparar. Puedes reintentar.';}return false;
 }});
});
App.reg('docente','knowledge',{label:'nav.knowledge',icon:'book',nav:1,order:4.5,mount(){loadCourseSources()},render:renderCourseKnowledge});
App.act('goCourseKnowledge',()=>{loadCourseSources();App.go('docente','knowledge')});
App.act('courseKnowledgeReload',()=>loadCourseSources(true));
App.act('courseSourceStatus',async el=>{
 const subjectId=curSubId();try{await App.api.patch('/api/v1/knowledge/subjects/'+encodeURIComponent(subjectId)+'/sources/'+encodeURIComponent(el.dataset.id)+'/status',{status:el.dataset.status});await loadCourseSources(true);UI.toast(el.dataset.status==='ARCHIVED'?'Fuente archivada; sus usos existentes se conservaron.':'Fuente restaurada para nuevas selecciones.')}catch(err){UI.toast(err.message||'No se pudo actualizar la fuente.','err')}
});

function curSubId(){return Q.sectionOfTeacher()?.subjectId||null}
function currentCurriculumScope(){
 const section=Q.sectionOfTeacher()||{},mode=curriculumOfferingMode||'LEGACY',offeringId=section.offeringId||section.offering_id||null;
 return {offeringMode:mode,...(mode==='LEGACY'?{}:{offeringId})};
}
function curriculumScopeParams(scope=currentCurriculumScope()){return new URLSearchParams({offeringMode:scope.offeringMode,...(scope.offeringId?{offeringId:scope.offeringId}:{})})}
function curriculumScopeBody(scope=currentCurriculumScope()){return {...scope}}
function curriculumScopeMatches(item,scope=currentCurriculumScope()){
 const offeringId=item.offeringId||item.offering_id||null;
 return (item.offeringMode||scope.offeringMode)===scope.offeringMode&&(scope.offeringMode==='LEGACY'?offeringId===null:offeringId===scope.offeringId);
}
function curriculumItems(collection,subjectId=curSubId()){const scope=currentCurriculumScope();return (S()[collection]||[]).filter(item=>item.subjectId===subjectId&&curriculumScopeMatches(item,scope))}
function sameCurriculumScope(a,b){return a?.offeringMode===b?.offeringMode&&(a?.offeringMode==='LEGACY'||a?.offeringId===b?.offeringId)}
function normalizeCurriculumLabel(text){return String(text||'').normalize('NFKC').trim().toLocaleLowerCase('es')}
function curriculumProposalRefs(proposal,kind){
 const source={competencies:['competencies','competencies','name'],concepts:['concepts','concepts','name'],objectives:['learningObjectives','objectives','text']}[kind];
 if(!source)return [];
 const [collection,proposalKey,labelKey]=source;
 const existing=curriculumItems(collection).map(row=>({ref:`existing:${row.id}`,label:`Existente · ${row[labelKey]||row.name||row.text}`}));
 const proposed=(proposal[proposalKey]||[]).map(row=>({ref:`new:${row.clientKey}`,label:`Propuesta · ${row[labelKey]||row.name||row.text}`}));
 return [...existing,...proposed];
}
function curriculumRefsForNames(proposal,kind,names=[]){
 const available=curriculumProposalRefs(proposal,kind),wanted=new Set((names||[]).map(normalizeCurriculumLabel));
 return available.filter(option=>wanted.has(normalizeCurriculumLabel(option.label.replace(/^(Existente|Propuesta) · /,'')))).map(option=>option.ref);
}
function curriculumProposalMultiField(proposal,kind,field,label,names=[]){
 const selected=new Set(curriculumRefsForNames(proposal,kind,names)),options=curriculumProposalRefs(proposal,kind);
 return `<label class="field"><span>${e(label)}</span><select data-field="${e(field)}" multiple size="${Math.max(3,Math.min(6,options.length||3))}">${options.map(option=>`<option value="${e(option.ref)}"${selected.has(option.ref)?' selected':''}>${e(option.label)}</option>`).join('')}</select><small class="mut">Opcional: selecciona cero, uno o varios elementos.</small></label>`;
}
function curriculumEvidence(item){
 if(item.origin==='MANUAL')return '<span class="tag info">Añadido por el docente</span>';
 const label=item.origin==='EXPLICIT'?'Explícito en el programa':'Inferido · validar';
 return `<span class="tag ${item.origin==='EXPLICIT'?'ok':'warn'}">${label}</span> <small class="mut">Confianza ${Math.round((Number(item.confidence)||0)*100)}%</small><div class="mut" style="font-size:11px;margin-top:3px">Evidencia: “${e(item.evidence||'Sin cita; revisar antes de aprobar')}”</div>`;
}
function renderCurriculumProposalItem(kind,item,proposal){
 const key=item.clientKey||`manual_${++curriculumImportKey}`;
 const title=kind==='competency'?'Competencia':kind==='concept'?'Concepto':kind==='objective'?'Objetivo de aprendizaje':'Criterio curricular';
 const competencyField=kind==='competency'?'':curriculumProposalMultiField(proposal,'competencies','competencyRefs','Competencias relacionadas',item.competencyNames||[]);
 const relationFields=kind==='objective'?curriculumProposalMultiField(proposal,'concepts','conceptRefs','Conceptos relacionados',item.conceptNames||[]):kind==='criterion'
  ?curriculumProposalMultiField(proposal,'objectives','objectiveRefs','Objetivos evaluados',item.objectiveTexts||[])+curriculumProposalMultiField(proposal,'concepts','conceptRefs','Conceptos evaluados',item.conceptNames||[])+curriculumProposalMultiField(proposal,'concepts','contextConceptRefs','Conceptos de contexto',item.contextConceptNames||[]):'';
 const textField=kind==='competency'
  ? `<label class="field"><span>Nombre</span><input data-field="name" data-in="pedSyncCompetencyName" value="${e(item.name||'')}" maxlength="255" required></label><label class="field"><span>Descripción observable</span><textarea data-field="description" rows="2" maxlength="12000">${e(item.description||'')}</textarea></label>`
  : kind==='concept'
   ? `<label class="field"><span>Concepto</span><input data-field="text" value="${e(item.name||'')}" maxlength="255" required></label><label class="field"><span>Descripción pedagógica</span><textarea data-field="description" rows="2" maxlength="12000">${e(item.description||'')}</textarea></label>`
   : `<label class="field"><span>${kind==='objective'?'Enunciado del objetivo':'Criterio observable'}</span><textarea data-field="text" rows="2" maxlength="4000" required>${e(item.text||'')}</textarea></label>`;
 return `<fieldset class="card curriculum-import-item" data-curriculum-kind="${kind}" data-client-key="${e(key)}" style="padding:10px 12px;margin:8px 0;border:1px solid #dbe2ef">
  <div class="row" style="gap:8px;margin-bottom:6px"><b>${title}</b>${curriculumEvidence(item)}<span class="sp"></span><button type="button" class="btn btn-sm btn-ghost" data-act="pedRemoveCurriculumItem" title="Quitar propuesta">Quitar</button></div>
  ${textField}${competencyField}${relationFields}
 </fieldset>`;
}
function curriculumProposalBody(importData){
 const proposal=importData.proposal;
 const list=(kind,items)=>items.map(item=>renderCurriculumProposalItem(kind,item,proposal)).join('')||'<div class="mut">No hay propuestas en esta categoría. Puedes añadirlas manualmente.</div>';
 const additional=(proposal.additionalInformation||[]).map(item=>`<div class="li"><div class="grow"><b>${e(item.label)}</b><div>${e(item.text)}</div><div>${curriculumEvidence(item)}</div></div></div>`).join('')||'<div class="mut">No se detectó información complementaria.</div>';
 const sourceRows=(proposal.sources||[]).map((source,index)=>`<div class="li curriculum-import-source" data-source-index="${index}"><div class="grow"><b>${e(source.kind==='COURSE_DOCUMENT'?'Documento del curso':'Fuente bibliográfica')}</b><label class="field"><span>Cita</span><input data-source-field="citation" value="${e(source.citation||'')}"></label><label class="field"><span>Evidencia y ubicación</span><input data-source-field="evidence" value="${e(source.evidence||'')}"></label><small class="mut">Confianza orientativa: ${Math.round(Number(source.confidence||0)*100)}% · ${e(source.origin||'EXPLICIT')}</small></div></div>`).join('')||'<div class="mut">No se detectaron fuentes explícitas.</div>';
 return `<div class="callout warn" style="margin-bottom:12px"><b>Revisión docente obligatoria.</b> Los elementos marcados “Inferido” son propuestas derivadas del contexto. Edita, quita o complementa lo necesario; nada se incorpora hasta que apruebes.</div>
  <div class="grid g2" style="gap:12px;margin-bottom:12px"><div class="card"><b>Resumen del programa</b><p>${e(proposal.summary||'Sin resumen generado.')}</p><div class="mut">Modelo: ${e(importData.model||'LLM')} · La respuesta se registró en el gateway institucional.</div></div><div class="card"><b>Información complementaria</b><div class="list">${additional}</div><small class="mut">Se conserva como contexto de revisión; el catálogo guarda competencias, conceptos, objetivos y criterios.</small></div></div>
  <section class="card"><div class="chead"><h4>Competencias propuestas</h4><span class="sp"></span><button type="button" class="btn btn-sm btn-sec" data-act="pedAddCurriculumItem" data-kind="competency">+ Añadir competencia</button></div><div id="ped-curriculum-competencies">${list('competency',proposal.competencies||[])}</div></section>
  <section class="card"><div class="chead"><h4>Conceptos</h4><span class="sp"></span><button type="button" class="btn btn-sm btn-sec" data-act="pedAddCurriculumItem" data-kind="concept">+ Añadir concepto</button></div><div id="ped-curriculum-concepts">${list('concept',proposal.concepts||[])}</div></section>
  <section class="card"><div class="chead"><h4>Objetivos de aprendizaje</h4><span class="sp"></span><button type="button" class="btn btn-sm btn-sec" data-act="pedAddCurriculumItem" data-kind="objective">+ Añadir objetivo</button></div><div id="ped-curriculum-objectives">${list('objective',proposal.objectives||[])}</div></section>
  <section class="card"><div class="chead"><h4>Criterios de logro</h4><span class="sp"></span><button type="button" class="btn btn-sm btn-sec" data-act="pedAddCurriculumItem" data-kind="criterion">+ Añadir criterio</button></div><div id="ped-curriculum-criteria">${list('criterion',proposal.criteria||[])}</div></section>
  <section class="card"><div class="chead"><h4>Fuentes del programa</h4><p>Revisa la cita. Una referencia no implica que el texto de la obra esté disponible para el tutor.</p></div><div class="list">${sourceRows}</div></section>
  <details class="card" style="margin-top:12px"><summary><b>Programa convertido a Markdown (.md)</b> · ${e(importData.fileName)}</summary><label class="field" style="margin-top:10px"><span>Contenido Markdown editable y descargable</span><textarea id="ped-import-markdown" data-field="markdownText" rows="12">${e(importData.markdownText||'')}</textarea></label><button type="button" class="btn btn-sm btn-sec" data-act="pedDownloadCurriculumMarkdown">Descargar .md</button></details>`;
}
function openCurriculumProposalReview(importData){
 for(const kind of ['competencies','concepts','objectives','criteria'])importData.proposal[kind]=(importData.proposal[kind]||[]).map((item,index)=>({...item,clientKey:item.clientKey||`${kind}_${Date.now().toString(36)}_${index}`}));
 UI.modal({title:'Revisar propuesta curricular del programa',submit:'Aprobar e incorporar al catálogo',xwide:true,importData,body:curriculumProposalBody(importData),onSubmit:async(_data,form)=>{
  const read=(kind)=>[...form.querySelectorAll(`[data-curriculum-kind="${kind}"]`)].map(item=>{
   const value=name=>item.querySelector(`[data-field="${name}"]`)?.value||'';
   const selected=name=>[...item.querySelector(`[data-field="${name}"]`)?.selectedOptions||[]].map(option=>option.value);
   return {clientKey:item.dataset.clientKey,competencyRefs:selected('competencyRefs'),conceptRefs:selected('conceptRefs'),objectiveRefs:selected('objectiveRefs'),contextConceptRefs:selected('contextConceptRefs'),text:value('text').trim(),name:value('name').trim(),description:value('description').trim()};
  });
  const competencies=read('competency').filter(x=>x.name).map(x=>({clientKey:x.clientKey,name:x.name,description:x.description}));
  const concepts=read('concept').filter(x=>x.text).map(x=>({clientKey:x.clientKey,competencyRefs:x.competencyRefs,text:x.text,description:x.description}));
  const objectives=read('objective').filter(x=>x.text).map(x=>({clientKey:x.clientKey,competencyRefs:x.competencyRefs,conceptRefs:x.conceptRefs,text:x.text}));
  const criteria=read('criterion').filter(x=>x.text).map(x=>({clientKey:x.clientKey,competencyRefs:x.competencyRefs,objectiveRefs:x.objectiveRefs,conceptRefs:x.conceptRefs,contextConceptRefs:x.contextConceptRefs,text:x.text}));
  const sources=[...form.querySelectorAll('.curriculum-import-source')].map(row=>{const source=importData.proposal.sources[Number(row.dataset.sourceIndex)]||{};return {kind:source.kind,citation:row.querySelector('[data-source-field="citation"]')?.value.trim()||'',evidence:row.querySelector('[data-source-field="evidence"]')?.value.trim()||'',confidence:Number(source.confidence||0)}}).filter(item=>item.kind&&item.citation&&item.evidence);
  const subjectId=curSubId();
  if(subjectId!==importData.subjectId||!sameCurriculumScope(importData.scope,currentCurriculumScope())){UI.toast('La materia, sección o período cambió mientras revisabas el programa. No se aplicó la propuesta; vuelve a cargarla desde el contexto actual.','err');return false}
  const result=await App.api.post('/api/v1/academic/subjects/'+encodeURIComponent(importData.subjectId)+'/curriculum/import/proposals',{...curriculumScopeBody(importData.scope),sourceFileId:importData.fileId,competencies,concepts,objectives,criteria,sources},{timeout:30000});
  await App.loadTeacherCurriculumContext(true);
  UI.toast(`Catálogo actualizado: ${result.createdCounts.competencies} competencias, ${result.createdCounts.concepts} conceptos, ${result.createdCounts.objectives} objetivos, ${result.createdCounts.criteria} criterios y ${result.createdCounts.sources||0} fuentes.`);
  return true;
 }});
}
async function waitForCurriculumImport(operationId,details,onProgress=()=>{}){
 const started=Date.now();let last={};
 while(Date.now()-started<12*60*1000){
  last=await App.api.get('/api/v1/authoring/curriculum-imports/'+encodeURIComponent(operationId),{timeout:15000});
  if(last.status==='READY_FOR_REVIEW')return last;
  if(last.status==='FAILED_RETRYABLE'||last.status==='FAILED_FINAL')throw Object.assign(new Error(last.errorMessage||'No se pudo completar la propuesta curricular. El documento y las partes confirmadas se conservaron.'),{code:last.errorCode,canRetry:last.canRetry,operationId});
  onProgress(`Procesando el documento completo · estado: ${last.stage||last.status}. Puedes cerrar esta ventana y reanudar la operación desde el catálogo.`);
  await new Promise(resolve=>setTimeout(resolve,2000));
 }
 throw Object.assign(new Error('La importación sigue ejecutándose. El documento y su progreso están guardados; puedes reanudarla desde el catálogo.'),{code:'CURRICULUM_IMPORT_STILL_RUNNING',operationId});
}
App.act('pedResumeCurriculumImport',async el=>{
 const subjectId=curSubId(),scope=currentCurriculumScope(),id=el.dataset.id||localGet(curriculumOperationKey(subjectId,scope));if(!id)return;
 try{
  let state=await App.api.get('/api/v1/authoring/curriculum-imports/'+encodeURIComponent(id),{timeout:15000});
  if(state.canRetry){state=await App.api.post('/api/v1/authoring/curriculum-imports/'+encodeURIComponent(id)+'/retry',{}, {timeout:15000});state=await waitForCurriculumImport(id,{subjectId,scope,fileId:state.fileId||''});}
  else if(state.status!=='READY_FOR_REVIEW')state=await waitForCurriculumImport(id,{subjectId,scope,fileId:state.fileId||''});
  if(subjectId!==state.subjectId||!sameCurriculumScope(scope,currentCurriculumScope()))throw new Error('La materia o período cambió. Selecciona el contexto correcto antes de revisar esta propuesta.');
  openCurriculumProposalReview({fileId:state.fileId,fileName:state.fileName||'programa-asignatura',markdownText:state.markdownText||'',proposal:state.proposal,model:state.model,scope,subjectId});
 }catch(err){UI.toast(err.message||'No se pudo reanudar la importación.','err')}
});
App.act('pedImportCurriculum',()=>UI.modal({title:'Importar programa de asignatura con IA',body:`<p>Sube el programa completo. Daniela propone competencias, conceptos, objetivos, criterios y fuentes para revisión docente.</p><label class="field"><span>Programa (PDF, Word, TXT o Markdown; máximo 5 MB)</span><input id="ped-curriculum-file" type="file" accept=".pdf,.docx,.txt,.md" required></label><div id="ped-curriculum-upload-status" class="mut">El documento se conserva completo. La propuesta no se guarda hasta que la apruebes.</div>`}));
App.act('pedAddCurriculumItem',el=>{
 const kind=el.dataset.kind,container=document.getElementById(`ped-curriculum-${kind==='competency'?'competencies':kind==='concept'?'concepts':kind==='objective'?'objectives':'criteria'}`);
 if(!container)return;
 const key=`manual_${Date.now().toString(36)}_${++curriculumImportKey}`,proposal=App.ui.modal?.importData?.proposal||{competencies:[]};
 const empty={clientKey:key,origin:'MANUAL',confidence:1,evidence:'',name:kind==='competency'?'Nueva competencia':'',text:'',description:'',competencyName:''};
 if(kind==='competency'){proposal.competencies.push(empty)}
 container.insertAdjacentHTML('beforeend',renderCurriculumProposalItem(kind,empty,proposal));
 if(kind==='competency')document.querySelectorAll('.catalog-competency-ref').forEach(select=>select.insertAdjacentHTML('beforeend',`<option value="new:${e(key)}">Propuesta · Nueva competencia</option>`));
});
App.act('pedSyncCompetencyName',el=>{
 const item=el.closest('.curriculum-import-item'),key=item?.dataset.clientKey,name=el.value.trim()||'Nueva competencia';if(!key)return;
 const proposal=App.ui.modal?.importData?.proposal;
 const entry=proposal?.competencies?.find(c=>c.clientKey===key);if(entry)entry.name=name;
 document.querySelectorAll('.catalog-competency-ref option').forEach(option=>{if(option.value===`new:${key}`)option.textContent=`Propuesta · ${name}`});
});
App.act('pedRemoveCurriculumItem',el=>{
 const item=el.closest('.curriculum-import-item');if(!item)return;
 if(item.dataset.curriculumKind==='competency'){
  const ref=`new:${item.dataset.clientKey}`;
  const proposal=App.ui.modal?.importData?.proposal;
  if(proposal)proposal.competencies=proposal.competencies.filter(c=>c.clientKey!==item.dataset.clientKey);
  document.querySelectorAll('.catalog-competency-ref').forEach(select=>{
   if(select.value===ref)select.value='';
   [...select.options].filter(option=>option.value===ref).forEach(option=>option.remove());
  });
 }
 item.remove();
});
App.act('pedDownloadCurriculumMarkdown',()=>{
 const text=document.getElementById('ped-import-markdown')?.value||'';if(!text.trim()){UI.toast('No hay Markdown para descargar.','err');return;}
 const blob=new Blob([text],{type:'text/markdown;charset=utf-8'}),url=URL.createObjectURL(blob),link=document.createElement('a');
 link.href=url;link.download=(App.ui.f.curriculumImport?.fileName||'programa-asignatura.docx').replace(/\.[^.]+$/,'')+'.md';link.click();URL.revokeObjectURL(url);
});
async function handleCurriculumProgramFile(file){
 if(!file)return;
 const status=document.getElementById('ped-curriculum-upload-status');
 const fileInput=document.getElementById('ped-curriculum-file');
 if(file.size>5*1024*1024){if(status)status.textContent='El archivo supera el límite de 5 MB.';UI.toast('El archivo supera el límite de 5 MB.','err');return;}
 const extension=(file.name.split('.').pop()||'').toLowerCase();
 if(!['pdf','docx','txt','md'].includes(extension)){if(status)status.textContent='Formato no admitido.';UI.toast('Usa un archivo PDF, DOCX, TXT o MD.','err');return;}
 const subjectId=curSubId(),subject=Q.subject(subjectId),scope=currentCurriculumScope();if(!subjectId||!subject){UI.toast('Selecciona una materia antes de importar.','err');return;}
 try{
  if(fileInput)fileInput.disabled=true;
  if(status)status.textContent='Subiendo el programa de forma segura…';
  const form=new FormData();form.append('file',file,file.name);
  const uploaded=await App.api.post('/api/v1/files/upload',form,{timeout:120000});
  if(!uploaded?.file?.id)throw new Error('El archivo no quedó disponible para analizar.');
  if(status)status.textContent='Creando una importación recuperable para leer todo el programa…';
  const operation=await App.api.post('/api/v1/authoring/curriculum-imports',{fileId:uploaded.file.id,subjectId,requestId:crypto.randomUUID(),...curriculumScopeBody(scope)},{timeout:30000});
  const opId=operation.id;localSet(curriculumOperationKey(subjectId,scope),opId);
  const result=await waitForCurriculumImport(opId,{subjectId,scope,fileId:uploaded.file.id},message=>{if(status)status.textContent=message});
  if(!sameCurriculumScope(scope,currentCurriculumScope())){UI.toast('La sección o el período cambió durante el análisis. La propuesta no se abrió ni se aplicó; vuelve a importar desde la sección actual.','err');return}
  const importData={operationId:opId,fileId:uploaded.file.id,fileName:file.name,markdownText:result.markdownText||'',proposal:result.proposal,model:result.model,scope,subjectId};
  App.ui.f.curriculumImport=importData;
  UI.close();
  openCurriculumProposalReview(importData);
 }catch(err){
  if(fileInput)fileInput.disabled=false;
  if(status)status.textContent=err?.message||'No se pudo procesar el programa. Revisa el proveedor LLM y vuelve a intentarlo.';
  UI.toast(err?.message||'No se pudo procesar el programa.','err');
 }
}
document.addEventListener('change',ev=>{
 if(ev.target&&ev.target.id==='ped-curriculum-file'&&ev.target.files&&ev.target.files[0]){const file=ev.target.files[0];ev.target.value='';handleCurriculumProgramFile(file)}
});
App.act('pedReloadTutorConfig',()=>loadTutorConfig(true));
App.act('pedTutorSelect',el=>loadTutorConfig(true,el.value));
App.act('pedSaveTutorDraft',async()=>{
 App.ui.f.pedTutorSaving=true;App.refresh();
 try{await saveTutorConfig({});}
 catch(err){UI.toast(err.message||'No se pudo guardar el borrador del tutor.','err')}
 finally{App.ui.f.pedTutorSaving=false;App.refresh()}
});
App.act('pedActivateTutor',async()=>{
 if(['PAUSED','ARCHIVED'].includes(activeTutorProfiles.find(x=>x.id===activeTutorId)?.status)){UI.toast('Reanuda o restaura el tutor antes de activarlo.','warn');return}
 if(App.ui.f.tutorConfigDirty){UI.toast('Guarda primero los cambios locales antes de activar una revisión.','warn');return}
 if(!activeTutorId||!activeTutorDraft?.revision)return;
 App.ui.f.pedTutorActivating=true;App.refresh();
 try{
  const id=curSubId(),readiness=await App.api.get('/api/v1/tutor/subjects/'+encodeURIComponent(id)+'/tutors/'+encodeURIComponent(activeTutorId)+'/readiness');
  if(!readiness.ready){UI.toast((readiness.blockers||[]).join(' ')||'Guarda una configuración válida antes de activar.','err');return}
  if(!window.confirm('Activar esta revisión para nuevas conversaciones de estudiantes? Las conversaciones abiertas conservarán su versión.'))return;
  const result=await App.api.post('/api/v1/tutor/subjects/'+encodeURIComponent(id)+'/tutors/'+encodeURIComponent(activeTutorId)+'/activate',{expectedRevision:Number(activeTutorDraft.revision),requestId:crypto.randomUUID()});
  await loadTutorConfig(true,activeTutorId);await loadTutorLibrary(true);UI.toast('Tutor activado en la versión '+result.profile.currentVersionNumber+'. No se modificaron conversaciones abiertas.');
 }catch(err){UI.toast(err.message||'No se pudo activar el tutor.','err')}
 finally{App.ui.f.pedTutorActivating=false;App.refresh()}
});
App.act('pedDiscardTutorDraft',async()=>{
 if(!activeTutorDraft?.revision||!window.confirm('Descartar únicamente los cambios pendientes? La versión activa y las conversaciones no cambiarán.'))return;
 try{await App.api.post('/api/v1/tutor/subjects/'+encodeURIComponent(curSubId())+'/tutors/'+encodeURIComponent(activeTutorId)+'/draft/discard',{expectedRevision:Number(activeTutorDraft.revision)});await loadTutorConfig(true,activeTutorId);UI.toast('Se descartó el borrador; la versión activa quedó intacta.');}
 catch(err){UI.toast(err.message||'No se pudo descartar el borrador.','err')}
});
function tutorPreviewBody(messages=[],notice='',processing=false){
 const transcript=messages.map(m=>`<div class="card" style="padding:10px 12px;margin:8px 0;${m.role==='student'?'background:#f3f0ff;margin-left:9%':'border-left:3px solid var(--pri);margin-right:9%'}">${m.role==='student'?'<b>Tú</b>':UI.danielaIdentity('tutor','Daniela · Tutor de prueba')}<div style="white-space:pre-wrap;margin-top:6px">${e(m.content)}</div></div>`).join('')||'<p class="mut">Escribe una pregunta para conversar con la copia del tutor.</p>';
 return `<div data-testid="subject-tutor-preview"><div class="callout info" role="status">Esta conversación usa la configuración guardada en el borrador y permanece aislada: no crea sesiones de estudiantes, intentos, ayudas, respuestas ni calificaciones.</div>${processing?`<div class="msg ai" role="status" aria-live="polite">${UI.danielaIdentity('thinking','Daniela está analizando tu mensaje…')}</div>`:''}<div style="max-height:38vh;overflow:auto;padding:4px" aria-live="polite">${transcript}</div>${notice?`<div class="callout warn" role="alert">${e(notice)}</div>`:''}<label class="field"><span>Mensaje para probar el tutor</span><textarea name="studentMessage" rows="3" maxlength="4000" placeholder="Escribe una duda de ejemplo…" required></textarea></label></div>`;
}
function tutorPreviewKey(subjectId,tutorId){const tenant=S().session.tenantId,actor=App.me('docente')?.id||'docente';return `subjectTutorPreview:v1:${tenant}:${actor}:${subjectId}:${tutorId}`}
App.act('pedTutorPreview',async()=>{
 if(['PAUSED','ARCHIVED'].includes(activeTutorProfiles.find(x=>x.id===activeTutorId)?.status)){UI.toast('Reanuda o restaura el tutor antes de probarlo.','warn');return}
 if(App.ui.f.tutorConfigDirty){UI.toast('Guarda primero el borrador para probar la revisión exacta.','warn');return}
 if(!activeTutorId)return;
 const subjectId=curSubId(),profileName=activeTutorProfiles.find(x=>x.id===activeTutorId)?.name||'Tutor';
 App.ui.f.pedTutorPreviewing=true;App.refresh();
 try{
  const storageKey=tutorPreviewKey(subjectId,activeTutorId);let opened,restoredMessages=[],resumeNotice='';
  const priorId=localGet(storageKey);
  if(priorId){
   try{
    const prior=await App.api.get('/api/v1/tutor/subjects/'+encodeURIComponent(subjectId)+'/tutors/'+encodeURIComponent(activeTutorId)+'/previews/'+encodeURIComponent(priorId));
    if(window.confirm('Hay una prueba guardada del tutor. ¿Quieres continuar esa conversación? Si eliges Cancelar, iniciaré una nueva prueba aislada.')){
     opened=prior.preview;restoredMessages=prior.messages||[];
     if((prior.turns||[]).some(turn=>turn.status==='UNKNOWN'||turn.status==='PENDING'))resumeNotice='Hay un turno sin resultado confirmado. No se reenviará automáticamente; puedes revisar el historial y cerrar esta prueba.';
    }else localStorage.removeItem(storageKey);
   }catch(err){try{localStorage.removeItem(storageKey)}catch{}if(err?.code!=='TUTOR_PREVIEW_EXPIRED')throw err}
  }
  if(!opened){opened=await App.api.post('/api/v1/tutor/subjects/'+encodeURIComponent(subjectId)+'/tutors/'+encodeURIComponent(activeTutorId)+'/previews',{});localSet(storageKey,opened.previewId)}
  const modal={title:`Probar borrador · ${profileName}`,wide:true,submit:'Enviar mensaje',previewId:opened.previewId,previewMessages:restoredMessages,
   submitDisabled:!!resumeNotice,body:tutorPreviewBody(restoredMessages,resumeNotice||`Copia fijada a la revisión ${Number(opened.draftRevision)}. La sesión vence en dos horas.`),
   onSubmit:async(data)=>{
    const message=String(data.studentMessage||'').trim();if(!message)return false;
    modal.previewMessages.push({role:'student',content:message});modal.submitDisabled=true;modal.body=tutorPreviewBody(modal.previewMessages,'',true);UI.renderOverlay();
    try{
     await App.api.post('/api/v1/tutor/subjects/'+encodeURIComponent(subjectId)+'/tutors/'+encodeURIComponent(activeTutorId)+'/previews/'+encodeURIComponent(modal.previewId)+'/turns',{requestId:crypto.randomUUID(),studentMessage:message},{timeoutProfile:'aiInteractive'});
     const recovered=await App.api.get('/api/v1/tutor/subjects/'+encodeURIComponent(subjectId)+'/tutors/'+encodeURIComponent(activeTutorId)+'/previews/'+encodeURIComponent(modal.previewId));
     modal.previewMessages=recovered.messages||[];modal.submitDisabled=false;modal.body=tutorPreviewBody(modal.previewMessages);UI.renderOverlay();
    }catch(err){
     try{const recovered=await App.api.get('/api/v1/tutor/subjects/'+encodeURIComponent(subjectId)+'/tutors/'+encodeURIComponent(activeTutorId)+'/previews/'+encodeURIComponent(modal.previewId));modal.previewMessages=recovered.messages||modal.previewMessages}catch{}
     modal.submitDisabled=true;modal.body=tutorPreviewBody(modal.previewMessages,'El turno no pudo confirmarse. No se reenvió automáticamente para evitar una llamada duplicada; cierra esta ventana sólo después de revisar el estado.');UI.renderOverlay();UI.toast(err.message||'No se pudo completar la prueba del tutor.','err');
    }
    return false;
   }};
  App.ui.f.tutorPreview=opened;UI.modal(modal);
 }catch(err){UI.toast(err.message||'No se pudo abrir una prueba aislada del tutor.','err')}
 finally{App.ui.f.pedTutorPreviewing=false;App.refresh()}
});
App.act('pedCreateTutor',()=>UI.modal({title:'Crear tutor general por materia',submit:'Crear tutor borrador',body:`${UI.field('Nombre visible para estudiantes',UI.input('name','',{req:true,ph:'Ej. Daniela · Álgebra básica'}))}${UI.field('Quién podrá verlo',UI.sel('audienceScope',[['ALL_SUBJECT','Toda la materia'],['SELECTED_STUDENTS','Solo estudiantes asignados']],'ALL_SUBJECT'))}<p>El perfil queda como borrador. Debes configurarlo y activarlo; si eliges estudiantes asignados, selecciónalos después en la biblioteca.</p>`,
 onSubmit:async d=>{if(!String(d.name||'').trim())return false;const result=await App.api.post('/api/v1/tutor/subjects/'+encodeURIComponent(curSubId())+'/tutors',{name:String(d.name).trim(),audienceScope:d.audienceScope});await loadTutorConfig(true,result.profile.id);await loadTutorLibrary(true);UI.toast('Tutor creado como borrador. Configura y prueba su política para activarlo.');return true}}));
function compOpts(){return curriculumItems('competencies').map(c=>[c.id,c.name])}

function curriculumRelationLabel(ids,col){
 const rows=curriculumItems(col),names=(ids||[]).map(id=>rows.find(row=>row.id===id)).filter(Boolean).map(row=>col==='competencies'?row.name:col==='concepts'?row.name:row.text);
 return names.length?names.map(name=>UI.tag(e(name),'gr')).join(' '):'—';
}
function curriculumMultiSelect(name,label,col,selected=[]){
 const values=new Set(selected||[]),rows=curriculumItems(col),options=rows.map(row=>{const id=e(row.id),text=e(col==='competencies'?row.name:col==='concepts'?row.name:row.text);return `<option value="${id}"${values.has(row.id)?' selected':''}>${text}</option>`}).join('');
 return UI.field(label,`<select name="${e(name)}" multiple size="${Math.max(3,Math.min(7,rows.length||3))}" aria-label="${e(label)}">${options}</select><small class="mut">Puedes dejarlo vacío o seleccionar varios elementos.</small>`);
}
function curriculumRevision(){const scope=currentCurriculumScope(),tenantId=S().session.tenantId,userId=App.me('docente')?.id||'';return Number(App.store.server.get(`teacher_curriculum_${tenantId}_${userId}_${curSubId()}:${scope.offeringId||'legacy'}:${scope.offeringMode}`).data?.revision||0)}

function editCurriculumButton(col,id){return UI.btn('Editar','pedEditCurriculum',{size:'sm',kind:'sec',data:{col,id}})}

App.act('pedEditCurriculum',el=>{
 const col=el.dataset.col,definition={
  competencies:{kind:'competencies',title:'Editar competencia'},
  concepts:{kind:'concepts',title:'Editar concepto'},
  learningObjectives:{kind:'objectives',title:'Editar objetivo de aprendizaje'},
   curriculumCriteria:{kind:'criteria',title:'Editar criterio curricular'}
 }[col];
 if(!definition)return;
 const item=curriculumItems(col).find(x=>x.id===el.dataset.id);
 if(!item){UI.toast('El elemento ya no está en este catálogo. Recarga la materia.','err');return}
 const subjectId=curSubId(),scope=currentCurriculumScope(),sectionId=Q.sectionOfTeacher()?.id;
 const tenantId=S().session.tenantId,userId=App.me('docente')?.id;
 const sameContext=()=>tenantId===S().session.tenantId&&userId===App.me('docente')?.id&&subjectId===curSubId()&&sameCurriculumScope(scope,currentCurriculumScope());
 const isCompetency=col==='competencies',isConcept=col==='concepts',isCriterion=col==='curriculumCriteria';
 const body=isCompetency
  ? UI.field('Nombre observable de la competencia',UI.input('name',item.name,{req:true}))+UI.field('Descripción y evidencia observable',UI.area('description',item.description||''))
  : (isConcept?UI.field('Nombre del concepto',UI.input('name',item.name,{req:true})):UI.field(isCriterion?'Criterio observable':'Enunciado del objetivo',UI.area('text',item.text,{req:true})))
    +curriculumMultiSelect('competencyIds','Competencias asociadas','competencies',item.competencyIds||[])
    +(isConcept?UI.field('Descripción pedagógica',UI.area('desc',item.desc||'')):'')
    +(col==='learningObjectives'?curriculumMultiSelect('conceptIds','Conceptos relacionados','concepts',item.conceptIds||[]):'')
    +(isCriterion?curriculumMultiSelect('objectiveIds','Objetivos que evalúa','learningObjectives',item.objectiveIds||[])+curriculumMultiSelect('conceptIds','Conceptos evaluados','concepts',item.conceptIds||[])+curriculumMultiSelect('contextConceptIds','Conceptos de contexto','concepts',item.contextConceptIds||[]):'');
 UI.modal({title:definition.title,submit:'Guardar cambios',submittingLabel:'Guardando…',body,onSubmit:async d=>{
  if(!sameContext()){UI.toast('La institución, la sesión, la materia o el período cambió. Abre de nuevo la edición desde el catálogo actual.','err');return false}
  const text=String(isCompetency||isConcept?d.name:d.text).trim();
  if(!text){UI.toast('Completa el texto antes de guardar.','err');return false}
   const payload={...curriculumScopeBody(scope),...(isCompetency?{name:text,description:String(d.description||'').trim()}:{text,expectedRevision:curriculumRevision(),
    competencyIds:d.competencyIds||[],...(isConcept?{}:col==='learningObjectives'?{conceptIds:d.conceptIds||[]}:
     {objectiveIds:d.objectiveIds||[],conceptIds:d.conceptIds||[],contextConceptIds:d.contextConceptIds||[]})}),
    ...(isConcept?{description:String(d.desc||'').trim()}:{} )};
  try{
   const result=await App.api.put('/api/v1/academic/subjects/'+encodeURIComponent(subjectId)+'/curriculum/'+definition.kind+'/'+encodeURIComponent(item.id),payload);
   if(!sameContext())return true;
    try{await App.loadTeacherCurriculumContext(true,sectionId)}catch{UI.toast('Cambios guardados. No se pudo actualizar la consulta; vuelve a cargar la materia.','warn');return true}
   UI.toast('Cambios guardados en el catálogo');return true;
  }catch(err){UI.toast(err.message||'No se pudieron guardar los cambios. Conservamos el formulario para que puedas reintentar.','err');return false}
 }});
});

App.act('pedAddComp',()=>UI.modal({title:'Nueva competencia (Competency)',submit:'Crear',body:`${UI.field('Nombre observable de la competencia',UI.input('name','',{req:true,ph:'Ej. Analizar y reformular retos de innovación'}))}${UI.field('Descripción y evidencia observable',UI.area('description','',{ph:'Qué demuestra el estudiante al desarrollar esta competencia…'}))}`,
 onSubmit:async d=>{if(!d.name.trim())return false;const subjectId=curSubId(),scope=currentCurriculumScope();try{const result=await App.api.post('/api/v1/academic/subjects/'+encodeURIComponent(subjectId)+'/curriculum/competencies',{...curriculumScopeBody(scope),name:d.name.trim(),description:(d.description||'').trim()});App.mutate(s=>{s.competencies.push({...result.competency,subjectId,...scope})});App.log('Creó competencia',d.name.trim());UI.toast('Competencia guardada en la materia');return true}catch(err){UI.toast(err.message||'No se pudo guardar la competencia','err');return false}}}));

App.act('pedDelComp',async el=>{
 const subjectId=curSubId(),scope=currentCurriculumScope();
 if(!window.confirm('Retirar esta competencia del catálogo de esta edición? Los registros históricos se conservarán.'))return;
 try{await App.api.del('/api/v1/academic/subjects/'+encodeURIComponent(subjectId)+'/curriculum/competencies/'+encodeURIComponent(el.dataset.id)+'?'+curriculumScopeParams(scope));App.mutate(s=>{s.competencies=s.competencies.filter(c=>c.id!==el.dataset.id)});UI.toast('Competencia retirada de esta edición; se conservó su historial.')}
 catch(err){UI.toast(err.message||'No se pudo retirar la competencia.','err')}
});
App.act('pedDelItem',async el=>{
 if(el.dataset.col==='tutorRules'){
  const removeIndex=Number(el.dataset.id.replace('active_rule_','')),rules=currentTutorConfig().tutorRules.filter((_,i)=>i!==removeIndex);activeTutorConfig={...currentTutorConfig(),tutorRules:rules};App.ui.f.tutorConfigDirty=true;App.refresh();return;
 }
 const kinds={concepts:'concepts',learningObjectives:'objectives',curriculumCriteria:'criteria'},kind=kinds[el.dataset.col],subjectId=curSubId();
 if(!kind)return;
 const scope=currentCurriculumScope();
 try{await App.api.del('/api/v1/academic/subjects/'+encodeURIComponent(subjectId)+'/curriculum/'+kind+'/'+encodeURIComponent(el.dataset.id)+'?'+curriculumScopeParams(scope));App.mutate(s=>{s[el.dataset.col]=(s[el.dataset.col]||[]).filter(x=>x.id!==el.dataset.id)});UI.toast('Elemento pedagógico retirado de esta edición; se conservó su historial')}
 catch(err){UI.toast(err.message||'No se pudo eliminar el elemento','err')}
});

App.act('pedAddConcept',()=>UI.modal({title:'Nuevo concepto (Concept)',submit:'Guardar',body:`
 ${UI.field('Nombre del concepto',UI.input('name','',{req:true,ph:'Ej. Fracción impropia'}))}
 ${curriculumMultiSelect('competencyIds','Competencias relacionadas','competencies',[])}
 ${UI.field('Descripción pedagógica',UI.area('desc','',{req:true}))}`,
 onSubmit:async d=>{if(!d.name.trim())return false;const subjectId=curSubId(),scope=currentCurriculumScope();try{await App.api.post('/api/v1/academic/subjects/'+encodeURIComponent(subjectId)+'/curriculum/concepts',{...curriculumScopeBody(scope),competencyIds:d.competencyIds||[],text:d.name.trim(),description:d.desc.trim()});await App.loadTeacherCurriculumContext(true);App.log('Creó concepto',d.name.trim());UI.toast('Concepto guardado en la materia');return true}catch(err){UI.toast(err.message||'No se pudo guardar el concepto','err');return false}}}));

App.act('pedAddObj',()=>UI.modal({title:'Nuevo objetivo de aprendizaje (LearningObjective)',submit:'Guardar',body:`
 ${UI.field('Enunciado del objetivo',UI.area('text','',{req:true,ph:'Qué debe lograr comprender y aplicar el estudiante…'}))}
 ${curriculumMultiSelect('competencyIds','Competencias relacionadas','competencies',[])}
 ${curriculumMultiSelect('conceptIds','Conceptos relacionados','concepts',[])}`,
 onSubmit:async d=>{if(!d.text.trim())return false;const subjectId=curSubId(),scope=currentCurriculumScope();try{await App.api.post('/api/v1/academic/subjects/'+encodeURIComponent(subjectId)+'/curriculum/objectives',{...curriculumScopeBody(scope),competencyIds:d.competencyIds||[],conceptIds:d.conceptIds||[],text:d.text.trim()});await App.loadTeacherCurriculumContext(true);UI.toast('Objetivo guardado en la materia');return true}catch(err){UI.toast(err.message||'No se pudo guardar el objetivo','err');return false}}}));

App.act('pedAddCrit',()=>UI.modal({title:'Nuevo criterio curricular (CurriculumCriterion)',submit:'Guardar',body:`
 ${UI.field('Criterio observable',UI.area('text','',{req:true,ph:'Describe qué evidencia puede observarse y juzgarse…'}))}
 ${curriculumMultiSelect('competencyIds','Competencias evaluadas directamente','competencies',[])}
 ${curriculumMultiSelect('objectiveIds','Objetivos que evalúa','learningObjectives',[])}
 ${curriculumMultiSelect('conceptIds','Conceptos cuya comprensión evalúa','concepts',[])}
 ${curriculumMultiSelect('contextConceptIds','Conceptos usados como contexto','concepts',[])}`,
 onSubmit:async d=>{if(!d.text.trim())return false;const subjectId=curSubId(),scope=currentCurriculumScope();try{await App.api.post('/api/v1/academic/subjects/'+encodeURIComponent(subjectId)+'/curriculum/criteria',{...curriculumScopeBody(scope),competencyIds:d.competencyIds||[],objectiveIds:d.objectiveIds||[],conceptIds:d.conceptIds||[],contextConceptIds:d.contextConceptIds||[],text:d.text.trim()});await App.loadTeacherCurriculumContext(true);UI.toast('Criterio curricular guardado');return true}catch(err){UI.toast(err.message||'No se pudo guardar el criterio','err');return false}}}));

App.act('pedSubKMode',async el=>{
 activeTutorConfig={...currentTutorConfig(),knowledgeMode:el.value};App.ui.f.tutorConfigDirty=true;const state=document.getElementById('tutor-dirty-state');if(state)state.textContent='Hay cambios sin guardar.';const save=document.querySelector('.tutor-savebar [data-act="pedSaveTutorDraft"]');if(save)save.disabled=false;
});
App.act('pedSourceToggle',async el=>{
 const ids=new Set(currentTutorConfig().knowledgeSourceIds);el.checked?ids.add(el.dataset.id):ids.delete(el.dataset.id);
 activeTutorConfig={...currentTutorConfig(),knowledgeSourceIds:[...ids]};App.ui.f.tutorConfigDirty=true;const state=document.getElementById('tutor-dirty-state');if(state)state.textContent='Hay cambios sin guardar.';const save=document.querySelector('.tutor-savebar [data-act="pedSaveTutorDraft"]');if(save)save.disabled=false;
});
App.act('pedConfigureTutor',()=>{
 const c=currentTutorConfig();UI.modal({title:'Configurar tutor de asignatura',submit:'Guardar configuración',body:`
 ${UI.field('Objetivo del acompañamiento',UI.area('objective',c.objective))}
 ${UI.field('Cómo debe interactuar Daniela',UI.area('interactionPolicy',c.interactionPolicy))}
 ${UI.field('Temas fuera de alcance',UI.area('outOfScope',c.outOfScope))}
 ${UI.field('Política de pistas',UI.area('hintsPolicy',c.hintsPolicy))}
 ${UI.field('Idioma',UI.sel('language',[['es','Español'],['en','English']],c.language))}`,
 onSubmit:d=>{saveTutorConfig(d).then(()=>UI.close()).catch(err=>UI.toast(err.message,'err'));return false}});
});

let documentOperation=null,documentPoll=null,documentPage=1,documentOffset=0,documentIssues=[],documentStarting=false;
const documentBase=()=>'/api/v1/knowledge/subjects/'+encodeURIComponent(documentOperation.subjectId)+'/ingestions/'+encodeURIComponent(documentOperation.id);
function documentMetadata(){return {title:String(document.getElementById('ped-src-title')?.value||'Fuente del curso').trim(),type:String(document.getElementById('ped-src-type')?.value||'').includes('PDF')?'PDF':'GUIDE',reference:String(document.getElementById('ped-src-ref')?.value||''),supersedesSourceId:document.getElementById('ped-src-supersedes')?.value||undefined};}
async function finishDocumentSource(sourceId){
 const ctx=documentOperation;
 if(ctx?.selectForTutor&&ctx.tutorId===activeTutorId&&ctx.subjectId===curSubId()){
  const ids=new Set(currentTutorConfig().knowledgeSourceIds||[]);ids.add(sourceId);await saveTutorConfig({knowledgeSourceIds:[...ids]});await loadTutorConfig(true,ctx.tutorId);
 }
 await loadCourseSources(true);clearTimeout(documentPoll);UI.close();UI.toast('Fuente guardada en el repositorio del curso.');
}
function showDocumentProgress(op){
 if(!document.getElementById('ped-src-msg')||!documentOperation)return;
 documentOperation={...documentOperation,...op};
 const requestedTotal=Number(op.totalUnits),hasTotalUnits=Number.isSafeInteger(requestedTotal)&&requestedTotal>0;
 const totalUnits=hasTotalUnits?requestedTotal:1;
 const requestedCompleted=Number(op.completedUnits);
 const completedUnits=Number.isSafeInteger(requestedCompleted)&&requestedCompleted>=0?Math.min(requestedCompleted,totalUnits):0;
 const safeTotal=e(String(totalUnits)),safeCompleted=e(String(completedUnits));
 const labels={QUEUED:'En cola para procesar',EXTRACTING:'Leyendo el documento',AWAITING_REVIEW:'Extracción completa: revisa el contenido',INDEXING:'Creando el índice del curso',COMPLETED:'Fuente lista'};
 const msg=document.getElementById('ped-src-msg');msg.setAttribute('role','status');msg.setAttribute('aria-live','polite');
 msg.textContent=op.status==='CANCELLED'?'Incorporación cancelada. El archivo original se conserva.':op.error||labels[op.stage]||op.stage;
 const progress=document.getElementById('ped-doc-progress');
 if(progress)progress.innerHTML=`<progress max="${safeTotal}" ${hasTotalUnits?`value="${safeCompleted}"`:''} aria-label="Páginas procesadas"></progress> ${hasTotalUnits?`${safeCompleted} de ${safeTotal} unidades leídas`:''}<div class="row" style="gap:8px;flex-wrap:wrap"><button type="button" class="btn btn-sec btn-sm" data-act="pedDocRefresh">Consultar estado</button>${op.canRetry?'<button type="button" class="btn btn-sec btn-sm" data-act="pedDocRetry">Reanudar desde el avance</button>':''}${op.canCancel?'<button type="button" class="btn btn-sec btn-sm" data-act="pedDocCancel">Cancelar procesamiento</button>':''}</div><p class="mut">Puedes cerrar esta ventana y recuperar la incorporación desde el repositorio.</p>`;
 const button=document.querySelector('#overlay form button[type="submit"]');if(button){button.disabled=!['AWAITING_REVIEW','COMPLETED'].includes(op.stage);button.textContent=op.stage==='INDEXING'?'Guardando e indexando…':'Guardar fuente en el curso';}
 clearTimeout(documentPoll);
 if(op.status==='COMPLETED'&&documentOperation.saving){finishDocumentSource(op.sourceId).catch(err=>UI.toast(err.message,'err'));return;}
 if(['PENDING','RUNNING'].includes(op.status))documentPoll=setTimeout(()=>refreshDocumentOperation(),1500);
}
async function refreshDocumentOperation(){
 const ctx=documentOperation;if(!ctx||!document.getElementById('ped-doc-progress'))return;
 try{const res=await App.api.get(documentBase(),{timeout:45000});if(ctx.id!==documentOperation?.id)return;showDocumentProgress(res.ingestion);
 if(res.ingestion.stage==='AWAITING_REVIEW'&&!document.getElementById('ped-src-content').value)await showDocumentPage(1,0);
 }catch(err){if(document.getElementById('ped-src-msg'))document.getElementById('ped-src-msg').textContent='No se pudo consultar el estado. El avance sigue guardado. '+err.message;}
}
async function showDocumentPage(page,offset=0){
 if(!documentOperation?.id)return;
 const res=await App.api.get(documentBase()+'/units?page='+page+'&offset='+offset,{timeout:45000});
 if(!document.getElementById('ped-src-content'))return;
 documentPage=page;documentOffset=offset;documentIssues=res.issues||[];
 const unit=res.unit,area=document.getElementById('ped-src-content');area.readOnly=true;area.value=unit?.text||'';
 const controls=document.getElementById('ped-doc-pages');if(controls)controls.innerHTML=`<div class="row" style="gap:8px;flex-wrap:wrap"><button type="button" class="btn btn-sec btn-sm" data-act="pedDocPrevious" ${page<=1?'disabled':''}>Anterior</button><label>${unit?.kind==='PAGE'?'Página':'Bloque'} <input id="ped-doc-page" type="number" min="1" max="${res.ingestion.totalUnits||1}" value="${page}" style="width:85px"></label><button type="button" class="btn btn-sec btn-sm" data-act="pedDocGo">Ir</button><span>de ${res.ingestion.totalUnits||'…'}</span><button type="button" class="btn btn-sec btn-sm" data-act="pedDocNext" ${page>=res.ingestion.totalUnits?'disabled':''}>Siguiente</button>${unit?.nextOffset!=null?'<button type="button" class="btn btn-sec btn-sm" data-act="pedDocMore">Ver siguiente parte de esta página</button>':''}</div>${documentIssues.length?`<p class="callout warn">Sin texto suficiente en: ${documentIssues.join(', ')}. Revisa el original: puede requerir OCR.</p><label><input type="checkbox" id="ped-doc-ack"> Revisé estas páginas y confirmo que son vacías o que su contenido no debe incorporarse. Si contienen información necesaria, cancela y aporta un documento con texto/OCR.</label>`:''}`;
 documentOperation.nextOffset=unit?.nextOffset;
 const confirm=document.getElementById('ped-src-confirm');if(confirm)confirm.disabled=false;
}
App.act('pedDocRefresh',refreshDocumentOperation);
App.act('pedDocPrevious',()=>showDocumentPage(Math.max(1,documentPage-1)));
App.act('pedDocNext',()=>showDocumentPage(documentPage+1));
App.act('pedDocGo',()=>showDocumentPage(Math.max(1,Math.min(documentOperation?.totalUnits||1,Number(document.getElementById('ped-doc-page')?.value)||1))));
App.act('pedDocMore',()=>showDocumentPage(documentPage,documentOperation.nextOffset||0));
for(const [name,action] of [['pedDocRetry','retry'],['pedDocCancel','cancel']])App.act(name,async()=>{try{const res=await App.api.post(documentBase()+'/'+action,{});showDocumentProgress(res.ingestion);}catch(err){UI.toast(err.message,'err');}});
App.act('pedRecoverDocuments',async()=>{
 try{const subjectId=curSubId(),res=await App.api.get('/api/v1/knowledge/subjects/'+encodeURIComponent(subjectId)+'/ingestions');
 UI.modal({title:'Incorporaciones de documentos',wide:true,body:(res.ingestions||[]).map(op=>`<div class="li"><div class="grow"><b>${e(op.metadata?.title||'Documento')}</b><div>${e(op.stage)} · ${op.completedUnits||0}/${op.totalUnits||'…'}</div></div><button type="button" class="btn btn-sec" data-act="pedResumeDocument" data-id="${e(op.id||'')}" data-file="${e(op.legacy?op.fileId:'')}" data-title="${e(op.metadata?.title||'')}" data-ref="${e(op.metadata?.reference||'')}">Abrir</button></div>`).join('')||'<p>No hay incorporaciones recientes.</p>'});
 }catch(err){UI.toast(err.message,'err');}
});
App.act('pedResumeDocument',async el=>{
 try{
 const subjectId=curSubId();const base='/api/v1/knowledge/subjects/'+encodeURIComponent(subjectId)+'/ingestions';
 const res=el.dataset.file?await App.api.post(base,{fileId:el.dataset.file,requestId:'recover-'+crypto.randomUUID(),metadata:{title:el.dataset.title,type:/\.pdf$/i.test(el.dataset.ref)?'PDF':'GUIDE',reference:el.dataset.ref}}):await App.api.get(base+'/'+encodeURIComponent(el.dataset.id));
 openCourseSourceModal();documentOperation={...res.ingestion,subjectId,selectForTutor:App.parse().key==='tutors',tutorId:activeTutorId};
 document.getElementById('ped-src-file-id').value=res.ingestion.fileId||'';
 document.getElementById('ped-src-title').value=res.ingestion.metadata?.title||'';document.getElementById('ped-src-ref').value=res.ingestion.metadata?.reference||'';
 document.getElementById('ped-src-supersedes').value=res.ingestion.metadata?.supersedesSourceId||'';
 showDocumentProgress(res.ingestion);if(res.ingestion.completedUnits)await showDocumentPage(1);
 }catch(err){UI.toast(err.message,'err');}
});

async function handlePedSourceFile(file){
 if(!file||documentStarting)return;
 if(documentOperation&&['PENDING','RUNNING','PAUSED'].includes(documentOperation.status)){UI.toast('Completa o cancela la incorporación actual antes de elegir otro archivo.','warn');return;}
 documentOperation=null;clearTimeout(documentPoll);
 const requestField=document.getElementById('ped-src-request-id');if(requestField)requestField.value='course-source-'+crypto.randomUUID();
 const name=file.name||'fuente.pdf',ext=(name.split('.').pop()||'').toLowerCase();
 const msg=document.getElementById('ped-src-msg'),titleInp=document.getElementById('ped-src-title'),refInp=document.getElementById('ped-src-ref');
 const typeSel=document.getElementById('ped-src-type'),contentArea=document.getElementById('ped-src-content');
 const fileIdInput=document.getElementById('ped-src-file-id'),badge=document.getElementById('ped-src-badge'),preview=document.getElementById('ped-src-chunks-preview');
 if(!/^(pdf|docx|txt|md)$/.test(ext)){UI.toast('Formato no admitido. Sube PDF, DOCX, TXT o Markdown.','err');return}
 if(file.size>(['txt','md'].includes(ext)?2:10)*1024*1024){UI.toast('El archivo supera el máximo permitido para su formato.','err');return}
 if(msg)msg.textContent='Subiendo archivo cifrado…';
 documentStarting=true;
 const submit=document.querySelector('#overlay form button[type="submit"]');if(submit)submit.disabled=true;
 try{
  const form=new FormData();form.append('file',file,file.name);
  const uploaded=await App.api.post('/api/v1/files/upload?courseSubjectId='+encodeURIComponent(curSubId()),form,{timeout:120000});
  const fileId=uploaded?.file?.id;if(!fileId)throw new Error('El servidor no confirmó el archivo.');
  if(uploaded.reused&&uploaded.courseSource){
   const selectForTutor=App.parse().key==='tutors';
   const existing=uploaded.courseSource;
   if(selectForTutor&&existing.status==='ACTIVE'){
    const ids=new Set(currentTutorConfig().knowledgeSourceIds||[]);ids.add(existing.id);
    await saveTutorConfig({knowledgeSourceIds:[...ids]});await loadTutorConfig(true,activeTutorId);
   }
   await loadCourseSources(true);UI.close();
   UI.toast(selectForTutor&&existing.status==='ACTIVE'?'La fuente ya estaba en el repositorio y se seleccionó para este tutor.':'El archivo ya existe en el repositorio del curso; no se creó otra copia.');
   return;
  }
  if(fileIdInput)fileIdInput.value=fileId;
  const cleanTitle=name.replace(/\.[^.]+$/,'').replace(/[_-]+/g,' ');
  if(titleInp&&!titleInp.value)titleInp.value=cleanTitle;
  if(refInp)refInp.value=name;
  if(typeSel)typeSel.value=ext==='pdf'?'Documento PDF':ext==='docx'?'Guía Word (.docx)':'Guía Markdown / Texto';
  if(msg)msg.textContent='Archivo recibido. Extrayendo texto localmente, sin llamar al LLM…';
  const subjectId=curSubId();
  const started=await App.api.post('/api/v1/knowledge/subjects/'+encodeURIComponent(subjectId)+'/ingestions',{fileId,requestId:document.getElementById('ped-src-request-id').value,metadata:documentMetadata()},{timeout:45000});
  documentOperation={...started.ingestion,subjectId,selectForTutor:App.parse().key==='tutors',tutorId:activeTutorId};
  if(started.ingestion.status==='COMPLETED'){await finishDocumentSource(started.ingestion.sourceId);return;}
  if(contentArea){contentArea.value='';contentArea.readOnly=true;}
  const confirm=document.getElementById('ped-src-confirm');if(confirm){confirm.checked=false;confirm.disabled=true;}
  showDocumentProgress(started.ingestion);

 }catch(error){if(msg)msg.textContent=error?.message||'No fue posible extraer el archivo. Puedes volver a intentarlo.';UI.toast(error?.message||'No fue posible procesar el documento.','err')}
 finally{documentStarting=false;if(submit&&!documentOperation){submit.disabled=false;submit.textContent=fileIdInput?.value?'Recuperar procesamiento':'Guardar fuente en el curso';}}
}

function openCourseSourceModal(){
 clearTimeout(documentPoll);documentOperation=null;documentPage=1;documentOffset=0;documentIssues=[];
 const selectForTutor=App.parse().key==='tutors',requestId=`course-source-${globalThis.crypto?.randomUUID?.()||Date.now()}`;
 const revisionOptions=[['','Nueva fuente'],...(S().knowledgeSources||[]).filter(s=>s.sourceStatus!=='ARCHIVED').map(s=>[s.id,`${s.title||s.reference||s.id} · revisión ${s.verified?'verificada':'pendiente'}`])];
 UI.modal({title:'Nueva fuente del repositorio del curso',submit:'Guardar fuente en el curso',wide:true,body:`
 <p class="mut">El archivo y sus fragmentos se guardan una sola vez. La extracción es local y no genera llamadas al LLM.</p>
 <div id="ped-src-drop" style="border:2px dashed var(--brand);background:#f8fafc;padding:16px;border-radius:8px;text-align:center;margin-bottom:14px">
  <div style="font-size:24px;margin-bottom:4px">📄 → 📝</div><b>PDF, Word (.docx), TXT o Markdown</b>
  <input type="file" id="ped-src-file" accept=".pdf,.docx,.txt,.md" style="display:none">
  <div class="row" style="justify-content:center;gap:10px;margin-top:10px"><button type="button" class="btn sm pri" data-act="pedSourcePickFile">📂 Seleccionar archivo…</button><span id="ped-src-badge" class="tag ok" style="display:none">Archivo listo</span></div>
  <div id="ped-src-msg" class="mut" style="margin-top:6px;font-size:12px">Consultando límites del curso…</div><div id="ped-doc-progress"></div>
 </div>
 ${UI.field('Título de la fuente',UI.input('title','',{id:'ped-src-title',req:true,ph:'Ej. Capítulo 4 · Problemas aplicados'}))}
 ${UI.field('Nueva revisión de una fuente existente (opcional)',UI.sel('supersedesSourceId',revisionOptions,'',{id:'ped-src-supersedes'}))}
 <div class="grid g2">${UI.field('Tipo',UI.sel('type',[['Documento PDF','Documento PDF'],['Guía Word (.docx)','Guía Word (.docx)'],['Guía Markdown / Texto','Guía Markdown / Texto'],['Repositorio','Repositorio institucional']],'Documento PDF',{id:'ped-src-type'}))}${UI.field('Archivo o referencia',UI.input('ref','',{id:'ped-src-ref',ph:'Guia_Ejercicios.pdf'}))}</div>
 <div id="ped-doc-pages"></div><p class="mut">La vista muestra texto extraído. Revisa el original si hay tablas, columnas, imágenes o páginas sin texto; la extracción no realiza OCR.</p>
 ${UI.field('Texto extraído para revisar o texto de la fuente',UI.area('content','',{id:'ped-src-content',rows:8,ph:'Carga un archivo para extraer el texto o pega aquí al menos 20 caracteres…'}))}
 <label class="check"><input type="checkbox" id="ped-src-confirm" name="confirmExtraction"> Revisé el contenido y confirmo que puede compartirse en el repositorio de esta asignatura.</label>
 <input type="hidden" name="fileId" id="ped-src-file-id"><input type="hidden" id="ped-src-request-id" value="${e(requestId)}"><div id="ped-src-chunks-preview" class="mut" style="font-size:12px;margin-top:8px"></div>`,
 onSubmit:d=>{
  if(documentStarting)return false;
  const savedFile=document.getElementById('ped-src-file-id')?.value;
  if(!documentOperation&&savedFile){
   documentStarting=true;const subjectId=curSubId();
   App.api.post('/api/v1/knowledge/subjects/'+encodeURIComponent(subjectId)+'/ingestions',{fileId:savedFile,requestId:document.getElementById('ped-src-request-id').value,metadata:documentMetadata()},{timeout:45000})
    .then(res=>{documentOperation={...res.ingestion,subjectId,selectForTutor,tutorId:activeTutorId};showDocumentProgress(res.ingestion);return refreshDocumentOperation();})
    .catch(err=>UI.toast(err.message,'err')).finally(()=>{documentStarting=false;});
   return false;
  }
  if(documentOperation){
   if(documentOperation.status==='COMPLETED'){finishDocumentSource(documentOperation.sourceId).catch(err=>UI.toast(err.message,'err'));return false;}
   if(documentOperation.stage!=='AWAITING_REVIEW'){UI.toast('Espera a que termine la extracción o consulta el estado.','warn');return false;}
   if(!document.getElementById('ped-src-confirm')?.checked){UI.toast('Confirma que revisaste el contenido.','warn');return false;}
   const ctx=documentOperation;const ack=document.getElementById('ped-doc-ack')?.checked?documentIssues:[];
   App.api.post(documentBase()+'/confirm',{manifestHash:ctx.manifestHash,acknowledgePages:ack,metadata:documentMetadata()},{timeout:45000}).then(res=>{if(documentOperation?.id===ctx.id){documentOperation.saving=true;showDocumentProgress(res.ingestion);}}).catch(err=>UI.toast(err.message,'err'));return false;
  }
  const content=String(d.content||'').trim();if(content.length<20){UI.toast('Añade o extrae al menos 20 caracteres.','err');return false}
  if(!document.getElementById('ped-src-confirm')?.checked){UI.toast('Confirma que revisaste el contenido antes de guardarlo.','err');return false}
  const subjectId=curSubId(),fileId=String(document.getElementById('ped-src-file-id')?.value||''),btn=document.querySelector('#overlay form button[type="submit"]');
  if(btn){btn.disabled=true;btn.textContent='Guardando fuente…'}
  const common={purpose:'course_knowledge',persistSource:true,confirmContentReview:true,subjectId,fileId:fileId||undefined,fileName:String(d.ref||'fuente.txt'),requestId:String(document.getElementById('ped-src-request-id')?.value||requestId),sourceTitle:String(d.title||'').trim(),sourceType:String(d.type||'').includes('PDF')?'PDF':String(d.type||'').includes('Repositorio')?'REPOSITORY':'GUIDE',sourceReference:String(d.ref||'').trim(),supersedesSourceId:String(d.supersedesSourceId||'').trim()||undefined};
  const save=fileId?App.api.post('/api/v1/authoring/parse-document',common,{timeout:180000}):App.api.post('/api/v1/knowledge/subjects/'+encodeURIComponent(subjectId)+'/sources',{title:common.sourceTitle,type:common.sourceType,reference:common.sourceReference,content,requestId:common.requestId,supersedesSourceId:common.supersedesSourceId});
  save.then(async result=>{
   const source=result.source||result;if(!source?.id&&!result.sourceId)throw new Error('El servidor no confirmó la fuente.');
   const sourceId=source.id||result.sourceId;
   if(selectForTutor){const ids=new Set(currentTutorConfig().knowledgeSourceIds||[]);ids.add(sourceId);await saveTutorConfig({knowledgeSourceIds:[...ids]});}
   await loadCourseSources(true);
   if(selectForTutor)await loadTutorConfig(true,activeTutorId);
   UI.close();UI.toast(result.sourceReused||source.reused?'La fuente ya existía; se reutilizó sin duplicarla.':'Fuente guardada en el repositorio del curso.');
  }).catch(err=>{if(btn){btn.disabled=false;btn.textContent='Guardar fuente en el curso'}UI.toast(err.message||'No se pudo guardar la fuente.','err')});
  return false;
 }});
 App.api.get('/api/v1/knowledge/subjects/'+encodeURIComponent(curSubId())+'/capabilities').then(res=>{const msg=document.getElementById('ped-src-msg');if(msg&&!documentOperation)msg.textContent='PDF/DOCX: 10 MB; TXT/Markdown: 2 MB. PDF: máximo '+res.documentPolicy.maxPdfPages+' páginas. Extracción local sin OCR.';}).catch(()=>{});
}
App.act('pedAddSrc',openCourseSourceModal);
App.act('pedSourcePickFile',()=>document.getElementById('ped-src-file')?.click());

document.addEventListener('change',ev=>{
 if(ev.target&&ev.target.id==='ctx-sec'&&['pedagogy','knowledge'].includes(App.parse().key)){setTimeout(()=>{if(App.parse().key==='knowledge')loadCourseSources(true);else Promise.all([App.loadTeacherCurriculumContext(true),App.loadWorkshopsData()]).catch(()=>{})},0)}
 if(ev.target&&ev.target.id==='ped-src-file'&&ev.target.files&&ev.target.files[0]){
  handlePedSourceFile(ev.target.files[0]);
  ev.target.value='';
 }
});
document.addEventListener('dragover',ev=>{
 const d=ev.target&&ev.target.closest&&ev.target.closest('#ped-src-drop');
 if(d){ev.preventDefault();d.style.background='#eff6ff'}
});
document.addEventListener('dragleave',ev=>{
 const d=ev.target&&ev.target.closest&&ev.target.closest('#ped-src-drop');
 if(d){d.style.background='#f8fafc'}
});
document.addEventListener('drop',ev=>{
 const d=ev.target&&ev.target.closest&&ev.target.closest('#ped-src-drop');
 if(d){
  ev.preventDefault();
  d.style.background='#f8fafc';
  if(ev.dataTransfer&&ev.dataTransfer.files&&ev.dataTransfer.files[0]){
   handlePedSourceFile(ev.dataTransfer.files[0]);
  }
 }
});

App.act('pedAddRule',()=>UI.modal({title:'Nueva regla pedagógica del tutor (TutorRule)',submit:'Guardar',body:`
 ${UI.field('Categoría',UI.sel('kind',[['Interacción','Interacción'],['Ayudas','Ayudas y pistas'],['Alcance','Límites de alcance'],['Retroalimentación','Retroalimentación']],'Interacción'))}
 ${UI.field('Regla',UI.area('rule','',{req:true,ph:'Ej. Nunca resolver el cálculo aritmético por el estudiante…'}))}`,
  onSubmit:d=>{if(!d.rule.trim())return false;activeTutorConfig={...currentTutorConfig(),tutorRules:[...currentTutorConfig().tutorRules,{kind:d.kind,rule:d.rule.trim()}]};App.ui.f.tutorConfigDirty=true;UI.close();App.refresh();return true}}));

App.act('pedViewPrompt',el=>{
 const w=Q.ws(el.dataset.id);if(!w)return;
 UI.modal({wide:true,title:'PromptSpecification · '+e(w.title),cancelLabel:'Cerrar',body:`
  <p class="mut">Generado automáticamente a partir de las entidades pedagógicas del taller (Fase 4 · §7):</p>
  <pre class="prompt">${e(App.buildPrompt(w.config))}</pre>`});
});
})();
