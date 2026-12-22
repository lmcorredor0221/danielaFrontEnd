/* Docente · Creador conversacional de tutorías (AuthoringAgent · §7.1, §26.8, §28.3): Conversación → Propuesta (TutorPrompt + EvaluatorPrompt + Rúbrica) → Prueba Dual (TutorSandbox + EvaluatorSandbox) → Publicación transaccional. */
(()=>{
const e=U.esc,S=()=>App.S(),Q=App.q,QS=App.QS,ws=()=>App.ws;
const CR=()=>S().creator;
let creatorContextEpoch=0,activeReading=null;
const creatorContextsBySection=new Map();
const creatorWorkspaceId=()=>U.uid('authoring_workspace');
const activeTeacherSectionPreferenceKey=()=>{
 const session=S().session||{};
 return `daniela_active_teacher_section_${session.tenantId||''}_${session.userId||''}`;
};
function readActiveTeacherSectionPreference(){
 try{return typeof sessionStorage!=='undefined'?sessionStorage.getItem(activeTeacherSectionPreferenceKey()):null}catch{return null}
}
function writeActiveTeacherSectionPreference(sectionId){
 try{if(typeof sessionStorage!=='undefined')sessionStorage.setItem(activeTeacherSectionPreferenceKey(),String(sectionId||''))}catch{}
}
function academicSectionContext(sectionId=CR()?.sectionId||Q.sectionOfTeacher()?.id||''){
 const section=Q.section(sectionId),session=S().session||{};
 return {tenantId:session.tenantId,userId:session.userId,sectionId:section?.id||sectionId||'',subjectId:section?.subjectId||'',periodId:section?.periodId||'',offeringId:section?.offeringId||null};
}
function creatorContextScope(c=CR()){
 const context=academicSectionContext(c?.sectionId);
 return [context.tenantId||'',context.userId||'',context.periodId||'',context.offeringId||'legacy',context.sectionId||''].join(':');
}
function creatorContextKey(c=CR()){
 return [creatorContextScope(c),c?.draftId||c?.workspaceId||'uninitialized'].join(':');
}
function captureCreatorContext(c=CR()){
 return {epoch:creatorContextEpoch,key:creatorContextKey(c)};
}
function creatorContextIsCurrent(owner){
 return !!owner&&owner.epoch===creatorContextEpoch&&owner.key===creatorContextKey(CR());
}
function captureCreatorWorkspaceContext(c=CR()){
 return {epoch:creatorContextEpoch,scope:creatorContextScope(c),workspaceId:c?.workspaceId||null};
}
function creatorWorkspaceContextIsCurrent(owner){
 const current=CR();
 return !!owner&&owner.epoch===creatorContextEpoch&&owner.scope===creatorContextScope(current)
  &&owner.workspaceId===current?.workspaceId;
}
function rememberCreatorSection(c=CR()){
 if(!c?.sectionId)return;
 creatorContextsBySection.set(creatorContextScope(c),{creator:U.clone(c),ui:{started:App.ui.f.crStarted,title:App.ui.f.crStartTitle,dirty:!!App.ui.f.crDirty,input:String(App.ui.f.crInput||'')},preparation:U.clone(App.ui.f.aiPreparation||null)});
}
function rememberSavedCreatorDraft(candidate,saved){
 const scope=creatorContextScope(candidate),snapshot=creatorContextsBySection.get(scope),cached=snapshot?.creator;
 if(cached?.workspaceId!==candidate.workspaceId||(cached.draftId||null)!==(candidate.draftId||null))return false;
 creatorContextsBySection.set(scope,{creator:{...cached,cfg:editorConfigFromApi(saved.config||candidate.cfg),title:saved.title||candidate.title,
  publication:U.clone(saved.publication||candidate.publication||{}),draftId:saved.id,revision:Number(saved.revision),draftStatus:saved.status,
  contentHash:saved.contentHash||null,approval:saved.approval||null,pedagogicalReviewState:saved.pedagogicalReviewState||'MISSING'},ui:{dirty:false,input:''}});
 return true;
}
function newCreatorWorkspace(sectionId=null){
 return {workspaceId:creatorWorkspaceId(),step:'proposal',qi:0,log:[],cfg:{creationMode:'MANUAL',evalMode:'Híbrida',minConfidence:75,lang:defaultLanguage()},title:'',sectionId,workshopId:null,sandbox:null,previewError:null,previewSession:null,done:null};
}
let confirmedDraftBase=null;
const deferredCandidateReviews=new Map();
function clearCreatorUiContext(){
 confirmedDraftBase=null;
 deferredCandidateReviews.clear();
 if(activeReading){clearTimeout(activeReading.timer);activeReading=null;if(App.ui.typing==='pdf')App.ui.typing=null}
 const flags=App.ui?.f;if(!flags)return;
 for(const key of Object.keys(flags))if(key.startsWith('cr')||key.startsWith('authoringGeneration'))delete flags[key];
 flags.aiPreparation=null;flags.workshopSourcesError=null;
 flags.authoringDraftsRequest=Number(flags.authoringDraftsRequest||0)+1;
 flags.authoringDraftsLoading=false;flags.authoringDraftsLoadingSubjectId=null;flags.authoringDraftsLoadingScopeKey=null;flags.authoringDraftsScopeKey=null;flags.authoringDraftsLoaded=false;flags.authoringDraftsError='';
 if(App.ui.typing==='creator')App.ui.typing=null;
}
function switchCreatorSection(sectionId){
 const nextSectionId=String(sectionId||'');if(!nextSectionId)return false;
 writeActiveTeacherSectionPreference(nextSectionId);
 const current=CR();if(current?.sectionId===nextSectionId&&S().ctx?.sectionId===nextSectionId)return false;
 rememberCreatorSection(current);
 creatorContextEpoch++;
 const scope=creatorContextScope({...current,sectionId:nextSectionId});
 const snapshot=creatorContextsBySection.get(scope),next=U.clone(snapshot?.creator||newCreatorWorkspace(nextSectionId));
 next.sectionId=nextSectionId;if(!next.workspaceId)next.workspaceId=creatorWorkspaceId();
 clearCreatorUiContext();
 if(snapshot?.ui){App.ui.f.crStarted=snapshot.ui.started;App.ui.f.crStartTitle=snapshot.ui.title;App.ui.f.crDirty=snapshot.ui.dirty;if(snapshot.ui.input)App.ui.f.crInput=snapshot.ui.input}
 if(snapshot?.preparation?.key===aiPrepContextKey(next)){
  const prep=App.ui.f.aiPreparation=U.clone(snapshot.preparation);
  prep.composing=false;prep.generating=false;
  if(next.pendingGenerationOperationId)App.ui.f.crPollLost=next.pendingGenerationOperationId;
  delete prep.progress;
 }
 App.mutate(state=>{state.ctx.sectionId=nextSectionId;state.creator=next},true);
 // A workspace swap is not a teacher edit. Restore its own dirty flag after App.mutate.
 App.ui.f.crDirty=!!snapshot?.ui?.dirty;
 if(App.ui.modal&&/autor[ií]a|borrador|generaci[oó]n|candidato/i.test(String(App.ui.modal.title||'')))UI.close(true);
 App.refresh();return true;
}
function invalidateCreatorContexts(){creatorContextEpoch++;creatorContextsBySection.clear();clearCreatorUiContext()}
App.creatorContext={capture:captureCreatorContext,isCurrent:creatorContextIsCurrent,switchSection:switchCreatorSection,invalidate:invalidateCreatorContexts};
const sectionSubject=()=>Q.sectionOfTeacher()?.subjectId||null;
const workshopSourcesCacheKey=(draftId=CR()?.draftId||null)=>App.store.scopedKey('workshop-sources',{...academicSectionContext(),draftId:draftId||'catalog'});
const sourceOwnerLabel=source=>source?.sourceOwner==='WORKSHOP'?'Documento de este taller':source?.sourceOwner==='SHARED'?'Documento compartido':'Repositorio del curso';
async function loadWorkshopSources(force=false,draftId=CR()?.draftId||null){
 const subjectId=sectionSubject();if(!subjectId)return;
 const owner=captureCreatorContext();
 const context=academicSectionContext(),key=workshopSourcesCacheKey(draftId),cached=App.store.server.get(key);
 if(!force&&['loading','success','error'].includes(cached.status))return;
 App.store.server.loading(key);
 try{
  const sourceQuery=new URLSearchParams(context.offeringId?{offeringId:context.offeringId}:{});
  const data=await App.api.get('/api/v1/knowledge/subjects/'+encodeURIComponent(subjectId)+'/sources'+(sourceQuery.size?'?'+sourceQuery:''));
  const draftData=draftId?await App.api.get('/api/v1/authoring/drafts/'+encodeURIComponent(draftId)+'/sources'):null;
  const byId=new Map();
  for(const x of data.sources||[])byId.set(x.id,{...x,subjectId:x.subjectId||subjectId,offeringId:x.offeringId||context.offeringId||null,ref:x.reference,chunkCount:x.chunkCount||0,sourceOwner:'COURSE'});
  for(const x of draftData?.sources||[])if(!byId.has(x.id))byId.set(x.id,{...x,subjectId:x.subjectId||subjectId,offeringId:x.offeringId||context.offeringId||null,ref:x.reference,chunkCount:x.chunkCount||0,sourceOwner:x.ownerDraftId===draftId?'WORKSHOP':'SHARED'});
  const sources=[...byId.values()];
  App.store.server.set(key,{sources});
  if(!creatorContextIsCurrent(owner)||sectionSubject()!==subjectId||academicSectionContext().offeringId!==context.offeringId)return;
  App.mutate(s=>{s.knowledgeSources=(s.knowledgeSources||[]).filter(x=>x.subjectId!==subjectId||String(x.offeringId||'')!==String(context.offeringId||'')).concat(sources)},true);
  delete App.ui.f.workshopSourcesError;
 }catch(error){App.store.server.error(key,error);if(creatorContextIsCurrent(owner)&&sectionSubject()===subjectId&&academicSectionContext().offeringId===context.offeringId)App.ui.f.workshopSourcesError=error?.message||'No se pudieron cargar fuentes';}
}
const editorSupportPlan=(phase,item)=>{
 const spec=item?.assessmentSpec||{},plan=item?.supportPlan||spec.supportPlan;
 const mode=item?.supportPlanMode||spec.supportPlanMode||(plan?(plan.type==='NONE'?'NONE':'CUSTOM'):'INHERIT');
 if(mode==='NONE')return null;
 if(mode==='CUSTOM')return plan?.type&&plan.type!=='NONE'?plan:null;
 return phase?.supportPlan?.questionIds?.includes(item?.id)?phase.supportPlan.plan:null;
};
const responseAttemptLabel=(cfg,item)=>{
 const policy=cfg?.responsePolicy;
 if(policy?.version!==2)return 'Política heredada';
 const override=item?.responsePolicyOverride?.maxAttemptsPerItem;
 return override==null?`Heredado · ${policy.maxAttemptsPerItem||8} respuestas`:`Personalizado · ${override} respuestas`;
};
const visualTypes=()=>((App.visualEngine&&App.visualEngine.TYPES)||[]).map(type=>Array.isArray(type)?{k:type[0],l:type[1]}:{k:type.k,l:type.l});
const contextHelpText=text=>/^(?:dame|muestra|pon|crea|inventa|hazme|haz|me puedes|podrias|puedes)\b.{0,60}\b(?:ejemplo|ejemplos|propuesta)\b|^(?:no entiendo|no se)\b.{0,80}\b(?:ejemplo|propuesta)\b|^(?:otro ejemplo|mas sencillo|mas simple|reformula|adaptalo a|en mi asignatura|con mi objetivo)\b/i.test(AuthoringFlow.normalize(text));
const contextualFields=['objective','prerequisites','outOfScope','interactionPolicy','explainWhen','hintsPolicy','maxHints','hintGenerationMode','effortTolerancePercent','feedbackPolicy','adaptationPolicy','evidencesToCollect','recheckExercise','achievementCriterion','evalMode','visualStyle','weight','exampleQ','exampleA','compIds','competencyIds','knowledgeSourceIds','rubricCriteria','curriculumFocus','phases'];
const configAliases={prereq:'prerequisites',interaction:'interactionPolicy',feedback:'feedbackPolicy',adapt:'adaptationPolicy',evidences:'evidencesToCollect',recheck:'recheckExercise',achievement:'achievementCriterion'};
function editorConfigFromApi(config){
 const result=U.clone(config||{});
 if(result.language!==undefined)result.lang=result.language;
 Object.entries(configAliases).forEach(([alias,canonical])=>{if(result[canonical]!==undefined&&result[alias]===undefined)result[alias]=result[canonical]});
 if(!Array.isArray(result.compIds)&&Array.isArray(result.competencyIds))result.compIds=[...result.competencyIds];
 return result;
}
App.authoringConfigForDisplay=editorConfigFromApi;
function candidateReviewIssues(op){
 const rows=[...(op?.candidate?.pedagogicalReview?.issues||[]),...(op?.progress?.authoringDiagnostics?.findings||[])];
 const seen=new Set();
 return rows.filter(issue=>{
  const key=[issue.code,issue.path,issue.message].map(value=>String(value||'')).join('|');
  if(seen.has(key))return false;seen.add(key);return true;
 });
}
function candidateIssueTarget(issue,candidate,op=null){
 const path=String(issue?.path||'');
 const match=path.match(/phases\[(\d+)\]\.items\[(\d+)\]/)||path.match(/phases\.(\d+)\.items\.(\d+)/),phaseMatch=path.match(/phases\[(\d+)\]\.supportPlan/);
 const candidatePi=Number(match?.[1]??phaseMatch?.[1]);if(!Number.isInteger(candidatePi))return null;
 const ii=match?Number(match[2]):null;let pi=candidatePi;
 if(op?.scope==='ITEM'&&op.targetPhaseIndex!=null&&Number.isInteger(Number(op.targetPhaseIndex))){pi=Number(op.targetPhaseIndex)}
 else if(op?.scope==='PHASES'&&op.targetPhaseIndex!=null&&Number.isInteger(Number(op.targetPhaseIndex)))pi=Number(op.targetPhaseIndex);
 if(match&&!candidate?.phases?.[candidatePi]?.items?.[ii])return null;
 if(!match&&!candidate?.phases?.[candidatePi])return null;
 const openAct=!match?'crPhaseSupport':/supportPlan|visualSupport/i.test(path)?'crItemSupport':/^(?:ASSESSMENT_SPEC_INVALID|ASSESSMENT_REQUIREMENT_INVALID|ITEM_ASSESSMENT_REQUIRED)$/.test(String(issue?.code||''))?'crItemAssessment':'crEditItem';
 return {pi,...(ii==null?{}:{ii}),openAct};
}
function targetPhase(cfg,target){
 const index=Number(target?.targetPhaseIndex);
 return Number.isInteger(index)&&index>=0?cfg?.phases?.[index]||null:null;
}
function targetItem(cfg,target){
 const phase=targetPhase(cfg,target),items=phase?.items||[];
 return target?.targetItemId?items.find(item=>item.id===target.targetItemId)||null:null;
}
function targetAffectedItems(cfg,target){
 const phaseIndex=Number(target?.targetPhaseIndex),phase=targetPhase(cfg,target);
 if(!phase||!['ITEM','PHASES'].includes(target?.scope)||target.scope==='ITEM'&&target.itemAction!=='REPLACE')return [];
 const before=phase.items||[],changed=new Set(target.scope==='ITEM'?[target.targetItemId]:before.map(item=>item.id).filter(Boolean));
 const activities=new Set((target.scope==='ITEM'?before.filter(item=>item.id===target.targetItemId):before)
  .map(item=>item.activityPlan?.activityId).filter(Boolean));
 const affected=[];
 for(const [pi,otherPhase] of (cfg.phases||[]).entries())for(const item of otherPhase.items||[]){
  if(pi===phaseIndex||changed.has(item.id))continue;
  const refs=[...(item.contextDependencyIds||[]),...(item.activityPlan?.prerequisiteActivityIds||[]),...(item.activityPlan?.preparation?.contextActivityIds||[])];
  const dependsOn=[...new Set(refs.filter(id=>changed.has(id)||activities.has(id)))];
  if(dependsOn.length)affected.push({itemId:item.id,phaseIndex:pi,dependsOn,item});
 }
 return affected;
}
function targetSummary(cfg,target,actualImpact=null){
 const phase=targetPhase(cfg,target),pi=Number(target?.targetPhaseIndex),phaseItems=phase?.items||[];
 if(!phase)return null;
 if(target.scope==='ITEM'){
  const item=targetItem(cfg,target),ii=item?phaseItems.indexOf(item):phaseItems.length;
  return {title:target.itemAction==='REPLACE'?`Reemplazar pregunta ${ii+1} de la fase ${pi+1}`:`Añadir una pregunta al final de la fase ${pi+1}`,
   phaseName:phase.name||`Fase ${pi+1}`,itemIndex:ii,questionCount:phaseItems.length,currentQuestion:item?.question||item?.prompt||item?.text||'',
   preserve:'Se conservan el título, la rúbrica, las demás fases y todas las preguntas fuera de este destino.'};
 }
 if(target.scope==='PHASES')return {title:`Regenerar las preguntas de la fase ${pi+1}`,phaseName:phase.name||`Fase ${pi+1}`,questionCount:phaseItems.length,
  preserve:'Se conservan el título, la rúbrica, las demás fases y la cantidad actual de preguntas de esta fase.'};
 return null;
}
function targetImpactRows(cfg,target,actualImpact=null){
 const rows=actualImpact?.affectedItems||targetAffectedItems(cfg,target);
 return rows.map(row=>{
  const item=row.item||(cfg.phases?.[Number(row.phaseIndex)]?.items||[]).find(value=>value.id===row.itemId);
  return {...row,item,phaseName:cfg.phases?.[Number(row.phaseIndex)]?.name||`Fase ${Number(row.phaseIndex)+1}`};
 });
}
function renderTargetSummary(cfg,target,{actualImpact=null,testId='authoring-target-summary'}={}){
 const summary=targetSummary(cfg,target,actualImpact);if(!summary)return '';
 const rows=targetImpactRows(cfg,target,actualImpact);
 return `<section class="callout info" data-testid="${e(testId)}"><b>Destino: ${e(summary.title)}</b><div>${e(summary.phaseName)} · ${summary.questionCount} pregunta(s) actuales.</div>${summary.currentQuestion?`<div data-testid="target-current-question">Pregunta seleccionada: ${e(summary.currentQuestion)}</div>`:''}<div data-testid="target-preserved-scope">${e(summary.preserve)}</div>
  <div style="margin-top:6px"><b>${actualImpact?'Dependencias detectadas en la propuesta':'Dependencias que podrían requerir revisión'}</b>${rows.length?`<ul style="margin:4px 0 0 20px">${rows.map(row=>`<li>${e(row.phaseName)} · ${e(row.item?.question||row.item?.prompt||row.itemId)}${row.dependsOn?.length?` (referencias: ${e(row.dependsOn.join(', '))})`:''}</li>`).join('')}</ul>`:'<div>No hay dependencias externas conocidas para este destino.</div>'}</div>
  ${actualImpact?.requiresAcknowledgement?'<div><b>Decisión requerida:</b> para aplicar, confirma que autorizas el cambio aunque esas preguntas dependientes necesiten revisión.</div>':''}</section>`;
}
function targetFromOperation(op,cfg=CR()?.cfg||{}){
 if(op?.targetPhaseIndex===null||op?.targetPhaseIndex===undefined)return null;
 const phaseIndex=Number(op.targetPhaseIndex);if(!['ITEM','PHASES'].includes(op?.scope)||!Number.isInteger(phaseIndex)||phaseIndex<0)return null;
 if(op.scope==='PHASES')return {scope:'PHASES',targetPhaseIndex:phaseIndex};
 const candidateItem=op.candidate?.phases?.flatMap(phase=>phase.items||[])[0]||op.candidate?.item||null;
 const existing=(cfg.phases?.[phaseIndex]?.items||[]).some(item=>item.id&&item.id===candidateItem?.id);
 return {scope:'ITEM',targetPhaseIndex:phaseIndex,itemAction:existing?'REPLACE':'ADD',...(existing?{targetItemId:candidateItem.id}:{})};
}
function apiConfigFromEditor(config){
 const result=U.clone(config||{});
 if(result.language===undefined&&result.lang!==undefined)result.language=result.lang;
 delete result.lang;
 Object.entries(configAliases).forEach(([alias,canonical])=>{if(result[alias]!==undefined){result[canonical]=result[alias];delete result[alias]}});
 if(Array.isArray(result.compIds))result.competencyIds=[...new Set(result.compIds)];
 else if(Array.isArray(result.competencyIds))result.compIds=[...new Set(result.competencyIds)];
 return result;
}
const stableValue=value=>Array.isArray(value)?value.map(stableValue):value&&typeof value==='object'?Object.fromEntries(Object.keys(value).sort().filter(k=>value[k]!==undefined).map(k=>[k,stableValue(value[k])])):value;
const stableJson=value=>JSON.stringify(stableValue(value));
function setCreatorActionProgress(stage,message,title='La plataforma está procesando',{busy=true,refresh=true,operationId=null,context=''}={}){
 App.ui.f.crActionProgress={stage,message,title,busy,operationId,context};
 if(refresh){App.refresh();return}
 const node=document.querySelector('[data-testid="creator-operation-progress"]');if(!node)return;
 node.dataset.stage=stage;node.setAttribute('aria-busy',String(busy));
 const titleNode=node.querySelector('[data-role="creator-operation-title"]'),messageNode=node.querySelector('[data-role="creator-operation-message"]'),contextNode=node.querySelector('[data-role="creator-operation-context"]'),spinner=node.querySelector('.authoring-generation-spinner');
 if(titleNode)titleNode.textContent=title;if(messageNode)messageNode.textContent=message;if(spinner)spinner.hidden=!busy;
 if(contextNode){contextNode.textContent=context;contextNode.hidden=!context}
 const cancel=node.querySelector('[data-testid="creator-cancel-generation"]');
 if(operationId&&busy){
  if(!cancel)node.insertAdjacentHTML('beforeend','<button type="button" class="btn btn-sm btn-danger" data-act="crStopFailedGeneration" data-testid="creator-cancel-generation">Cancelar y conservar</button>');
  const button=node.querySelector('[data-testid="creator-cancel-generation"]');button.dataset.operationId=operationId;button.setAttribute('aria-label','Cancelar generación y conservar avances');
 }else cancel?.remove();
}
function creatorActionProgress(){
 const p=App.ui.f.crActionProgress;if(!p)return '';
 const busy=p.busy!==false;
 if(activeReading&&p.stage.startsWith('DOCUMENT_'))return `<section class="creator-operation-progress d7-reading-progress" data-testid="creator-operation-progress" data-stage="${e(p.stage)}" role="region" aria-label="Lectura del documento">
   <span class="creator-operation-message" role="status" aria-live="polite"><small>Daniela · Importar archivo con IA</small><b data-role="creator-operation-title">${e(p.title)}</b>
   <span data-role="creator-operation-message">${e(p.message)}</span><progress aria-label="Secciones procesadas"></progress>
   <span data-role="creator-operation-context" ${p.context?'':'hidden'}>${e(p.context||'')}</span></span>
   <div class="d7-row"><button class="btn btn-sec" type="button" data-act="crCancelReading">Cancelar lectura</button></div></section>`;
 return `<div class="creator-operation-progress" data-testid="creator-operation-progress" data-stage="${e(p.stage)}" role="region" aria-label="Estado de generación del taller" aria-busy="${busy}">${busy?'<span class="authoring-generation-spinner" aria-hidden="true"></span>':''}<span class="creator-operation-message" role="status" aria-live="polite"><b data-role="creator-operation-title">${e(p.title)}</b><span data-role="creator-operation-message">${e(p.message)}</span><small data-role="creator-operation-context" ${p.context?'':'hidden'}>${e(p.context||'')}</small></span>${busy&&p.operationId?`<button type="button" class="btn btn-sm btn-danger" data-act="crStopFailedGeneration" data-operation-id="${e(p.operationId)}" data-testid="creator-cancel-generation" aria-label="Cancelar generación y conservar avances">Cancelar y conservar</button>`:''}</div>`;
}
function clearCreatorActionProgress(){delete App.ui.f.crActionProgress;document.querySelector('[data-testid="creator-operation-progress"]')?.remove()}
function selectedCatalogIds(kind,c){
 const key=kind==='comp'?'crSelectedCompIds':'crSelectedSourceIds';
 const existing=App.ui.f[key];
 const fromConfig=kind==='comp'?(c.cfg.compIds||c.cfg.competencyIds||[]):(c.cfg.knowledgeSourceIds||[]);
 if(!Array.isArray(existing)||App.ui.f[key+'For']!==QS[c.qi]?.id){App.ui.f[key]=[...fromConfig];App.ui.f[key+'For']=QS[c.qi]?.id}
 return App.ui.f[key];
}
async function persistAuthoringDraft(candidate){
 if(!App.api)throw new Error('El guardado de borradores no está disponible.');
 const section=Q.section(candidate.sectionId)||Q.sectionOfTeacher();
 if(!section?.subjectId)throw new Error('Selecciona una sección docente válida antes de guardar.');
 const content={title:candidate.title||'',subjectId:section.subjectId,...(typeof section.offeringId==='string'&&section.offeringId.trim()?{offeringId:section.offeringId.trim()}:{}),config:apiConfigFromEditor(candidate.cfg),publication:U.clone(candidate.publication||{})};
 const result=candidate.draftId
  ?await App.api.put('/api/v1/authoring/drafts/'+encodeURIComponent(candidate.draftId),{...content,expectedRevision:Number(candidate.revision)})
  :await App.api.post('/api/v1/authoring/drafts',content);
 const draft=result?.draft;
 if(!draft?.id||!Number.isInteger(Number(draft.revision)))throw new Error('El servidor no confirmó el guardado del borrador.');
 return draft;
}
function contextualSummary(c){
 const config={};const aliasFor=Object.fromEntries(Object.entries(configAliases).map(([alias,canonical])=>[canonical,alias]));for(const key of contextualFields){const value=c.cfg[key]===undefined&&aliasFor[key]?c.cfg[aliasFor[key]]:c.cfg[key];if(value===undefined)continue;
  if(typeof value==='string')config[key]=value.slice(0,240);
  else if(typeof value==='number'&&Number.isFinite(value))config[key]=value;
  else if(['compIds','competencyIds','knowledgeSourceIds'].includes(key)&&Array.isArray(value))config[key]=value.slice(0,12);
  else if(key==='rubricCriteria'&&Array.isArray(value))config[key]=value.slice(0,6).map(item=>({id:item.id,name:String(item.name||'').slice(0,100),desc:String(item.desc||item.description||'').slice(0,120),weight:item.weight}));
  else if(key==='curriculumFocus'&&value&&typeof value==='object')config[key]={competencyIds:(value.competencyIds||[]).slice(0,12),learningObjectiveIds:(value.learningObjectiveIds||[]).slice(0,16),conceptIds:(value.conceptIds||[]).slice(0,16),curriculumCriterionIds:(value.curriculumCriterionIds||[]).slice(0,16)};
  else if(key==='phases'&&Array.isArray(value))config[key]=value.slice(0,8).map(phase=>({name:String(phase.name||'').slice(0,60),learningGoal:String(phase.learningGoal||'').slice(0,100),difficultyBand:phase.difficultyBand||'',items:(Array.isArray(phase.items)?phase.items:[]).slice(0,5).map(item=>({id:item.id,question:String(item.question||item.prompt||item.text||'').slice(0,140),scenario:String(item.scenario||'').slice(0,120),learningPurpose:String(item.learningPurpose||item.activityPlan?.purpose||'').slice(0,50),expectedEvidence:String(item.expectedEvidence||item.activityPlan?.evidenceUnits?.[0]?.description||'').slice(0,60),activityPlan:item.activityPlan?{activityId:item.activityPlan.activityId,role:item.activityPlan.role,cognitiveOperation:String(item.activityPlan.cognitiveOperation||'').slice(0,55),criterionIds:(item.activityPlan.criterionIds||[]).slice(0,5),evidenceIds:(item.activityPlan.evidenceUnits||[]).slice(0,3).map(unit=>unit.id)}:null,curriculum:item.curriculum||{},visualSupport:item.visualSupport||null,hints:(Array.isArray(item.hints)?item.hints:[]).slice(0,1).map(h=>String(h).slice(0,45))}))}));
 }
 config.language=contentLanguage(c.cfg);
 return {title:String(c.title||'').slice(0,180),config};
}
async function askContextual(action,message){
 const c=CR(),q=QS[c.qi];if(!q||!sectionSubject())return;
 if(!validSettings(c)||!validSources({knowledgeMode:workshopMode(c.cfg),knowledgeSourceIds:c.cfg.knowledgeSourceIds},authorizedSources(c)))return;
 const subjectId=sectionSubject(),draftId=c.draftId||null,revision=c.revision||null,questionId=q.id;
 const owner=captureCreatorContext(),active=conversationQuestion(c);
 const contextStamp=JSON.stringify([contextualSummary(c),planLine(planFor(c)),active?.item.id,active?.number,active?.item.question]);
 // Give the existing turn endpoint the visible question, even beyond its compact phase limit.
 // Only the public statement is used. Keep the teacher's original message for retry.
 const focus=active?`P${active.number} · ${String(active.item.question||active.item.q||active.item.prompt||'').slice(0,300)}`:'';
 const recent=c.log.slice(focus?-5:-6).map(item=>({role:item.r==='me'?'teacher':'daniela',content:String(item.t||'').replace(/<[^>]*>/g,' ').slice(0,500)}));
 if(focus)recent.push({role:'teacher',content:'Pregunta activa del taller · '+focus});
 const plan=planFor(c);if(plan?.count||plan?.minutes){if(recent.length===6)recent.shift();recent.unshift({role:'teacher',content:planLine(plan)})}
 const request={subjectId,questionId,action,message:String(message||'').slice(0,1200),requestId:globalThis.crypto?.randomUUID?.()||`authoring-${Date.now()}-${Math.random().toString(36).slice(2)}`,
  currentDraft:contextualSummary(c),recentMessages:recent,
  knowledgeSourceIds:Array.isArray(c.cfg.knowledgeSourceIds)?c.cfg.knowledgeSourceIds.slice(0,12):[]};
 if(draftId){request.draftId=draftId;request.expectedRevision=revision}
 App.ui.f.crSending=true;App.ui.f.crInput='';App.ui.typing='creator';
 App.mutate(state=>{state.creator.log.push({r:'me',t:String(message),safeText:true})},true);App.refresh();
 try{
  const result=await App.api.post('/api/v1/authoring/turn',request,{timeout:30000});
  const now=CR();
  if(!now||now.qi>=QS.length||QS[now.qi]?.id!==questionId||sectionSubject()!==subjectId||(now.draftId||null)!==draftId||(now.revision||null)!==revision)return;
  if(!creatorContextIsCurrent(owner))return;
  const current=conversationQuestion(now);
  if(JSON.stringify([contextualSummary(now),planLine(planFor(now)),current?.item.id,current?.number,current?.item.question])!==contextStamp){App.mutate(state=>{state.creator.log.push({r:'ai',t:'El contenido del taller cambió mientras preparaba la orientación. Vuelve a pedirla para usar el contexto actualizado.',safeText:true})});return}
  App.mutate(state=>{state.creator.log.push({r:'ai',t:result.reply||'No pude preparar una orientación.',safeText:true,contextual:true,
   questionId, suggestedValue:result.suggestedValue||null,source:result.source||'catalog_fallback',intent:result.intent})});
 }catch(error){
  const now=CR();if(creatorContextIsCurrent(owner)&&now&&now.qi<QS.length&&QS[now.qi]?.id===questionId&&sectionSubject()===subjectId&&(now.draftId||null)===draftId&&(now.revision||null)===revision){
   const status=Number(error?.status)||0,code=String(error?.code||'').slice(0,40);
   const reason=code==='TIMEOUT'?'La solicitud superó el tiempo de espera.':status===0?'No hay conexión con el servidor de ayuda.':status===401?'La sesión pudo expirar; vuelve a ingresar.':status===404?'El servidor no encontró esta función; puede faltar actualizar el servicio.':status>=500?'El servidor tuvo un error temporal.':'No se pudo procesar la solicitud.';
   const messageText=action==='EXAMPLE'?'No pude generar un ejemplo adaptado.':'No pude consultar la ayuda contextual.';
   const diagnostic=code?` (${code}${status?` · HTTP ${status}`:''})`:'';
   const failure=`${messageText} ${reason} Conservé tu consulta para que puedas reintentar.${diagnostic}`;
   App.ui.f.crInput=String(message);App.mutate(state=>{state.creator.log.push({r:'ai',t:failure,safeText:true,contextual:true})});
   UI.toast(`${messageText} ${reason}`,'warn');
  }
 }finally{
  if(creatorContextIsCurrent(owner)){
   App.ui.f.crSending=false;App.ui.typing=null;App.refresh();
  }
 }
}
let authoringQuestionsLoadPromise=null;
async function loadAuthoringQuestions(force=false,initializeWorkspace=true){
 if(!App.api||typeof App.api.get!=='function')return;
 if(authoringQuestionsLoadPromise)return authoringQuestionsLoadPromise;
 if(!force&&App.ui.f.authoringQuestionsLoaded)return;
 App.ui.f.authoringQuestionsLoading=true;App.ui.f.authoringQuestionsError='';
 const pending=(async()=>{
  try{
   const result=await App.api.get('/api/v1/authoring/questions');
   const rows=Array.isArray(result?.questions)?result.questions:[];
   if(rows.length!==21||rows.some(row=>!row.id||!row.questionText||!row.purpose||!row.expectedFormat))throw new Error('El catálogo de preguntas guía está incompleto.');
   App.QS.splice(0,App.QS.length,...rows.map(row=>({...row,k:row.id,q:row.questionText,ex:row.example,
    kind:row.kind==='competencies'?'comp':row.kind,
    num:row.id==='hintsPolicy'?'maxHints':row.id==='effortTolerancePercent'?'effortTolerancePercent':row.id==='weight'?'weight':undefined})));
   App.ui.f.authoringQuestionsLoaded=true;
   if(initializeWorkspace&&CR()&&CR().step==='chat'&&!CR().log.length)init();
  }catch(error){App.ui.f.authoringQuestionsError=error?.message||'No se pudo cargar la guía.'}
  finally{App.ui.f.authoringQuestionsLoading=false;App.refresh()}
 })();
 authoringQuestionsLoadPromise=pending;
 try{await pending}finally{if(authoringQuestionsLoadPromise===pending)authoringQuestionsLoadPromise=null}
}
async function loadAuthoringDrafts(refresh=true,force=false){
 if(!App.api||typeof App.api.get!=='function')return;
 const context=academicSectionContext(),subjectId=context.subjectId;if(!subjectId)return;
 const owner=captureCreatorContext(),scopeKey=App.store.scopedKey('authoring-drafts',context);
 if(App.ui.f.authoringDraftsLoading&&App.ui.f.authoringDraftsLoadingScopeKey===scopeKey)return;
 if(!force&&App.ui.f.authoringDraftsLoaded&&App.ui.f.authoringDraftsScopeKey===scopeKey)return;
 const request=Number(App.ui.f.authoringDraftsRequest||0)+1;App.ui.f.authoringDraftsRequest=request;
 App.ui.f.authoringDraftsLoading=true;App.ui.f.authoringDraftsLoadingScopeKey=scopeKey;
 try{
  const query=new URLSearchParams({subjectId,...(context.offeringId?{offeringId:context.offeringId}:{})});
  const result=await App.api.get('/api/v1/authoring/drafts?'+query);
  if(request!==App.ui.f.authoringDraftsRequest||!creatorContextIsCurrent(owner)||academicSectionContext().offeringId!==context.offeringId)return;
  App.ui.f.authoringDrafts=(result?.drafts||[]).filter(d=>d.status!=='PUBLISHED'&&d.subjectId===subjectId&&String(d.offeringId||'')===String(context.offeringId||''));
  App.ui.f.authoringDraftsScopeKey=scopeKey;App.ui.f.authoringDraftsError='';
 }catch(error){if(request===App.ui.f.authoringDraftsRequest&&creatorContextIsCurrent(owner)){App.ui.f.authoringDraftsError=error?.message||'No se pudieron cargar los borradores.';App.ui.f.authoringDraftsScopeKey=scopeKey}}
 finally{if(request===App.ui.f.authoringDraftsRequest){App.ui.f.authoringDraftsLoading=false;App.ui.f.authoringDraftsLoadingScopeKey=null;App.ui.f.authoringDraftsLoaded=true}}
 if(refresh&&typeof App.refresh==='function')App.refresh();
}
const activeCompetencies=()=>App.authoringCurriculumCatalog()?.competencies||[];
const competencyName=id=>activeCompetencies().find(row=>row.id===id)?.name||'Sin verificar';
const materialName=id=>authorizedSources(CR()).find(row=>row.id===id)?.title||'Sin verificar';
const fmtV=(q,c)=>q.k==='compIds'?((c.compIds||c.competencyIds||[]).map(id=>competencyName(id)).join(', ')||(c.competencyNames||[]).join(', ')):q.k==='sources'?((c.knowledgeSourceIds||[]).map(id=>materialName(id)).join(', ')||(c.knowledgeMode==='STRICT_DOCS'?'Pendiente: requiere fuentes':c.knowledgeMode==='HYBRID'?'Sin fuentes seleccionadas (opcionales)':'No requeridas (Solo IA)')):q.k==='visualStyle'?(c.visualStyle||(()=>{const phases=c.phases||[],items=phases.flatMap(phase=>(phase.items||[]).map(item=>({phase,item})));const decided=items.length>0&&items.every(({phase,item})=>{const spec=item.assessmentSpec||{},plan=item.supportPlan||spec.supportPlan,mode=item.supportPlanMode||spec.supportPlanMode||(plan?(plan.type==='NONE'?'NONE':'CUSTOM'):'INHERIT');return mode==='NONE'||(mode==='CUSTOM'&&!!editorSupportPlan(phase,item))||(mode==='INHERIT'&&!!editorSupportPlan(phase,item))});return decided?'Decidido por pregunta':'Pendiente de revisar'})()):q.kind==='rubric'?(c.rubricCriteria||[]).map(row=>`${row.name||'Criterio'} ${row.weight||0}%`).join('; '):q.k==='example'?(c.exampleQ?`${c.exampleQ} → ${c.exampleA}`:''):q.k==='title'?CR().title:q.k==='weight'?(CR().publication?.weight??c.weight):c[q.k]??c[q.field];
const ready=()=>{
 const c=CR();
 if(!c)return false;
 if(c.cfg.creationMode==='MANUAL') return !!(c.title && c.cfg.phases && c.cfg.phases.length && c.cfg.phases.some(p=>p.items&&p.items.length));
 return !!(c.cfg.objective&&c.cfg.exampleQ&&c.cfg.exampleA) || !!(c.title && c.cfg.phases && c.cfg.phases.length);
};
function init(){
 let c=CR(),activeSection=Q.sectionOfTeacher();
 if(activeSection&&c.sectionId!==activeSection.id){switchCreatorSection(activeSection.id);c=CR()}
 if(!c.workspaceId)c.workspaceId=creatorWorkspaceId();
 if(!c.draftId&&!c.cfg.lang&&!c.cfg.language)c.cfg.lang=defaultLanguage();
  if(c.draftId===undefined)c.draftId=null;
 if(!c.cfg.creationMode)c.cfg.creationMode='MANUAL';
 if(!QS.length)return;
 if(!c.log.length){
  c.log.push({r:'ai',t:`Hola ${e(App.me('docente').name.split(' ')[0])}. Cuéntame tu idea. Puedes preguntar, guardar una respuesta o saltar un paso y volver al editor en cualquier momento.`},{r:'ai',t:QS[0].q});
  if(!c.sectionId){const sec=Q.sectionOfTeacher();c.sectionId=sec?sec.id:null}
 }
}
function reset(){const s=S(),sectionId=Q.sectionOfTeacher()?.id||s.ctx?.sectionId||null;creatorContextEpoch++;clearCreatorUiContext();s.creator=newCreatorWorkspace(sectionId);rememberCreatorSection(s.creator)}

const generationStageName=stage=>({DESIGN:'diseñar la secuencia',DESIGN_REVIEW:'revisar el diseño',PEDAGOGICAL_REPAIR:'ajustar la progresión',RUBRIC:'construir la rúbrica',QUESTION_ITEM:'redactar una pregunta',QUESTIONS_PHASE:'redactar preguntas de fase (legado)',ITEM_ASSESSMENT:'configurar la evaluación',PEDAGOGICAL_WELCOME:'preparar la bienvenida',COHERENCE_REVIEW:'revisar la coherencia',STRUCTURE_VALIDATION:'validar la estructura',PROVIDER_PREFLIGHT:'verificar el proveedor',OUTPUT_TRUNCATED:'procesar una salida parcial'}[stage]||'procesar la solicitud');
function generationFailureSummary(code,stage){
 if(code==='AUTHORING_CANCELLED')return 'Se conserva la evidencia de esta generación. Puedes seguir editando el borrador.';
 const messages={AUTHORING_REVIEW_INCONSISTENT:'El informe del revisor no coincide con la evidencia disponible. Puedes reintentar solo esta revisión; no es necesario volver a redactar la pregunta.',
  AUTHORING_REVIEW_REPAIR_CONFLICT:'La revisión pide deshacer una reparación anterior de la misma ayuda. Revisa o regenera la pregunta antes de continuar.',
  AUTHORING_REVIEW_DECISION_REQUIRED:'La preparación requiere aclarar el objetivo o regenerar la pregunta. La publicación sigue pendiente.',
  AI_PROVIDER_CONFIG_CHANGED:'Cambió la configuración del proveedor mientras la operación esperaba. Las etapas guardadas no se mezclarán con la nueva configuración.',
  AUTHORING_STAGE_SCHEMA_INVALID:'La respuesta recibida no cumplió el formato requerido para esta etapa.',
  AUTHORING_PROMPT_CONTEXT_EXCEEDED:'El material era demasiado extenso para revisarlo de una vez. Puedes continuar por partes.',
  AUTHORING_PEDAGOGICAL_REPAIR_EXHAUSTED:'La propuesta no superó la revisión pedagógica dentro del límite de corrección.',
  AI_OUTPUT_TRUNCATED:'El proveedor superó el límite de salida. Se conserva el diagnóstico; una salida incompleta no se aplica.',
  QUOTA_EXCEEDED:'La cuota disponible no permitió completar esta solicitud.',
  AUTHORING_RESUME_CONTEXT_CHANGED:'El currículo o las fuentes cambiaron; las etapas anteriores ya no son compatibles.',
  AUTHORING_CHECKPOINT_NOT_RECOVERABLE:'No hay una etapa completa que pueda reanudarse con seguridad.'};
 return messages[code]||`La generación se detuvo al ${generationStageName(stage)}. El borrador sigue disponible y no se aplicó una propuesta incompleta.`;
}
function generationProgressMessage(progress={},stage=''){
 const currentStage=String(stage||progress.stage||''),summary=progress.executionSummary;
 if(progress.unitGroup==='RELATIONS'&&currentStage==='COHERENCE_REVIEW')return 'Daniela está revisando las conexiones entre preguntas.';
 const callCount=Number(summary?.calls?.used),repairCount=Number(summary?.corrections?.used);
 const calls=Number.isFinite(callCount)?callCount:0,repairs=Number.isFinite(repairCount)?repairCount:0;
 const counters=summary?[`${calls} ${calls===1?'llamada ejecutada':'llamadas ejecutadas'}`,`${repairs} ${repairs===1?'corrección realizada':'correcciones realizadas'}`].join(' · '):'';
 const message=[String(progress.message||'Daniela continúa trabajando.'),counters].filter(Boolean).join(' · ');
 const total=Number(progress.totalItems),verifiedRaw=Number(progress.verifiedItems??progress.completedItems),draftedRaw=Number(progress.draftedItems);
 if(!Number.isFinite(total)||total<1)return message;
 const verified=Number.isFinite(verifiedRaw)?Math.max(0,Math.min(total,verifiedRaw)):0;
 const drafted=Number.isFinite(draftedRaw)?Math.max(verified,Math.min(total,draftedRaw)):
  (['ITEM_ASSESSMENT','COHERENCE_REVIEW','PEDAGOGICAL_REPAIR'].includes(currentStage)?Math.min(total,verified+1):verified);
 const phase=Number.isInteger(progress.phaseIndex)?`Fase ${progress.phaseIndex+1}`:'';
 const localQuestion=Number.isInteger(progress.itemIndex)?`pregunta ${progress.itemIndex+1}`:'';
 const overallQuestion=['QUESTION_ITEM','ITEM_ASSESSMENT','COHERENCE_REVIEW','PEDAGOGICAL_REPAIR'].includes(currentStage)?`pregunta ${Math.min(total,verified+1)} de ${total}`:'';
 const place=[phase,localQuestion].filter(Boolean).join(' · ');
 const counts=`${verified} verificadas · ${drafted} redactadas · ${Math.max(0,total-drafted)} sin iniciar`;
 return [message,place,overallQuestion,counts].filter(Boolean).join(' · ');
}
function generationProgressSnapshot(progress={},stage=''){
 const total=Number(progress.totalItems),verified=Number(progress.verifiedItems??progress.completedItems),drafted=Number(progress.draftedItems);
 if(!Number.isFinite(total)||total<1)return null;
 const verifiedItems=Math.max(0,Math.min(total,Number.isFinite(verified)?verified:0));
 const draftedItems=Math.max(verifiedItems,Math.min(total,Number.isFinite(drafted)?drafted:
  (['ITEM_ASSESSMENT','COHERENCE_REVIEW','PEDAGOGICAL_REPAIR'].includes(String(stage||progress.stage||''))?verifiedItems+1:verifiedItems)));
 return {totalItems:total,verifiedItems,draftedItems,notStartedItems:Math.max(0,total-draftedItems),phaseIndex:Number.isInteger(progress.phaseIndex)?progress.phaseIndex:null,
  itemIndex:Number.isInteger(progress.itemIndex)?progress.itemIndex:null,stage:String(stage||progress.stage||''),message:String(progress.message||'')};
}
function rememberGenerationFailure(operation){
 const progress=operation?.progress||{};
 const progressSnapshot=generationProgressSnapshot(progress,operation?.stage);
 // A missing candidate property in a partial response is not proof of absence.
 const failedWithoutCandidate=operation?.status==='FAILED'&&operation.candidate===null&&operation.appliedRevision==null&&
  !!operation.draftId&&operation.draftId===CR()?.draftId&&!progress.reconciliationRequired;
 const needsGuidance=failedWithoutCandidate&&progress.errorCode==='AUTHORING_CONTENT_INCOMPLETE'&&
  !!progress.manualComponentRegeneration&&!progress.questionRecovery&&!progress.manualReviewArtifact&&
  progress.issues?.some(issue=>issue?.code==='AUTHORING_COMPONENT_GUIDANCE_MISSING');
 const baseRevision=Number(operation?.baseRevision)||null,currentRevision=Number(CR()?.revision)||null;
 const historical=Boolean(progress.historyReadOnly||(baseRevision&&currentRevision&&baseRevision!==currentRevision));
 const historicalAdoptionAvailable=Boolean(historical&&operation?.status==='FAILED'&&
  (progress.actionAvailability?.incorporateRecoveredQuestion===true||progress.actionAvailability?.incorporateRecoveredDesign===true||
   progress.actionAvailability?.incorporateRecoveredPhaseQuestions===true));
 const diagnostic={operationId:operation?.id||null,status:operation?.status||'FAILED',stage:operation?.stage||progress.stage||'FAILED',
  failedWithoutCandidate,needsGuidance,
  errorCode:progress.errorCode||operation?.errorCode||'GENERATION_REQUEST_UNCONFIRMED',artifactState:progress.artifactState||'NO_COMPLETE_CANDIDATE',
  recoverable:Boolean(progress.recoverable),resumeAvailable:historical||needsGuidance?false:Boolean(progress.resumeAvailable),scope:operation?.scope||null,
  sourceRevision:Number(progress.sourceRevision)||baseRevision,historyReadOnly:historical,
  recoverableInventory:progress.recoverableInventory||null,
  decisionRequired:Boolean(progress.decisionRequired),recoveryTarget:progress.recoveryTarget||null,
  recoveryArtifact:progress.recoveryArtifact&&typeof progress.recoveryArtifact==='object'?progress.recoveryArtifact:null,
  reviewDisposition:progress.reviewDisposition||null,retryReviewAvailable:Boolean(progress.retryReviewAvailable),
  questionRecovery:progress.questionRecovery||null,designEditing:progress.designEditing||null,humanEscalation:progress.humanEscalation||null,humanDecisions:progress.humanDecisions||[],designRecovery:progress.designRecovery||null,executionSummary:progress.executionSummary||null,componentActions:progress.componentActions||[],reconciliationRequired:Boolean(progress.reconciliationRequired),
  authoringState:progress.authoringState||null,contentValidity:progress.contentValidity||null,reviewValidity:progress.reviewValidity||null,teacherDecision:progress.teacherDecision||null,
  relationRecovery:progress.relationRecovery||null,
  actionAvailability:progress.actionAvailability||null,promptDiagnostics:progress.promptDiagnostics||null,manualReviewArtifact:progress.manualReviewArtifact||null,manualArtifactEdited:Boolean(progress.manualArtifactEdited),
  manualArtifactRemoved:Boolean(progress.manualArtifactRemoved),manualArtifactEdit:progress.manualArtifactEdit||null,previousManualReview:progress.previousManualReview||null,
  manualReview:progress.manualReview||null,
  manualPhaseArtifact:progress.manualPhaseArtifact||null,manualPhaseRegeneration:progress.manualPhaseRegeneration||null,
  manualPhaseRegenerationAvailabilityReason:progress.manualPhaseRegenerationAvailabilityReason||null,
  detailMessage:String(progress.message||operation?.errorMessage||'').slice(0,700),
  progressSnapshot,
  currentRevision,
  baseRevision:Number(operation?.baseRevision)||Number(CR().revision)||null,model:operation?.model||null,
  updatedAt:Number(operation?.updatedAt)||Date.now(),issues:(Array.isArray(progress.issues)?progress.issues:[]).slice(0,8).map(issue=>(typeof issue==='string'?issue:[issue.severity,issue.code,issue.path,issue.message||issue.reason,issue.suggestedAction].filter(Boolean).join(' · ')).slice(0,700))};
 if(historical){diagnostic.resumeAvailable=false;diagnostic.actionAvailability=historicalAdoptionAvailable?{
  ...(progress.actionAvailability?.incorporateRecoveredQuestion?{incorporateRecoveredQuestion:true}:{}),
  ...(progress.actionAvailability?.incorporateRecoveredDesign?{incorporateRecoveredDesign:true}:{}),
  ...(progress.actionAvailability?.incorporateRecoveredPhaseQuestions?{incorporateRecoveredPhaseQuestions:true}:{})}:{};diagnostic.decisionRequired=false;
  if(diagnostic.questionRecovery)diagnostic.questionRecovery={...diagnostic.questionRecovery,canCorrect:false,canIncorporate:historicalAdoptionAvailable};
  if(diagnostic.designRecovery)diagnostic.designRecovery={...diagnostic.designRecovery,canRetry:false};}
 diagnostic.postponed=isPostponed(CR(),diagnostic);
 App.mutate(state=>{state.creator.generationDiagnostic=diagnostic},true);
 refreshGenerationDiagnostic();
}
function refreshGenerationDiagnostic(){
 const panel=document.querySelector('[data-testid="authoring-generation-diagnostic"]');if(!panel)return;
 const open=new Map([...panel.querySelectorAll('details[data-testid]')].filter(node=>node.dataset.testid!=='authoring-recoverable-artifact').map(node=>[node.dataset.testid,node.open]));
 panel.outerHTML=generationDiagnosticPanel(CR());
 document.querySelectorAll('[data-testid="authoring-generation-diagnostic"] details[data-testid]').forEach(node=>{if(open.has(node.dataset.testid))node.open=open.get(node.dataset.testid)});
}
function executionSummaryPanel(summary,actions=[]){
 if(!summary)return '';
 const unitLabel=group=>group==='DESIGN'?'Diseño':group==='RELATIONS'?'Relaciones entre preguntas':group.startsWith('ITEM:')?'Pregunta '+group.slice(5):'Formato '+group.replace(/^FORMAT:/,'');
 const ratio=value=>value?`${value.used} / ${value.limit}`:'Sin registro';
 return `<details class="callout info" data-testid="authoring-execution-counters"><summary>Acciones y límites de esta operación</summary><p>Llamadas: ${e(ratio(summary.calls))} · Correcciones totales: ${e(ratio(summary.corrections))}</p><p>Tokens contabilizados o reservados: ${e(ratio(summary.tokens))} · Llamadas sin conciliar: ${e(summary.unsettledCalls)}</p><ul>${(summary.units||[]).map(unit=>`<li><b>${e(unitLabel(unit.group))}</b> · Correcciones: ${e(ratio(unit.repairs))} · Evaluación: ${e(ratio(unit.assessment))} · Informes: ${e(ratio(unit.reports))} · Formato: ${e(ratio(unit.format))}</li>`).join('')}</ul>${actions.length?`<ul>${actions.map(action=>`<li>${e(({GENERATE_MISSING:'Completar componente',REPAIR_EXISTING:'Corregir componente',REGENERATE_COMPONENT:'Regenerar componente'})[action.action]||action.action)} · ${e((action.fields||[]).join(', '))} · intento ${e(action.attempt)} · ${e(({REQUESTED:'Solicitado',ACCEPTED:'Aceptado automáticamente',REJECTED:'Rechazado',FAILED:'Fallido'})[action.state]||action.state)}</li>`).join('')}</ul>`:''}<small>Evaluación forma parte de las correcciones de la pregunta. Formato e informes tienen límites propios. Los contadores no se reinician al reanudar.</small></details>`;
}
function questionRecoveryPanel(d){
 const q=d.questionRecovery;if(!q||d.resuming||d.status!=='FAILED')return '';
 const correct=!d.historyReadOnly&&q.canCorrect&&!q.incorporated;
 const adoption=q.incorporated?'<p data-testid="question-recovery-adopted">La pregunta parcial ya se incorporó al borrador. Sigue pendiente de validación; la publicación continúa bloqueada.</p>':
  d.actionAvailability?.incorporateRecoveredQuestion?`<button class="btn ${correct?'btn-sec':'btn-pri'}" data-act="crIncorporateQuestionRecovery" data-testid="incorporate-question-recovery">Incorporar esta pregunta parcial al borrador</button>`:'';
 const historicalInfo=d.historyReadOnly?`<p class="callout info" data-testid="authoring-historical-merge-context">La evidencia procede de la revisión ${Number(d.sourceRevision)||'desconocida'}; el borrador actual está en la revisión ${Number(d.currentRevision)||'desconocida'}. No puedes reanudar ni regenerar esta operación anterior. Si incorporas la pregunta, se mezclará con la revisión actual; los cambios concurrentes sobre el mismo destino se rechazarán.</p>`:'';
 const recheck=correct&&canRecheckGuidance(q);
 return `<section class="callout info" style="display:block" data-testid="authoring-question-recovery">
   <b>Pregunta parcial conservada · Fase ${Number(q.target.phaseIndex)+1}, pregunta ${Number(q.target.itemIndex)+1}</b>${historicalInfo}
   ${q.item?.question?`<p>${e(q.item.question)}</p>`:''}
   ${correct?'<small class="cr-recovery-note">La comprobación inicial es local. Si se resuelve el pendiente, Daniela puede usar IA para las etapas restantes. No se publica el taller.</small>':''}
   <div class="cr-recovery-actions">
   ${recheck?'<button type="button" class="btn btn-pri" data-act="crRecheckGuidance" data-testid="recheck-guidance">Revisar y continuar</button>':''}
   ${correct?`<button class="btn ${recheck?'btn-sec':'btn-pri'}" data-act="crCorrectQuestion" data-testid="authoring-correct-question">Corregir pregunta pendiente</button>`:''}
   ${adoption}
   ${!d.historyReadOnly&&!q.incorporated&&!q.canCorrect?'<button type="button" class="btn btn-sec" data-testid="authoring-correct-question" disabled>Corrección con reanudación no disponible</button>':''}
   ${d.historyReadOnly?'':'<button class="btn btn-ghost btn-sm" data-act="crStopFailedGeneration">Cancelar y conservar evidencia</button>'}</div>
   ${adoption&&!q.incorporated?'<small class="cr-recovery-note">Incorporar copia solo esta pregunta al borrador sin usar IA. Sigue pendiente de revisión.</small>':''}
   </section>`;
}
App.act('crRecheckGuidance',()=>{
 const c=CR(),d=c.generationDiagnostic,q=d?.questionRecovery,owner=captureCreatorContext();
 if(!canRecheckGuidance(q)||d.historyReadOnly||d.resuming||Number(d.baseRevision)!==Number(c.revision))return;
 let busy=false;
 UI.modal({title:'Revisar la orientación guardada',submit:'Validar y continuar',body:
  `<p>Se comprobará el contexto tal como está. Si la validación pasa, Daniela continuará con IA dentro de los límites del intento. No se publicará nada.</p>
   <p style="white-space:pre-wrap;overflow-wrap:anywhere">${e(q.item.scenario)}</p><p role="status" data-testid="guidance-status"></p>`,
  onSubmit:async(_data,form)=>{
   const status=form.querySelector('[data-testid=guidance-status]');
   if(busy)return false;
   if(!creatorContextIsCurrent(owner)||CR().generationDiagnostic?.operationId!==d.operationId){status.textContent='El borrador cambió. Vuelve a abrirlo.';return false}
   busy=true;status.textContent='Comprobando la orientación…';
   try{
    const {operation}=await App.api.post(`/api/v1/authoring/drafts/${encodeURIComponent(c.draftId)}/generation/${encodeURIComponent(d.operationId)}/resume`,
     {expectedRevision:Number(c.revision),recovery:{action:'CORRECT_QUESTION',artifactHash:q.artifactHash,
      reason:'El docente confirmó volver a validar la orientación existente sin cambiar el texto.',fields:{scenario:q.item.scenario}}},{timeout:45000});
    if(!operation||operation.id!==d.operationId||operation.draftId!==c.draftId)throw new Error('No se confirmó la validación.');
    if(!creatorContextIsCurrent(owner)||CR().generationDiagnostic?.operationId!==d.operationId)return false;
    if(form.isConnected)UI.close(true);
    await followQuestionRecovery(operation,d);
   }catch(error){busy=false;status.textContent=error.message||'No se confirmó la validación. Consulta el estado antes de repetirla.'}
   return false;
  }});
});
App.act('crCorrectQuestion',()=>{
 const c=CR(),diagnostic=c.generationDiagnostic,q=diagnostic?.questionRecovery;if(!q?.canCorrect)return;
 const item=q.item||{},source=item.supportPlan||item.assessmentSpec?.supportPlan||q.phase?.supportPlan?.plan;
 const missingTable=q.resourceType==='TABLE'&&q.issues?.some(i=>i.code==='AUTHORING_COMPONENT_RESOURCE_MISSING');
 const raw=missingTable&&(!source?.type||source.type==='NONE')?{type:'TABLE',trigger:'INITIAL',usage:'REQUIRED_INPUT'}:source||{type:'NONE'};
 const matrix=Array.isArray(raw.rows)&&raw.rows.every(Array.isArray)?raw.rows:null;
 const plan={...raw,type:raw.type||raw.kind||'NONE',content:raw.content||raw.description||'',
   rows:matrix?matrix.map((_,i)=>`Fila ${i+1}`):raw.rows||[],values:raw.values||matrix||undefined};
 const precision=plan.numericAcceptance||{};
 UI.modal({title:`Corregir pregunta ${Number(q.target.itemIndex)+1}`,wide:true,trackDirty:true,submit:'Guardar corrección y validar',body:
  `<div class="callout info">${e(correctionHelp(q))}</div><small>Validar es local. Si todo está completo, la evaluación y la revisión pueden usar IA.</small><details><summary>Hallazgos pendientes</summary><ul>${(q.issues||[]).map(i=>`<li>${e(i.message||i.code||i.component)} · ${e(i.path||'')}</li>`).join('')}</ul></details>`+
  UI.field('Consigna',UI.area('recoveryQuestion',item.question||'',{rows:3}))+
  UI.field('Contexto y datos del caso',UI.area('recoveryScenario',item.scenario||'',{rows:5}))+
  UI.field('Respuesta esperada · privada',UI.area('recoveryExpected',item.expectedSolution||'',{rows:4}))+
  UI.field('Explicación · privada',UI.area('recoveryExplanation',item.explanation||'',{rows:3}))+
  UI.field('Pistas · una por línea',UI.area('recoveryHints',(item.hints||[]).map(h=>typeof h==='string'?h:h.text||'').join('\n'),{rows:3}))+
  `<h3>Recurso de esta pregunta</h3>${matrix?'<p>El formato original era incompatible. Las celdas guardadas se muestran sin cambiar sus valores; revisa filas, columnas y contenido antes de guardar.</p>':''}`+
  supportEditorFields(plan,'CUSTOM',q.phase,false)+
  '<h3>Precisión de los datos de la tabla</h3><p>Deja los campos vacíos para igualdad exacta. Declara redondeo solo si forma parte del material; no amplíes la tolerancia para ocultar un error.</p>'+
  ['absoluteTolerance','relativeTolerance','decimalPlaces','significantDigits'].map((key,index)=>UI.field(['Tolerancia absoluta','Tolerancia relativa','Decimales','Cifras significativas'][index],UI.input('recovery_'+key,precision[key]??'',{type:'number'}))).join('')+
  UI.field('Redondeo',UI.sel('recovery_roundingMode',[['','Sin redondeo'],['HALF_UP','Mitad alejándose de cero'],['HALF_EVEN','Mitad al par'],['TOWARD_ZERO','Hacia cero']],precision.roundingMode||''))+
  UI.field('Motivo de la corrección u observación',UI.area('recoveryReason','',{rows:3,ph:'Describe los cambios o explica si la discrepancia es deliberada. Se conservará aunque siga pendiente.'})),
  onSubmit:async(d,form)=>{
   const reason=String(d.recoveryReason||'').trim();if(!reason){UI.toast('Escribe el motivo para conservar la trazabilidad.','warn');return false;}
   const supportPlan=supportPlanFromForm(d);if(supportPlan.error){UI.toast(supportPlan.error,'warn');return false;}
   const numericAcceptance={};for(const key of ['absoluteTolerance','relativeTolerance','decimalPlaces','significantDigits'])if(String(d['recovery_'+key]??'').trim())numericAcceptance[key]=Number(d['recovery_'+key]);
   if(d.recovery_roundingMode)numericAcceptance.roundingMode=d.recovery_roundingMode;
   if(supportPlan.type==='TABLE'&&Object.keys(numericAcceptance).length)supportPlan.numericAcceptance=numericAcceptance;
   const fields={question:d.recoveryQuestion,scenario:d.recoveryScenario,expectedSolution:d.recoveryExpected,explanation:d.recoveryExplanation,
     hints:String(d.recoveryHints||'').split('\n').map(h=>h.trim()).filter(Boolean),supportPlan};
   const status=form.querySelector('[data-role="question-correction-status"]');status.textContent='Guardando y comprobando la corrección…';
   try{
    const {operation}=await App.api.post(`/api/v1/authoring/drafts/${encodeURIComponent(c.draftId)}/generation/${encodeURIComponent(diagnostic.operationId)}/resume`,
      {expectedRevision:Number(c.revision),recovery:{action:'CORRECT_QUESTION',artifactHash:q.artifactHash,reason,fields}},{timeout:45000});
    if(!operation)throw new Error('No se confirmó el guardado.');
    App.ui.modal.dirty=false;UI.close(true);
    if(operation.status==='FAILED'){rememberGenerationFailure(operation);focusRecoveryStep();UI.toast('Cambios guardados. Revisa el campo pendiente antes de continuar.','warn');return false;}
    await followQuestionRecovery(operation,diagnostic);return false;
   }catch(error){status.textContent=error.message||'No se pudo guardar; tu edición se conserva.';return false;}
  }});
 const form=document.querySelector('#overlay form');
 form?.querySelector('[name="supportMode"]')?.closest('.field')?.remove();
 form?.querySelectorAll('[data-act="crSupportGenerate"],[data-act="crSupportTemplate"],.support-ai-proposal,.support-editor-preview').forEach(el=>el.remove());
 if(form){const status=document.createElement('p');status.dataset.role='question-correction-status';status.setAttribute('role','status');form.append(status);}
});
function designRecoveryPanel(d){
 if(d.historyReadOnly||d.resuming||d.status!=='FAILED')return '';
 if(d.designEditing){
  const edit=d.designEditing;
  const blocked=Boolean(designReportLimit(d))||d.reconciliationRequired;
  const retry=!blocked&&!edit.saved&&d.designRecovery?.canRetry;
  const next=edit.saved&&!blocked?`${edit.canCompleteRubric?'<label style="display:block;margin:12px 0"><input type="checkbox" style="width:auto" data-testid="confirm-design-dependency"> Autorizo completar la rúbrica ausente con estos criterios.</label>':''}<button class="btn btn-pri" data-act="crContinueSavedDesign" data-testid="continue-saved-design" ${edit.canContinue?'':'disabled'}>Continuar desde este diseño</button>`:'';
  return `<section class="callout info" style="display:block" data-testid="authoring-design-editor">
    <h3>Diseño y rúbrica disponibles para revisar</h3>
    <p>${edit.value.design.phasePlan?.length||0} fases · ${edit.value.rubricCriteria.length} criterios conservados${edit.saved?' · Edición guardada':''}</p>
    ${edit.canCompleteRubric&&!blocked?'<p>Para generar las fases hace falta completar la rúbrica con los criterios que revises.</p>':''}
    ${edit.issues.length?`<ul>${edit.issues.map(i=>`<li>${e(i)}</li>`).join('')}</ul>`:''}
    <div class="cr-recovery-actions">${next}<button class="btn btn-sec" data-act="crEditSavedDesign" data-testid="edit-saved-design">Revisar y editar diseño y rúbrica</button>
    ${retry?'<button class="btn btn-sec" data-act="crResumeGeneration" data-design-retry="true" data-testid="authoring-design-retry">Reintentar revisión y completado del diseño</button>':''}</div>
    <small class="cr-recovery-note">Guardar la edición conserva el diseño sin usar IA.${retry||next?' Continuar la generación usa IA y conserva los límites de este intento.':''} El taller sigue sin publicar.</small>
    <button class="btn btn-ghost btn-sm" data-act="crStopFailedGeneration">Cancelar intento y conservar evidencia</button></section>`;
 }
 const saved=d.designRecovery;if(!saved)return '';
 return `<section class="callout info" data-testid="authoring-design-recovery"><h3>Diseño conservado · aún no hay preguntas generadas</h3><details><summary>Ver actividades y preparación guardadas</summary>${(saved.value.phasePlan||[]).map((phase,pi)=>`<h4>Fase ${pi+1} · ${e(phase.name||'')}</h4><ul>${(phase.activities||[]).map(a=>`<li><b>${e(a.activityId)} · ${e(a.purpose)}</b><br>Producto: ${e(a.responseDemand?.product||'Pendiente')}<br>Ayuda prevista: ${e(a.preparation?.support||'Pendiente')}</li>`).join('')}</ul>`).join('')}</details><p>${e(saved.reason)}</p>${d.status==='FAILED'?`<div class="row" style="flex-wrap:wrap;gap:8px">${saved.canRetry?'<button class="btn btn-pri" data-act="crResumeGeneration" data-design-retry="true" data-testid="authoring-design-retry">Reintentar revisión y completado del diseño</button>':''}<button class="btn" data-act="crOpenAiModal" data-scope="${e(d.scope||'FULL')}">Revisar orientaciones</button><button class="btn" data-act="crStopFailedGeneration" data-testid="authoring-stop-failed">Cancelar intento y conservar evidencia</button></div>`:''}<small>El reintento conserva el último diseño y sus límites. No aplica ni publica contenido. Cambiar las orientaciones prepara una solicitud nueva para tu revisión.</small></section>`;
}
App.act('crEditSavedDesign',()=>{
 const diagnostic=CR().generationDiagnostic,edit=diagnostic?.designEditing;if(!edit)return;
 const criteria=edit.value.rubricCriteria,activities=(edit.value.design.phasePlan||[]).flatMap(p=>p.activities||[]);
 UI.modal({title:'Revisar diseño y rúbrica conservados',wide:true,trackDirty:true,submit:'Guardar diseño sin IA',body:
  '<p>Edita la propuesta existente. Los identificadores, las dependencias y el currículo se conservan. Guardar no inicia generación.</p><h3>Rúbrica</h3>'+
  criteria.map((r,i)=>`<fieldset data-testid="saved-rubric-${i}" ${edit.rubricLocked?'disabled':''}><legend>Criterio ${i+1} · ${e(r.id)}</legend>${UI.field('Nombre',UI.input('designName'+i,r.name))}${UI.field('Peso (%)',UI.input('designWeight'+i,r.weight,{type:'number',min:0,max:100}))}${UI.field('Descripción',UI.area('designDesc'+i,r.desc||'',{rows:2}))}</fieldset>`).join('')+
  '<h3>Actividades conservadas</h3>'+activities.map((a,i)=>`<details><summary>${e(a.activityId)} · ${e(a.purpose)}</summary>${UI.field('Propósito',UI.area('designPurpose'+i,a.purpose,{rows:2}))}${UI.field('Producto esperado',UI.area('designProduct'+i,a.responseDemand?.product||'',{rows:2}))}${UI.field('Ayuda prevista',UI.area('designSupport'+i,a.preparation?.support||'',{rows:3}))}</details>`).join('')+
  UI.field('Motivo de la edición o confirmación',UI.area('designReason','',{rows:2}))+'<p role="status" data-testid="design-save-status"></p>',
  onSubmit:async data=>{
   const status=document.querySelector('[data-testid="design-save-status"]');
   if(!data.designReason?.trim()){status.textContent='Indica el motivo antes de guardar.';return false;}
   const fields={rubricCriteria:edit.rubricLocked?criteria:criteria.map((r,i)=>({id:r.id,name:data['designName'+i]||'',weight:Number(data['designWeight'+i]),desc:data['designDesc'+i]||''})),
    activities:activities.map((a,i)=>({activityId:a.activityId,purpose:data['designPurpose'+i]||'',product:data['designProduct'+i]||'',support:data['designSupport'+i]||''}))};
   try{status.textContent='Guardando y validando sin IA…';const {operation}=await App.api.post(`/api/v1/authoring/drafts/${encodeURIComponent(CR().draftId)}/generation/${encodeURIComponent(diagnostic.operationId)}/resume`,
    {expectedRevision:Number(CR().revision),recovery:{action:'SAVE_DESIGN',artifactHash:edit.artifactHash,reason:data.designReason.trim(),fields}},{timeout:45000});
    App.ui.modal.dirty=false;UI.close(true);rememberGenerationFailure(operation);refreshGenerationDiagnostic();UI.toast('Diseño guardado. No se hicieron llamadas de IA.');return false;
   }catch(error){status.textContent=error.message||'No se pudo guardar; tus cambios se conservan.';return false;}
  }});
});
App.act('crContinueSavedDesign',async()=>{
 const c=CR(),diagnostic=c.generationDiagnostic,edit=diagnostic?.designEditing;
 if(!edit?.canContinue||diagnostic.historyReadOnly||diagnostic.resuming||designReportLimit(diagnostic)||diagnostic.submitting)return;
 const consent=!edit.canCompleteRubric||document.querySelector('[data-testid="confirm-design-dependency"]')?.checked===true;
 if(!consent){UI.toast('Confirma que autorizas completar la rúbrica ausente.','warn');return;}
 diagnostic.submitting=true;
 const button=document.querySelector('[data-testid=continue-saved-design]');
 if(button){button.disabled=true;button.textContent='Retomando el diseño…'}
 try{const {operation}=await App.api.post(`/api/v1/authoring/drafts/${encodeURIComponent(c.draftId)}/generation/${encodeURIComponent(diagnostic.operationId)}/resume`,
  {expectedRevision:Number(c.revision),recovery:{action:'CONTINUE_DESIGN',artifactHash:edit.artifactHash,confirmDependencyCompletion:consent}},{timeout:45000});
  await followQuestionRecovery(operation,diagnostic);
 }catch(error){UI.toast(error.message||'No se pudo continuar. El diseño sigue guardado.','err');}
 finally{delete diagnostic.submitting;if(button?.isConnected){button.disabled=false;button.textContent='Continuar desde este diseño'}}
});
App.act('crRecordManualReview',async(_el,form)=>{
 const c=CR(),d=c.generationDiagnostic,saved=d?.manualReviewArtifact;if(!saved||!d.actionAvailability?.recordManualReview)return;
 const data=UI.formData(form),reason=String(data.reason||'').trim();if(!reason){UI.toast('Escribe el motivo de tu decisión.','warn');return false;}
 const button=form?.querySelector('[data-testid="record-manual-review"]');if(button)button.disabled=true;
 try{const {operation}=await App.api.post(`/api/v1/authoring/drafts/${encodeURIComponent(c.draftId)}/generation/${encodeURIComponent(d.operationId)}/resume`,
  {expectedRevision:Number(c.revision),recovery:{action:'RECORD_MANUAL_REVIEW',artifactHash:saved.artifactHash,decision:data.decision,reason}},{timeout:45000});
  rememberGenerationFailure(operation);focusRecoveryStep();UI.toast('Decisión registrada. La generación sigue en pausa.');return false;
 }catch(error){if(button)button.disabled=false;UI.toast(error.message||'No se pudo registrar la decisión. Recarga la evidencia.','err');return false;}
});
App.act('crRegenerateManualArtifact',()=>{
 const c=CR(),d=c.generationDiagnostic,saved=d?.manualReviewArtifact;
 if(!saved||saved.kind!=='QUESTION'||!d.actionAvailability?.regenerateManualQuestion||d.resuming)return;
 UI.modal({title:`Regenerar pregunta ${Number(saved.artifact?.itemIndex)+1}`,trackDirty:true,submit:'Regenerar solo esta pregunta',body:
  '<div class="callout info" data-testid="manual-artifact-regeneration-confirm">Daniela usará el diseño global y el contenido recuperado como referencia. Solicitará de nuevo esta pregunta y comprobará su evaluación y coherencia; reutilizará las demás etapas guardadas cuando sus hashes coincidan. Esto consume IA y crea una propuesta para revisar, no modifica el borrador ni publica.</div>'+
  UI.field('Qué debe cambiar o mejorar',UI.area('manualArtifactRegenerationReason','',{rows:3,ph:'Describe el ajuste que esperas en esta pregunta.'}))+
  '<p role="status" data-testid="manual-artifact-regeneration-status"></p>',
  onSubmit:async(data,form)=>{
   const reason=String(data.manualArtifactRegenerationReason||'').trim();if(!reason){UI.toast('Describe qué debe mejorar en esta pregunta.','warn');return false;}
   const status=form.querySelector('[data-testid="manual-artifact-regeneration-status"]');if(status)status.textContent='Guardando la solicitud y reanudando etapas verificadas…';
   try{
    const {operation}=await App.api.post(`/api/v1/authoring/drafts/${encodeURIComponent(c.draftId)}/generation/${encodeURIComponent(d.operationId)}/resume`,
     {expectedRevision:Number(c.revision),recovery:{action:'REGENERATE_MANUAL_QUESTION',artifactHash:saved.artifactHash,reason}},{timeout:45000});
    App.ui.modal.dirty=false;UI.close(true);await followQuestionRecovery(operation,d);return false;
   }catch(error){if(status)status.textContent=error.message||'No se inició la regeneración; el contenido recuperado sigue disponible.';return false;}
  }});
});
App.act('crRegenerateManualComponent',()=>{
 const c=CR(),d=c.generationDiagnostic,saved=d?.manualReviewArtifact,item=saved?.artifact?.item;
 if(!saved||saved.kind!=='QUESTION'||!item||!d.actionAvailability?.regenerateManualComponent||d.resuming)return;
 const requirements=item.activityPlan?.componentRequirements||{scenario:true,hintsCount:3,resource:{required:false}};
 const options=[
  ...(requirements.scenario!==false?[['SCENARIO','Contexto o escenario']]:[]),
  ['REFERENCE','Respuesta esperada'],
  ...(Number(requirements.hintsCount??3)>0?[['HINTS','Pistas socráticas']]:[]),
  ...(requirements.resource?.required?[['RESOURCE','Apoyo o recurso']]:[]),
  ['EXPLANATION','Explicación para el docente']
 ];
 UI.modal({title:`Regenerar un componente · pregunta ${Number(saved.artifact?.itemIndex)+1}`,trackDirty:true,submit:'Regenerar solo el componente',body:
  '<div class="callout info" data-testid="manual-component-regeneration-confirm">Daniela usará la pregunta recuperada y el diseño global. Solo regenerará el componente seleccionado; las demás partes, preguntas, fases y la rúbrica se conservan. La propuesta se evalúa y revisa, queda para tu inspección y no se aplica ni publica automáticamente.</div>'+
  UI.field('Componente que deseas regenerar',`<select name="manualArtifactComponent">${options.map(([value,label])=>`<option value="${value}">${label}</option>`).join('')}</select>`)+
  UI.field('Qué debe cambiar o mejorar',UI.area('manualArtifactComponentReason','',{rows:3,ph:'Explica el ajuste para este componente.'}))+
  '<p role="status" data-testid="manual-component-regeneration-status"></p>',
  onSubmit:async(data,form)=>{
   const reason=String(data.manualArtifactComponentReason||'').trim(),component=String(data.manualArtifactComponent||'');
   if(!reason){UI.toast('Describe qué debe mejorar en este componente.','warn');return false;}
   const status=form.querySelector('[data-testid="manual-component-regeneration-status"]');if(status)status.textContent='Guardando la solicitud y reanudando las etapas compatibles…';
   try{
    const {operation}=await App.api.post(`/api/v1/authoring/drafts/${encodeURIComponent(c.draftId)}/generation/${encodeURIComponent(d.operationId)}/resume`,
     {expectedRevision:Number(c.revision),recovery:{action:'REGENERATE_MANUAL_COMPONENT',artifactHash:saved.artifactHash,component,reason}},{timeout:45000});
    App.ui.modal.dirty=false;UI.close(true);await followQuestionRecovery(operation,d);return false;
   }catch(error){if(status)status.textContent=error.message||'No se regeneró el componente; la evidencia recuperada permanece disponible.';return false;}
  }});
});
App.act('crRegenerateManualPhase',()=>{
 const c=CR(),d=c.generationDiagnostic,phase=d?.manualPhaseArtifact,saved=d?.manualReviewArtifact;
 if(!phase||!saved||!d.actionAvailability?.regenerateManualPhase||d.resuming)return;
 UI.modal({title:`Regenerar Fase ${Number(phase.phaseIndex)+1}`,trackDirty:true,submit:'Regenerar solo esta fase',body:
  `<div class="callout info" data-testid="manual-phase-regeneration-confirm">Daniela reutilizará el diseño global validado y la rúbrica. Volverá a redactar y revisar las ${Number(phase.itemCount)} preguntas de «${e(phase.phaseName||`Fase ${Number(phase.phaseIndex)+1}`)}»; conservará la identidad y posición de las preguntas, y reutilizará las etapas completas de las demás fases. La propuesta completa quedará para tu revisión. Esta acción consume IA, no modifica el borrador ni publica.</div>`+
  UI.field('Qué debe cambiar o mejorar en la fase',UI.area('manualPhaseRegenerationReason','',{rows:3,ph:'Describe el ajuste pedagógico para las preguntas de esta fase.'}))+
  '<p role="status" data-testid="manual-phase-regeneration-status"></p>',
  onSubmit:async(data,form)=>{
   const reason=String(data.manualPhaseRegenerationReason||'').trim();if(!reason){UI.toast('Describe qué debe mejorar en esta fase.','warn');return false;}
   const status=form.querySelector('[data-testid="manual-phase-regeneration-status"]');if(status)status.textContent='Guardando el destino de fase y reanudando las etapas compatibles…';
   try{
    const {operation}=await App.api.post(`/api/v1/authoring/drafts/${encodeURIComponent(c.draftId)}/generation/${encodeURIComponent(d.operationId)}/resume`,
     {expectedRevision:Number(c.revision),recovery:{action:'REGENERATE_MANUAL_PHASE',artifactHash:phase.artifactHash,reason}},{timeout:45000});
    App.ui.modal.dirty=false;UI.close(true);await followQuestionRecovery(operation,d);return false;
   }catch(error){if(status)status.textContent=error.message||'No se inició la regeneración; el contenido recuperado permanece disponible.';return false;}
  }});
});
function humanEscalationPanel(d){
 const h=d.humanEscalation;if(!h||d.historyReadOnly||d.resuming||d.status!=='FAILED')return '';
 const phases=h.content?.phasePlan||h.content?.phases||[];
 const content=phases.map((phase,pi)=>{
  const rows=(phase.activities||phase.items||[]).filter(row=>row.activityId||row.question||row.q||row.prompt);
  if(!rows.length)return '';
  return '<h4>'+e(phase.name||('Fase '+(pi+1)))+'</h4>'+rows.map(row=>'<article class="callout info" style="display:block;overflow-wrap:anywhere">'+[
   ['Actividad',row.purpose],['Consigna',row.question||row.q||row.prompt],['Contexto',row.scenario],
   ['Producto',row.responseDemand?.product],['Ayuda prevista',row.preparation?.support],['Respuesta esperada',row.expectedSolution],
   ['Orientación',row.initialGuidance],['Explicación',row.explanation]
  ].filter(([,v])=>typeof v==='string'&&v).map(([label,v])=>'<p><b>'+e(label)+'</b><br>'+e(v)+'</p>').join('')+
  (row.hints?.length?'<p><b>Pistas</b></p><ol>'+row.hints.map(v=>'<li>'+e(typeof v==='string'?v:v.text||'')+'</li>').join('')+'</ol>':'')+'</article>').join('');
 }).join('');
 return '<section class="callout warn" style="display:block;overflow-wrap:anywhere" data-testid="authoring-human-escalation"><h3>Necesitamos tu decisión para continuar</h3><p>'+e(h.reason)+'</p><p>La aceptación conserva estas observaciones. Daniela continuará creando lo que falta y te entregará una propuesta editable; no la publicará automáticamente.</p><details><summary>Revisar el contenido y los hallazgos que aceptarías</summary>'+content+'<ul>'+h.issues.map(i=>'<li><b>'+e(i.code)+'</b> · '+e(i.path)+'<p>'+e(i.message)+'</p><blockquote>'+e(i.quote||'')+'</blockquote><p>'+e(i.suggestedAction||'')+'</p></li>').join('')+'</ul></details>'+
 '<label for="authoring-human-reason">Motivo de tu decisión</label><textarea id="authoring-human-reason" data-testid="authoring-human-reason" style="display:block;width:100%;min-height:88px;box-sizing:border-box;margin:8px 0" maxlength="2000" placeholder="Explica por qué aceptas continuar con estas observaciones."></textarea><label style="display:flex;align-items:flex-start;gap:8px;margin:12px 0"><input type="checkbox" style="width:auto;margin-top:3px" data-testid="authoring-human-consent"> He revisado el contenido y acepto continuar con estas observaciones pendientes.</label><div class="row" style="flex-wrap:wrap;gap:8px"><button class="btn btn-pri" data-act="crResumeGeneration" data-human-accept="true" data-testid="authoring-human-accept" style="white-space:normal" '+(!h.canAccept||d.resuming?'disabled':'')+'>Aceptar observaciones y continuar creación</button>'+(!d.designRecovery?'<button class="btn" data-act="crStopFailedGeneration">Cancelar y conservar evidencia</button>':'')+'</div></section>';
}
 App.act('crEditManualArtifact',()=>{
  const d=CR().generationDiagnostic,saved=d?.manualReviewArtifact;if(!saved||saved.kind!=='QUESTION'||!d.actionAvailability?.edit)return;
  const a=saved.artifact||{},item=a.item||a,prior=item.supportPlan||item.assessmentSpec?.supportPlan||{type:'NONE',trigger:'ON_REQUEST',rows:[],columns:[],reviewed:false};
  UI.modal({title:saved.artifact?.removedFromActiveDraft?'Restaurar y editar pregunta conservada':'Editar pregunta conservada',wide:true,trackDirty:true,submit:'Guardar edición sin IA',body:
   `<div class="callout info" data-testid="manual-artifact-editor"><b>Edición local de recuperación.</b> Guardar no llama al modelo ni modifica el borrador, las demás preguntas, la rúbrica o sus dependencias. El contenido queda pendiente de revisión y no se puede publicar.</div>`+
   UI.field('Consigna',UI.area('manualArtifactQuestion',item.question||'',{rows:3,ph:'Puedes dejarla vacía para conservar el pendiente y completarla después.'}))+
   UI.field('Contexto y datos',UI.area('manualArtifactScenario',item.scenario||'',{rows:4}))+
   UI.field('Respuesta esperada · privada para el docente',UI.area('manualArtifactExpected',item.expectedSolution||'',{rows:4}))+
   UI.field('Explicación · privada',UI.area('manualArtifactExplanation',item.explanation||'',{rows:3}))+
   UI.field('Pistas socráticas · una por línea; vacío retira las pistas actuales',UI.area('manualArtifactHints',(item.hints||[]).map(h=>typeof h==='string'?h:h?.text||'').join('\n'),{rows:4}))+
   '<h3>Apoyo de esta pregunta</h3>'+supportEditorFields(prior,'CUSTOM',null,false)+
   UI.field('Motivo de la edición',UI.area('manualArtifactReason','',{rows:2,ph:'Indica qué cambiaste o qué queda pendiente.'}))+
   '<p role="status" data-testid="manual-artifact-save-status"></p>',
   onSubmit:async(data,form)=>{
    const reason=String(data.manualArtifactReason||'').trim();if(!reason){UI.toast('Escribe el motivo para guardar la edición.','warn');return false;}
    const supportPlan=supportPlanFromForm(data);if(supportPlan.error){UI.toast(supportPlan.error,'warn');return false;}
    if(supportPlan.type==='TABLE'&&prior.numericAcceptance)supportPlan.numericAcceptance=structuredClone(prior.numericAcceptance);
    const fields={question:String(data.manualArtifactQuestion??''),scenario:String(data.manualArtifactScenario??''),
      expectedSolution:String(data.manualArtifactExpected??''),explanation:String(data.manualArtifactExplanation??''),
      hints:String(data.manualArtifactHints||'').split('\n').map(h=>h.trim()).filter(Boolean),supportPlan};
    const status=form.querySelector('[data-testid="manual-artifact-save-status"]');if(status)status.textContent='Guardando edición sin IA…';
    try{
     const {operation}=await App.api.post(`/api/v1/authoring/drafts/${encodeURIComponent(CR().draftId)}/generation/${encodeURIComponent(d.operationId)}/resume`,
      {expectedRevision:Number(CR().revision),recovery:{action:'SAVE_MANUAL_ARTIFACT',artifactHash:saved.artifactHash,reason,fields}},{timeout:45000});
     if(!operation)throw new Error('No se confirmó el guardado.');App.ui.modal.dirty=false;UI.close(true);rememberGenerationFailure(operation);refreshGenerationDiagnostic();
     UI.toast('Edición guardada en recuperación. La validación y la aplicación siguen pendientes.','warn');return false;
    }catch(error){if(status)status.textContent=error.message||'No se guardó la edición; tus cambios siguen en este formulario.';return false;}
   }});
  const form=document.querySelector('#overlay form');
  form?.querySelector('[name="supportMode"]')?.closest('.field')?.remove();
  form?.querySelectorAll('[data-act="crSupportGenerate"],[data-act="crSupportTemplate"],.support-ai-proposal,.support-editor-preview').forEach(el=>el.remove());
 });
 App.act('crRemoveManualArtifact',()=>{
  const d=CR().generationDiagnostic,saved=d?.manualReviewArtifact;if(!saved||saved.kind!=='QUESTION'||!d.actionAvailability?.edit)return;
  UI.modal({title:'Retirar pregunta de la propuesta activa',trackDirty:true,submit:'Retirar y dejar pendiente',body:
   '<div class="callout warn">La pregunta se conserva en el historial de recuperación, pero se retira de esta propuesta. Su lugar en el diseño y cualquier dependencia permanecen pendientes; no se borra del borrador ni se publica.</div>'+
   UI.field('Motivo',UI.area('manualArtifactRemoveReason','',{rows:3,ph:'Explica por qué la retiras o qué se debe regenerar después.'}))+'<p role="status" data-testid="manual-artifact-remove-status"></p>',
   onSubmit:async(data,form)=>{
    const reason=String(data.manualArtifactRemoveReason||'').trim();if(!reason){UI.toast('Escribe el motivo para retirar la pregunta.','warn');return false;}
    const status=form.querySelector('[data-testid="manual-artifact-remove-status"]');if(status)status.textContent='Guardando retiro sin IA…';
    try{
     const {operation}=await App.api.post(`/api/v1/authoring/drafts/${encodeURIComponent(CR().draftId)}/generation/${encodeURIComponent(d.operationId)}/resume`,
      {expectedRevision:Number(CR().revision),recovery:{action:'REMOVE_MANUAL_ARTIFACT',artifactHash:saved.artifactHash,reason}},{timeout:45000});
     if(!operation)throw new Error('No se confirmó el retiro.');App.ui.modal.dirty=false;UI.close(true);rememberGenerationFailure(operation);refreshGenerationDiagnostic();
     UI.toast('Pregunta retirada de la propuesta; el espacio queda pendiente.','warn');return false;
    }catch(error){if(status)status.textContent=error.message||'No se guardó el retiro.';return false;}
   }});
 });
function openRecoveredQuestionAdoption(artifactHash){
  const c=CR(),d=c.generationDiagnostic;
  if(!artifactHash||!d?.actionAvailability?.incorporateRecoveredQuestion||d.resuming)return;
  const mergeContext=d.historyReadOnly?`<p class="callout info" data-testid="manual-artifact-adoption-revisions">La pregunta se generó desde la revisión ${Number(d.sourceRevision)||'desconocida'} y se incorporará sobre la revisión actual ${Number(c.revision)||'desconocida'}. El sistema conservará cambios en otros campos y rechazará cambios incompatibles en la misma pregunta o destino.</p>`:'';
  UI.modal({title:'Incorporar pregunta recuperada al borrador',trackDirty:true,submit:'Incorporar solo esta pregunta',body:
   `<div class="callout warn" data-testid="manual-artifact-adoption-warning">Esta acción copia únicamente la pregunta elegida y los espacios de diseño necesarios. No valida el informe automático, no marca la pregunta como correcta y no autoriza publicación; podrás seguir editando el borrador.</div>${mergeContext}`+
   UI.field('Motivo de la decisión',UI.area('manualArtifactAdoptionReason','',{rows:3,ph:'Indica por qué incorporas esta versión o qué revisarás después.'}))+
   '<p role="status" data-testid="manual-artifact-adoption-status"></p>',
   onSubmit:async(data,form)=>{
    const reason=String(data.manualArtifactAdoptionReason||'').trim();if(!reason){UI.toast('Explica por qué incorporas esta pregunta.','warn');return false;}
    const status=form.querySelector('[data-testid="manual-artifact-adoption-status"]');if(status)status.textContent='Comprobando la revisión actual del borrador…';
    try{
     const result=await App.api.post(`/api/v1/authoring/drafts/${encodeURIComponent(c.draftId)}/generation/${encodeURIComponent(d.operationId)}/incorporate-recovered-question`,
      {expectedRevision:Number(c.revision),artifactHash,requestId:crypto.randomUUID(),reason},{timeout:45000});
     if(!result?.draft?.id)throw new Error('No se confirmó la incorporación.');
     App.ui.modal.dirty=false;UI.close(true);await App.openAuthoringDraft(c.draftId,{step:'proposal'});
     UI.toast('Pregunta incorporada al borrador. Sigue pendiente de revisión pedagógica y no está publicada.','warn');return false;
    }catch(error){if(status)status.textContent=error.message||'No se incorporó la pregunta. El artefacto recuperado sigue disponible.';return false;}
   }});
}
function openRecoveredDesignAdoption(artifactHash){
 const c=CR(),d=c.generationDiagnostic;
 if(!artifactHash||!d?.actionAvailability?.incorporateRecoveredDesign||d.resuming)return;
 const revisions=d.historyReadOnly?`<p class="callout info" data-testid="design-adoption-revisions">El diseño se generó desde la revisión ${Number(d.sourceRevision)||'desconocida'} y se incorporará sobre la revisión actual ${Number(c.revision)||'desconocida'}. Se conservarán cambios ajenos y se rechazará cualquier conflicto sobre sus campos o actividades.</p>`:'';
 UI.modal({title:'Incorporar diseño recuperado',trackDirty:true,submit:'Incorporar estructura editable',body:
  `<div class="callout warn" data-testid="design-adoption-warning">Esta acción copia solo los datos del diseño, la rúbrica y la estructura vacía de las actividades. No recupera preguntas, respuestas ni pistas, no valida el taller y no autoriza su publicación. Podrás completar o generar cada componente desde el borrador.</div>${revisions}`+
  UI.field('Motivo de la decisión',UI.area('recoveredDesignReason','',{rows:3,ph:'Indica por qué incorporas la estructura y qué revisarás después.'}))+
  '<p role="status" data-testid="design-adoption-status"></p>',
  onSubmit:async(data,form)=>{
   const reason=String(data.recoveredDesignReason||'').trim();if(!reason){UI.toast('Explica por qué incorporas este diseño.','warn');return false;}
   const status=form.querySelector('[data-testid="design-adoption-status"]');if(status)status.textContent='Comprobando la revisión y el contenido conservado…';
   try{
    const result=await App.api.post(`/api/v1/authoring/drafts/${encodeURIComponent(c.draftId)}/generation/${encodeURIComponent(d.operationId)}/incorporate-recovered-design`,
     {expectedRevision:Number(c.revision),artifactHash,requestId:crypto.randomUUID(),reason},{timeout:45000});
    if(!result?.draft?.id)throw new Error('No se confirmó la incorporación del diseño.');
    App.ui.modal.dirty=false;UI.close(true);await App.openAuthoringDraft(c.draftId,{step:'proposal'});
    UI.toast('Estructura incorporada. Las preguntas siguen pendientes y el borrador no está validado ni publicado.','warn');return false;
   }catch(error){if(status)status.textContent=error.message||'No se incorporó el diseño. La evidencia recuperada sigue disponible.';return false;}
  }});
}
function openRecoveredPhaseQuestionAdoption(){
 const c=CR(),d=c.generationDiagnostic,phase=d?.manualPhaseArtifact,rows=Array.isArray(phase?.recoverableQuestions)?phase.recoverableQuestions:[];
 if(!phase?.artifactHash||!rows.length||!d?.actionAvailability?.incorporateRecoveredPhaseQuestions||d.resuming)return;
 const revisions=d.historyReadOnly?`<p class="callout info" data-testid="phase-adoption-revisions">La fase se generó desde la revisión ${Number(d.sourceRevision)||'desconocida'} y se incorporará sobre la revisión actual ${Number(c.revision)||'desconocida'}. Se conservarán cambios ajenos y se rechazará cualquier conflicto en las preguntas seleccionadas.</p>`:'';
 const choices=rows.map(row=>`<label style="display:block;padding:10px;margin:6px 0;border:1px solid var(--border,#d8d9e8);border-radius:8px"><input type="checkbox" name="recoverPhaseQuestion" value="${e(row.itemId)}" data-testid="recoverable-phase-item" style="width:auto;margin-right:8px"><b>Fase ${Number(row.phaseIndex)+1} · pregunta ${Number(row.itemIndex)+1}</b><br><span>${e(row.question||'Consigna pendiente')}</span><br><small>${e(row.scenario||'Sin contexto guardado')} · ${row.sourceKind==='SIGNED_REVIEW_UNIT'?`recibo individual ${e(row.reviewState)}`:'artefacto asociado al informe fallido'}</small></label>`).join('');
 UI.modal({title:'Elegir preguntas recuperadas',trackDirty:true,submit:'Incorporar preguntas seleccionadas',body:
  `<div class="callout warn" data-testid="phase-adoption-warning">La fase contiene posiciones que quizá nunca llegaron a redactarse. Solo se copiarán las preguntas seleccionadas que tengan evidencia firmada por unidad. Las demás conservarán su cascarón vacío. La incorporación no equivale a validar contenido ni autoriza publicar.</div>${revisions}<fieldset data-testid="phase-adoption-choices"><legend>Preguntas recuperables</legend>${choices}</fieldset>`+
  UI.field('Motivo de la decisión',UI.area('recoveredPhaseAdoptionReason','',{rows:3,ph:'Indica por qué incorporas estas preguntas y qué revisarás después.'}))+
  '<p role="status" data-testid="phase-adoption-status"></p>',
  onSubmit:async(data,form)=>{
   const reason=String(data.recoveredPhaseAdoptionReason||'').trim(),itemIds=[...form.querySelectorAll('[name="recoverPhaseQuestion"]:checked')].map(input=>String(input.value));
   if(!itemIds.length){UI.toast('Selecciona al menos una pregunta recuperable.','warn');return false;}
   if(!reason){UI.toast('Explica por qué incorporas estas preguntas.','warn');return false;}
   const status=form.querySelector('[data-testid="phase-adoption-status"]');if(status)status.textContent='Comprobando recibos, selección y revisión actual…';
   try{
    const result=await App.api.post(`/api/v1/authoring/drafts/${encodeURIComponent(c.draftId)}/generation/${encodeURIComponent(d.operationId)}/incorporate-recovered-phase-questions`,
     {expectedRevision:Number(c.revision),artifactHash:phase.artifactHash,requestId:crypto.randomUUID(),itemIds,reason},{timeout:45000});
    if(!result?.draft?.id)throw new Error('No se confirmó la incorporación de preguntas recuperadas.');
    App.ui.modal.dirty=false;UI.close(true);await App.openAuthoringDraft(c.draftId,{step:'proposal'});
    UI.toast(`${itemIds.length} pregunta(s) incorporada(s) como borrador. Revisa su contenido antes de validar o publicar.`,'warn');return false;
   }catch(error){if(status)status.textContent=error.message||'No se incorporó la selección. La evidencia recuperada sigue disponible.';return false;}
  }});
}
App.act('crIncorporateRecoveredDesign',el=>openRecoveredDesignAdoption(el.dataset.artifactHash));
App.act('crIncorporateRecoveredPhaseQuestions',()=>openRecoveredPhaseQuestionAdoption());
App.act('crIncorporateManualArtifact',()=>{
  const c=CR(),d=c.generationDiagnostic,saved=d?.manualReviewArtifact;
  if(!saved||saved.kind!=='QUESTION')return;
  openRecoveredQuestionAdoption(saved.artifactHash);
 });
App.act('crIncorporateQuestionRecovery',()=>{
  const c=CR(),d=c.generationDiagnostic,q=d?.questionRecovery;
  if(!q?.canIncorporate)return;
  openRecoveredQuestionAdoption(q.artifactHash);
 });
 function manualReviewPanel(d){
  const saved=d.manualReviewArtifact;if(!saved||d.resuming||d.status!=='FAILED'||!(d.reviewValidity==='INVALID_REPORT'||d.manualArtifactEdited))return '';
  const a=saved.artifact||{},item=a.item||a,phases=a.phasePlan||a.phases||[],removed=Boolean(a.removedFromActiveDraft);
  const content=saved.kind==='QUESTION'
   ?`<article class="callout info" style="display:block"><p><b>Fase ${Number(a.phaseIndex)+1} · pregunta ${Number(a.itemIndex)+1}</b></p>${removed?'<p data-testid="manual-artifact-removed"><b>Retirada de la propuesta activa.</b> El lugar previsto permanece pendiente; puedes restaurar/editar este contenido o regenerarlo más adelante.</p>':''}${[['Contexto',a.scenario],['Consigna',a.question],['Respuesta esperada · privada',a.expectedSolution],['Evidencia',a.expectedEvidence]].map(([k,v])=>`<p><b>${e(k)}</b><br>${e(typeof v==='string'&&v?v:'Pendiente · sin contenido guardado')}</p>`).join('')}${a.hints?.length?`<p><b>Pistas</b></p><ol>${a.hints.map(x=>`<li>${e(x)}</li>`).join('')}</ol>`:'<p><b>Pistas:</b> pendientes o retiradas.</p>'}${a.requirements?.length?`<p><b>Criterios configurados</b></p><ul>${a.requirements.map(x=>`<li>${e([x.label,x.description,x.demandRole].filter(Boolean).join(' · '))}</li>`).join('')}</ul>`:''}</article>`
   :phases.map((phase,pi)=>`<h4>${e(phase.name||`Fase ${pi+1}`)}</h4>${(phase.activities||[]).map(row=>`<article class="callout info" style="display:block"><p><b>${e(row.activityId||'Actividad')} · ${e(row.purpose||'')}</b></p><p><b>Producto</b><br>${e(row.responseDemand?.product||'Pendiente')}</p><p><b>Preparación</b><br>${e(row.preparation?.support||'Pendiente')}</p></article>`).join('')}`).join('');
  const receipt=d.manualReview,editedNotice=d.manualArtifactEdited?`<p class="callout info" data-testid="manual-artifact-edit-receipt">Edición ${e(d.manualArtifactEdit?.sequence||'')} guardada por ${e(d.manualArtifactEdit?.actorId||'docente')} · ${e((d.manualArtifactEdit?.changedFields||[]).join(', ')||'pregunta retirada')}. Informe original: inválido; esta versión sigue sin validar.</p>`:'';
  const priorDecision=d.previousManualReview?`<p class="callout warn" data-testid="manual-review-prior-decision">La decisión anterior corresponde a otra versión (${e(d.previousManualReview.artifactHash)}); ya no aplica al contenido actual.</p>`:'';
  const form= d.actionAvailability?.recordManualReview?`<form data-submit="crRecordManualReview"><label for="manual-review-decision">Decisión sobre el borrador</label><select id="manual-review-decision" name="decision" data-testid="manual-review-decision"><option value="CONTINUE_DRAFT">Conservar para continuar como borrador</option><option value="REQUEST_CHANGES">Marcar que requiere cambios</option></select><label for="manual-review-reason">Motivo</label><textarea id="manual-review-reason" name="reason" data-testid="manual-review-reason" maxlength="2000" required placeholder="Explica tu decisión sobre este contenido."></textarea><p><small>Registrar solo guarda la decisión y el motivo. La generación sigue en pausa.</small></p><button class="btn btn-pri" type="submit" data-testid="record-manual-review">Registrar mi decisión</button></form>`:'';
  const regenerate=saved.kind==='QUESTION'&&d.actionAvailability?.regenerateManualQuestion
   ?'<button class="btn btn-pri" data-act="crRegenerateManualArtifact" data-testid="regenerate-manual-question">Regenerar esta pregunta con IA</button>'
   :saved.kind==='QUESTION'&&d.manualQuestionRegenerationAvailabilityReason?`<small data-testid="manual-question-regeneration-unavailable">${e(d.manualQuestionRegenerationAvailabilityReason)}</small>`:'';
  const regenerateComponent=saved.kind==='QUESTION'&&d.actionAvailability?.regenerateManualComponent
   ?'<button class="btn" data-act="crRegenerateManualComponent" data-testid="regenerate-manual-component">Regenerar una parte de esta pregunta</button>':'';
  const regeneratePhase=saved.kind==='QUESTION'&&d.actionAvailability?.regenerateManualPhase
   ?'<button class="btn btn-pri" data-act="crRegenerateManualPhase" data-testid="regenerate-manual-phase">Regenerar todas las preguntas de esta fase</button>':'';
  const incorporate=saved.kind==='QUESTION'&&d.actionAvailability?.incorporateRecoveredQuestion
   ?'<button class="btn btn-pri" data-act="crIncorporateManualArtifact" data-testid="incorporate-manual-artifact">Incorporar esta pregunta al borrador</button>':'';
  const recoverablePhaseQuestions=Array.isArray(d.manualPhaseArtifact?.recoverableQuestions)?d.manualPhaseArtifact.recoverableQuestions:[];
  const phaseAdoption=saved.kind==='QUESTION'&&d.actionAvailability?.incorporateRecoveredPhaseQuestions&&recoverablePhaseQuestions.length
   ?'<button class="btn btn-pri" data-act="crIncorporateRecoveredPhaseQuestions" data-testid="incorporate-recovered-phase-questions">Incorporar preguntas recuperadas de esta fase</button>':'';
  const phaseAdoptionInventory=recoverablePhaseQuestions.length?`<details data-testid="recoverable-phase-question-list" style="margin:8px 0"><summary>${recoverablePhaseQuestions.length} pregunta(s) de «${e(d.manualPhaseArtifact.phaseName||'la fase')}» tienen contenido recuperable</summary><p>La revisión firmada corresponde a cada pregunta por separado. Puedes elegir cuáles incorporar; los espacios aún vacíos no se ofrecen.</p><ol>${recoverablePhaseQuestions.map(row=>`<li><b>${Number(row.itemIndex)+1}. ${e(row.question||'Pregunta sin consigna completa')}</b><br>${e(row.scenario||'Sin contexto guardado')}<br><small>${row.sourceKind==='SIGNED_REVIEW_UNIT'?`Recibo individual · ${e(row.reviewState)}; aún requiere decisión docente.`:'Artefacto firmado asociado al informe fallido; pendiente de revisar.'}</small></li>`).join('')}</ol></details>`:'';
  const phaseAdoptionReceipt=d.manualPhaseAdoption?`<p class="callout info" role="status" data-testid="manual-phase-adoption-receipt">Preguntas incorporadas: ${e((d.manualPhaseAdoption.items||[]).join(', '))} · revisión ${Number(d.manualPhaseAdoption.appliedRevision)}. Siguen sin validar y no se publicaron.</p>`:'';
  const incorporated=d.manualArtifactAdoption?`<p class="callout info" role="status" data-testid="manual-artifact-adopted">Pregunta incorporada en la revisión ${e(d.manualArtifactAdoption.appliedRevision)}. Sigue sin validar; la publicación permanece bloqueada.</p>`:'';
  const phaseUnavailable=saved.kind==='QUESTION'&&d.manualPhaseRegenerationAvailabilityReason
   ?`<small data-testid="manual-phase-regeneration-unavailable">${e(d.manualPhaseRegenerationAvailabilityReason)}</small>`:'';
  return `<section class="callout warn" style="display:block" data-testid="authoring-manual-review"><h3>${d.manualArtifactEdited?(removed?'Pregunta retirada · contenido conservado':'Edición guardada · revisión pendiente'):receipt?'Decisión docente registrada':'Revisión del docente'}</h3><p>${d.manualArtifactEdited?'El informe inválido corresponde a la versión anterior. La edición no se ha validado ni aplicada; puedes modificarla, restaurarla o retirarla sin llamar a IA.':receipt?'Tu decisión se guardó. El contenido sigue pendiente de validación.':d.historyReadOnly?'Consulta el contenido de esta revisión.':'El informe automático es inválido; no permite concluir que el contenido tenga un defecto ni que esté correcto. Revisa el contenido antes de decidir.'}</p><details ${saved.kind==='QUESTION'&&!receipt?'open':''}><summary>Inspeccionar contenido recuperado · ${e(saved.kind==='QUESTION'?'Pregunta':'Diseño')} · ${e(saved.unit)}</summary><p class="mut">${d.manualArtifactEdited?'Versión actual editada en recuperación.':'Contenido exacto asociado al informe automático fallido.'}</p>${content}</details>${phaseAdoptionReceipt}${phaseAdoptionInventory}${!d.actionAvailability?.edit&&phaseAdoption?`<div class="row" style="gap:8px;flex-wrap:wrap">${phaseAdoption}</div>`:''}${editedNotice}${priorDecision}${incorporated}${receipt?`<p role="status" data-testid="manual-review-recorded"><b>Decisión registrada:</b> ${receipt.decision==='CONTINUE_DRAFT'?'Conservar para continuar como borrador':'Solicitar cambios'}. ${e(receipt.reason)}</p>`:''}${saved.kind==='QUESTION'&&d.actionAvailability?.edit?`<div class="row" style="gap:8px;flex-wrap:wrap"><button class="btn btn-pri" data-act="crEditManualArtifact" data-testid="edit-manual-artifact">${removed?'Restaurar o editar pregunta':'Editar contenido guardado'}</button>${!removed?'<button class="btn" data-act="crRemoveManualArtifact" data-testid="remove-manual-artifact">Retirar pregunta y dejar pendiente</button>':''}${regenerate}${regenerateComponent}${regeneratePhase}${incorporate}${phaseAdoption}</div><p><small>El editor permite guardar campos incompletos. Se conserva motivo, actor y hashes; el borrador, las dependencias y la publicación no se modifican.</small></p>${phaseUnavailable}`:''}${form}<details><summary>${d.manualArtifactEdited?'Diagnóstico del informe automático anterior':'Diagnóstico técnico del informe inválido'}</summary><p>Las citas y observaciones corresponden a la versión que revisó el modelo. No prueban un defecto ni la validez de la versión editada.</p><ul>${(d.issues||[]).map(x=>`<li>${e(typeof x==='string'?x:JSON.stringify(x))}</li>`).join('')}</ul></details></section>`;
 }
function recoverableInventoryPanel(d){
 const inventory=d.recoverableInventory,entries=Array.isArray(inventory?.entries)?inventory.entries:[];
 if(!entries.length)return '';
 const labels={DESIGN:'Diseño',RUBRIC:'Rúbrica',QUESTION_OR_PHASE:'Pregunta o fase',ASSESSMENT_OR_REVIEW:'Evaluación o revisión',
  COMPONENT_COMPLETION:'Componentes completados',RESOURCE:'Recurso',GENERATION_COMPONENT:'Componente generado',PROVIDER_RESPONSE_RECEIPT:'Respuesta recibida',
  EDITED_ARTIFACT:'Componente editado por docente',PARTIAL_CANDIDATE:'Candidato parcial',CANDIDATE:'Candidato'};
 const states={NOT_ASSESSED:'Sin evaluar',RECEIVED_NOT_ASSESSED:'Recibido · pendiente de evaluación',PARTIAL:'Parcial',HISTORICAL_VARIANT:'Versión anterior conservada',
  REVIEW_RECEIPT_VERIFIED:'Recibo de revisión verificable',TEACHER_EDIT_PENDING_REVIEW:'Edición docente · revisión pendiente',PARTIAL_NOT_ASSESSED:'Parcial · sin evaluar',READY_FOR_TEACHER_REVIEW:'Listo para revisión docente'};
 const rows=entries.map((row,index)=>{
  let artifact='';try{artifact=JSON.stringify(row.artifact,null,2)}catch{artifact='Contenido no serializable; se conserva el recibo.'}
  const title=`${labels[row.kind]||row.kind||'Componente'}${row.unit?` · ${row.unit}`:''}`;
  const adopt=row.kind==='DESIGN'&&row.key==='designRecovery'&&row.canIncorporate
   ?`<button type="button" class="btn btn-pri" data-act="crIncorporateRecoveredDesign" data-artifact-hash="${e(row.sourceHash||'')}" data-testid="incorporate-recovered-design">Incorporar estructura editable</button>`:'';
  const adopted=row.kind==='DESIGN'&&Boolean(d.designArtifactAdoption)&&d.designArtifactAdoption.artifactHash===row.sourceHash
   ?`<p class="callout info" role="status" data-testid="recovered-design-adopted">Estructura incorporada en la revisión ${Number(d.designArtifactAdoption.appliedRevision)}. Las preguntas siguen pendientes; el contenido no está validado y no se publicó.</p>`:'';
  return `<details data-testid="authoring-recoverable-artifact" data-source-revision="${Number(row.sourceRevision)||Number(d.sourceRevision)||0}" style="margin:6px 0"><summary>${e(title)} · ${e(states[row.state]||row.state||'Sin evaluar')}${row.preferredForInspection?' · versión preferida para inspección':''}</summary><small>Origen: ${e(row.source||'checkpoint')} · revisión fuente: ${Number(row.sourceRevision)||Number(d.sourceRevision)||'desconocida'}${row.receivedAt?` · recibido: ${new Date(Number(row.receivedAt)).toLocaleString()}`:''}</small>${adopted}${adopt}<pre style="white-space:pre-wrap;overflow:auto;max-height:360px;margin-top:6px">${e(artifact)}</pre></details>`;
 }).join('');
 return `<details class="callout info" data-testid="authoring-recoverable-inventory" style="margin-top:10px"><summary>Ver ${entries.length} componente(s) y versiones recuperables · revisión fuente ${Number(inventory.sourceRevision)||Number(d.sourceRevision)||'desconocida'}</summary><p class="mut">Se muestra evidencia conservada, no una certificación. “Sin evaluar” no significa aprobado. Ningún componente de este historial se incorpora al borrador automáticamente.</p>${rows}</details>`;
}

let authoringHistoryView={draftId:null,items:[],nextCursor:null,hasMore:false};
function generationHistoryHtml(){
 const items=authoringHistoryView.items||[];
 return `<div data-testid="authoring-generation-history"><p>Las operaciones pueden pertenecer a revisiones anteriores. Abrirlas solo muestra evidencia y no cambia el borrador.</p>${items.length?items.map(row=>{const discarded=row.candidateDisposition?.decision==='DISCARDED';return `<div class="row" style="gap:8px;margin:8px 0;align-items:center"><div><b data-testid="authoring-history-status">${discarded?'DESCARTADA':e(row.status)} · ${e(row.stage||'sin etapa')}</b><br><small>Revisión ${Number(row.sourceRevision)} · ${new Date(Number(discarded?row.candidateDisposition.decidedAt:row.updatedAt)).toLocaleString()}${discarded?' · decisión docente guardada':''}${row.errorCode?` · ${e(row.errorCode)}`:''}</small></div><span class="sp"></span><button type="button" class="btn btn-sm" data-act="crInspectGenerationHistoryOperation" data-operation-id="${e(row.id)}">Inspeccionar</button></div>`}).join(''):'<p class="mut">No hay operaciones guardadas para este borrador.</p>'}${authoringHistoryView.hasMore?`<button type="button" class="btn btn-sm" data-act="crMoreGenerationHistory" data-cursor="${e(authoringHistoryView.nextCursor||'')}">Cargar más</button>`:''}</div>`;
}
function showDiscardedCandidateHistory(operation){
 const disposition=operation.progress?.candidateDisposition,candidate=operation.candidate||{},phases=candidate.phases||[];
 let artifact='';try{artifact=JSON.stringify(candidate,null,2)}catch{artifact='La propuesta se conserva en el historial.'}
 const outline=phases.map((phase,index)=>`<li><b>${e(phase.name||`Fase ${index+1}`)}</b> · ${(phase.items||[]).length} pregunta(s)</li>`).join('');
 UI.modal({title:'Propuesta descartada · solo lectura',wide:true,body:`<section data-testid="discarded-candidate-history"><div class="callout info" role="status"><b>No está aplicada ni se puede reactivar desde el historial.</b><div>El borrador no cambió por este descarte. Puedes generar una propuesta nueva cuando quieras.</div></div><p><b>${e(candidate.title||'Propuesta sin título')}</b></p><p>Decidió ${e(disposition?.actorId||'docente autorizado')} · ${disposition?.decidedAt?new Date(Number(disposition.decidedAt)).toLocaleString():'fecha no disponible'} · revisión del borrador ${Number(disposition?.draftRevision)||'—'}</p>${outline?`<ul>${outline}</ul>`:''}<details><summary>Consultar contenido conservado</summary><pre style="white-space:pre-wrap;overflow:auto;max-height:50vh">${e(artifact)}</pre></details></section>`});
}
async function openGenerationHistory(cursor=''){
 const draftId=CR()?.draftId;if(!draftId)return;
 const owner=captureCreatorContext();
 try{
  const suffix=cursor?`&cursor=${encodeURIComponent(cursor)}`:'';
  const result=await App.api.get(`/api/v1/authoring/drafts/${encodeURIComponent(draftId)}/generation/history?limit=20${suffix}`,{timeout:45000});
  if(!creatorContextIsCurrent(owner)||CR()?.draftId!==draftId)return;
  authoringHistoryView={draftId,items:cursor&&authoringHistoryView.draftId===draftId?[...(authoringHistoryView.items||[]),...(result.items||[])]:result.items||[],
   nextCursor:result.nextCursor||null,hasMore:Boolean(result.hasMore)};
  UI.modal({title:'Historial de generación',body:generationHistoryHtml()});
 }catch(error){UI.toast(error.message||'No se pudo cargar el historial de generación.','warn')}
}
App.act('crLoadGenerationHistory',()=>openGenerationHistory());
App.act('crMoreGenerationHistory',el=>openGenerationHistory(el.dataset.cursor||''));
App.act('crInspectGenerationHistoryOperation',async el=>{
 const owner=captureCreatorContext(),id=el.dataset.operationId;
 try{const operation=(await App.api.get(`/api/v1/authoring/operations/${encodeURIComponent(id)}`,{timeout:45000}))?.operation;
  if(!operation||operation.id!==id||!creatorContextIsCurrent(owner)||CR()?.draftId!==operation.draftId)return;
  UI.close(true);
  if(operation.progress?.candidateDisposition?.decision==='DISCARDED')showDiscardedCandidateHistory(operation);
  else if(isDocumentImportOperation(operation)&&operation.status==='COMPLETED'&&Number(operation.baseRevision)===Number(CR().revision))await showDocumentImportOperation(operation);
  else if(operation.status==='COMPLETED'&&operation.candidate&&Number(operation.baseRevision)===Number(CR().revision)){
   // Actions in the review drawer must target the inspected proposal.
   App.mutate(state=>{state.creator.pendingOperation=operation},true);
   showCandidateReviewModal(operation);
  }
  else rememberGenerationFailure({...operation,progress:{...operation.progress,historyReadOnly:true}});
  App.refresh();
 }catch(error){UI.toast(error.message||'No se pudo abrir la operación guardada.','warn')}
});

// Only a display preference. All proposal contents stay on the server.
function bookmarkKey(c){return JSON.stringify(['cr-position',creatorContextKey(c),c.revision])}
function bookmarkQuestion(c,item){
 if(!c?.draftId||!item?.id)return;
 try{sessionStorage.setItem(bookmarkKey(c),String(item.id))}catch{}
}
function restoreQuestion(c){
 if(c.step!=='proposal'||!c.draftId)return;
 let id;try{id=sessionStorage.getItem(bookmarkKey(c))}catch{return}
 if(!id)return;
 for(const [pi,phase] of (c.cfg.phases||[]).entries()){
  const item=phase.items?.find(x=>x.id===id);if(!item)continue;
  focusItem(item);
  const key=authoringPhaseUiKey(phase,pi);
  if(!App.authoringPanels.phaseExpanded(key))App.authoringPanels.togglePhase(key);
  return;
 }
}
function postponeKey(c,d){
 return JSON.stringify(['cr-pending',creatorContextKey(c),d.baseRevision,d.operationId]);
}
function isPostponed(c,d){
 if(!d.operationId)return false;
 try{return sessionStorage.getItem(postponeKey(c,d))==='1'}catch{return false}
}
function designReportLimit(d){
 const reports=d.executionSummary?.units?.find(u=>u.group==='DESIGN')?.reports;
 return reports&&reports.used>=reports.limit?reports:null;
}
function canRecheckGuidance(q){
 return q?.canCorrect&&q.guidancePresent&&q.issues?.length>0&&q.issues.every(i=>i.code==='AUTHORING_COMPONENT_GUIDANCE_MISSING');
}
function correctionHelp(q){
 const issues=q.issues||[];
 if(issues.some(i=>i.code==='AUTHORING_COMPONENT_GUIDANCE_MISSING')){
  if(canRecheckGuidance(q))return 'La orientación ya está en el texto con el encabezado «'+q.guidanceLabel+'». Revísala y confirma si quieres continuar sin reescribirla.';
  if(!q.guidancePresent)return 'En «Contexto y datos del caso», empieza con «'+(q.guidanceLabel||'Orientación previa')+':» y una indicación breve que ayude sin dar la respuesta.';
 }
 if(issues.some(i=>i.component==='RESOURCE')&&q.resourceType==='TABLE')return 'Completa la tabla de la pregunta. Revisa los encabezados y escribe una fila de valores por línea, con las celdas separadas por |.';
 const issue=issues.find(i=>i.message||i.suggestedAction);
 return issue?.suggestedAction||issue?.message||'Revisa los campos pendientes, explica el cambio y guarda la corrección. Las preguntas anteriores se conservan.';
}
function recoveryStep(d){
 if(d.historyReadOnly||d.resuming||d.status!=='FAILED'||d.relationRecovery||d.reconciliationRequired||d.pollLost)return null;
 if(d.questionRecovery){
  const q=d.questionRecovery;
  if(q.incorporated)return ['Pregunta incorporada','Vuelve al editor para completar la revisión antes de publicar.'];
  if(!q.canCorrect)return ['La revisión automática está en pausa',d.actionAvailability?.incorporateRecoveredQuestion?
   'Puedes incorporar la pregunta al borrador para editarla a mano. Seguirá pendiente de validación.':'Puedes seguir trabajando en el editor. La propuesta se conserva por separado.'];
  const here='Fase '+(Number(q.target.phaseIndex)+1)+' · pregunta '+(Number(q.target.itemIndex)+1);
  return [canRecheckGuidance(q)?'Confirma la orientación de la pregunta':here+' · revisión pendiente',correctionHelp(q)];
 }
 if(d.errorCode==='AUTHORING_REVIEW_REPAIR_CONFLICT')
  return ['Revisa la ayuda de la pregunta',generationFailureSummary(d.errorCode,d.stage)];
 if(d.humanEscalation?.canAccept)return ['Revisa las observaciones','Si estás de acuerdo, indica el motivo y confirma para continuar con IA. También puedes seguir en el editor sin aceptar.'];
 const reports=designReportLimit(d),edit=d.designEditing;
 if((edit||d.designRecovery)&&reports){
  return ['Se agotaron las revisiones de este diseño','Daniela usó '+reports.used+' de '+reports.limit+' revisiones. Puedes consultar el diseño guardado y seguir en el editor. El intento se conserva por separado.'];
 }
 if(d.manualReviewArtifact?.kind==='DESIGN'&&!d.manualReview&&d.actionAvailability?.recordManualReview)
  return ['Revisa el diseño antes de continuar','Comprueba las actividades y explica tu decisión. Registrar la decisión guarda tu criterio. Después puedes editar el diseño o pedir una revisión con IA si hay intentos disponibles.'];
 if(edit||d.designRecovery){
  const title=d.manualReview?'Decisión guardada':edit?.saved?'Diseño guardado':'Revisa el diseño del taller';
  if(edit?.issues?.length)return [title,'Corrige los datos señalados en el diseño y guarda los cambios.'];
  if(edit?.saved&&edit.canContinue)return [title,edit.canCompleteRubric?'Confirma que Daniela puede completar la rúbrica y continúa con IA.':'Continúa desde el diseño guardado para revisar y redactar las preguntas con IA.'];
  if(d.manualReview?.decision==='REQUEST_CHANGES')return [title,'Abre el diseño y la rúbrica para hacer los cambios. Guardar conserva tu edición sin usar IA.'];
  if(d.designRecovery?.canRetry&&!edit?.saved)return [title,'Puedes pedir otra revisión del diseño con IA o editarlo antes de continuar. Todavía no se han aplicado preguntas.'];
  return [title,edit?.saved?'El diseño se conserva. No hay otra revisión automática disponible en este intento.':'Consulta el diseño y la rúbrica. Puedes hacer ajustes sin consumir IA o seguir en el editor.'];
 }
 if(d.manualReviewArtifact)return d.manualReview?['Decisión guardada','Elige cómo seguir con la pregunta. La decisión por sí sola no aplica cambios al taller.']:null;
 if(['AUTHORING_ACTION_BUDGET_EXHAUSTED','AUTHORING_OPERATION_BUDGET_EXHAUSTED'].includes(d.errorCode))
  return ['Este intento alcanzó su límite','La generación se detuvo. Puedes consultar lo recuperado o continuar con tu borrador sin iniciar otra generación.'];
 return null;
}
function manualExit(d){
 const design=d.actionAvailability?.incorporateRecoveredDesign&&d.recoverableInventory?.entries?.find(row=>row.key==='designRecovery'&&row.canIncorporate&&row.sourceHash);
 const copy=design?`<button type="button" class="btn btn-sec" data-act="crIncorporateRecoveredDesign" data-artifact-hash="${e(design.sourceHash)}">Usar solo la estructura</button>`:'';
 return `<div class="cr-recovery-exit"><div class="row"><button type="button" class="btn btn-sec" data-act="crContinueWorkshop">Seguir en el editor</button>${copy}</div>
 <small>El editor abre tu borrador sin aplicar esta propuesta. Puedes volver desde «Pendientes».${copy?' Usar la estructura copia las fases y la rúbrica sin preguntas, previa confirmación.':''}</small></div>`;
}
function continuityView(c,d){
 const review=d.relationRecovery;
 const global=!!review||(d.stage==='COHERENCE_REVIEW'&&d.promptDiagnostics?.latest?.unitGroup==='RELATIONS'&&d.errorCode==='AUTHORING_PROMPT_CONTEXT_EXCEEDED');
 const verified=Number.isInteger(review?.verified)&&review.verified>=0&&review.verified<=review.total&&review.total>0?review.verified:null;
 const title=global?(d.resuming?'Revisando las conexiones entre preguntas':'Falta comprobar cómo se conectan las preguntas'):
  d.status==='CANCELLED'?'Intento cancelado · evidencia conservada':d.resuming?'Retomando el trabajo guardado':d.designRecovery?'Revisa el diseño del taller':'El intento anterior de generación necesita atención';
 const description=global?(verified>0?'Puedes consultar las preguntas revisadas. Siguen separadas de tu borrador.':'La revisión abarca el taller completo. Puedes continuar con tu borrador.'):
  d.designRecovery?'La generación se detuvo durante el diseño, antes de redactar las preguntas.':generationFailureSummary(d.errorCode,d.stage);
 return {title,description,global,verified,total:review?.total,
  questions:Array.isArray(review?.questions)?review.questions.filter(x=>x?.question):[],
  canReview:!!(review?.available&&d.resumeAvailable&&d.status==='FAILED'&&d.operationId&&c.draftId&&Number(d.baseRevision)===Number(c.revision))};
}
function generationDiagnosticPanel(c){
 if(c.pendingGenerationOperationId&&App.ui.f.crPollLost===c.pendingGenerationOperationId)
  return `<section class="callout warn" role="status">Daniela recibió la solicitud. Se interrumpió la consulta del progreso. <button type="button" class="btn btn-sec" data-act="crCheckGeneration">Consultar estado</button></section>`;
 const d=c.generationDiagnostic;if(!d)return '';
 const artifact=d.artifactState==='CANDIDATE_SAVED'?'Hay un candidato guardado, pero esta operación no lo marcó como listo para aplicar.':
  d.recoverable?'Se conservaron respuestas de etapas completadas para diagnóstico y recuperación.':
  'No se completó un candidato nuevo. El contenido guardado del borrador permanece disponible.';
 const canResume=Boolean(d.resumeAvailable&&d.status==='FAILED'&&d.operationId&&c.draftId);
 const target=d.recoveryTarget||{},pi=Number.isInteger(target.phaseIndex)?target.phaseIndex:-1;
 const phase=c.cfg?.phases?.[pi],ii=target.itemId?phase?.items?.findIndex(item=>item.id===target.itemId):-1;
 const snapshot=d.progressSnapshot;
 const unitProgress=snapshot?`<div class="callout info" data-testid="authoring-generation-unit-progress" role="status" style="margin:10px 0"><b>${snapshot.phaseIndex!==null?`Fase ${snapshot.phaseIndex+1}`:'Taller'}${snapshot.itemIndex!==null?` · pregunta ${snapshot.itemIndex+1}`:''}</b><br><span>${snapshot.verifiedItems} verificadas · ${snapshot.draftedItems} redactadas · ${snapshot.notStartedItems} sin iniciar</span>${snapshot.draftedItems>snapshot.verifiedItems?'<br><small>La pregunta redactada permanece pendiente de evaluación y revisión.</small>':''}</div>`:'';
 const dispositionLabels=d.designRecovery?{INVALID_REVIEW_REPORT:'El informe del diseño requiere corrección. Se conserva la planificación, sin preguntas aplicadas.',CONTENT_DEFECT:'El diseño conserva defectos comprobados. Revisa las actividades guardadas y las acciones disponibles.',PEDAGOGICAL_DECISION_PENDING:'La intención del diseño requiere una decisión del docente.'}:{INVALID_REVIEW_REPORT:'Informe del revisor inválido; se conserva la pregunta para repetir solo la revisión.',CONTENT_DEFECT:'La pregunta conserva defectos comprobados y no puede avanzar automáticamente.',PEDAGOGICAL_DECISION_PENDING:'La revisión requiere una decisión pedagógica del docente.'};
 const disposition=d.reviewDisposition?`<div class="callout ${d.reviewDisposition==='INVALID_REVIEW_REPORT'?'info':'warn'}" data-testid="authoring-review-disposition" role="status">${e(dispositionLabels[d.reviewDisposition]||'La revisión requiere atención del docente.')}</div>`:'';
 const saved=d.recoveryArtifact,requirements=Array.isArray(saved?.requirements)?saved.requirements:[],hints=Array.isArray(saved?.hints)?saved.hints:[];
 const recoveryArtifact=saved?`<details class="callout info" data-testid="authoring-recovery-artifact" style="margin-top:10px"><summary>Ver pregunta y evidencias guardadas · Fase ${Number(saved.phaseIndex)+1}, pregunta ${Number(saved.itemIndex)+1}</summary><div style="margin-top:8px"><small>Vista docente de diagnóstico. Esta propuesta no se incorporó al borrador ni se publicó.</small>${saved.scenario?`<p><b>Contexto</b><br>${e(saved.scenario)}</p>`:''}<p><b>Consigna</b><br>${e(saved.question||'Sin consigna guardada.')}</p>${saved.expectedSolution?`<p><b>Respuesta esperada</b><br>${e(saved.expectedSolution)}</p>`:''}${saved.expectedEvidence?`<p><b>Evidencia esperada</b><br>${e(saved.expectedEvidence)}</p>`:''}${requirements.length?`<p><b>Criterios locales</b></p><ul>${requirements.map(row=>`<li>${e([row.label,row.description,row.demandRole].filter(Boolean).join(' · '))}</li>`).join('')}</ul>`:''}${hints.length?`<p><b>Pistas propuestas</b></p><ol>${hints.map(hint=>`<li>${e(hint)}</li>`).join('')}</ol>`:''}<p class="mut">Puedes usar esta evidencia para corregir el contenido desde el editor del borrador. No se reanuda ni se aplica automáticamente.</p></div></details>`:'';
 // A conflict can offer both teacher approval and a manual edit of the original question.
 const editConflict=d.errorCode==='AUTHORING_REVIEW_REPAIR_CONFLICT'&&ii>=0&&
  d.status==='FAILED'&&!d.resuming&&!d.reconciliationRequired&&!d.pollLost;
 const recovery=d.decisionRequired?`<div class="row" data-testid="authoring-review-recovery" style="gap:8px;margin-top:10px;flex-wrap:wrap">${ii>=0?`<button class="btn btn-sm" data-act="crEditItem" data-pi="${pi}" data-ii="${ii}">Editar pregunta</button><button class="btn btn-sm" data-act="crRegenerateItem" data-pi="${pi}" data-ii="${ii}">Regenerar pregunta</button>`:''}${phase?`<button class="btn btn-sm" data-act="crRegeneratePhase" data-pi="${pi}">Regenerar fase</button>`:''}<small>Conservamos el borrador. Revisa la consigna, la ayuda y el producto esperado en el editor antes de generar una nueva propuesta.</small></div>`:'';
 const issues=d.issues.length?`<ul>${d.issues.map(issue=>`<li>${e(issue)}</li>`).join('')}</ul>`:'<p class="mut">No hay hallazgos detallados adicionales.</p>';
 const promptMetric=d.promptDiagnostics?.latest;
 const promptSizeDiagnostic=d.errorCode==='AUTHORING_PROMPT_CONTEXT_EXCEEDED'&&promptMetric?`<div class="callout warn" data-testid="authoring-prompt-size-diagnostic" role="status"><b>Diagnóstico del tamaño del prompt</b><p>Etapa ${e(promptMetric.stage)} · entrada estimada ${Number(promptMetric.estimatedInputTokens).toLocaleString('es-CO')} tokens / límite local ${Number(promptMetric.inputTokenLimit).toLocaleString('es-CO')} · salida solicitada ${Number(promptMetric.outputTokenLimit).toLocaleString('es-CO')} tokens.</p><p>Sistema: ${Number(promptMetric.systemCharacters).toLocaleString('es-CO')} caracteres; solicitud: ${Number(promptMetric.userCharacters).toLocaleString('es-CO')} caracteres. Método: estimación local por caracteres/2, no uso reportado por el proveedor.</p>${promptMetric.userPromptFields?.length?`<p>Campos más grandes: ${promptMetric.userPromptFields.slice(0,4).map(field=>`${e(field.name)} (${Number(field.characters).toLocaleString('es-CO')} caracteres)`).join(' · ')}</p>`:''}<small>La solicitud no llegó al proveedor ni reservó tokens/cuota. Reduce el contexto/fuentes o genera una fase o pregunta más pequeña y conserva el borrador.</small></div>`:'';
 const promptEntries=(d.promptDiagnostics?.recent||[]).slice(-5);
 const promptSectionsText=metric=>{const fields=metric.userPromptSections||metric.userPromptFields||[];
  const selected=[...fields.slice(0,3),...fields.filter(field=>String(field.name||'').startsWith('citationRules.'))];
  return [...new Map(selected.map(field=>[field.name,field])).values()].slice(0,8)
   .map(field=>`${e(field.name)}: ${Number(field.characters).toLocaleString('es-CO')} caracteres`).join(' · ');};
 const promptDiagnosticsDisclosure=promptEntries.length?`<details data-testid="authoring-prompt-diagnostics" style="margin:8px 0"><summary>Ver tamaño y composición de los prompts guardados</summary><div class="callout info" style="margin-top:8px"><small>Son estimaciones locales por caracteres/2, no tokens facturados ni el límite de contexto del proveedor. Límite aplicado: ${promptMetric?.inputLimitBasis==='LOCAL_OUTPUT_MULTIPLIER'?`salida × ${Number(promptMetric.inputLimitMultiplier)||10}`:'configuración local'}.</small>${promptEntries.map(metric=>`<p><b>${e(metric.stage)}</b>${metric.unitGroup?` · grupo ${e(metric.unitGroup)}`:''} · entrada estimada ${Number(metric.estimatedInputTokens).toLocaleString('es-CO')} / techo local ${Number(metric.inputTokenLimit).toLocaleString('es-CO')} · salida ${Number(metric.outputTokenLimit).toLocaleString('es-CO')} · ${e(metric.provider||'proveedor')} / ${e(metric.model||'modelo')}<br>${promptSectionsText(metric)||'Sin desglose de secciones disponible.'}</p>`).join('')}</div></details>`:'';
 const view=continuityView(c,d),step=view.global?null:recoveryStep(d);
 if(step)[view.title,view.description]=step;
 if(d.postponed&&!d.resuming)return `<div class="cr-continuity cr-later" data-testid="authoring-generation-diagnostic"><button class="btn btn-sm" data-act="crRestoreDiagnostic">Pendientes (1) · ${e(view.title)}</button></div>`;
 return `<section class="cr-continuity" data-testid="authoring-generation-diagnostic" aria-labelledby="cr-next-action">
  <div class="cr-notice-head"><div><div class="cr-kicker">${d.historyReadOnly?'En el historial':d.resuming?'En curso':d.status==='CANCELLED'?'Cancelado':'Revisión pendiente'}</div>
   <h3 id="cr-next-action" tabindex="-1">${e(view.title)}</h3></div>
   ${!d.resuming?'<button type="button" class="btn btn-sm btn-ghost" data-act="crDismissGenerationDiagnostic" title="Ocultar diagnóstico">Posponer</button>':''}</div>
  <p role="status" ${step?'data-testid="recovery-next-step"':''}>${e(view.description)}</p>
  ${view.global?`<div class="cr-chips" data-testid="authoring-relations-progress">${view.verified!=null?`<span>${view.verified} de ${view.total} revisadas individualmente</span>`:''}<span>Revisión conjunta ${d.resuming?'en curso':'pendiente'}</span></div>`:unitProgress}
  ${view.questions.length?`<details data-testid="authoring-question-previews"><summary>Ver preguntas revisadas (${view.questions.length})</summary><ol>${view.questions.map((x,index)=>`<li><small>Fase ${Number(x.phaseIndex)+1} · Pregunta ${Number(x.itemIndex)+1}</small><p>${e(x.question)}</p>${d.historyReadOnly||d.resuming?'':`<button type="button" class="btn btn-sm btn-sec" data-act="crUseVerifiedStem" data-at="${index}">Usar enunciado en una pregunta nueva</button>`}</li>`).join('')}</ol></details>`:''}
  ${view.global&&!d.historyReadOnly&&!d.resuming?`<div class="cr-chips">
   ${view.canReview?`<button type="button" class="btn btn-sm btn-pri" data-act="crResumeGeneration" data-operation-id="${e(d.operationId)}">Revisar con Daniela</button>`:''}
   <button type="button" class="btn btn-sm" data-act="crContinueWorkshop">Seguir editando</button>
   <button type="button" class="btn btn-sm" data-act="crContinuityChat">Preguntar a Daniela</button></div>
   ${view.canReview?'<small>Usa IA para revisar las relaciones y, si corresponde, preparar la bienvenida. Podrás revisar el resultado antes de aplicarlo.</small>':'<small>La revisión automática requiere una versión compatible. Puedes continuar a mano.</small>'}`:''}
  ${d.pollLost?'<button type="button" class="btn btn-sec" data-act="crCheckRecovery">Consultar estado</button>':d.resuming?'<div role="status"><span class="authoring-generation-spinner" aria-hidden="true"></span> Verificando los avances guardados…</div>':''}
  ${d.currentProgressMessage?`<div class="callout info" data-testid="authoring-generation-live-progress" role="status">${e(d.currentProgressMessage)}</div>`:''}
  ${d.reviewDisposition==='CONTENT_DEFECT'&&canRecheckGuidance(d.questionRecovery)&&!d.historyReadOnly?'':disposition}
  ${manualReviewPanel(d)}
  ${d.historyReadOnly?`<p class="callout info" data-testid="authoring-history-read-only">Operación de historial: revisión fuente ${Number(d.sourceRevision)||'desconocida'} · borrador actual ${Number(d.currentRevision)||'desconocida'}. No se puede reanudar ni regenerar desde aquí. Si la pregunta recuperada es íntegra y compatible, puedes pedir su incorporación explícita; la mezcla comprobará los cambios y bloqueará los conflictos.</p>`:''}
  ${d.reconciliationRequired?'<p class="callout warn" data-testid="authoring-consumption-unconfirmed">Hay consumo pendiente de confirmar. La reanudación permanece bloqueada hasta conciliar la llamada registrada; no repitas Generar para resolverlo.</p>':''}
  ${questionRecoveryPanel(d)}
  ${humanEscalationPanel(d)}
  ${designRecoveryPanel(d)}
  ${recoveryArtifact}
  ${d.errorCode==='QUOTA_EXCEEDED'&&d.detailMessage?`<p data-testid="authoring-quota-detail">${e(d.detailMessage)}</p><small>Este diagnóstico corresponde al intento registrado. Si la cuota se amplió después, prepara un nuevo intento.</small>`:''}
  ${d.historyReadOnly||d.designRecovery||d.questionRecovery||(d.humanEscalation&&!editConflict)?'':recovery}
  ${!d.historyReadOnly&&d.status==='PENDING'?`<button type="button" class="btn btn-sm" data-act="crStopFailedGeneration" data-operation-id="${e(d.operationId)}" data-testid="authoring-cancel-operation">Cancelar generación y conservar avances</button>`:''}
  ${d.status==='FAILED'&&d.needsGuidance?'<p class="callout warn" role="status">La pregunta editada perdió la orientación inicial que exige el diseño. Reanudar las mismas etapas no la recuperará. Revisa la orientación al comienzo del contexto de la pregunta en el borrador antes de iniciar otro intento.</p>':''}
  ${d.status==='FAILED'&&d.failedWithoutCandidate&&d.operationId&&d.sourceRevision&&!d.resuming&&!d.pollLost&&!d.designRecovery&&!d.questionRecovery&&!d.humanEscalation&&!d.relationRecovery&&!d.manualReviewArtifact?
   `<button type="button" class="btn btn-sec btn-sm" data-act="crStopFailedGeneration" data-operation-id="${e(d.operationId)}" data-testid="authoring-cancel-failed">Cancelar intento fallido de la revisión ${Number(d.sourceRevision)}</button>`:''}
  ${!view.global&&canResume?`<div class="row" style="margin-top:10px"><button class="btn btn-sm btn-pri" data-act="crResumeGeneration" data-operation-id="${e(d.operationId)}" ${d.retryReviewAvailable?'data-testid="authoring-review-retry"':''}>${d.retryReviewAvailable?'Reintentar revisión de la pregunta':'Reanudar etapas compatibles'}</button><small class="mut">${d.retryReviewAvailable?'Se conserva la pregunta y su evaluación; solo se solicita nuevamente un informe de revisión válido.':'Conserva el mismo trabajo; se volverán a generar solo etapas que no puedan reutilizarse.'}</small></div>`:''}
  ${!canResume&&d.errorCode==='QUOTA_EXCEEDED'&&(!d.scope||d.scope==='FULL')?`<div class="row" style="margin-top:10px"><button type="button" class="btn btn-sm btn-pri" data-act="crOpenAiModal" data-scope="FULL">Preparar un nuevo intento</button><small>Revisa la selección y pulsa Generar cuando esté lista.</small></div>`:''}
  ${!view.global&&!d.historyReadOnly&&!d.resuming&&d.status==='FAILED'&&(step||!canResume||d.manualReviewArtifact)?manualExit(d):''}
  ${recoverableInventoryPanel(d)}
  <details class="cr-technical" data-testid="authoring-technical-details"><summary>Ver diagnóstico y etapas guardadas</summary>
  <small>El intento anterior · ${e(artifact)} ${e(d.stage||'FAILED')}</small>
  ${promptSizeDiagnostic}
  ${promptDiagnosticsDisclosure}
  ${executionSummaryPanel(d.executionSummary,d.componentActions)}
  <div style="margin-top:6px"><p><b>Etapa:</b> ${e(generationStageName(d.stage))}<br><b>Código:</b> ${e(d.errorCode||'GENERATION_REQUEST_UNCONFIRMED')}<br><b>Proveedor/modelo registrado:</b> ${e(d.model||'No disponible')}<br><b>Operación:</b> ${e(d.operationId||'No confirmada')}</p>${issues}</div></details>
 </section>`;
}

function focusRecoveryStep(){
 requestAnimationFrame(()=>{if(!App.ui.modal)document.getElementById('cr-next-action')?.focus()});
}
function setDiagnosticLater(later){
 const c=CR(),d=c.generationDiagnostic;if(!d||d.resuming)return;
 if(d.operationId)try{
  const key=postponeKey(c,d);
  if(later)sessionStorage.setItem(key,'1');else sessionStorage.removeItem(key);
 }catch{/* Fall back to the current workspace only. */}
 App.mutate(state=>{state.creator.generationDiagnostic.postponed=later},true);
 refreshGenerationDiagnostic();
 document.querySelector(later?'[data-act="crRestoreDiagnostic"]':'#cr-next-action')?.focus();
}
App.act('crDismissGenerationDiagnostic',()=>setDiagnosticLater(true));
App.act('crRestoreDiagnostic',()=>setDiagnosticLater(false));
function keepWorking(chat){
 const prep=App.ui.f.aiPreparation;
 if(prep?.open){captureAiPreparation(authoringPrepForm());prep.open=false}
 if(chat&&!App.ui.f.crInput)App.ui.f.crInput='Ayúdame a revisar cómo se conectan las preguntas del taller y qué debo comprobar antes de publicarlo.';
 setDiagnosticLater(true);
 App.acts.crStep({dataset:{k:chat?'chat':'proposal'}});
 if(chat)document.getElementById('cr-in')?.focus();
 else document.querySelector('.d7-index [aria-current="true"],.d7-index [data-act="crLocate"],[data-act="crFirstQuestion"]')?.focus();
}
App.act('crContinueWorkshop',()=>keepWorking(false));
App.act('crContinuityChat',()=>keepWorking(true));
async function followQuestionRecovery(operation,diagnostic){
  const owner=captureCreatorContext();
  if(!creatorContextIsCurrent(owner)||operation.draftId!==CR().draftId||operation.id!==diagnostic.operationId)return;
  App.mutate(state=>{state.creator.pendingGenerationOperationId=operation.id;state.creator.generationDiagnostic={...diagnostic,submitting:false,status:operation.status,resuming:true}},true);
  refreshGenerationDiagnostic();
  while(operation.status==='PENDING'){
   await new Promise(resolve=>setTimeout(resolve,1800));
   try{operation=(await App.api.get(`/api/v1/authoring/operations/${encodeURIComponent(operation.id)}`,{timeout:45000})).operation}
   catch{
    if(creatorContextIsCurrent(owner)&&CR().generationDiagnostic?.operationId===diagnostic.operationId){
     App.mutate(({creator})=>{creator.generationDiagnostic.pollLost=true},true);
     refreshGenerationDiagnostic();UI.toast('La consulta se interrumpió. Comprueba el estado sin repetir la generación.','warn');
    }
    return;
   }
   if(!creatorContextIsCurrent(owner)||CR().generationDiagnostic?.operationId!==diagnostic.operationId)return;
   App.mutate(state=>{if(state.creator.generationDiagnostic)state.creator.generationDiagnostic={...state.creator.generationDiagnostic,currentStage:operation.stage||operation.progress?.stage||'QUEUED',currentProgressMessage:generationProgressMessage(operation.progress,operation.stage),executionSummary:operation.progress?.executionSummary||state.creator.generationDiagnostic.executionSummary,componentActions:operation.progress?.componentActions||state.creator.generationDiagnostic.componentActions,progressSnapshot:generationProgressSnapshot(operation.progress,operation.stage)||state.creator.generationDiagnostic.progressSnapshot,resuming:true}},true);
   refreshGenerationDiagnostic();
  }
  if(operation.status==='COMPLETED'){
   App.mutate(state=>{state.creator.pendingGenerationOperationId=null;state.creator.generationDiagnostic=null;state.creator.pendingOperation=operation},true);
   if(!diagnostic?.relationRecovery||(Number(operation.baseRevision)===Number(CR().revision)&&!App.ui.f.crDirty&&!App.ui.modal))showCandidateReviewModal(operation);
   else{App.refresh();UI.toast('Propuesta guardada por separado. Revisa tus cambios antes de incorporarla.')}
   return;
  }
  if(operation.status==='FAILED'||operation.status==='CANCELLED')rememberGenerationFailure(operation);
  App.mutate(state=>{state.creator.pendingGenerationOperationId=null},true);
  focusRecoveryStep();
  UI.toast(operation.status==='CANCELLED'?'La operación se canceló. El borrador sigue guardado.':'La generación quedó en pausa. Revisa el siguiente paso.','warn');
}
App.act('crCheckRecovery',async el=>{
 const c=CR(),d=c.generationDiagnostic,owner=captureCreatorContext();
 if(!d?.pollLost||!d.operationId)return;
 el.disabled=true;
 try{
  const {operation}=await App.api.get(`/api/v1/authoring/operations/${encodeURIComponent(d.operationId)}`,{timeout:45000});
  if(!creatorContextIsCurrent(owner)||CR().generationDiagnostic?.operationId!==d.operationId)return;
  await followQuestionRecovery(operation,{...d,pollLost:false});
 }catch{
  if(creatorContextIsCurrent(owner)&&CR().generationDiagnostic?.operationId===d.operationId){
   CR().generationDiagnostic.pollLost=true;refreshGenerationDiagnostic();
   UI.toast('Todavía no se pudo comprobar el estado.','warn');
  }
 }finally{el.disabled=false}
});
App.act('crResumeGeneration',async el=>{
 const c=CR(),diagnostic=c.generationDiagnostic,operationId=el?.dataset.operationId||diagnostic?.operationId;
 const owner=captureCreatorContext(c);
 if(diagnostic?.relationRecovery&&!continuityView(c,diagnostic).canReview)return;
 const retryDesign=el?.dataset.designRetry==='true',acceptHuman=el?.dataset.humanAccept==='true';
 const h=diagnostic?.humanEscalation;
 const reason=acceptHuman?document.querySelector('[data-testid="authoring-human-reason"]')?.value?.trim():'';
 if(acceptHuman&&(!reason||!document.querySelector('[data-testid="authoring-human-consent"]')?.checked)){
  UI.toast('Revisa el contenido, escribe el motivo y confirma tu decisión antes de continuar.','warn');return;
 }
 if(!c.draftId||!operationId||!(acceptHuman?h?.canAccept:retryDesign?diagnostic?.designRecovery?.canRetry:diagnostic?.resumeAvailable))return;
 el.disabled=true;
 try{
  const result=await App.api.post(`/api/v1/authoring/drafts/${encodeURIComponent(c.draftId)}/generation/${encodeURIComponent(operationId)}/resume`,{expectedRevision:Number(c.revision),...(acceptHuman?{recovery:{action:'ACCEPT_OBSERVATIONS',requestId:h.requestId,artifactHash:h.artifactHash,findingsHash:h.findingsHash,reason}}:retryDesign?{recovery:{action:'RETRY_DESIGN',artifactHash:diagnostic.designRecovery.sourceHash}}:{})},{timeout:45000});
  let operation=result?.operation;if(!operation||operation.id!==operationId||operation.draftId!==c.draftId)throw new Error('El servicio no confirmó la reanudación.');
  if(!creatorContextIsCurrent(owner)||CR().generationDiagnostic?.operationId!==operationId)return;
  await followQuestionRecovery(operation,diagnostic);
 }catch(error){
  if(!creatorContextIsCurrent(owner))return;
  if(CR().generationDiagnostic?.operationId!==operationId)return;
  if(CR().generationDiagnostic?.status==='PENDING'||(diagnostic?.relationRecovery&&(!error?.status||error.status>=500))){
   CR().generationDiagnostic.status='PENDING';
   App.mutate(({creator})=>{creator.generationDiagnostic.pollLost=true},true);
   UI.toast('Se interrumpió la consulta. Puedes comprobar el estado sin volver a generar.','warn');
  }else UI.toast(error.message||'No se pudo reanudar. Conservamos los avances.','warn');
 }finally{el.disabled=false;if(creatorContextIsCurrent(owner)&&CR().generationDiagnostic?.operationId===operationId){App.mutate(state=>{if(state.creator.generationDiagnostic)state.creator.generationDiagnostic.resuming=state.creator.generationDiagnostic.status==='PENDING'},true);refreshGenerationDiagnostic()}}
});
App.act('crStopFailedGeneration',async el=>{
 const d=CR().generationDiagnostic,operationId=el?.dataset.operationId||d?.operationId;if(!operationId)return;
 const owner=captureCreatorContext(),failed=el?.dataset.testid==='authoring-cancel-failed';
 const sameFailure=()=>creatorContextIsCurrent(owner)&&CR()?.generationDiagnostic?.operationId===operationId&&
  CR().generationDiagnostic.status==='FAILED'&&CR().generationDiagnostic.failedWithoutCandidate&&!CR().generationDiagnostic.resuming;
 if(failed&&!sameFailure())return;
 const cancel=async()=>{
  if(failed&&!sameFailure())throw new Error('El intento cambió. Consulta de nuevo el historial antes de cancelar.');
  if(el?.isConnected)el.disabled=true;
  try{
   const result=await App.api.post(`/api/v1/authoring/operations/${encodeURIComponent(operationId)}/cancel`,{});
   if(failed&&result.operationId!==operationId)throw new Error('El servicio no confirmó la identidad del intento.');
   if(result.status==='CANCELLED'){
    if(creatorContextIsCurrent(owner)&&CR()?.generationDiagnostic?.operationId===operationId&&d?.operationId===operationId){App.mutate(state=>{state.creator.generationDiagnostic={...d,status:'CANCELLED',stage:'CANCELLED',errorCode:'AUTHORING_CANCELLED',resumeAvailable:false,failedWithoutCandidate:false,needsGuidance:false,
      designRecovery:d.designRecovery?{...d.designRecovery,canRetry:false}:null}},true);refreshGenerationDiagnostic();}
    UI.toast(result.alreadyCancelled?'La operación ya estaba cancelada; el borrador y su evidencia se conservan.':'Generación cancelada. El borrador, los avances y el historial se conservan.','info');
    return true;
   }else if(result.dispositionRequired){
    UI.toast('La generación ya terminó o guardó una propuesta. Puedes revisarla o retirar el borrador desde la biblioteca; no se presenta como cancelada.','warn');
    return true;
   }else throw new Error('La operación no confirmó la cancelación. Recarga el borrador y revisa su estado.');
  }catch(error){throw new Error(error.message||'No se pudo confirmar la cancelación.')}
  finally{if(el?.isConnected)el.disabled=false}
 };
 UI.confirm(failed?`El intento fallido de la revisión ${Number(d.sourceRevision)} no se podrá reanudar. Se conservarán el historial y los avances registrados. El borrador actual y las demás propuestas quedarán intactos.`:
  'Se detendrá el trabajo pendiente. Si el proveedor ya recibió una solicitud, su respuesta y consumo se conciliarán y quedarán archivados; el borrador y sus avances no se eliminarán.',cancel,
  {title:'Cancelar generación',ok:'Cancelar generación',danger:true});
});

async function recoverLatestAuthoringOperation(draftId,operationId=null){
 if(!App.api||!draftId)return;
 const owner=captureCreatorContext();if(CR()?.draftId!==draftId)return;
 const stillOwnsDraft=()=>CR()?.draftId===draftId&&creatorContextIsCurrent(owner);
 try{
  const lookup=operationId?`/api/v1/authoring/operations/${encodeURIComponent(operationId)}`:`/api/v1/authoring/drafts/${encodeURIComponent(draftId)}/generation/latest`;
  let operation=(await App.api.get(lookup,{timeout:45000}))?.operation;
  if(operationId&&(!operation||operation.id!==operationId||operation.draftId&&operation.draftId!==draftId))throw new Error('La operación no corresponde al borrador.');
  if(!operation){
   const history=await App.api.get(`/api/v1/authoring/drafts/${encodeURIComponent(draftId)}/generation/history?limit=20`,{timeout:45000});
   const newestRelevant=history?.items?.find(row=>['FAILED','CANCELLED','COMPLETED'].includes(row.status));
   const historical=newestRelevant?.candidateDisposition?.decision==='DISCARDED'?null:newestRelevant;
   if(historical){operation=(await App.api.get(`/api/v1/authoring/operations/${encodeURIComponent(historical.id)}`,{timeout:45000}))?.operation;
    if(operation)operation={...operation,progress:{...operation.progress,historyReadOnly:true}};}
  }
  if(!stillOwnsDraft())return;
  if(!operation){try{sessionStorage.removeItem(`authoring-generation:${draftId}`)}catch{}return}
  if(operation.status==='PENDING'&&operation.progress?.unitGroup==='RELATIONS'){
   const diagnostic={status:'PENDING',operationId:operation.id,baseRevision:operation.baseRevision,stage:operation.stage,
    issues:[],resuming:true,relationRecovery:{available:false},scope:operation.scope};
   App.mutate(state=>{state.creator.generationDiagnostic=diagnostic});
   await followQuestionRecovery(operation,diagnostic);
   return;
  }
  if(operation.status==='PENDING'){
   const label=op=>generationProgressMessage(op.progress,op.stage||'')||({QUEUED:'Solicitud guardada; esperando el motor.',DESIGN:'Analizando el objetivo y estructurando el taller.',RUBRIC:'Generando y ponderando la rúbrica.',QUESTION_ITEM:'Redactando una pregunta del diseño aprobado.',QUESTIONS_PHASE:'Redactando las preguntas de una fase.',ITEM_ASSESSMENT:'Configurando evaluación y apoyos.',PEDAGOGICAL_WELCOME:'Preparando la bienvenida pedagógica.',STRUCTURE_VALIDATION:'Validando la propuesta.'}[op.stage]||'Daniela continúa trabajando.');
   UI.modal({title:'Daniela está procesando tu taller',cancel:false,body:`<div class="callout info" data-testid="authoring-generation-recovery" role="status" aria-live="polite" aria-busy="true"><span class="authoring-generation-spinner" aria-hidden="true"></span><span data-role="message">${e(label(operation))}</span><small>Tu borrador y el progreso siguen guardados. Puedes cerrar esta ventana; la generación continuará.</small></div><button type="button" class="btn btn-sm btn-danger" data-act="crStopFailedGeneration" data-operation-id="${e(operation.id)}" data-testid="authoring-cancel-operation">Cancelar generación y conservar avances</button>`});
   while(operation.status==='PENDING'){
    await new Promise(resolve=>setTimeout(resolve,1800));
    operation=(await App.api.get(`/api/v1/authoring/operations/${encodeURIComponent(operation.id)}`,{timeout:45000})).operation;
    if(!stillOwnsDraft())return;
    const node=document.querySelector('[data-testid="authoring-generation-recovery"] [data-role="message"]');if(node)node.textContent=label(operation);
   }
  }
  if(operation.status==='COMPLETED'&&operation.progress?.candidateDisposition?.decision==='DISCARDED'){
   try{sessionStorage.removeItem(`authoring-generation:${draftId}`)}catch{}
   App.mutate(state=>{state.creator.pendingOperation=null;state.creator.pendingGenerationOperationId=null},true);
  }else if(operation.status==='COMPLETED'&&Number(operation.baseRevision)===Number(CR().revision)){
   try{sessionStorage.removeItem(`authoring-generation:${draftId}`)}catch{}
   App.mutate(state=>{state.creator.pendingOperation=isDocumentImportOperation(operation)?null:operation;state.creator.pendingGenerationOperationId=null},true);
   if(App.ui.modal?.title==='Daniela está procesando tu taller')UI.close(true);
   if(isDocumentImportOperation(operation))await showDocumentImportOperation(operation);
   else showCandidateReviewModal(operation);
  }else if(operation.status==='FAILED'||operation.status==='CANCELLED'||(operation.status==='COMPLETED'&&Number(operation.baseRevision)!==Number(CR().revision))){
   try{sessionStorage.removeItem(`authoring-generation:${draftId}`)}catch{}
   if(App.ui.modal?.title==='Daniela está procesando tu taller')UI.close(true);
   rememberGenerationFailure(operation);
   App.mutate(state=>{state.creator.pendingGenerationOperationId=null},true);
   App.refresh();
   if(operation.status==='CANCELLED')UI.toast('El intento cancelado sigue disponible en el historial.','info');
  }
 }catch(error){
  if(!stillOwnsDraft())return;
  if(App.ui.modal?.title==='Daniela está procesando tu taller')UI.close(true);
  if(CR().generationDiagnostic?.resuming){
   CR().generationDiagnostic.pollLost=true;refreshGenerationDiagnostic();
  }
  UI.toast('No pude recuperar el estado de la generación. El borrador sigue guardado; vuelve a abrirlo para consultar el progreso.','warn');
 }
}

App.openAuthoringDraft=async(draftId,options={})=>{
 const openingOwner=captureCreatorContext();
 try{
  const response=await App.api.get('/api/v1/authoring/drafts/'+encodeURIComponent(draftId));
  if(!creatorContextIsCurrent(openingOwner))return;
  const draft=response?.draft;if(!draft?.id)throw new Error('No se encontró el borrador solicitado.');
  // A draft opened from review owns the next workspace. Initializing an empty
  // chat here would replace openingOwner before the identity check below.
  if(!App.ui.f.authoringQuestionsLoaded)await loadAuthoringQuestions(false,false);
  if(!creatorContextIsCurrent(openingOwner))return;
  if(!App.ui.f.authoringQuestionsLoaded)throw new Error(App.ui.f.authoringQuestionsError||'No se pudo cargar el catálogo para reanudar el borrador.');
  const publication=draft.publication||{},targetIds=publication.targetSectionIds||[];
  const sections=Q.mySections(App.me('docente').id),section=sections.find(row=>targetIds.includes(row.id))||sections.find(row=>row.subjectId===draft.subjectId);
  if(!section)throw new Error('No tienes una sección asignada para editar este taller.');
  const deadline=workshopDeadline(publication.dueDate);
  const cfg=editorConfigFromApi(draft.config||{}),resumeQuestionId=draft.progress?.nextQuestionId||null,foundIndex=resumeQuestionId?QS.findIndex(row=>row.id===resumeQuestionId):QS.length,resumeIndex=foundIndex<0?0:foundIndex;
  rememberCreatorSection(CR());
  creatorContextEpoch++;clearCreatorUiContext();
  const nextCreator={workspaceId:creatorWorkspaceId(),step:options.step||(resumeIndex>=QS.length||['MANUAL','DOCUMENT'].includes(cfg.creationMode)?'proposal':'chat'),qi:Math.max(0,resumeIndex),log:[{r:'ai',t:resumeIndex>=QS.length?'Borrador reabierto. No hay preguntas guía pendientes; revisa el contenido estructurado antes de enviarlo a revisión o publicarlo.':'Borrador reabierto. Continúa desde la siguiente pregunta pendiente; la orientación previa no se aplica automáticamente.'},...(resumeIndex<QS.length?[{r:'ai',t:QS[resumeIndex].q}]:[])],
    cfg,title:draft.title||'',sectionId:section.id,workshopId:draft.sourceWorkshopId||null,
    draftId:draft.id,revision:draft.revision,draftStatus:draft.status,contentHash:draft.contentHash||null,approval:draft.approval||null,
    pedagogicalReviewState:draft.pedagogicalReviewState||'MISSING',publication:U.clone(publication),
    sourceWorkshopId:draft.sourceWorkshopId||null,basePublishedVersion:draft.basePublishedVersion||null,
    pub:{sectionId:section.id,type:publication.isGraded?'Calificable':'Formativo',weight:publication.weight??0,
     evalMode:publication.evalMode||draft.config?.evalMode||'Híbrida',...deadline,notify:publication.notify===true},
    sandbox:null,previewError:null,previewSession:null,done:null};
  App.mutate(state=>{
   state.ctx.sectionId=section.id;
   state.creator=nextCreator;
  },true);
  rememberCreatorSection(nextCreator);
  restoreQuestion(nextCreator);
  recordDraftBase(nextCreator);
  const activeOwner=captureCreatorContext(nextCreator);
  App.ui.f.crStarted=true;App.ui.f.crReview=false;delete App.ui.f.crCoverageFilter;
  App.ui.f.crDirty=false;App.go('docente','create');
  void recoverLatestAuthoringOperation(draftId);
  await loadWorkshopSources(true,draft.id);
  if(!creatorContextIsCurrent(activeOwner)&&creatorContextKey(CR())!==activeOwner.key)return;
 }catch(error){UI.toast(error.message||'No se pudo abrir el borrador en el editor.','err');throw error}
};

/* Valida y aplica una respuesta a una copia; devuelve mensaje de error o null. */
function apply(candidate,q,text,selectedIds=[]){
 const c=candidate,cfg=c.cfg;text=(text||'').trim();
 if(q.kind==='comp'){
  if(text)return 'Las competencias escritas son propuestas; selecciona competencias existentes del catálogo para vincularlas al taller.';
  const validIds=new Set(activeCompetencies().map(row=>row.id));
  const chosen=[...new Set(selectedIds)].filter(id=>validIds.has(id));
  if(!chosen.length)return 'Selecciona al menos una competencia autorizada del catálogo.';
  cfg.compIds=chosen;cfg.competencyIds=[...chosen];if(cfg.curriculumFocus)cfg.curriculumFocus.competencyIds=[...chosen];return null;
 }
 if(q.kind==='sources'){
  if(text)return 'Escribe el nombre solo como referencia; para autorizar una fuente, selecciónala del catálogo de materiales de la asignatura.';
  const validIds=new Set(authorizedSources(candidate).filter(row=>row.sourceStatus!=='ARCHIVED').map(row=>row.id));
  const chosen=[...new Set(selectedIds)].filter(id=>validIds.has(id));
  if(!chosen.length)return 'Selecciona al menos una fuente autorizada del catálogo de la asignatura.';
  cfg.knowledgeSourceIds=chosen;return null;
 }
 if(q.kind==='rubric'){
  if(text)return 'El texto libre no se convierte en una rúbrica aplicable. Abre el editor estructurado y define criterios, descriptores y pesos.';
  const criteria=cfg.rubricCriteria||[],sum=criteria.reduce((total,row)=>total+(Number(row.weight)||0),0);
  if(!criteria.length||sum!==100||criteria.some(row=>!row.id||!String(row.name||'').trim()||!String(row.desc||row.description||'').trim()||!Number.isFinite(Number(row.weight))))return 'Completa una rúbrica estructurada con descriptores y pesos que sumen 100 % antes de continuar.';
  return null;
 }
 const parsed=AuthoringFlow.parseAnswer(q,text);
 if(!parsed.ok)return parsed.error||'Revisa la respuesta.';
 if(q.k==='title'){c.title=text;return null}
 if(q.k==='weight'){cfg.weight=parsed.value;c.publication={...(c.publication||{}),weight:parsed.value};return null}
 if(q.k==='example'){cfg.exampleQ=parsed.value.question;cfg.exampleA=parsed.value.answer;return null}
 if(q.k==='evalMode'){cfg.evalMode=parsed.value;return null}
 if(q.k==='hintGenerationMode'){cfg.hintGenerationMode=parsed.value;return null}
 if(q.k==='effortTolerancePercent'){cfg.effortTolerancePercent=parsed.value;return null}
 if(q.k==='hintsPolicy'){cfg.hintsPolicy=parsed.value;cfg.maxHints=parsed.maxHints;return null}
 cfg[q.k]=parsed.value;
 return null;
}
function aiReply(q,text){
 const c=CR(),w=App.cfgWarnings(c.cfg);let m=`Anotado ✔ <b>${q.label}</b>.`;
 if(q.k==='objective'&&w.length)m+=' Detecté un posible problema: '+w[0].m.replace(/<\/?b>/g,'');
 if(q.k==='hintsPolicy')m+=` Máximo de pistas: ${c.cfg.maxHints}.`;
 if(q.k==='evalMode')m+=` Modo configurado: <b>${c.cfg.evalMode}</b> (TutorAgent acompaña; EvaluatorAgent evalúa la evidencia).`;
 if(q.k==='weight'){const sec=Q.section(c.sectionId),sum=sec?Q.weightSum(sec.id):0;m+=` Con ${c.cfg.weight} % la sección quedaría en ${sum+c.cfg.weight} %${sum+c.cfg.weight>100?' ⚠ superaría 100 %':''}.`}
 return m;
}
function next(){const c=CR();App.ui.f.crUseSuggestionArmed=false;App.ui.f.crSelectedCompIds=null;App.ui.f.crSelectedCompIdsFor=null;App.ui.f.crSelectedSourceIds=null;App.ui.f.crSelectedSourceIdsFor=null;App.ui.f.crSaveError='';c.qi++;if(c.qi>=QS.length){const w=App.cfgWarnings(c.cfg),p=App.cfgPending(c.cfg);c.log.push({r:'ai',t:`¡Listo! Generé la propuesta estructurada, la rúbrica analítica y los prompts separados para <b>TutorAgent</b> y <b>EvaluatorAgent</b>. Encontré ${w.length} advertencia(s) y ${p.length} pregunta(s) pendiente(s). Pasa a la pestaña «Propuesta» para revisar.`})}else c.log.push({r:'ai',t:QS[c.qi].q})}

// Keep the pending answer in the candidate while the server revision is inspected.
// A copy is an independent draft, never another PUT against the contested version.
async function compareDraftRevisions(candidate, question=null){
 const owner=captureCreatorContext(),id=candidate.draftId;
 const snapshot=()=>stableJson([CR()?.revision,CR()?.title,CR()?.cfg,CR()?.pub,App.ui.f.crInput]);
 const start=snapshot();
 const valid=()=>creatorContextIsCurrent(owner)&&CR()?.draftId===id&&snapshot()===start;
 if(!id||!valid()||App.ui.modal)return;
 let saved;
 try{saved=(await App.api.get('/api/v1/authoring/drafts/'+encodeURIComponent(id),{noRetry:true}))?.draft}
 catch{if(valid())UI.toast('No pude consultar la otra revisión. Tu edición sigue en esta pestaña.','warn');return}
 if(!valid()||App.ui.modal||saved?.id!==id||saved.subjectId!==sectionSubject())return;
 const left=saved.config||{},right=apiConfigFromEditor(candidate.cfg);
 const field=question?.k,key=configAliases[field]||field;
 const title=question?.label||'Contenido del taller';
 const summary=(name,config)=>{
  const value=field==='title'?name:config[key];
  if(field&&['string','boolean','number'].includes(typeof value))return String(value);
  return [name,...(config.phases||[]).flatMap(p=>(p.items||[]).map(q=>q.question||q.q))].filter(Boolean).join('\n');
 };
 const detail=(caption,name,config)=>`<article><b>${caption}</b><p>${e(summary(name,config)||'Sin definir')}</p></article>`;
 const base=confirmedDraftBase?.key===creatorContextKey(candidate)&&confirmedDraftBase.revision===Number(candidate.revision)?confirmedDraftBase:null;
 const modal={title:'Hay otra revisión guardada',className:'d7-dialog d7-conflict',confirmation:true,
  body:`<section data-testid="draft-comparison"><p>Compara antes de decidir. Tu edición sigue en esta pestaña.</p>
   <strong>${e(title)}</strong>
   ${base?detail('Base · revisión '+base.revision,base.title,base.config):''}
   ${detail('Guardada · revisión '+Number(saved.revision),saved.title,left)}
   ${detail('Tu edición · desde la revisión '+Number(candidate.revision),candidate.title,right)}
   <p>La copia se guarda como borrador independiente. Revisa los materiales y la entrega antes de publicarla.</p>
   <button class="btn btn-sec" type="button" data-act="crReloadConflict">Recuperar la guardada</button></section>`,
  cancelLabel:'Seguir editando',submit:'Guardar como copia',submittingLabel:'Guardando copia…',
  onSubmit:async()=>{
   if(!valid())throw new Error('Cambió la edición. Vuelve a comparar las revisiones.');
   if(modal.copyId)throw new Error('La copia ya está guardada. Ábrela desde Mis talleres.');
   const copy={...candidate,draftId:null,title:((candidate.title||'Taller').slice(0,145)+' · Copia')};
   const created=await persistAuthoringDraft(copy);
   modal.copyId=created.id;
   if(!valid())return;
   await App.openAuthoringDraft(created.id);
   if(CR()?.draftId===created.id)UI.toast('Copia guardada. El original conserva la revisión anterior.','ok');
   else UI.toast('Copia guardada. Puedes abrirla desde Mis talleres.','warn');
  }};
 UI.modal(modal);
}
function retryDraftNotice(){
 if(App.ui.modal||!App.ui.f.crSaveError)return;
 const owner=captureCreatorContext();
 UI.modal({title:'No se pudo guardar',className:'d7-dialog',cancelLabel:'Seguir editando',submit:'Reintentar guardado',
  body:`<p role="alert">${e(App.ui.f.crSaveError)}</p>`,
  onSubmit:async()=>{
   if(!creatorContextIsCurrent(owner))return;
   const ok=await saveAuthoringDraft();
   if(!ok&&creatorContextIsCurrent(owner)&&App.ui.f.crConflictDraftId){
    setTimeout(()=>{if(creatorContextIsCurrent(owner))void compareDraftRevisions(U.clone(CR()))},0);
    return;
   }
   return ok;
  }});
}
async function commitAuthoringAnswer(q,text){
 const base=CR(),baseDraftId=base.draftId||null,baseRevision=Number(base.revision||0),baseQi=base.qi,subjectId=sectionSubject();
 const owner=captureCreatorContext(),workspace=captureCreatorWorkspaceContext(base);
 const candidate=U.clone(base),selected=q.kind==='comp'?selectedCatalogIds('comp',base):q.kind==='sources'?selectedCatalogIds('sources',base):[];
 const error=apply(candidate,q,text,selected);
 if(error){App.ui.f.crSaveError=error;UI.toast(error,'err');App.refresh();return false}
 App.ui.f.crInput=text;App.ui.f.crSaveError='';App.ui.f.crConflictDraftId=null;App.ui.f.crSending=true;App.ui.typing='creator';setCreatorActionProgress('AUTHORING_ANSWER','Guardando tu respuesta y actualizando el borrador…','Daniela está trabajando');
 try{
  const saved=await persistAuthoringDraft(candidate);
  if(!creatorContextIsCurrent(owner)){rememberSavedCreatorDraft(candidate,saved);return false}
  const current=CR();
  if(!current||(current.draftId||null)!==baseDraftId||Number(current.revision||0)!==baseRevision||current.qi!==baseQi||sectionSubject()!==subjectId){
   App.ui.f.crConflictDraftId=saved.id;App.ui.f.crSaveError='El servidor guardó la respuesta, pero el editor cambió durante el envío. Recarga el borrador para continuar desde la revisión guardada.';UI.toast(App.ui.f.crSaveError,'warn');return false;
  }
  candidate.cfg=editorConfigFromApi(saved.config);candidate.title=saved.title||candidate.title;candidate.publication=U.clone(saved.publication||{});
  candidate.draftId=saved.id;candidate.revision=Number(saved.revision);candidate.draftStatus=saved.status;candidate.contentHash=saved.contentHash||null;candidate.approval=saved.approval||null;candidate.pedagogicalReviewState=saved.pedagogicalReviewState||'MISSING';
  App.ui.f.crInput='';App.ui.f.crUseSuggestionArmed=false;
  const shown=q.kind==='comp'?selected.map(id=>competencyName(id)).join(', '):q.kind==='sources'?selected.map(id=>materialName(id)).join(', '):q.k==='title'?candidate.title:q.k==='example'?`${candidate.cfg.exampleQ} → ${candidate.cfg.exampleA}`:String(text||'').trim();
  candidate.log.push({r:'me',t:shown});candidate.log.push({r:'ai',t:aiReply(q,text)});
  App.mutate(state=>{state.creator=candidate});App.ui.f.crDirty=false;
  next();App.store.save();return true;
 }catch(error){
  if(!creatorContextIsCurrent(owner))return false;
  const conflict=Number(error?.status)===409||error?.code==='DRAFT_REVISION_CONFLICT';
  App.ui.f.crSaveError=conflict?'El borrador cambió en otra pestaña. Recarga la revisión vigente antes de seguir.':saveFailureMessage(error,'No se pudo guardar la respuesta. Tu texto sigue disponible para reintentar.');
  if(conflict){App.ui.f.crConflictDraftId=baseDraftId;void compareDraftRevisions(candidate,q)}
  UI.toast(App.ui.f.crSaveError,conflict?'warn':'err');return false;
 }finally{if(creatorWorkspaceContextIsCurrent(workspace)){App.ui.f.crSending=false;App.ui.typing=null;clearCreatorActionProgress();App.refresh()}}
}

function saveFailureMessage(error,fallback){
 if(Number(error?.status)===503)return 'Error temporal del servicio. '+fallback;
 if(Number(error?.status)>=500)return fallback;
 const detail=[error?.detail,error?.detail?.message,error?.message].find(v=>typeof v==='string'&&v.trim()&&v!=='[object Object]');
 return detail||fallback;
}
// Kept in memory only for three-way comparison after an optimistic lock conflict.
function recordDraftBase(c){
 confirmedDraftBase={key:creatorContextKey(c),revision:Number(c.revision),title:c.title,config:apiConfigFromEditor(c.cfg)};
}
async function saveAuthoringDraft(){
 const base=CR();if(!base||App.ui.f.crSending)return false;
 if(!validSettings(base))return false;
 const owner=captureCreatorContext();
 const workspaceOwner=captureCreatorWorkspaceContext(base);
 const baseDraftId=base.draftId||null,baseRevision=Number(base.revision||0),baseStep=base.step,baseQi=base.qi,subjectId=sectionSubject();
 const contents=x=>stableJson([x.title,x.cfg,x.pub,x.publication]);
 const submitted=contents(base);
 const candidate=U.clone(base);
 if(candidate.pub){
  const publication=U.clone(candidate.publication||{}),section=Q.section(candidate.pub.sectionId);
  if(section)publication.targetSectionIds=[section.id];
  publication.isGraded=candidate.pub.type==='Calificable';
  publication.weight=candidate.pub.type==='Formativo'?0:Number(candidate.pub.weight)||0;
  publication.evalMode=candidate.pub.evalMode||candidate.cfg.evalMode||'Híbrida';
  const dueDate=workshopInstant(candidate.pub,publication.dueDate);
  if(Number.isSafeInteger(dueDate)&&dueDate>=0)publication.dueDate=dueDate;
  else if(candidate.pub.dueTime!=null)delete publication.dueDate;
  if(candidate.pub.notify||'notify' in publication)publication.notify=!!candidate.pub.notify;
  candidate.publication=publication;
 }
 App.ui.f.crSaveError='';App.ui.f.crConflictDraftId=null;App.ui.f.crSending=true;setCreatorActionProgress('DRAFT_SAVE','Guardando los cambios del taller…','Guardando borrador');
 try{
  const saved=await persistAuthoringDraft(candidate),current=CR();
  if(!creatorContextIsCurrent(owner)){rememberSavedCreatorDraft(candidate,saved);return false}
  if(!current||(current.draftId||null)!==baseDraftId||Number(current.revision||0)!==baseRevision||current.step!==baseStep||current.qi!==baseQi||sectionSubject()!==subjectId){
   App.ui.f.crConflictDraftId=saved.id;App.ui.f.crSaveError='El servidor guardó el borrador, pero el editor cambió durante el envío. Recarga la revisión guardada para continuar.';UI.toast(App.ui.f.crSaveError,'warn');return false;
  }
  candidate.cfg=editorConfigFromApi(saved.config);candidate.title=saved.title||candidate.title;candidate.publication=U.clone(saved.publication||{});
  candidate.draftId=saved.id;candidate.revision=Number(saved.revision);candidate.draftStatus=saved.status;candidate.contentHash=saved.contentHash||null;candidate.approval=saved.approval||null;candidate.pedagogicalReviewState=saved.pedagogicalReviewState||'MISSING';
  recordDraftBase(candidate);
  if(contents(current)!==submitted){
   App.mutate(state=>{Object.assign(state.creator,{draftId:saved.id,revision:Number(saved.revision),draftStatus:saved.status,
    contentHash:null,approval:null,pedagogicalReviewState:'MISSING'})},true);
   App.ui.f.crDirty=true;App.store.save();
   UI.toast('Se guardó la versión enviada. Hay cambios posteriores pendientes de guardar.','warn');return false;
  }
  if(App.ui.f.crActiveContext===creatorContextKey(current)){
   const active=(candidate.cfg.phases||[]).flatMap(p=>p.items||[]).find(x=>x.id===App.ui.f.crActiveId);
   if(active)bookmarkQuestion(candidate,active);
  }
  candidate.generationDiagnostic=current.generationDiagnostic;
  const prep=App.ui.f.aiPreparation;if(prep?.key===aiPrepContextKey(base))prep.key=aiPrepContextKey(candidate);
  App.mutate(state=>{state.creator=candidate});App.ui.f.crDirty=false;App.store.save();
  await loadAuthoringDrafts(false,true);
  UI.toast('Borrador guardado. Puedes retomarlo desde «Borradores guardados».','ok');return true;
 }catch(error){
  if(!creatorContextIsCurrent(owner))return false;
  const conflict=Number(error?.status)===409||error?.code==='DRAFT_REVISION_CONFLICT';
  App.ui.f.crSaveError=conflict?'El borrador cambió en otra pestaña. Recarga la revisión vigente antes de guardar de nuevo.':saveFailureMessage(error,'No se pudo guardar el borrador. Tus cambios siguen en el editor para reintentar.');
  if(conflict){App.ui.f.crConflictDraftId=baseDraftId;void compareDraftRevisions(candidate)}
  else if(baseDraftId&&baseStep==='proposal'&&Number(error?.status)===503)retryDraftNotice();
  UI.toast(App.ui.f.crSaveError,conflict?'warn':'err');return false;
 }finally{if(creatorWorkspaceContextIsCurrent(workspaceOwner)){App.ui.f.crSending=false;App.ui.typing=null;clearCreatorActionProgress();App.refresh()}}
}

const coverage=App.authoringCoverage;
const r7Fresh=c=>!c.draftId&&!c.title&&!c.cfg.phases?.length&&!c.qi&&!c.sourceWorkshopId&&!App.ui.f.crStarted&&!c.pendingOperation&&!c.generationDiagnostic;
// Keep the native file chooser alive while catalog and source requests repaint #view.
function ensureImportInput(){
 let input=document.getElementById('cr-pdf-file');
 if(!input){
  input=document.createElement('input');input.type='file';input.id='cr-pdf-file';input.hidden=true;
  input.accept='.pdf,.docx,.txt,.md';document.body.append(input);
  input.addEventListener('click',()=>{input.creatorOwner=captureCreatorWorkspaceContext()});
  input.addEventListener('change',()=>{
   const file=input.files?.[0],owner=input.creatorOwner;input.value='';input.creatorOwner=null;
   if(!file)return;
   if(App.parse().role!=='docente'||App.parse().key!=='create'||owner&&!creatorWorkspaceContextIsCurrent(owner)){
    UI.toast('La clase cambió. Selecciona de nuevo el documento.','warn');return;
   }
   if(App.ui.modal?.importOwner)return stageImport(file);
   handleCurriculumFile(file);
  });
 }
 return input;
}
const freshItemId=()=>'q_'+crypto.randomUUID();
App.act('crChooseClass',async el=>{
 const allowed=Q.mySections(App.me('docente')?.id).find(s=>s.id===el.value);
 const c=CR();
 if(allowed&&allowed.id!==c.sectionId&&(App.ui.f.crDirty||App.ui.f.crStartTitle||temporaryPlan()||coverage.keysOf(coverage.focus(c.cfg)).length)&&
   !window.confirm('¿Cambiar de clase? La selección actual quedará en esta sesión, separada de la otra clase.')){el.value=c.sectionId;return}
 if(!allowed||App.ui.f.crSending||!r7Fresh(CR())||!switchCreatorSection(allowed.id))return;
 const owner=captureCreatorContext();
 const results=await Promise.allSettled([App.loadTeacherCurriculumContext(false,allowed.id),loadAuthoringDrafts(),loadWorkshopSources()]);
 if(!creatorContextIsCurrent(owner))return;
 if(results[0].status==='rejected')UI.toast('El programa de la clase no está disponible. Vuelve a abrirlo para reintentar.','warn');
 App.refresh();
 document.querySelector('#studio-class')?.focus({preventScroll:true});
});
function courseExamples(){
 const presets=(App.promptPresets||[]).filter(p=>p.subjectId===sectionSubject());
 if(!presets.length)return '';
 return `<section class="d7-examples"><b>Ejemplos de esta asignatura</b><div class="chips">${presets.map(p=>`<button class="chip" data-act="crPreset" data-id="${e(p.id)}">${e(p.title)}</button>`).join('')}</div></section>`;
}
function modeSelectorBar(c){
 const m=c.step==='chat'?'AI':App.ui.f.crImport===true||App.ui.f.crImport==null&&c.cfg.creationMode==='DOCUMENT'?'DOCUMENT':'MANUAL',pdfBusy=App.ui.typing==='pdf',start=r7Fresh(c);
 const section=Q.section(c.sectionId)||Q.sectionOfTeacher(),subject=Q.subject(section?.subjectId);
 const options=[['MANUAL','edit','Escribir desde cero','Redacta las preguntas a tu ritmo. Puedes terminar sin usar IA.'],
  ['AI','spark',start?'Planificar con Daniela':'Conversar con Daniela',start?'Decide cuántas preguntas quieres o pide una recomendación.':'Explica tu idea y elige qué incluir de su propuesta.'],
  ['DOCUMENT','file','Importar archivo con IA','Compara la guía con lo que Daniela interpreta antes de añadirlo.']];
 const modes=(start?options:[options[0],options[2],options[1]]).map(([mode,icon,label,desc])=>`<button type="button" ${!start&&mode==='AI'?'data-act="crStep" data-k="chat"':'data-act="crSetMode"'} data-m="${mode}" class="${start?'d7-option':mode==='AI'?'step btn btn-sm btn-sec':'btn btn-sm btn-sec'}" ${!start&&m===mode?'aria-pressed="true"':''}>
  ${start?`<span class="d7-row"><span class="d7-icon">${UI.i(icon,20)}</span><span aria-hidden="true">→</span></span><strong>${label}</strong><span>${desc}</span>`:mode==='MANUAL'?'Manual':mode==='AI'?UI.i('spark',16)+' '+label:UI.i('file',15)+' Importar'}</button>`).join('');
 const selected=coverage.focus(c.cfg),n=coverage.keysOf(selected).length;
 ensureImportInput();
 const upload=`<button class="btn btn-sm btn-sec" data-act="crPickPdf" data-testid="btn-upload-doc" ${pdfBusy?'disabled':''}>${pdfBusy?'Analizando…':'Subir archivo'}</button>`;
 const generate=`<button class="btn btn-sm btn-sec" data-act="crOpenAiModal" data-scope="FULL" aria-label="Asistente IA" title="Generar taller completo con IA">${UI.i('spark',15)} <span>Asistente IA</span></button>`;
 const course=`${e(subject?.name||'Clase')} · ${e(section?.name||section?.group||'Sección actual')}${Q.period(section?.periodId)?.name?' · '+e(Q.period(section.periodId).name):''}`;
 const back=UI.btn('← Mis talleres','goWsList',{kind:'sec',size:'sm'});
 if(start)return `<div class="d7-row"><h1>Crear un taller</h1>${back}</div>
  <div class="r9-start"><div class="field"><label for="studio-class">Clase</label>
   ${UI.sel('studioClass',Q.mySections(App.me('docente')?.id).map(s=>[s.id,[Q.secName(s),Q.period(s.periodId)?.name].filter(Boolean).join(' · ')]),section?.id,{chg:'crChooseClass',id:'studio-class',dis:App.ui.f.crSending||pdfBusy})}
   </div>${languageField(c.cfg)}</div>
   <details class="r9-base" data-start-settings ${App.ui.f.crBaseOpen?'open':''}>
    <summary>Configuración del taller <span>${settingsSummary(c.cfg)}<span data-start-title>${App.ui.f.crStartTitle?' · '+e(App.ui.f.crStartTitle):''}</span></span></summary>
    <label class="field"><span>Título del taller (opcional)</span><input class="in" name="title" data-in="crStartTitle" value="${e(App.ui.f.crStartTitle||'')}"></label>
    ${rulesFields(c.cfg,false)}
   </details>
  <section class="d7-program d7-row"><span class="d7-icon">${UI.i('book',21)}</span><div class="grow"><h2>Programa y aprendizajes</h2>
   <p>Elige qué trabajar ahora o defínelo después.</p>
   <div class="d7-counts">${['Competencias','Conceptos','Objetivos','Logros'].map((label,i)=>`<span>${label} <b>${Object.values(selected)[i].length}</b></span>`).join('')}</div></div>
   <button class="btn btn-sec" data-act="crProgram">${n?'Ajustar programa':'Explorar catálogo'}</button></section>
  <h2>¿Cómo quieres empezar?</h2><div class="stepper d7-options">${modes}</div>
  <div class="d7-quick d7-row"><div class="grow"><small>ASISTENTE DE DISEÑO</small><strong>¿Ya tienes una estructura en mente?</strong>
   <div>Define el alcance y las fuentes antes de pedir una propuesta.</div></div>${generate}</div>${courseExamples()}`;
 return `<header class="d7-bar d7-row wsbar">${back}<span class="grow" title="${course}">${course}</span>
  <span class="d7-revision">${App.ui.f.crDirty?'Borrador':c.draftStatus==='APPROVED'?'Aprobada':c.draftStatus==='IN_REVIEW'?'En revisión':'Borrador'}${c.draftId?' · r'+Number(c.revision):''}</span>
  <small role="status">${App.ui.f.crSending?'Guardando…':App.ui.f.crDirty?'Sin guardar':c.draftId?'Guardado':'Sin guardar'}</small>
  ${UI.btn('Guardar','crQuickSave',{kind:'sec',size:'sm',disabled:App.ui.f.crSending})}
  ${UI.btn('Guardar y salir','crSaveExit',{kind:'sec',size:'sm',disabled:App.ui.f.crSending})}
  <button class="btn btn-sm btn-sec" data-act="crProgram">${UI.i('book',15)} Programa · ${n}</button>${modes}${generate}</header>
  ${App.ui.f.crImport||m==='DOCUMENT'||pdfBusy?`<div class="d7-upload d7-row"><div class="grow"><b>Importar una guía</b><div>PDF, Word, TXT o Markdown. Revisa las secciones antes de aplicar los cambios.</div></div>${upload}</div>`:''}`;
}
function reviewStep(c){
 const model=coverage.getModel(),rubric=c.cfg.rubricCriteria||[];
 const needsReview=model.questions.filter(q=>q.pending||q.outside||q.unknown||q.proposals.size||!q.links.size);
 const warnings=App.cfgWarnings(c.cfg),pending=App.cfgPending(c.cfg);
 const sum=rubric.reduce((total,r)=>total+Number(r.weight||0),0);
 const hasQuestions=model.questions.some(q=>String(q.item.question||q.item.q||q.item.prompt||'').trim());
 const link=(text,act,extra='')=>`<button type="button" class="btn btn-sm btn-sec" data-act="${act}" ${extra}>${e(text)}</button>`;
 const needs=[
  ...(!c.title?[link('Completar título','crEdit','data-k="title"')]:[]),
  ...(!hasQuestions?[link('Escribir una pregunta','crReviewTab','data-tab="phases"')]:[]),
  ...(sum!==100?[link(`Revisar rúbrica · ${sum} % de 100 %`,'crReviewTab','data-tab="rubric"')]:[]),
  ...(c.cfg.creationMode!=='MANUAL'&&!c.cfg.objective?[link('Precisar objetivo','crEdit','data-k="objective"')]:[]),
  ...(c.cfg.creationMode!=='MANUAL'&&!(c.cfg.exampleQ&&c.cfg.exampleA)?[link('Completar ejemplo','crEdit','data-k="example"')]:[])
 ];
 const preview=link('Ver como estudiante','crStaticRead');
 const configured=warnings.length||pending.length;
 const origin=model.questions.find(q=>activeQuestion(q.item));
 const mode=({AI_ONLY:'Solo IA',STRICT_DOCS:'Mis fuentes',HYBRID:'Mixto'})[workshopMode(c.cfg)]||'Mixto';
 const docs=c.cfg.knowledgeSourceIds?.length||0;
 return `<div class="d7-review">
  <section class="d7-checklist d7-review-content" aria-labelledby="d7-review-title">
   <div class="d7-row"><h2 tabindex="-1" id="d7-review-title">Revisa y prueba</h2>
    ${origin?link(`Volver a P${origin.number}`,'crResumeQuestion'):link('Volver al editor','crReturn')}</div>
   <p>Resuelve los pendientes y comprueba la vista del estudiante antes de preparar la entrega.</p>
   <div class="d7-row d7-sources-row"><div class="grow"><b>Fuentes · ${mode} · ${docs} ${docs===1?'documento':'documentos'}</b>
    <div>${mode==='Solo IA'?'Se conserva el texto que escribiste o importaste en el borrador.':'Puedes revisar la selección sin modificar tus preguntas.'}</div></div>
    ${link('Revisar fuentes','crSources')}</div>
   <div class="d7-row d7-review-summary"><strong>${e(c.title||'Taller sin título')}</strong>
    <small>${model.questions.length} ${model.questions.length===1?'pregunta':'preguntas'} · ${needs.length?`${needs.length} ${needs.length===1?'pendiente':'pendientes'}`:'Revisar cobertura'}</small></div>
   ${needs.length?`<div class="d7-checks">${needs.join('')}</div>`:''}
  </section>
  ${coverage.matrix(model)}
  <section class="d7-review-content"><div class="d7-row"><h2>Contenido y evaluación</h2>
   ${model.questions.length?preview:''}<button class="btn btn-sec" data-act="crStep" data-k="test" ${ready()?'':'disabled'}>Ensayar una respuesta</button></div>
   <p>${needsReview.length} preguntas con vínculos por revisar. Los requisitos de publicación se comprueban por separado.</p>

   ${configured?`<details class="d7-origin"><summary>Ver ${warnings.length+pending.length} avisos de configuración</summary>
    ${warnings.map(renderWarning).join('')}<div class="d7-row">${pending.map(name=>{
     const q=QS.find(x=>x.label===name);
     return q&&q.kind!=='rubric'?link(name,'crEdit',`data-k="${e(q.k)}"`):link(name,'crReviewTab',`data-tab="${q?'rubric':'settings'}"`);
    }).join('')}</div></details>`:''}
   ${model.questions.map(q=>`<article><div class="qreview-head"><b>P${q.number} · ${e(q.item.question||q.item.q||q.item.prompt||'Sin enunciado')}</b>
    <button data-act="crLocate" class="btn btn-sm btn-sec" data-pi="${q.pi}" data-ii="${q.ii}">Editar pregunta</button></div>
    <div class="d7-review-links">${needsReview.includes(q)?'Por revisar':'Vinculada'} · ${e(String(q.item.maxPoints??'—'))} puntos · Rúbrica · ${e(rubric.filter(r=>q.item.curriculum?.criterionIds?.includes(r.id)).map(r=>r.label||r.name||r.text).join(', ')||'Sin asignar')}</div></article>`).join('')}
   <div class="d7-row">${UI.btn('Continuar a publicación','crStep',{data:{k:'publish'},disabled:!ready()})}</div>
  </section></div>`;
}
App.act('crResumeQuestion',()=>{
 const q=coverage.getModel().questions.find(q=>activeQuestion(q.item));
 if(q)locateQuestion(q);
});
App.act('crReviewTab',el=>{
 const tab=el.dataset.tab;
 App.ui.f.crReview=false;CR().step='proposal';App.ui.tab.crpt=tab==='settings'?'phases':tab;App.refresh();
 document.querySelector('[data-panel-view="'+(tab==='settings'?'config':'editor')+'"]')?.click();
});
App.act('crStaticRead',el=>{
 const c=CR(),model=coverage.getModel();
 const cards=model.questions.filter(q=>!el.dataset.only||q.item.id===el.dataset.only).map(({item,number,pi})=>{
  const plan=editorSupportPlan(c.cfg.phases[pi],item);
  const required=plan?.usage==='REQUIRED_INPUT'||plan?.trigger==='INITIAL';
  const resource=plan?.type==='FUNCTION_GRAPH'?UI.graph.inline(item,plan,c.cfg.language||c.cfg.lang):plan?supportPreview(plan):'';
  return `<article><h3>Pregunta ${number}</h3>${item.scenario?`<p>${e(item.scenario)}</p>`:''}
   <p>${e(item.question||item.q||item.prompt||'Sin enunciado')}</p>
   ${resource&&!required?`<details><summary>Apoyo opcional</summary>${resource}</details>`:resource}<label class="field"><span>Respuesta de prueba</span>
   <textarea class="in" rows="3" placeholder="Solo para esta vista. Al cerrarla se borra el texto."></textarea></label></article>`;
 });
 UI.modal({className:'d7-dialog d7-attached d7-reading',title:'Vista del estudiante · Simulación',wide:true,body:`<section class="d7-static" data-testid="student-reading"><h2>${e(c.title||"Taller sin título")}</h2><p>${c.done?'Lectura del taller publicado.':'Lectura del borrador. Para practicar, usa Ensayar una respuesta.'} Aquí no se registran intentos ni se generan respuestas.</p>${cards.join('')}</section>`,cancel:false});
});
function activeQuestion(item){
 return item.id&&item.id===App.ui.f.crActiveId&&App.ui.f.crActiveContext===creatorContextKey();
}
// Presentation only. Selection belongs to the current authoring context, never to the saved workshop.
function focusItem(item){
 App.ui.f.crActiveId=item?.id;
 App.ui.f.crActiveContext=creatorContextKey();
 App.ui.f.crSingle=!!item?.id;
 bookmarkQuestion(CR(),item);
}
function questionIndex(model,hidden){
 if(hidden||!model.questions.length)return '';
 const questions=model.questions;
 const entries=questions.map(({pi,ii,item,number},index)=>`
  ${!ii?`<strong>${pi+1}. ${e(CR().cfg.phases[pi].name)}</strong>`:''}
  <button data-act="crLocate" data-pi="${pi}" data-ii="${ii}" ${activeQuestion(item)?'aria-current="true"':''}>
   <b>P${number}${item.maxPoints?' · '+e(String(item.maxPoints))+' pts':''}</b><span>${e(item.question||item.q||item.prompt||'Sin enunciado')}</span>
  </button>
  ${questions[index+1]?.pi!==pi?`<button class="d7-insert" data-act="crIndexAdd" data-pi="${pi}" aria-label="Añadir pregunta a fase ${pi+1}">+ Pregunta</button>`:''}`);
 return `<nav class="d7-index" id="d7-index" aria-label="Índice del taller"><b>Contenido · ${questions.length} ${questions.length===1?'pregunta':'preguntas'}</b>${entries.join('')}</nav>`;
}
App.act('crIndexAdd',el=>addQuestion(Number(el.dataset.pi)));
App.act('crQuickSave',()=>saveAuthoringDraft());
App.act('crIndexToggle',()=>{
 App.ui.f.crHiddenIndex=App.ui.f.crHiddenIndex===creatorContextKey()?null:creatorContextKey();
 App.refresh();
 document.querySelector('[data-act="crIndexToggle"]')?.focus({preventScroll:true});
});
App.act('crViewQuestions',()=>{
 const {questions}=coverage.getModel();
 const selected=questions.find(q=>activeQuestion(q.item));
 if(selected&&App.ui.f.crSingle){
  App.ui.f.crSingle=false;App.refresh();
  returnToQuestion(selected.pi,selected.ii);
 }else if(questions.length)locateQuestion(selected||questions[0]);
});
App.act('crOrder',el=>el.closest('article')?.querySelector(`[data-act="crMoveItem"][data-dir="${el.dataset.dir==='1'?1:-1}"]`)?.click());
App.act('crSaveExit',async()=>{if(await saveAuthoringDraft()&&!App.ui.f.crDirty)App.go('docente','workshops')});
App.act('crCoverage',()=>{
 if(App.ui.f.crSending)return;
 App.ui.f.crReview=true;App.ui.f.crStarted=true;delete App.ui.f.crCoverageFilter;
 App.refresh();document.getElementById('d7-review-title')?.focus({preventScroll:true});document.getElementById('view').scrollTop=0;
});
App.act('crReturn',()=>{App.ui.f.crReview=false;CR().step='proposal';App.refresh()});
App.act('crLocate',el=>locateQuestion(el.dataset));
function locateQuestion({pi,ii}){
 pi=Number(pi);ii=Number(ii);
 const phase=CR().cfg.phases[pi];
 if(!phase?.items[ii])return;
 focusItem(phase.items[ii]);
 const key=authoringPhaseUiKey(phase,pi);
 App.ui.f.crReview=false;CR().step='proposal';App.ui.tab.crpt='phases';
 if(!App.authoringPanels.phaseExpanded(key))App.authoringPanels.togglePhase(key);
 App.refresh();
 const card=document.querySelector(`[data-testid="question-card-${pi}-${ii}"]`);
 if(card&&!card.getClientRects().length){document.querySelector('[data-panel-view=editor]')?.click()}
 const visible=document.querySelector(`[data-testid="question-card-${pi}-${ii}"]`);
 if(!visible)return;
 const index=document.querySelector('.d7-index'),current=index?.querySelector('[aria-current=true]');
 if(current)current.scrollIntoView({block:'nearest',inline:'nearest'});
 visible.focus({preventScroll:true});
 const view=document.getElementById('view');
 view.scrollTop=0;
 const target=visible.querySelector('.d7-stem,.cr-question-statement')||visible;
 if(target.getBoundingClientRect().bottom>Math.min(innerHeight,view.getBoundingClientRect().bottom)-120)
  revealAuthoringField(target);
}
function revealAuthoringField(target){
 const view=document.getElementById('view');
 if(!target?.isConnected||!view||!target.getClientRects().length)return;
 const top=view.getBoundingClientRect().top;
 const height=Math.min(innerHeight,view.getBoundingClientRect().bottom)-top;
 const box=target.getBoundingClientRect();
 if(box.bottom<=top+height-100&&box.top>=top+8)return;
 // Keep the phase and question controls above the input, and room for decisions below.
 view.scrollTop+=box.top-top-Math.max(8,Math.min(275,(height-box.height-120)*.55));
}
App.act('crDuplicateItem',el=>{
 const pi=Number(el.dataset.pi),ii=Number(el.dataset.ii),phase=CR().cfg.phases[pi];
 if(!phase?.items[ii]||App.ui.f.crSending)return;
 const copy=U.clone(phase.items[ii]);copy.id=freshItemId();
 if(copy.activityPlan?.activityId){copy.activityPlan.activityId=freshItemId();if(copy.activityId)copy.activityId=copy.activityPlan.activityId}
 if(App.ui.f.crSingle&&activeQuestion(phase.items[ii]))focusItem(copy);
 App.mutate(()=>{if(phase.supportPlan?.questionIds?.includes(phase.items[ii].id))phase.supportPlan.questionIds.push(copy.id);phase.items.splice(ii+1,0,copy);CR().previewSession=null;CR().sandbox=null});
 UI.toast('Pregunta duplicada. Revisa los puntos y las dependencias.','ok');
});
function workshopMode(cfg){
 return App.knowledge.resolveMode(cfg);
}
function setSourcePolicy(cfg,mode,ids){
 cfg.knowledgeMode=mode;
 cfg.knowledgeSourceIds=mode==='AI_ONLY'?[]:[...new Set(ids||[])];
 if(cfg.knowledgeSourceRoles)cfg.knowledgeSourceRoles=Object.fromEntries(Object.entries(cfg.knowledgeSourceRoles).filter(([id])=>cfg.knowledgeSourceIds.includes(id)));
 App.ui.f.crSelectedSourceIds=null;
}
App.act('crSources',()=>{
 const c=CR(),previous=App.ui.f.aiPreparation;
 const prep=App.ui.f.aiPreparation={key:aiPrepContextKey(c),tab:'sources',open:true,sourcesOnly:true,previous,
  values:{scope:'FULL',curriculumFocus:aiPrepInitialSelection(c),lockedFields:[],knowledgeSourceIds:[...(c.cfg.knowledgeSourceIds||[])],knowledgeMode:workshopMode(c.cfg)}};
 if(prep.values.knowledgeMode==='AI_ONLY')prep.values.knowledgeSourceIds=[];
 App.refresh();
});
function syncSourcePreparation(c){
 const prep=App.ui.f.aiPreparation;
 if(!prep||prep.key!==aiPrepContextKey(c))return;
 prep.values.knowledgeMode=workshopMode(c.cfg);
 prep.values.knowledgeSourceIds=[...(c.cfg.knowledgeSourceIds||[])];
 if(prep.general){prep.general.knowledgeMode=prep.values.knowledgeMode;prep.general.knowledgeSourceIds=[...prep.values.knowledgeSourceIds]}
}
App.act('crPolicyMode',el=>{
 App.ui.f.crDirty=true;
 App.mutate(({creator:c})=>{
  setSourcePolicy(c.cfg,el.value,c.cfg.knowledgeSourceIds);
  syncSourcePreparation(c);
 });
});
App.act('crWorkshopLanguage',el=>{
 if(el.closest('form')===authoringPrepForm())captureAiPreparation(authoringPrepForm());
 App.ui.f.crDirty=true;
 App.mutate(({creator:c})=>{if(c.cfg.phases?.some(p=>p.items?.length))c.previousContentLanguage??=contentLanguage(c.cfg);c.cfg.lang=el.value;c.cfg.language=el.value});
});
App.act('crSourcesApply',el=>{
 const prep=App.ui.f.aiPreparation;if(!prep||prep.generating||prep.key!==aiPrepContextKey(CR()))return;
 captureAiPreparation(el.closest('form'));
 const {knowledgeSourceIds,knowledgeMode}=prep.values;
 if(!validSources(prep.values,authorizedSources(CR())))return;
 if(!prep.sourcesOnly){
  prep.tab='generate';App.ui.f.crDirty=true;
  App.mutate(({creator:c})=>setSourcePolicy(c.cfg,knowledgeMode,knowledgeSourceIds));
  authoringPrepForm()?.elements.instruction?.focus();return;
 }
 App.ui.f.aiPreparation=prep.previous;
 App.ui.f.crDirty=true;
 App.mutate(({creator:c})=>{setSourcePolicy(c.cfg,knowledgeMode,knowledgeSourceIds);syncSourcePreparation(c)});
 document.querySelector('[data-act="crSources"]')?.focus({preventScroll:true});
});

function conversationQuestion(c,questions=coverage.getModel().questions){
 if(c.step!=='chat')return null;
 return questions.find(q=>activeQuestion(q.item))||questions[0];
}
function studioConversation(c){
 const model=coverage.getModel(),questions=model.questions;
 const active=conversationQuestion(c,questions);
 const position=active?.number||0;
 return `<div class="d7-conversation">
  <section class="d7-context">
   <small>${e(Q.subject(sectionSubject())?.name||'Clase actual')}</small>
   <h2>${e(c.title||'Taller sin título')}</h2>
   <div class="d7-row d7-context-tags">
    <span>Programa · ${coverage.keysOf(coverage.focus(c.cfg)).length}</span>
    ${UI.btn('Fuentes · '+({AI_ONLY:'Solo IA',STRICT_DOCS:'Mis fuentes',HYBRID:'Mixto'})[workshopMode(c.cfg)],'crSources',{kind:'sec',size:'sm'})}
    <span>${questions.length} preguntas</span>
   </div>
   <p>${e(c.cfg.objective||'Describe lo que quieres que tus estudiantes sean capaces de hacer.')}</p>
   ${active?`<div class="d7-read"><nav class="d7-index" aria-label="Contenido del taller">
    <b>Contenido · ${questions.length}</b>
    ${questions.map(q=>`${q.ii===0?`<strong>${q.pi+1}. ${e(c.cfg.phases[q.pi].name)}</strong>`:''}
     <button type="button" data-act="crChatJump" data-at="${q.number-1}" ${position===q.number?'aria-current="true"':''}><b>P${q.number}</b><span>${e(q.item.question||q.item.q||q.item.prompt||'Sin enunciado')}</span></button>`).join('')}
   </nav><div><h3>${e(c.cfg.phases[active.pi].name)}</h3>
   <div class="d7-row"><b>Pregunta ${position} de ${questions.length}</b><div>
    ${UI.btn('Anterior','crReadQuestion',{kind:'sec',size:'sm',disabled:position===1,data:{at:position-2}})}
    ${UI.btn('Siguiente','crReadQuestion',{kind:'sec',size:'sm',disabled:position===questions.length,data:{at:position}})}</div></div>
    <b>Enunciado</b><p class="cr-question-statement">${e(active.item.question||active.item.q||active.item.prompt||'Sin enunciado')}</p>
    ${UI.graph.inline(active.item,editorSupportPlan(c.cfg.phases[active.pi],active.item),c.cfg.language||c.cfg.lang)}
    ${coverage.summary(model,active.pi,active.ii)}
    <button class="btn btn-sec" data-act="crLocate" data-pi="${active.pi}" data-ii="${active.ii}">Volver a editar P${position}</button></div></div>`:
    `<div class="d7-empty-read"><h3>Primera fase</h3><b>Pregunta 1</b>
     <p class="cr-question-statement">Escribe tu pregunta en el editor o pide una primera propuesta a Daniela.</p>
     </div>`}
   <details class="d7-details" ${App.ui.f.crChatDetails?'open':''}><summary>Configuración y pendientes</summary>${cfgPanel(!App.ui.f.crSending)}</details>
  </section>
  <aside class="drawer-talk" aria-label="Conversar con Daniela"><header class="d7-scope d7-row"><div class="grow"><small>Daniela · ${e(Q.subject(sectionSubject())?.name||'Curso')}</small><strong>Conversar con Daniela</strong>
   </div>${UI.btn('Cerrar ×','crCloseChat',{kind:'sec',size:'sm'})}
   <div class="d7-row d7-session"><span>${active?`Trabajando en P${position} de ${questions.length}`:'Preparando el taller'}</span>
    <span>${e(({es:'Español',en:'English',pt:'Português',fr:'Français'})[contentLanguage(c.cfg)])} · Programa ${coverage.keysOf(coverage.focus(c.cfg)).length||'por definir'}</span></div>
  </header>
   ${chatStep(c)}
   <footer class="d7-drawer-footer">
    ${UI.btn(App.ui.f.aiPreparation?.returnFrom==='chat'?'Volver al plan':'Volver al editor','crChatReturn',{kind:'sec',size:'sm'})}
    ${active&&QS[c.qi]?UI.btn('Pista de P'+position,'crChatHint',{kind:'sec',size:'sm',dis:App.ui.f.crSending,title:'Preparar una consulta sobre esta pregunta'}):''}
    ${UI.btn('Proponer taller','crChatGenerate',{kind:'pri',size:'sm',dis:App.ui.f.crSending})}
   </footer></aside></div>`;
}
App.act('crCloseChat',()=>{
 if(App.ui.f.aiPreparation?.returnFrom==='chat'){CR().step='proposal';return openFullPlan()}
 const q=conversationQuestion(CR());
 if(q)locateQuestion(q);
 else{CR().step='proposal';App.refresh();document.querySelector('.wsbar [data-m="AI"]')?.focus()}
});
document.addEventListener('keydown',event=>{
 if(event.key!=='Escape'||event.defaultPrevented||App.ui.modal||event.target.closest?.('details[open]')||!event.target.closest?.('.drawer-talk'))return;
 event.preventDefault();document.querySelector('.drawer-talk [data-act="crCloseChat"]')?.click();
});
App.act('crChatReturn',()=>App.acts.crCloseChat());
App.act('crChatGenerate',openFullPlan);
App.act('crChatHint',()=>{
 const active=conversationQuestion(CR()),input=document.getElementById('cr-in');
 if(!input||!active||App.ui.f.crSending)return;
 // Preparar una consulta editable. No sustituir una entrada pendiente ni llamar al proveedor.
 if(input.value.trim())UI.toast('Conservé tu mensaje. Puedes consultarlo o guardarlo antes de preparar una pista.','info');
 else{
  input.value='Sugiere una pista para P'+active.number+' que oriente al estudiante sin revelar la respuesta.';
  input.dispatchEvent(new Event('input',{bubbles:true}));
 }
 input.focus({preventScroll:true});
 const drawer=input.closest('.drawer-talk');
 if(drawer&&drawer.scrollHeight>drawer.clientHeight&&drawer.clientHeight>=520){
  drawer.scrollTop=0;
  drawer.scrollIntoView({block:'nearest'});
 }
 if(input.getBoundingClientRect().bottom>innerHeight-64||input.getBoundingClientRect().top<0)input.scrollIntoView({block:'center'});
});
App.act('crChatJump',el=>App.acts.crReadQuestion(el));
App.act('crReadQuestion',el=>{
 const q=coverage.getModel().questions[Number(el.dataset.at)];
 if(q){App.ui.f.crActiveId=q.item.id;App.ui.f.crActiveIndex=q.number-1;App.ui.f.crActiveContext=creatorContextKey();App.refresh()}
});
App.act('crAsk',()=>{
 const input=document.getElementById('cr-in');
 if(input?.value.trim())return askContextual('MESSAGE',input.value.trim());
 UI.toast('Escribe una duda para consultar a Daniela.','warn');input?.focus();
});
App.act('crKeepAnswer',()=>{
 const c=CR(),q=QS[c.qi],text=document.getElementById('cr-in')?.value||'';
 if(!q||App.ui.f.crSending)return;
 if(!text.trim()&&!['comp','sources','rubric'].includes(q.kind))return UI.toast('Escribe primero tu respuesta.','warn');
 return commitAuthoringAnswer(q,text);
});
const workshopLanguages={es:'Español',en:'English',fr:'Français',pt:'Português'};
function enabledWorkshopLanguages(){
 const list=S()?.brand?.workshopLanguages;
 const codes=Object.keys(workshopLanguages).filter(code=>!Array.isArray(list)||list.includes(code));
 return codes.length?codes:['es'];
}
function defaultLanguage(){
 const enabled=enabledWorkshopLanguages();
 return [S()?.brand?.workshopLang,S()?.brand?.defaultWorkshopLang,'es'].find(k=>enabled.includes(k))||enabled[0];
}
function contentLanguage(cfg){return cfg.language||cfg.lang||defaultLanguage()}
function authoringField(label,control,help=''){
 return `<label class="field"><span>${e(label)}${help?`<small class="rule-help">${e(help)}</small>`:''}</span>${control}</label>`;
}
function languageField(cfg){
 const code=contentLanguage(cfg),options=enabledWorkshopLanguages().map(k=>[k,workshopLanguages[k]]);
 if(!options.some(([k])=>k===code))options.unshift([code,(workshopLanguages[code]||code)+' · No disponible']);
 return authoringField('Idioma del taller',UI.sel('lang',options,code,{chg:'crWorkshopLanguage'}));
}
function settingsSummary(cfg){
 const mode=cfg.evalMode||'Híbrida';
 return e(mode)+(mode==='Automática'?' · '+e(cfg.minConfidence??75)+' %':'')+' · '+(({FORMATIVE:'Formativo',RIGOROUS:'Riguroso'})[cfg.rigorLevel]||'Estándar');
}
function rulesFields(cfg,includeLanguage){
 const mode=cfg.evalMode||'Híbrida',rigor=cfg.rigorLevel||'STANDARD';
 const evaluationHelp={Híbrida:'La IA propone la nota y tú la confirmas.',Automática:'La IA califica si alcanza la confianza mínima.',Manual:'Tú calificas cada respuesta.'};
 const rigorHelp={FORMATIVE:'Tolerancia alta. Admite lenguaje cotidiano y crédito parcial.',STANDARD:'Tolerancia media. Exige los conceptos centrales.',RIGOROUS:'Tolerancia baja. Exige precisión técnica para certificar.'};
 return `<div class="grid g2">
   ${authoringField('Modo de evaluación',UI.sel('evalMode',Object.keys(evaluationHelp).map(k=>[k,k]),mode,{chg:'crEvaluationMode'}),evaluationHelp[mode])}
   ${authoringField('Exigencia y tolerancia pedagógica',UI.sel('rigorLevel',[['FORMATIVE','Formativo'],['STANDARD','Estándar'],['RIGOROUS','Riguroso']],rigor,{bind:'creator.cfg.rigorLevel'}),rigorHelp[rigor])}
   ${authoringField('Confianza mínima IA (%)',includeLanguage?UI.input('minConfidence',cfg.minConfidence??75,{type:'number',min:50,max:99,bind:'creator.cfg.minConfidence'}):`<input type="number" name="minConfidence" value="${e(cfg.minConfidence??75)}" min="50" max="99" data-in="crStartLimit">`)}
   ${includeLanguage?languageField(cfg):''}
  </div>
  <div class="d7-threshold">${mode==='Manual'?'La confianza mínima se conserva por si cambias de modo.':`Umbral elegido · ${e(cfg.minConfidence??75)} %. La política institucional también puede exigir revisión.`}</div>`;
}
function validSettings(c){
 const code=contentLanguage(c.cfg),limit=Number(c.cfg.minConfidence??75);
 const selector=!enabledWorkshopLanguages().includes(code)?'lang':!Number.isInteger(limit)||limit<50||limit>99?'minConfidence':'';
 if(!selector)return true;
 const field=document.querySelector(`[name="${selector}"]`);
 if(field){
  const details=field.closest('details');if(details)details.open=true;
  if(field.closest('#d7-settings[hidden]'))App.acts.crSettings();
  document.querySelector(`[name="${selector}"]`)?.focus();
 }
 UI.toast(selector==='lang'?'Elige un idioma habilitado en la institución.':'La confianza debe ser un entero entre 50 y 99 %.','warn');
 return false;
}
function languageNotice(c){
 const prev=c.previousContentLanguage;
 if(!prev||prev===contentLanguage(c.cfg))return '';
 return UI.callout(`Cambiaste el idioma de ${e(workshopLanguages[prev]||prev)} a ${e(workshopLanguages[contentLanguage(c.cfg)])}. Los textos anteriores se conservan. Revisa enunciados, pistas, rúbrica y apoyos antes de publicar.`,'warn','status');
}
App.act('crStartLimit',el=>{
 App.ui.f.crDirty=true;
 App.mutate(({creator:c})=>{c.cfg.minConfidence=el.value===''?'':Number(el.value)},true);
 const summary=el.closest('details')?.querySelector('summary>span');
 if(summary)summary.firstChild.nodeValue=settingsSummary(CR().cfg);
 const threshold=el.closest('details')?.querySelector('.d7-threshold');
 if(threshold&&CR().cfg.evalMode!=='Manual')threshold.textContent=el.value&&el.validity.valid?'Umbral elegido · '+el.value+' %. La política institucional también puede exigir revisión.':'Elige un umbral entre 50 y 99 %.';
});
App.act('crStartTitle',el=>{
 App.ui.f.crStartTitle=el.value;
 const title=document.querySelector('[data-start-title]');
 if(title)title.textContent=el.value.trim()?' · '+el.value.trim():'';
});
document.addEventListener('toggle',ev=>{if(ev.target.matches?.('[data-start-settings]'))App.ui.f.crBaseOpen=ev.target.open},true);
App.act('crEvaluationMode',el=>{
 const prep=App.ui.f.aiPreparation;
 if(prep?.open)captureAiPreparation(authoringPrepForm());
 App.mutate(({creator:c})=>{
  const previous=c.cfg.evalMode||'Híbrida';
  App.ui.f.crDirty=true;c.cfg.evalMode=el.value;
  if(c.pub&&(!c.pub.evalMode||c.pub.evalMode===previous))c.pub.evalMode=el.value;
  if(c.publication&&(!c.publication.evalMode||c.publication.evalMode===previous))c.publication.evalMode=el.value;
 });
});
// Until the first content exists the teacher can still change the entry path.
function chooseEmptyEntry(c,mode){
 if(!c.draftId&&!c.title&&!c.cfg.phases?.length&&!c.qi&&!c.sourceWorkshopId)c.cfg.creationMode=mode;
}
function beginAuthoring(c,mode){
 if(!validSettings(c))return false;
 if(r7Fresh(c)){
  c.title=String(App.ui.f.crStartTitle||'').trim();delete App.ui.f.crStartTitle;
  c.cfg.creationMode=mode;
  if(c.title)App.ui.f.crDirty=true;
 }
 App.ui.f.crStarted=true;App.ui.f.crReview=false;
 return true;
}
const fullPlan=values=>!values.target&&values.scope==='FULL';
function planLine(plan){
 if(!plan)return '';
 const quantity=plan.count?`Propón un total de ${Number(plan.count)} preguntas para cubrir los aprendizajes seleccionados.`:'Recomienda una cantidad de preguntas adecuada al objetivo y los aprendizajes seleccionados.';
 return quantity+(plan.minutes?` Tiempo disponible: ${Number(plan.minutes)} minutos.`:'');
}
function planFor(c){
 const prep=App.ui.f.aiPreparation;
 return prep?.key===aiPrepContextKey(c)?prep.plan:null;
}
function preparedInstruction(notes,plan){
 const text=String(notes||'').trim(),line=planLine(plan);
 if(!line)return text;
 // Recognize only exact lines emitted by this editor, never infer a count from free prose.
 return [text.split('\n').filter(row=>!managedLine(row.trim())).join('\n').trim(),line].filter(Boolean).join('\n');
}
function managedLine(row){
 return /^(?:Propón un total de \d+ preguntas para cubrir los aprendizajes seleccionados\.|Recomienda una cantidad de preguntas adecuada al objetivo y los aprendizajes seleccionados\.)(?: Tiempo disponible: \d+ minutos\.)?$/.test(row);
}
function conflictingLine(prep){
 return String(prep.values.instruction||'').split('\n').some(row=>managedLine(row.trim())&&row.trim()!==planLine(prep.plan));
}
function planNeedsReview(c,prep){
 const signature=planSignature(c,prep),p=prep.plan;
 return !!((p.reviewed&&p.reviewed!==signature)||(conflictingLine(prep)&&p.confirmedNotes!==stableJson([signature,prep.values.instruction])));
}
function temporaryPlan(){
 const prep=App.ui.f.aiPreparation;
 return prep?.plan&&prep.key===aiPrepContextKey(CR())&&
   (prep.plan.count||prep.plan.minutes||prep.scopeNotes?.FULL||(prep.general||prep.values).instruction);
}
window.addEventListener('beforeunload',ev=>{
 if(App.parse().key==='create'&&(App.ui.f.crStartTitle||temporaryPlan())){
  ev.preventDefault();ev.returnValue=true;
 }
});
function planSignature(c,prep){
 const v=prep.values;
 return stableJson([c.draftId,c.revision,c.title,contentLanguage(c.cfg),c.cfg.evalMode,c.cfg.rigorLevel,c.cfg.minConfidence,c.cfg.objective,
  v.curriculumFocus,v.knowledgeMode,v.knowledgeSourceIds,v.lockedFields,prep.plan?.count,prep.plan?.minutes]);
}
function planError(prep,form){
 if(!fullPlan(prep.values))return '';
 const {count,minutes}=prep.plan;
 if(form.elements.targetCount?.validity.badInput||count!==''&&(!Number.isSafeInteger(+count)||+count<1||+count>40))
  return 'La propuesta completa admite entre 1 y 40 preguntas. También puedes dejar la cantidad en blanco.';
 if(form.elements.planMinutes?.validity.badInput||minutes!==''&&(!Number.isSafeInteger(+minutes)||+minutes<1))
  return 'Indica un número entero positivo de minutos o deja el campo vacío.';
 return '';
}
function refreshPlan(form,prep){
 if(!form||prep.sourcesOnly||!prep.plan)return;
 const v=prep.values,p=prep.plan,full=fullPlan(v),error=planError(prep,form);
 const area=form.querySelector('[data-plan-feedback]');if(!area)return;
 const stale=full&&planNeedsReview(CR(),prep);
 const summary=form.querySelector('[data-plan-brief]');
 if(summary)summary.textContent=error?'Comprueba la cantidad y la duración.':planSummary(CR(),p);
 area.textContent=error;
 form.querySelector('[data-plan-review]').hidden=!stale;
 const button=form.querySelector('[data-act="crAiPrepGenerate"]');
 if(button)button.textContent=full&&!p.count?'Delegar cantidad y generar':'Generar propuesta para revisar';
}
function planSummary(c,p){
 const label=workshopLanguages[contentLanguage(c.cfg)]||contentLanguage(c.cfg);
 return label+' · '+(p.count?Number(p.count)+(Number(p.count)===1?' pregunta':' preguntas')+' en total':'Cantidad por recomendar')+(p.minutes?' · '+p.minutes+' min':'');
}
function planReady(c,prep,form,composing=false){
 if(!validSettings(c)||!prep||prep.key!==aiPrepContextKey(c))return false;
 const v=prep.values,plan=fullPlan(v)?prep.plan:null;
 if(!v.target&&!validSources(v,authorizedSources(c)))return false;
 const message=planError(prep,form);
 if(message){
  refreshPlan(form,prep);form.querySelector('[data-plan-feedback]')?.focus();return false;
 }
 if(preparedInstruction(v.instruction,plan).length>30000){
  UI.toast('La orientación completa supera 30 000 caracteres. Acorta tus notas antes de continuar.','warn');return false;
 }
 if(!plan)return true;
 if(!composing&&planNeedsReview(c,prep)){
  refreshPlan(form,prep);form.querySelector('[data-act="crConfirmOrientation"]')?.focus();return false;
 }
 if(!c.title?.trim()&&!c.cfg.objective?.trim()&&!coverage.keysOf(v.curriculumFocus).length&&!v.instruction?.trim()){
  UI.toast('Indica el tema u objetivo o elige aprendizajes del programa antes de solicitar la propuesta.','warn');
  form.elements.planObjective?.focus();return false;
 }
 return true;
}
function planFields(c,prep,focus,phases,questionCount,modeLabel,sourceCount){
 const p=prep.plan,v=prep.values,chosen=coverage.keysOf(focus).length;
 modeLabel=sourceModes.find(([id])=>id===v.knowledgeMode)?.[2]||modeLabel;
 const existing=phases.reduce((n,f)=>n+(f.items||[]).filter(x=>String(x.question||x.q||x.prompt||'').trim()).length,0);
 const goal=selectedPlanObjective(focus);
 const stale=planNeedsReview(c,prep);
 const go=(tab,label)=>`<button type="button" data-act="crAiPrepTab" data-tab="${tab}" class="btn btn-link btn-sm">${label}</button>`;
 return `<div class="plan-head"><div><h1>Planificar preguntas</h1>
  <p>Revisa la orientación antes de generar. Puedes escribirla tú o pedir ayuda a Daniela.</p></div>
  <b>${questionCount?`${existing} ${existing===1?'pregunta redactada':'preguntas redactadas'} en ${phases.length} ${phases.length===1?'fase':'fases'}${questionCount>existing?' · '+(questionCount-existing)+' por completar':''}`:'Taller nuevo'}</b></div>
  ${languageNotice(c)}
  <div class="plan-grid"><div>
  <div class="grid"><label class="field"><span>Preguntas deseadas</span><input class="in" type="number" name="targetCount" min="1" max="40" step="1" placeholder="Recomiéndame" aria-describedby="plan-hint plan-message" value="${e(p.count)}" data-in="crAiPrepCapture"></label>
  <label class="field"><span>Minutos disponibles</span><input class="in" name="planMinutes" type="number" min="1" step="1" placeholder="Opcional" value="${e(p.minutes)}" data-in="crAiPrepCapture"></label></div>
  <p id="plan-hint" class="mut">Indica de 1 a 40 o deja la cantidad vacía para delegarla. ${questionCount?'La meta es el total del taller. Tus preguntas se conservan.':''}</p>
  <p role="alert" id="plan-message" tabindex="-1" data-plan-feedback></p>
  <label class="field"><span>Objetivo del taller</span><textarea class="in" rows="2" name="planObjective" data-in="crPlanObjective" placeholder="¿Qué quieres que aprendan?">${e(c.cfg.objective||'')}</textarea></label>
  <div class="plan-orient"><b>Orientación para Daniela</b>
   <button class="btn btn-sm btn-sec" type="button" data-act="crComposeInstruction" ${prep.composing?'disabled':''}>${UI.i('spark',15)} Sugerir orientación</button></div>
   ${chosen?'':'<p class="plan-tip">Para pedir una orientación, elige un aprendizaje del programa. Con tu objetivo puedes generar directamente.</p>'}
  <div class="plan-brief"><b data-plan-brief>${e(planSummary(c,p))}</b><div>${e(modeLabel)} · ${sourceCount} documentos · ${chosen} vínculos del programa</div></div>
  <label class="field"><span class="sr-only">Orientaciones para Daniela</span><textarea class="in" id="cr-ai-inst" name="instruction" rows="3" data-in="crAiPrepCapture" data-testid="textarea-instruction" placeholder="Añade el contexto, el producto esperado o una indicación especial.">${e(v.instruction||'')}</textarea></label>
  <small>El idioma y la cantidad se incluyen al enviar. Evita repetirlos en las notas.</small>
  <div role="status" class="callout warn" data-plan-review ${stale?'':'hidden'}>Revisa las notas y la meta. Al enviar se usará la cantidad indicada arriba en lugar de cualquier línea automática anterior.
   <button type="button" class="btn btn-sm" data-act="crConfirmOrientation">He revisado las notas</button></div>
  <div id="cr-compose-response" data-testid="instruction-composer-response" aria-live="polite"></div>
  </div><aside class="plan-context" aria-label="Contexto del taller"><h3>Punto de partida</h3><div>${languageField(c.cfg)}
   <p>${e(c.title||'Título por definir')}</p><p>${settingsSummary(c.cfg)}</p>
   <button type="button" class="btn btn-link btn-sm" data-act="crPlanSettings">Editar configuración</button></div>
   <div><b>Programa</b><p>${e(goal||(!chosen?'Elige los aprendizajes o describe tu propósito.':chosen+' seleccionados'))}</p>${go('purpose',chosen?'Revisar selección · '+chosen:'Elegir aprendizajes')}</div>
   <div><b>Fuentes</b><p>${e(modeLabel)} · ${sourceCount} documentos</p>${go('sources','Elegir o subir fuentes')}</div>
   <div><b>Diseño y evaluación</b><p>${c.cfg.rubricCriteria?.length||0} criterios · ${v.lockedFields?.length||0} campos protegidos</p>${go('design','Revisar restricciones')}</div>
  </aside></div>`;
}
App.act('crPlanObjective',el=>{
 const prep=App.ui.f.aiPreparation;
 App.ui.f.crDirty=true;App.mutate(({creator:c})=>{c.cfg.objective=el.value},true);
 if(prep?.plan){prep.plan.customObjective=true;refreshPlan(el.form,prep)}
});
App.act('crConfirmOrientation',el=>{
 const prep=App.ui.f.aiPreparation;
 prep.plan.reviewed=planSignature(CR(),prep);prep.plan.confirmedNotes=stableJson([prep.plan.reviewed,prep.values.instruction]);refreshPlan(el.form,prep);
 el.form.querySelector('[data-act="crAiPrepGenerate"]')?.focus();
});
function selectedPlanObjective(focus){
 return (App.authoringCurriculumCatalog()?.objectives||[]).find(x=>x.subjectId===sectionSubject()&&focus?.learningObjectiveIds?.includes(x.id))?.text||'';
}
function syncPlanObjective(c,prep){
 if(prep.sourcesOnly||!fullPlan(prep.values)||!prep.plan||prep.plan.customObjective)return;
 const text=selectedPlanObjective(prep.values.curriculumFocus);
 if(!text||text===c.cfg.objective||(c.cfg.objective&&c.cfg.objective!==prep.plan.suggestedObjective))return;
 prep.plan.suggestedObjective=text;
 App.mutate(({creator})=>{creator.cfg.objective=text},true);
}
function openFullPlan(){
 const c=CR();if(!beginAuthoring(c,'AI'))return;
 const prep=ensureAiPreparation(c,'FULL');prep.tab='generate';delete prep.returnFrom;
 syncPlanObjective(c,prep);
 App.refresh();restoreAiPreparationResponse(c);
 document.querySelector('[name="targetCount"]')?.focus({preventScroll:true});
}
App.act('crPlanSize',openFullPlan);
function leavePlan(el,action){
 const prep=App.ui.f.aiPreparation;
 if(!prep||prep.generating||prep.key!==aiPrepContextKey(CR()))return;
 captureAiPreparation(el.form);
 if(action==='chat'){
  if(!validSettings(CR())||!validSources(prep.values,authorizedSources(CR())))return;
  applyPlanContext(prep.values);
  // The first turn of a new conversation must not request a title or objective already supplied in the plan.
  const c=CR();
  if(!c.qi&&c.title?.trim()&&!App.ui.f.crInput&&QS[0]?.id==='title'&&c.log.at(-1)?.t===QS[0].q){
   c.qi=1;
   if(QS[c.qi]?.id==='objective'&&c.cfg.objective?.trim())c.qi++;
   if(QS[c.qi]?.id==='compIds'&&c.cfg.compIds?.length)c.qi++;
   if(QS[c.qi])c.log[c.log.length-1]={r:'ai',t:QS[c.qi].q};
  }
 }
 prep.open=false;
 prep.returnFrom=action;
 App.ui.f.crSettings=action==='settings';
 App.acts.crStep({dataset:{k:action==='chat'?'chat':'proposal'}});
 if(action==='settings')document.querySelector('#d7-settings input[name="title"]')?.focus();
}
App.act('crPlanSettings',el=>leavePlan(el,'settings'));
App.act('crPlanChat',el=>leavePlan(el,'chat'));
App.act('crPlanNavigate',async el=>{
 const prep=App.ui.f.aiPreparation,dest=el.dataset.dest;
 if(!prep?.open||prep.generating||App.ui.f.crSending||prep.key!==aiPrepContextKey(CR()))return;
 captureAiPreparation(authoringPrepForm());
 if(['save','exit'].includes(dest)){
  if(dest==='exit'&&temporaryPlan()&&!window.confirm('El taller se guardará. La cantidad, el tiempo y las notas son temporales. ¿Guardar y salir?'))return;
  if(!validSettings(CR())||!validSources(prep.values,authorizedSources(CR())))return;
  applyPlanContext(prep.values);
  if(dest==='save')return saveAuthoringDraft();
  return App.acts.crSaveExit();
 }
 prep.open=false;
 if(dest==='review')return App.acts.crCoverage();
 App.acts.crStep({dataset:{k:dest==='publish'?'publish':'proposal'}});
});
App.act('crPlanManual',el=>{
 const prep=App.ui.f.aiPreparation,c=CR();
 if(!prep?.open||prep.generating||App.ui.f.crSending||prep.key!==aiPrepContextKey(c))return;
 captureAiPreparation(el.form);
 if(!validSources(prep.values,authorizedSources(c)))return;
 applyPlanContext(prep.values);
 if(!c.draftId&&!c.cfg.phases?.length&&!c.sourceWorkshopId&&!c.qi)c.cfg.creationMode='MANUAL';
 prep.open=false;
 App.acts.crStep({dataset:{k:'proposal'}});
});
function applyPlanContext(values){
 const selection=values.curriculumFocus||{};
 App.mutate(({creator:c})=>{
  c.cfg.curriculumFocus=U.clone(selection);
  c.cfg.compIds=[...(selection.competencyIds||[])];c.cfg.competencyIds=[...c.cfg.compIds];
  setSourcePolicy(c.cfg,values.knowledgeMode||workshopMode(c.cfg),values.knowledgeSourceIds);
 },true);
}
function proposalSize(op,phases){
 const receipt=App.ui.f.crPlanReceipt;
 const requested=receipt?.id===op.id&&receipt.key===aiPrepContextKey(CR())?receipt.count:null;
 const received=phases.reduce((sum,f)=>sum+(f.items||[]).length,0);
 const mismatch=!!requested&&received!==Number(requested);
 return `<div data-testid="plan-result" class="callout ${mismatch?'warn':'info'}">${requested?'Meta · '+e(requested)+' · ':''}Propuesta · ${received} preguntas en ${phases.length} fases. ${mismatch?'La cantidad difiere de la solicitada. Revisa la propuesta antes de decidir. ':''}El borrador sigue intacto.</div>`;
}
App.act('crSourceUpload',el=>{
 captureAiPreparation(el.closest('form'));
 UI.confirm('El archivo se guardará en el repositorio de la asignatura. Podrá reutilizarse en el curso. Después elige si quieres vincularlo al taller.',()=>{
  UI.close(true);App.acts.pedAddSrc();
 },{title:'Añadir material al curso',ok:'Continuar'});
});

/* ---- Vista ---- */
App.reg('docente','create',{label:'nav.createWorkshop',icon:'spark',nav:1,order:3,mount(){
 loadAuthoringQuestions();
 const mountContext=async()=>{
  if(typeof App.loadInstitutionBranding==='function')await App.loadInstitutionBranding();
  if(typeof App.loadTeacherTutorContext==='function')await App.loadTeacherTutorContext();
  const preferred=readActiveTeacherSectionPreference(),assigned=(S().sections||[]).some(section=>String(section.id)===String(preferred)&&String(section.teacherId||section.teacher_id)===String(App.me('docente')?.id));
  if(preferred&&assigned)switchCreatorSection(preferred);
  if(typeof App.loadTeacherCurriculumContext==='function')await App.loadTeacherCurriculumContext(false,preferred&&assigned?preferred:null);
  loadAuthoringDrafts();
  loadWorkshopSources();
 };
 mountContext().catch(()=>{loadAuthoringDrafts();loadWorkshopSources()});
},render(){
 if(!sectionSubject())return `<div class="d7"><section class="d7-notice">
  <small>Daniela · Programa y aprendizajes</small><h1>Crear taller</h1>
  <p role="status">No hay una sección docente cargada. Vuelve a Mis secciones para seleccionar una asignatura.</p>
  <div class="d7-row"><a class="btn btn-pri" href="#/docente/sections">Mis secciones</a></div>
 </section></div>`;
 const s=S();init();const c=CR();
 if(c.done)return done(c);
 if(pendingReceipt(c))return `<div class="d7">${publishStep(c)}</div>`;
 const aiPreparation=App.ui.f.aiPreparation;
 if(aiPreparation?.open&&aiPreparation.key===aiPrepContextKey(c))return renderAiPreparation(c,aiPreparation);
 const can={publish:ready()};
 const start=r7Fresh(c),review=!!App.ui.f.crReview&&!start;
 const modeBar=modeSelectorBar(c);
 const currentSubjectId=sectionSubject(),savedDrafts=(App.ui.f.authoringDrafts||[]).filter(d=>d.subjectId===currentSubjectId);
 const draftsPanel=savedDrafts.length?UI.card('Borradores guardados','<div class="list">'+savedDrafts.map(d=>`<div class="li" data-testid="authoring-draft" data-draft-id="${e(d.id)}"><div class="grow"><b>${e(d.title||'Taller sin título')}</b><div><small>${e(d.status||'DRAFT')} · revisión ${Number(d.revision)||1}</small></div></div>${UI.btn('Abrir borrador','crOpenDraft',{kind:'sec',size:'sm',data:{draft:d.id}})}</div>`).join('')+'</div>')
  :App.ui.f.authoringDraftsLoading&&App.ui.f.authoringDraftsLoadingSubjectId===currentSubjectId?UI.callout('Cargando borradores de esta asignatura…','info','info')
  :App.ui.f.authoringDraftsError?UI.callout('No fue posible cargar los borradores guardados. Puedes continuar con el taller actual.','warn','alert'):'';
  const applyReceipt=App.ui.f.crApplyReceipt,applyReceiptPanel=Boolean(applyReceipt)&&c.step==='proposal'&&applyReceipt.draftId===c.draftId?`<div class="callout info" role="status" aria-live="polite" tabindex="-1" data-testid="candidate-application-receipt"><div class="row" style="gap:8px;align-items:center;flex-wrap:wrap"><div class="grow"><b>${e(applyReceipt.title||'Propuesta aplicada al borrador')}</b><div>${e(candidateReceiptMessage(applyReceipt,c.revision)||'Revisa el contenido y continúa con el borrador.')}</div></div><button type="button" class="btn btn-sm btn-sec" data-act="crDismissApplyReceipt" aria-label="Cerrar confirmación de aplicación">Cerrar</button></div></div>`:'';
  const dispositionReceipt=App.ui.f.crDispositionReceipt,dispositionReceiptPanel=Boolean(dispositionReceipt)&&c.step==='proposal'&&dispositionReceipt.draftId===c.draftId?`<div class="callout info" role="status" aria-live="polite" tabindex="-1" data-testid="candidate-disposition-receipt"><div class="row" style="gap:8px;align-items:center;flex-wrap:wrap"><div class="grow"><b>Propuesta descartada y guardada</b><div>${e(dispositionReceipt.message||'El borrador permanece intacto. El descarte no se puede deshacer, pero una nueva propuesta puede generarse.')}</div></div><button type="button" class="btn btn-sm btn-sec" data-act="crDismissDispositionReceipt">Cerrar</button></div></div>`:'';
 const generationHistoryAction=c.draftId?`<div class="row" style="justify-content:flex-end;margin:8px 0"><button type="button" class="btn btn-sm btn-sec" data-act="crLoadGenerationHistory" data-testid="authoring-generation-history-button">Ver historial de generaciones</button></div>`:'';
 const pendingCandidatePanel=c.pendingOperation?.candidate?`<div class="card" data-testid="authoring-pending-candidate" style="margin:10px 0;padding:12px;border:1px solid #f59e0b;background:#fffbeb"><div class="row" style="gap:10px;align-items:center;flex-wrap:wrap"><div class="grow"><b>Hay una propuesta de Daniela pendiente de decisión</b><div class="mut">${e(c.pendingOperation.candidate.title||'Propuesta sin título')} · ${candidateReviewIssues(c.pendingOperation).length} observación(es). No se ha aplicado ni publicado.</div></div>${UI.btn('Reabrir revisión','crReopenCandidate',{kind:'sec',size:'sm',data:{testid:'btn-reopen-candidate'}})}${UI.btn('Descartar propuesta','crRejectCandidate',{kind:'ghost',size:'sm',data:{testid:'btn-discard-pending-candidate'}})}</div></div>`:'';
 const nav=`<nav class="stepper d7-steps" aria-label="Ciclo del taller">
  <button class="step" data-act="crProgram"><i>1</i>Programa</button>
  <button aria-label="Construir · Editor de Taller" class="step ${!review&&['chat','proposal'].includes(c.step)?'on':''}" data-act="crStep" data-k="proposal"><i>2</i>Construir</button>
  <button class="step ${review||c.step==='test'?'on':''}" data-act="crCoverage"><i>3</i>Revisar</button>
  <button class="step ${!review&&c.step==='publish'?'on':''}" data-act="crStep" data-k="publish" ${can.publish?'':'disabled'}><i>4</i>Publicar</button>
 </nav>`;
 const body=start?'':review?reviewStep(c):{chat:studioConversation,proposal:proposalStep,test:testStep,publish:publishStep}[c.step](c);
 const notices=(c.sourceWorkshopId?UI.callout('Editas un borrador basado en la versión '+c.basePublishedVersion+'. Guarda tus cambios y revísalos antes de enviar a revisión o publicar.','info','info'):'')+applyReceiptPanel+dispositionReceiptPanel+pendingCandidatePanel+generationDiagnosticPanel(c);
 const other=start?draftsPanel:`<div class="d7-row d7-tools">${generationHistoryAction}<span class="sp"></span>${UI.btn('Empezar de nuevo','crReset',{kind:'sec',size:'sm',icon:'refresh'})}</div>${draftsPanel}`;
 const stage=review?'Revisar el taller':({chat:'Conversar con Daniela',proposal:'Construir el taller',test:'Probar el taller',publish:'Publicar el taller'})[c.step];
 const heading=start?'':`<h1 class="sr-only">${stage}${c.title?' · '+e(c.title):''}</h1>`;
 return `<div class="d7 ${start?'d7-start':''}">${heading}${modeBar}${start?'':nav}${notices}${languageNotice(c)}
  <nav class="d7-compact" aria-label="Herramientas de la primera pregunta">
   <button type="button" class="btn btn-pri" data-act="crFocusFirst">Ir al enunciado ↓</button>
   <button type="button" class="btn btn-sec" data-act="crMoreTools" aria-expanded="false">Más opciones</button>
  </nav>${body}${other}${creatorActionProgress()}</div>`;
}});
App.act('crOpenDraft',el=>App.openAuthoringDraft(el.dataset.draft).catch(()=>{}));
function candidateReceiptMessage(receipt,revision){
 if(receipt.message)return receipt.message;
 return receipt.appliedRevision?`Propuesta aplicada en la revisión ${receipt.appliedRevision}. El borrador actual está en la revisión ${revision??'—'}. Revisa el contenido antes de probar o iniciar su publicación.`:
  `El borrador actual está en la revisión ${revision??'—'}, pero no se pudo confirmar la revisión exacta donde se aplicó esta propuesta. Consulta de nuevo el recibo antes de reintentar.`;
}
App.act('crDismissApplyReceipt',()=>{delete App.ui.f.crApplyReceipt;App.refresh()});
App.act('crDismissDispositionReceipt',()=>{delete App.ui.f.crDispositionReceipt;App.refresh()});

function renderWarning(warning,index){
  const c=CR();
  const match=String(warning.path||'').match(/^phases\[(\d+)\](?:\.items\[(\d+)\])?/),pi=match?Number(match[1]):null,ii=match?.[2]!==undefined?Number(match[2]):null;
  const material=warning.code==='VISUAL_SUPPORT_REFERENCED_BUT_MISSING'||/supportPlan|visualSupport/i.test(warning.path||'');
  const action=pi==null?null:ii==null?(material?'crPhaseSupport':null):material?'crItemSupport':/^(?:ASSESSMENT_SPEC_INVALID|ASSESSMENT_REQUIREMENT_INVALID|ITEM_ASSESSMENT_REQUIRED)$/.test(String(warning.code||''))?'crItemAssessment':'crEditItem';
  const canRegenerate=ii!=null&&!!c.cfg.phases?.[pi]?.items?.[ii]?.id;
  const label=action==='crItemSupport'?'Configurar apoyo visual':action==='crPhaseSupport'?'Configurar apoyo de fase':action==='crItemAssessment'?'Revisar evaluación':'Editar pregunta';
  return `<div class="callout ${warning.k==='err'?'err':'warn'}" data-testid="authoring-config-warning" data-code="${e(warning.code||'')}" role="status"><span>${e(warning.m)}</span>${action?`<div class="row" style="gap:6px;margin-top:6px"><button type="button" class="btn btn-sm btn-sec" data-act="${action}" data-pi="${pi}" ${ii==null?'':`data-ii="${ii}"`} data-testid="btn-warning-target-${index}">${label}</button>${canRegenerate?`<button type="button" class="btn btn-sm btn-sec" data-act="crRegenerateItem" data-pi="${pi}" data-ii="${ii}" data-testid="btn-warning-regenerate-${index}">Reformular esta pregunta con IA</button>`:''}</div>`:''}</div>`;
 };
function cfgPanel(editable,controls=''){
 const c=CR(),w=App.cfgWarnings(c.cfg),p=App.cfgPending(c.cfg);
 return `${UI.card('Configuración del taller',`<div class="cfgrow"><div class="k">Título</div><div class="v ${c.title?'':'empty-v'}">${e(c.title||'Sin definir')}</div>${editable?UI.btn('','crEdit',{kind:'ghost',size:'sm',icon:'edit',title:'Editar',data:{k:'title'}}):''}</div>${QS.filter(q=>q.k!=='title').map(q=>{const v=fmtV(q,c.cfg);return `<div class="cfgrow"><div class="k">${q.label}</div><div class="v ${v==null||v===''?'empty-v':''}">${e(v==null||v===''?'Pendiente':v)}${q.num==='maxHints'&&c.cfg.maxHints!=null?` <small>(máx. ${c.cfg.maxHints})</small>`:''}</div>${editable?UI.btn('','crEdit',{kind:'ghost',size:'sm',icon:'edit',title:'Editar '+q.label,data:{k:q.k}}):''}</div>`}).join('')}`,{actions:controls})}
 <div id="creator-pending" tabindex="-1">${UI.card('Advertencias y pendientes',`${w.length?w.map(renderWarning).join(''):'<div class="mut" style="margin-bottom:8px">Sin advertencias por ahora.</div>'}${p.length?`<b>Preguntas pendientes</b><div class="chips" style="margin-top:6px">${p.map(x=>`<span class="tag warn">${x}</span>`).join('')}</div>`:UI.callout('La guía de configuración está completada. Revisa las preguntas y la rúbrica del taller.','info','info')}`)}</div>`;
}

function authorizedSources(c){
 const {offeringId}=academicSectionContext(c.sectionId),subject=sectionSubject();
 return (S().knowledgeSources||[]).filter(x=>x.subjectId===subject&&(x.offeringId||null)===(offeringId||null)&&(!x.ownerDraftId||x.ownerDraftId===c.draftId||x.sourceOwner==='SHARED'));
}
function chatStep(c){
 const q=QS[c.qi],doneQ=c.qi>=QS.length,tp=App.ui.typing==='creator',pdfBusy=App.ui.typing==='pdf';
 if(!q&&!doneQ){
  const title=App.ui.f.authoringQuestionsLoading?'Cargando preguntas guía…':'No se pudo cargar la guía conversacional.';
  const detail=App.ui.f.authoringQuestionsError||'Puedes reintentar o seguir editando el taller manualmente.';
  return UI.card(title,`<p>${e(detail)}</p><div class="row">${UI.btn('Reintentar guía','crRetryQuestions',{kind:'pri',dis:App.ui.f.authoringQuestionsLoading})}${UI.btn('Ir al editor manual','crStep',{kind:'sec',data:{k:'proposal'}})}</div>`);
 }
 const comps=App.authoringCurriculumCatalog()?.competencies||[];
 const sources=authorizedSources(c);
 const presetBar=courseExamples();
 const pdfDrop=`<div id="cr-pdf-drop" class="d7-drop">
  <div class="row" style="gap:10px;flex-wrap:wrap">
   <div class="grow"><b>Importar desde una guía</b><br><small class="mut">Arrastra aquí un PDF, Word, TXT o Markdown.</small></div>
   ${UI.btn(pdfBusy?'Analizando documento…':'Subir PDF o Guía','crPickPdf',{size:'sm',kind:'pri',icon:'upload',dis:pdfBusy})}
  </div>
 </div>`;
 return `${presetBar}<div>${UI.card('',`<div class="row" style="margin-bottom:8px;gap:10px"><small class="mut">${doneQ?'Conversación completa':`Guía del taller · Paso ${c.qi+1} de ${QS.length}`}</small><span class="sp"></span>${UI.bar(Math.min(c.qi,QS.length)/QS.length*100,'','Avance de la guía del taller')}</div>
  <div class="chat" id="cr-chat" tabindex="0" role="region" aria-label="Mensajes con Daniela" data-keep="0">${c.log.map((m,mi)=>`<div class="msg ${m.r}">${m.r==='ai'?UI.danielaIdentity('authoring','Daniela'):'<span class="who">Tú</span>'}${m.safeText?e(m.t):(m.r==='ai'?m.t:e(m.t))}${m.r==='ai'&&m.contextual&&m.questionId===q?.id&&m.suggestedValue&&!['comp','competencies','sources','rubric'].includes(q.kind)?`<div style="margin-top:8px"><button class="chip" data-act="crUseSuggestion" data-i="${mi}" ${App.ui.f.crSending?'disabled':''}>Usar propuesta como borrador editable</button></div>`:''}${m.r==='ai'&&m.contextual&&m.source==='template'?'<small class="mut" style="display:block;margin-top:6px">Ejemplo orientativo; revísalo y registra los criterios en el editor estructurado.</small>':''}${m.r==='ai'&&m.contextual&&m.source==='catalog_fallback'?'<small class="mut" style="display:block;margin-top:6px">Guía básica del catálogo; la respuesta no usa el modelo.</small>':''}</div>`).join('')}${tp?`<div class="msg ai typing">${UI.danielaIdentity('thinking','Daniela está preparando la respuesta…')}<i></i><i></i><i></i></div>`:''}</div>
  ${!doneQ&&q.kind==='comp'?`<div><small class="mut">Selecciona competencias existentes; una propuesta escrita no se convierte en un registro curricular.</small><div class="chips" style="margin-top:10px">${comps.map(x=>{const selected=selectedCatalogIds('comp',c).includes(x.id);return `<button class="chip ${selected?'on':''}" data-act="crComp" data-id="${x.id}" ${App.ui.f.crSending?'disabled':''}>${selected?'✓ ':''}${e(x.name)}</button>`}).join('')}</div></div>`:''}
  ${!doneQ&&q.kind==='sources'?`<div><small class="mut">Selecciona explícitamente las fuentes que este taller podrá consultar. La selección queda vinculada a este borrador y no cambia la selección del tutor ni la de otros talleres.</small><div class="chips" style="margin-top:10px">${sources.map(x=>{const selected=selectedCatalogIds('sources',c).includes(x.id),archived=x.sourceStatus==='ARCHIVED';return `<button class="chip ${selected?'on':''}" data-act="crSource" data-id="${e(x.id)}" ${App.ui.f.crSending||archived?'disabled':''} title="${archived?'Fuente archivada; restáurala en el repositorio del curso para volver a seleccionarla.':'Seleccionar para este taller'}">${selected?'✓ ':''}${e(x.title||x.name||x.reference||'Fuente')} <small>· ${archived?'Archivada':e(sourceOwnerLabel(x))}</small></button>`}).join('')||'<span class="mut">No hay fuentes verificadas para esta asignatura. Puedes crear el taller sin documentos o añadir una fuente desde el repositorio del curso.</span>'}</div>${App.ui.f.workshopSourcesError?UI.callout(e(App.ui.f.workshopSourcesError),'warn','alert'):''}</div>`:''}
  ${!doneQ&&q.kind==='rubric'?`<div class="callout info">El editor estructurado guarda criterios, descriptores y pesos. ${UI.btn('Abrir editor de rúbrica','crOpenRubric',{kind:'sec',size:'sm',dis:App.ui.f.crSending})}</div>`:''}
  ${!doneQ&&q.kind==='visual'&&App.visualEngine?`<div class="chips" style="margin-top:10px">${[{k:'FUNCTION_GRAPH',l:'Gráfica de función',d:'Parábola, exponencial, logaritmo o seno'},...App.visualEngine.TYPES].map(vt=>`<button class="chip" data-act="crVisChip" data-k="${vt.k}" data-l="${e(vt.l)}">${e(vt.l)} · <small>${e(vt.d)}</small></button>`).join('')}</div>`:''}
  ${doneQ?`<div class="row" style="margin-top:12px">${UI.btn('Ver propuesta','crStep',{data:{k:'proposal'},icon:'chev'})} ${UI.btn('Probar en Sandbox','crStep',{kind:'sec',data:{k:'test'},icon:'play'})}</div>`
  :`<label class="d7-chat-label" for="cr-in">Tu respuesta o consulta</label><div class="chatin"><textarea id="cr-in" aria-label="Mensaje para Daniela" aria-describedby="d7-explain-send" data-enter="crSend" rows="2" ${App.ui.f.crSending?'disabled':''} placeholder="${q.kind==='comp'?'Selecciona competencias del catálogo…':q.kind==='sources'?'Selecciona fuentes del catálogo…':q.kind==='rubric'?'Edita la rúbrica estructurada…':'Escribe tu respuesta…'}">${e(App.ui.f.crInput||'')}</textarea>${UI.btn('','crSend',{icon:'send',title:'Enviar a la guía del taller',dis:App.ui.f.crSending})}</div>
  ${App.ui.f.crSaveError?UI.callout(e(App.ui.f.crSaveError),'warn','alert'):''}${App.ui.f.crConflictDraftId?`<div class="row">${UI.btn('Recargar borrador vigente','crReloadConflict',{kind:'sec',size:'sm',dis:App.ui.f.crSending})}</div>`:''}
  <div class="d7-row d7-chat-actions"><button class="btn btn-sm btn-sec" data-act="crAsk" ${App.ui.f.crSending?'disabled':''}>Consultar</button>
   <button class="btn btn-sm btn-pri" data-act="crKeepAnswer" ${App.ui.f.crSending?'disabled':''}>Guardar mi respuesta</button>
   <button class="btn btn-sm btn-sec" data-act="crPlanSize">Proponer estructura</button></div>
   <small class="d7-explain-send" id="d7-explain-send">Consultar mantiene el paso actual. Guardar mi respuesta añade tu decisión al borrador.</small>
  <div class="chips" style="margin-top:8px"><button class="chip" data-act="crExplain" ${App.ui.f.crSending?'disabled':''}>¿Qué debo responder?</button><button class="chip" data-act="crExample" ${App.ui.f.crSending?'disabled':''}>Generar ejemplo adaptado</button><button class="chip" data-act="crSkip" ${App.ui.f.crSending?'disabled':''}>Saltar</button></div>`}`)}
  <div class="row d7-chat-save" style="margin-top:10px">${UI.btn('Guardar borrador','crSaveDraft',{kind:'sec',size:'sm',icon:'save',dis:App.ui.f.crSending})}<small class="mut">Guarda las respuestas enviadas y los cambios del editor. El texto pendiente queda en esta pestaña.</small></div>
 </div>${pdfDrop}`;
}

function authoringPhaseUiKey(phase,index){return String(phase.id||phase.uuid||`legacy-${index}`)}
const authoringMathKindLabels={NUMERIC:'Valor numérico',EXPRESSION:'Expresión matemática',DERIVATIVE:'Derivada',INTEGRAL:'Integral',EQUATION:'Ecuación',QUANTITY:'Magnitud con unidad'};
function authoringEvaluationReference(item){
 const solution=String(item.expectedSolution||'').trim(),patterns=Array.isArray(item.expectedAnswerRegexes)?item.expectedAnswerRegexes:Array.isArray(item.expect)?item.expect:[];
 const reviewState=item.assessmentSpecNeedsReview?'Desactualizada · requiere revisión':item.assessmentSpec?'Configurada · aprobación individual no registrada':'Pendiente de configurar';
 const reference=solution?`<p data-testid="private-solution-reference"><b>Solución de referencia · solo docente:</b> ${e(solution)}</p>`:
  patterns.length?`<p>Hay ${patterns.length} patrón(es) de aceptación configurado(s). Son reglas de coincidencia, no una solución redactada.</p><ul>${patterns.map(pattern=>`<li><code>${e(pattern)}</code></li>`).join('')}</ul>`:
  '<p>Sin referencia privada de evaluación configurada.</p>';
 return `<div class="cr-evaluation-state" data-testid="authoring-evaluation-state"><b>Evaluación:</b> ${e(reviewState)}</div><details class="cr-evaluation-reference" data-testid="authoring-evaluation-reference"><summary>Referencia de evaluación · solo docente</summary><div>${reference}</div></details>`;
}
function graphAction(it,pi,ii){
 const count=App.graphCount(it),text=it.question||it.q||'';
 if(/\b(?:dibuja|traza|elabora|draw|sketch|dessine|desenhe)\s+(?:\w+\s+){0,2}(?:gr[aá]fic[ao]|graph|curve|curva)/i.test(text))return '<small>El estudiante debe construir la gráfica. Revisa el medio de entrega.</small>';
 if(!count&&/\)\s*\/\s*\(/.test(text))return '<small>Función racional · Sin gráfica automática</small>';
 return `<button type="button" class="btn sm sec" data-act="crItemSupport" data-graph="1" data-pi="${pi}" data-ii="${ii}">${it.supportPlan?.type==='FUNCTION_GRAPH'?'Editar gráfica':count===2?'Crear gráficas A y B':count?'Crear gráfica':'Añadir ayuda gráfica'}</button>`;
}
function authoringSupportLabel(phase,item){
 const current=editorSupportPlan(phase,item),count=App.graphCount(item);
 if(count&&(current?.type!=='FUNCTION_GRAPH'||current.usage!=='REQUIRED_INPUT'))return count===2?'Faltan las gráficas A y B':'Falta la gráfica de la pregunta';
 if(current?.type==='FUNCTION_GRAPH')return count===2&&current.graph?.panels?.length!==2?'Falta la gráfica B':(current===phase?.supportPlan?.plan?'Gráfica heredada de la fase':'Gráfica configurada');
 const spec=item?.assessmentSpec||{},mode=item?.supportPlanMode||item?.supportPlan?.mode||spec.supportPlanMode||(spec.supportPlan?(spec.supportPlan.type==='NONE'?'NONE':'CUSTOM'):'INHERIT');
 if(mode==='NONE'||item?.supportPlan?.type==='NONE'||spec.supportPlan?.type==='NONE')return 'Desactivado para esta pregunta';
 if(!['INHERIT','CUSTOM'].includes(mode))return 'Estado de apoyo no reconocido';
 const plan=editorSupportPlan(phase,item);
 if(!plan)return mode==='INHERIT'&&phase?.supportPlan?.plan?'No heredado de la fase':'Sin apoyo configurado';
 return mode==='INHERIT'?'Heredado de la fase':'Configurado para esta pregunta';
}
function closeAuthoringActionMenus(except=null){
 document.querySelectorAll('.authoring-workspace .cr-action-menu[open]').forEach(menu=>{if(menu!==except)menu.open=false});
}
function positionAuthoringActionMenu(menu){
 if(!menu?.isConnected||!menu.open)return;
 const popover=menu.querySelector('.cr-action-menu-popover'),summary=menu.querySelector(':scope > summary');if(!popover||!summary)return;
 const margin=8,gap=4,summaryBox=summary.getBoundingClientRect();
 popover.style.position='fixed';popover.style.left='0px';popover.style.right='auto';popover.style.top='0px';popover.style.bottom='auto';
 const box=popover.getBoundingClientRect(),maxLeft=Math.max(margin,window.innerWidth-box.width-margin);
 const left=Math.min(Math.max(margin,summaryBox.right-box.width),maxLeft);
 let top=summaryBox.bottom+gap;menu.dataset.placement='below';
 if(top+box.height>window.innerHeight-margin&&summaryBox.top-box.height-gap>=margin){top=summaryBox.top-box.height-gap;menu.dataset.placement='above'}
 top=Math.min(Math.max(margin,top),Math.max(margin,window.innerHeight-box.height-margin));
 popover.style.left=`${left}px`;popover.style.top=`${top}px`;
}
document.addEventListener('toggle',ev=>{
 if(ev.target?.matches?.('.d7-conversation .d7-details')&&ev.target.isConnected){App.ui.f.crChatDetails=ev.target.open;return}
 const menu=ev.target?.matches?.('.authoring-workspace .cr-action-menu')?ev.target:null;if(!menu)return;
 const summary=menu.querySelector(':scope > summary');if(summary)summary.setAttribute('aria-expanded',String(menu.open));
 if(menu.open){closeAuthoringActionMenus(menu);requestAnimationFrame(()=>positionAuthoringActionMenu(menu))}
 else{menu.dataset.placement='below';const popover=menu.querySelector('.cr-action-menu-popover');if(popover){['position','left','right','top','bottom'].forEach(property=>popover.style.removeProperty(property))}}
},true);
document.addEventListener('click',ev=>{
 const current=ev.target.closest?.('.authoring-workspace .cr-action-menu')||null;
 closeAuthoringActionMenus(current);
 if(current&&ev.target.closest('.cr-action-menu-popover'))current.open=false;
},true);
document.addEventListener('focusout',ev=>{
 const menu=ev.target.closest?.('.authoring-workspace .cr-action-menu');if(!menu?.open)return;
 const next=ev.relatedTarget;if(!next||!menu.contains(next))menu.open=false;
});
document.addEventListener('keydown',ev=>{
 const menu=ev.target.closest?.('.authoring-workspace .cr-action-menu');if(!menu)return;
 const summary=menu.querySelector(':scope > summary'),buttons=[...menu.querySelectorAll('.cr-action-menu-popover button:not(:disabled)')];
 if(ev.key==='Escape'&&menu.open){ev.preventDefault();menu.open=false;summary?.focus();return}
 if(ev.target===summary&&['ArrowDown','ArrowUp'].includes(ev.key)){
  if(!menu.open)menu.open=true;requestAnimationFrame(()=>positionAuthoringActionMenu(menu));
  const target=ev.key==='ArrowUp'?buttons.at(-1):buttons[0];if(target)requestAnimationFrame(()=>target.focus());ev.preventDefault();return;
 }
 if(!buttons.includes(ev.target)||!['ArrowDown','ArrowUp','Home','End'].includes(ev.key))return;
 const index=buttons.indexOf(ev.target),next=ev.key==='Home'?0:ev.key==='End'?buttons.length-1:(index+(ev.key==='ArrowDown'?1:-1)+buttons.length)%buttons.length;
 ev.preventDefault();buttons[next]?.focus();
});
document.addEventListener('keydown',ev=>{
 if(ev.key!=='Tab')return;const menu=ev.target.closest?.('.authoring-workspace .cr-action-menu');if(!menu?.open)return;
 setTimeout(()=>{if(menu.isConnected&&!menu.contains(document.activeElement))menu.open=false},0);
});
window.addEventListener('resize',()=>document.querySelectorAll('.authoring-workspace .cr-action-menu[open]').forEach(positionAuthoringActionMenu));
document.addEventListener('scroll',()=>document.querySelectorAll('.authoring-workspace .cr-action-menu[open]').forEach(positionAuthoringActionMenu),true);
function questionDecisions(phase,it,pi,ii,first=false){
 const ref=it.expectedSolution||it.sampleAnswer?'Definida':(it.expectedAnswerRegexes||it.expect||[]).some(p=>p&&p!=='.*')?'Patrón configurado':'Pendiente';
 const checked=it.assessmentSpec&&!it.assessmentSpecNeedsReview;
 const support=editorSupportPlan(phase,it);
 const graph=first?'<small>Tabla, gráfica o guía</small>':graphAction(it,pi,ii);
 const tile=(action,icon,name,detail,status,next,complete)=>`<button type="button" class="btn btn-sm btn-ghost ${next?'is-next':''}" data-act="${first?'crFirstDecision':action}" ${first?`data-decision="${action}"`:''} data-pi="${pi}" data-ii="${ii}">
  <span class="d7-icon">${UI.i(icon,17)}</span><strong>${name}</strong>
  <small class="qbadge ${complete?'ready':''}">${status}</small>${detail?`<small class="d7-detail">${detail}</small>`:''}</button>`;
 const needsRef=ref==='Pendiente';
 const needsGraph=App.graphCount(it)>0&&support?.type!=='FUNCTION_GRAPH';
 return `<div class="cr-question-components" aria-label="Componentes de la pregunta ${ii+1}">
  ${tile('crItemReference','lock','Referencia privada','Solución y Math',ref,needsRef,!needsRef)}
  <div class="d7-support">${tile('crItemSupport','chart','Apoyo visual','',needsGraph?'Revisar':support?'Configurado':'Opcional',!needsRef&&needsGraph,!!support&&!needsGraph)}${graph}</div>
  ${tile('crItemAssessment','check','Revisar evaluación','Evidencias y requisitos',checked?'Configurada':'Por revisar',!needsRef&&!needsGraph&&!checked,checked)}
 </div>`;
}
function renderAuthoringPhase(phase,pi,cfg,model){
 const phases=cfg.phases||[],items=Array.isArray(phase.items)?phase.items:[],phaseKey=authoringPhaseUiKey(phase,pi);
 const expanded=App.authoringPanels.phaseExpanded(phaseKey),contentId=`cr-phase-content-${pi}`;
 return `<section class="cr-phase-card card" data-testid="phase-card-${pi}" data-phase-index="${pi}" data-phase-key="${e(phaseKey)}" data-work-anchor="phase:${e(phaseKey)}">
  <div class="cr-phase-header">
   <button type="button" class="cr-phase-toggle" id="cr-phase-toggle-${pi}" data-act="crPhaseToggle" data-phase-key="${e(phaseKey)}" aria-controls="${contentId}" aria-expanded="${expanded}" aria-label="${expanded?'Contraer':'Expandir'} fase ${pi+1}: ${e(phase.name)}"><span aria-hidden="true">${expanded?'▾':'▸'}</span><span class="cr-phase-heading"><b>Fase ${pi+1}: ${e(phase.name)}</b><span class="tag mut">${items.length} ${items.length===1?'pregunta':'preguntas'}</span></span></button>
   <div class="cr-phase-actions">
    <button type="button" class="btn btn-sm btn-sec" data-act="crEditPhase" data-pi="${pi}" title="Editar nombre de la fase">Editar fase</button>
    <details class="cr-action-menu" data-menu="phase-ai">
     <summary class="btn btn-sm btn-sec" data-testid="btn-phase-ai-menu-${pi}" aria-label="IA para fase ${pi+1}" aria-expanded="false" aria-controls="cr-phase-ai-menu-${pi}">✨ IA <span aria-hidden="true">▾</span></summary>
     <div id="cr-phase-ai-menu-${pi}" class="cr-action-menu-popover" role="group" aria-label="Acciones de IA para fase ${pi+1}">
      <button type="button" class="btn btn-sm btn-sec" data-act="crRegeneratePhase" data-pi="${pi}" data-testid="btn-regenerate-phase-${pi}" title="Proponer de nuevo solo las preguntas de esta fase con IA">✨ Regenerar preguntas de esta fase</button>
     </div>
    </details>
    <details class="cr-action-menu" data-menu="phase-more">
     <summary class="btn btn-sm btn-sec" data-testid="btn-phase-more-${pi}" aria-label="Más acciones de fase ${pi+1}" aria-expanded="false" aria-controls="cr-phase-more-menu-${pi}">Más <span aria-hidden="true">▾</span></summary>
     <div id="cr-phase-more-menu-${pi}" class="cr-action-menu-popover" role="group" aria-label="Más acciones de fase ${pi+1}">
      <button type="button" class="btn btn-sm btn-sec" data-act="crMovePhase" data-pi="${pi}" data-dir="-1" ${pi===0?'disabled':''} title="Subir fase">⬆ Subir fase</button>
      <button type="button" class="btn btn-sm btn-sec" data-act="crMovePhase" data-pi="${pi}" data-dir="1" ${pi===phases.length-1?'disabled':''} title="Bajar fase">⬇ Bajar fase</button>
      <button type="button" class="btn btn-sm btn-danger" data-act="crDeletePhase" data-pi="${pi}" ${phases.length<=1?'disabled':''} title="Eliminar fase">🗑 Eliminar fase</button>
     </div>
    </details>
   </div>
  </div>
  <div class="cr-phase-content" id="${contentId}" ${expanded?'':'hidden'}>
   <div class="cr-question-list">
    ${items.map((it,ii)=>`<article tabindex="-1" class="cr-question-card${activeQuestion(it)?' d7-active':''}" data-testid="question-card-${pi}-${ii}" data-work-anchor="question:${e(it.id||pi+':'+ii)}">
     <div class="cr-question-header">
      ${it.importDependencyReview?'<p class="callout warn">Revisa los prerrequisitos. Una actividad propuesta no se incorporó.</p>':''}
      <div class="cr-question-badges"><b>Pregunta ${model.questions.find(q=>q.item===it)?.number||ii+1} de ${model.questions.length}</b>
       ${it.provenance==='EXTRACTED'?'<span class="tag info" data-testid="badge-provenance-extracted">📄 Extraído de fuente</span>':it.provenance==='INFERRED'?'<span class="tag warn" data-testid="badge-provenance-inferred">✨ Inferido / sugerido</span>':''}
       ${it.expectedSolution?'<span class="tag info">🔒 Solución privada</span>':''}
       ${it.mathVerification?`<span class="tag info" data-testid="math-verification-type">${authoringMathKindLabels[String(it.mathVerification.kind||'').toUpperCase()]?`Matemática · ${e(authoringMathKindLabels[String(it.mathVerification.kind||'').toUpperCase()])}`:'Verificación matemática · tipo no reconocido'}</span>`:''}
       ${it.semanticVerificationRequired?'<span class="tag info">Requiere verificación semántica</span>':''}
      </div>
      <div class="cr-question-actions">
       ${activeQuestion(it)&&App.ui.f.crSingle?`<button type="button" class="btn btn-sec btn-sm" data-act="crOrder" data-dir="-1" ${ii===0?'disabled':''}>Subir</button>
       <button type="button" class="btn btn-sec btn-sm" data-act="crOrder" data-dir="1" ${ii===items.length-1?'disabled':''}>Bajar</button>`:''}
       <button type="button" class="btn btn-sm btn-sec" data-act="crEditItem" data-pi="${pi}" data-ii="${ii}">Editar</button>
       <details class="cr-action-menu" data-menu="question-ai">
        <summary class="btn btn-sm btn-sec" data-testid="btn-question-ai-menu-${pi}-${ii}" aria-label="IA de pregunta ${ii+1}, fase ${pi+1}" aria-expanded="false" aria-controls="cr-question-ai-menu-${pi}-${ii}">✨ IA <span aria-hidden="true">▾</span></summary>
        <div id="cr-question-ai-menu-${pi}-${ii}" class="cr-action-menu-popover" role="group" aria-label="Acciones de IA para pregunta ${ii+1}">
         <button type="button" class="btn btn-sm btn-sec" data-act="crRegenerateItem" data-pi="${pi}" data-ii="${ii}" data-testid="btn-regenerate-item-${pi}-${ii}" title="Proponer de nuevo solo esta pregunta con IA">✨ Regenerar esta pregunta</button>
         <button type="button" class="btn btn-sm btn-sec" data-act="crGenerateAssessment" data-pi="${pi}" data-ii="${ii}">🧩 Proponer requisitos de evaluación</button>
        </div>
       </details>
       <details class="cr-action-menu" data-menu="question-more">
        <summary class="btn btn-sm btn-sec" data-testid="btn-question-more-${pi}-${ii}" aria-label="Más acciones de pregunta ${ii+1}, fase ${pi+1}" aria-expanded="false" aria-controls="cr-question-more-menu-${pi}-${ii}">Más <span aria-hidden="true">▾</span></summary>
        <div id="cr-question-more-menu-${pi}-${ii}" class="cr-action-menu-popover" role="group" aria-label="Más acciones de pregunta ${ii+1}">
         <button type="button" class="btn btn-sm btn-sec" data-act="crMoveItem" data-pi="${pi}" data-ii="${ii}" data-dir="-1" ${ii===0?'disabled':''} title="Subir pregunta">⬆ Subir pregunta</button>
         <button type="button" class="btn btn-sm btn-sec" data-act="crMoveItem" data-pi="${pi}" data-ii="${ii}" data-dir="1" ${ii===items.length-1?'disabled':''} title="Bajar pregunta">⬇ Bajar pregunta</button>
      ${phases.length>1?`<button type="button" class="btn btn-sm btn-sec" data-act="crTransferItem" data-pi="${pi}" data-ii="${ii}">Mover a otra fase</button>`:''}
        <button type="button" class="btn btn-sm btn-sec" data-act="crDuplicateItem" data-pi="${pi}" data-ii="${ii}">Duplicar pregunta</button>
         <button type="button" class="btn btn-sm btn-danger" data-act="crDeleteItem" data-pi="${pi}" data-ii="${ii}" ${items.length<=1?'disabled':''}>🗑 Eliminar pregunta</button>
        </div>
       </details>
      </div>
     </div>
     ${activeQuestion(it)&&editorSupportPlan(phase,it)?.type!=='FUNCTION_GRAPH'&&it.supportPlan?.type!=='FUNCTION_GRAPH'
      ?`<label class="d7-stem"><b>Enunciado</b><textarea id="question" rows="3" data-stem-id="${e(it.id)}" data-pi="${pi}" data-ii="${ii}" ${App.ui.f.crSending?'readonly':''}>${e(it.question||it.q||it.prompt||'')}</textarea></label>
         <small role="status" class="d7-stem-status"></small>`
      :`<p class="cr-question-statement"><b>Enunciado</b><br>${e(it.question||it.q||it.prompt||'(Sin enunciado)')}</p>`}
     ${questionDecisions(phase,it,pi,ii)}
     ${it.scenario?`<details class="d7-case" ${activeQuestion(it)?'open':''}><summary>Leer el caso</summary><p>${e(it.scenario)}</p></details>`:""}
     ${UI.graph.inline(it,editorSupportPlan(phase,it),cfg.language||cfg.lang)}
     ${activeQuestion(it)?`<div class="d7-row d7-preview"><button class="btn btn-sec btn-sm" data-act="crStaticRead" data-only="${e(it.id)}">Ver como estudiante</button>
       <button class="btn btn-ghost btn-sm" data-act="crAddGeneratedItem" data-pi="${pi}">Sugerir una pregunta</button></div>`:''}
     <div class="cr-question-meta" aria-label="Estado de componentes de la pregunta ${ii+1}">
      <div data-testid="question-hints-count"><b>Pistas:</b> ${(it.hints||[]).length} ${(it.hints||[]).length===1?'configurada':'configuradas'}</div>
      <div data-testid="question-support-state"><b>Apoyo:</b> ${e(authoringSupportLabel(phase,it))}</div>
      ${authoringEvaluationReference(it)}
      ${cfg.responsePolicy?.version===2?`<button type="button" class="btn btn-sm btn-ghost" data-act="crItemAttempts" data-pi="${pi}" data-ii="${ii}" title="Heredar el máximo del taller o personalizarlo para esta pregunta">Intentos: ${e(responseAttemptLabel(cfg,it))}</button>`:''}
     </div>
     ${coverage.summary(model,pi,ii)}
     <details class="d7-origin"><summary>Origen de la pregunta</summary>${e(it.provenance==='EXTRACTED'?'Extraída de una guía':it.provenance==='INFERRED'?'Inferida a partir de la guía':'Sin procedencia documental registrada')}${it.sourceEdited?' · Editada':''}${it.sourceQuote?`<blockquote>${e(it.sourceQuote)}</blockquote>`:''}</details>
    </article>`).join('')}
    ${!items.length?'<p class="mut" data-testid="authoring-empty-phase">Esta fase todavía no tiene preguntas.</p>':''}
   </div>
   <div class="cr-phase-footer">
    <button type="button" class="btn btn-sm btn-sec" data-act="crAddItem" data-pi="${pi}">+ Añadir pregunta</button>
    <button type="button" class="btn btn-sm btn-sec" data-act="crAddExample" data-pi="${pi}">Añadir plantilla incompleta</button>
    <button type="button" class="btn btn-sm btn-pri" data-act="crAddGeneratedItem" data-pi="${pi}" data-testid="btn-add-generated-item-${pi}">✨ Generar una pregunta con IA</button>
   </div>
  </div>
 </section>`;
}

function rubricLinks(item,id){
 const spec=item.assessmentSpec||item.assessmentSpecNeedsReview?.spec;
 return !!id&&(item.curriculum?.criterionIds?.includes(id)||item.activityPlan?.criterionIds?.includes(id)
  ||item.activityPlan?.plannedComponents?.some(part=>part.criterionId===id)
  ||spec?.requirements?.some(part=>part.criterionId===id)||spec?.componentScoring?.components?.some(part=>part.criterionId===id));
}
function rubricEditor(rub,questions,total){
 return `<section class="d7-rubric">
  <div class="d7-row"><h3>¿Qué vas a evaluar?</h3>
    <b class="tag ${total===100?'ok':'err'}" data-total-weight role="status">${total===100?'Suma 100 % ✔':'Suma '+total+' %'}</b>
  </div>
  <p>${CR().cfg.scoringPolicy==='QUESTION_HELP_V1'?'Los puntos determinan la nota. La rúbrica comprueba las evidencias.':'Define el peso y el descriptor de cada criterio de la rúbrica.'} La suma debe ser 100 %.</p>
  <div class="d7-row d7-rub-tools">
   <button class="btn btn-sm btn-sec" data-act="crAddCriterion">+ Añadir criterio</button>
   <button class="btn btn-sm btn-sec" data-act="crOpenAiModal" data-scope="RUBRIC" title="Generar rúbrica con IA">${UI.i('spark',14)} Proponer rúbrica con Daniela</button>
   <button class="btn btn-sm btn-sec" data-act="crNormalizeRubric" ${!rub.length||total===100?'disabled':''}>Ajustar a 100 %</button>
   <button class="btn btn-sm btn-sec" data-act="crInsertRubricTemplate" ${rub.length?'disabled':''}>Insertar rúbrica de ejemplo</button>
  </div>
  ${!rub.length?'<p data-testid="authoring-empty-rubric">La rúbrica está vacía. Añade criterios propios o inserta una propuesta para revisarla.</p>':''}
  ${rub.map((r,ri)=>{
   const links=questions.filter(q=>rubricLinks(q.item,r.id));
   return `<fieldset class="d7-criterion" data-ri="${ri}"><legend>Criterio ${ri+1}</legend>
    <div class="d7-row d7-rub-actions">
     <button class="btn btn-sm btn-sec" data-act="crEditCriterion" data-ri="${ri}">Editar criterio</button>
     <button class="btn btn-sm btn-sec" data-act="crDeleteCriterion" data-ri="${ri}" ${rub.length<=1?'disabled':''}>Retirar criterio</button>
    </div>
    <div class="d7-rub-fields">
     <label>Nombre<input data-rubric="name" value="${e(r.name||'')}" required></label>
     <label>Peso (%)<input data-rubric="weight" type="number" min="1" max="100" required value="${e(String(r.weight??''))}"></label>
    </div>
    <label>Cómo reconocer el logro<textarea data-rubric="desc" rows="2">${e(r.desc||r.description||'')}</textarea></label>
    ${questions.length?`<b>Preguntas donde se observa</b>
     <div class="d7-links">${questions.map(q=>`<button type="button" class="btn btn-sec btn-sm" aria-pressed="${links.includes(q)}" data-act="grCurriculum" data-pi="${q.pi}" data-ii="${q.ii}" data-ref="${ri}" aria-label="Revisar vínculo de P${q.number} con el criterio ${ri+1}" title="${e(q.item.question||'Revisar vínculo')}">${links.includes(q)?'✓ ':''}P${q.number}</button>`).join('')}</div>
     <small>Selecciona una pregunta para revisar sus vínculos y la evaluación asociada.</small>`:'<small>Las preguntas aparecerán aquí cuando las añadas.</small>'}
   </fieldset>`;
  }).join('')}
 </section>`;
}
function invalidateRubric(c){
 c.previewSession=null;c.sandbox=null;
}
document.addEventListener('input',event=>{
 const field=event.target,key=field.dataset?.rubric;
 if(!['name','desc','weight'].includes(key)||!field.isConnected||!field.closest('.d7-rubric'))return;
 const c=CR(),rub=c.cfg.rubricCriteria,criterion=rub?.[Number(field.closest('fieldset').dataset.ri)];
 if(!criterion)return;
 App.mutate(()=>{
  criterion[key]=key==='weight'?Number(field.value):field.value;
  if(key==='desc')criterion.description=field.value;
  invalidateRubric(c);
 },true);
 const total=rub.reduce((sum,row)=>sum+(Number(row.weight)||0),0);
 const panel=field.closest('.d7-rubric'),label=panel.querySelector('[data-total-weight]');
 label.textContent=total===100?'Suma 100 % ✔':'Suma '+total+' %';
 label.className='tag '+(total===100?'ok':'err');
 panel.querySelector('[data-act="crNormalizeRubric"]').disabled=total===100;
 panel.closest('.d7').querySelectorAll('.creator-savebar [data-act=crStep]:is([data-k=test],[data-k=publish])')
  .forEach(button=>button.disabled=!!App.ui.f.crSending||total!==100||!c.title);
 syncUnsavedLabel(panel);
});
function syncUnsavedLabel(panel){
 if(!App.ui.f.crDirty||App.ui.f.crSending)return;
 const studio=panel.closest('.d7');
 const status=studio?.querySelector('.wsbar [role=status]');
 const footer=studio?.querySelector('.creator-save-state');
 if(status)status.textContent='Sin guardar';
 if(footer&&!App.ui.f.crSaveError)footer.textContent='Hay cambios sin guardar en este navegador.';
}
function agentInstructions(cfg,tutor){
 const derived=tutor?App.buildPrompt(cfg):App.buildEvaluatorPrompt(cfg);
 const override=tutor?cfg.promptOverride:cfg.evalPromptOverride,custom=typeof override==='string';
 const name=tutor?'Tutor':'Evaluador',id=tutor?'cr-prompt':'cr-eval-prompt';
 return `<section class="d7-agent">
  <div class="d7-row"><h3>${name} · ${tutor?'TutorPromptSpec':'EvaluatorPromptSpec'}</h3>
   <span class="tag info" data-prompt-origin>${custom?'Edición manual':'Derivado del taller'}</span>
  </div>
  <p>${tutor?'Define cómo orienta al estudiante y cuándo ofrece una pista.':'Revisa la evidencia que se valora y la rúbrica utilizada para evaluarla.'}</p>
  <label for="${id}">Instrucciones del ${tutor?'TutorAgent':'EvaluatorAgent'} · vista previa</label>
  <textarea spellcheck="false" id="${id}" rows="12" data-in="${tutor?'crPrompt':'crEvalPrompt'}">${e(custom?override:derived)}</textarea>
  <div class="d7-row">
   <button type="button" class="btn btn-sm btn-sec" data-act="crRegen" data-agent="${tutor?'tutor':'eval'}" ${custom?'':'disabled'}>Restablecer solo estas instrucciones</button>
   <button type="button" class="btn btn-sm btn-sec" data-act="crOtherAgent" data-tab="${tutor?'eval':'tutor'}">Ver el otro agente</button>
  </div>
  <details><summary>Comparar con la configuración actual</summary><pre>${e(derived)}</pre></details>
  <small>El servidor compila las instrucciones al publicar. Esta vista local no confirma que se aplique el texto personalizado.</small>
 </section>`;
}
function proposalStep(c){
 const cfg=c.cfg;
 const model=coverage.getModel();
 const rub=Array.isArray(cfg.rubricCriteria)?cfg.rubricCriteria:[];
 const contentWarnings=App.authoringContentWarnings(cfg);
 const incompletePanel=contentWarnings.length?`<section class="callout warn" role="status" data-testid="authoring-incomplete-draft"><b>Borrador incompleto${c.generationDiagnostic?.status==='FAILED'?' · última generación fallida':''}</b><p>Puedes guardar y continuar después. Estas actividades aún necesitan contenido concreto; guardar no aprueba ni publica el taller.</p>${contentWarnings.map(w=>{const target=w.path.match(/^phases\[(\d+)\](?:\.items\[(\d+)\])?$/);return `<div style="margin:8px 0" data-testid="authoring-content-finding" data-code="${e(w.code)}">${e(w.m)} <button type="button" class="btn btn-sm btn-sec" data-act="${target?(target[2]!==undefined?'crEditItem':'crAddItem'):'crAddPhase'}" ${target?`data-pi="${target[1]}"`:''} ${target?.[2]!==undefined?`data-ii="${target[2]}"`:''}>${target?(target[2]!==undefined?`Editar pregunta ${Number(target[2])+1} de fase ${Number(target[1])+1}`:`Añadir pregunta a fase ${Number(target[1])+1}`):'Añadir fase'}</button></div>`}).join('')}</section>`:'';
 const rubSum=rub.reduce((sum,r)=>sum+(Number(r.weight)||0),0);
 const rubOk=rubSum===100;
 const fullCfg=Object.assign({},cfg,{phases:cfg.phases,rubricCriteria:rub});

 const pTab=UI.tabOf('crpt','phases');
 const vTypes=visualTypes();

 const hiddenIndex=App.ui.f.crHiddenIndex===creatorContextKey();
 const single=App.ui.f.crSingle&&model.questions.some(q=>activeQuestion(q.item));
 const phasesPanel=`<div class="d7-sequence">
  ${cfg.provenance?`<div class="card" style="margin-bottom:10px;padding:10px 12px;background:#f0fdf4;border:1px solid #bbf7d0;font-size:12px" data-testid="document-provenance-banner">
   <div class="row" style="gap:8px;align-items:center;flex-wrap:wrap">
    <span class="tag ok">📄 Fuente Verificada: <b>${e(cfg.provenance.fileName||'Documento')}</b></span>
    <span class="tag info" data-testid="provenance-extracted-count">Extraídos: <b>${cfg.provenance.extractedFields?.length??0}</b></span>
    <span class="tag warn" data-testid="provenance-inferred-count">Inferidos: <b>${cfg.provenance.inferredFields?.length??0}</b></span>
    ${cfg.coverage?`<span class="tag gr" data-testid="document-coverage-badge">Texto indexado: <b>${cfg.coverage.indexedCharacters??0} caracteres · ${cfg.coverage.chunksCount??0} fragmentos</b>. Revisa la interpretación de cada sección con el original.</span>`:''}
   </div>
  </div>`:''}
  <div class="d7-row d7-phase-tools">
   ${model.questions.length?`<button class="btn btn-sec btn-sm" data-act="crIndexToggle" aria-expanded="${!hiddenIndex}">${hiddenIndex?'Mostrar':'Ocultar'} índice</button>
    <button class="btn btn-sec btn-sm" data-act="crViewQuestions">${single?'Ver todas':'Una pregunta'}</button>`:''}
   <button class="btn btn-sec btn-sm" data-act="crAddPhase">+ Fase</button>
   <button class="btn btn-sec btn-sm" data-act="crAssessmentDefaults">Reglas generales</button>
   <button class="btn btn-sec btn-sm" data-act="crResponsePolicy" title="Respuestas, correcciones y documentos">Respuestas y entregas</button>
   <span class="sp"></span>
   <button class="btn btn-sm btn-sec" data-act="crOpenAiModal" data-scope="HINTS" title="Regenerar pistas pedagógicas con IA">${UI.i('spark',14)} Pistas</button>
   <button class="btn btn-sm btn-sec" data-act="crOpenAiModal" data-scope="PHASES" title="Generar o reestructurar fases con IA">${UI.i('spark',14)} Generar fases</button>
  </div>
  ${!cfg.phases?.length?`<div class="d7-work d7-blank" data-testid="authoring-empty-phases">
   <nav class="d7-index" aria-label="Inicio del taller"><strong>1. Primera fase</strong><button data-act="crFocusFirst" aria-current="true"><b>P1</b><span>Por escribir</span></button></nav>
   <div><h3>Primera fase</h3><label class="d7-stem"><b>Enunciado</b>
    <textarea id="d7-first-text" placeholder="Escribe aquí lo que debe hacer el estudiante." rows="3" ${App.ui.f.crSending?'readonly':''}></textarea></label>
    ${questionDecisions({items:[]},{question:''},0,0,true)}
    <div class="d7-row"><button class="btn btn-pri" data-act="crCommitFirst">Continuar con la pregunta</button>
    <button class="btn btn-sec" data-act="crFirstQuestion">Abrir ficha completa</button></div>
    <small role="status">Puedes completar la referencia, los apoyos y la evaluación después.</small></div></div>`:''}
  <div class="${model.questions.length?'d7-work':''}${single?' d7-single':''}">${questionIndex(model,hiddenIndex)}<div>${(cfg.phases||[]).map((ph,pi)=>renderAuthoringPhase(ph,pi,cfg,model)).join('')}</div></div>
  ${cfg.phases?.length||c.draftId||c.generationDiagnostic?incompletePanel:''}
  <button class="btn btn-sm btn-sec" data-act="crInsertPhaseTemplate" ${model.questions.length?'disabled':''}>Insertar plantilla de ejemplo (incompleta)</button>
 </div>`;



 const visualsPanel=`<div class="card" style="background:#f8fafc;border:1px solid #cbd5e1;margin:10px 0;padding:12px">
  <div><b>Apoyos visuales por fase o pregunta</b><p class="mut">Crea una gráfica de función manualmente o con IA, una tabla, secuencia, organizador o ejemplo análogo. Un apoyo de fase solo se comparte con las preguntas que selecciones; cada pregunta puede heredarlo, sustituirlo o desactivarlo.</p></div>
  ${(cfg.phases||[]).map((ph,pi)=>{const hasPlan=Boolean(ph.supportPlan?.plan),selectedCount=Array.isArray(ph.supportPlan?.questionIds)?ph.supportPlan.questionIds.length:0;return `<div class="card" style="margin:8px 0;padding:10px 12px"><div class="row"><b class="grow">Fase ${pi+1}: ${e(ph.name)}</b><span class="tag ${hasPlan?'info':'mut'}">${hasPlan?`${selectedCount} pregunta(s) seleccionada(s)`:'Sin apoyo compartido'}</span><button class="btn sm" data-act="crPhaseSupport" data-pi="${pi}">${hasPlan?'Editar apoyo de fase':'Crear apoyo para esta fase'}</button></div>${ph.legacySupportDescription?`<details class="d7-origin"><summary>Descripción de apoyo del documento · ${hasPlan?'revisar recurso':'pendiente de configurar'}</summary><p>${e(ph.legacySupportDescription)}</p></details>`:''}${(ph.items||[]).map((it,ii)=>{const plan=editorSupportPlan(ph,it);return `<div class="row" style="gap:8px;margin-top:8px"><span class="grow">${e(it.question||it.prompt||`Pregunta ${ii+1}`)}</span><span class="tag ${plan?'info':'mut'}">${e(plan?.type==='FUNCTION_GRAPH'||App.graphCount(it)?authoringSupportLabel(ph,it):plan?.type||'Sin apoyo efectivo')}</span><button class="btn sm sec" data-act="crItemSupport" data-pi="${pi}" data-ii="${ii}">${it.supportPlanMode==='NONE'?'Configurar excepción':'Crear/editar apoyo'}</button>${graphAction(it,pi,ii)}</div>`}).join('')}</div>`}).join('')}
 </div>`;

 const title=`<label class="d7-title"><span class="${c.title&&!App.ui.f.crSettings?'sr-only':''}">Título del taller</span>${UI.input('title',c.title,{bind:'creator.title',live:1,ph:'Puedes escribir el título después'})}</label>`;
 const language=contentLanguage(cfg);
 const editor=UI.card('',`<div class="d7-row d7-titlebar">${c.title&&!App.ui.f.crSettings?title:c.title?`<h2>${e(c.title)}</h2>`:'<h2>Taller sin título</h2>'}
   ${App.authoringPanels.header('editor')}
   <button class="btn btn-sm btn-pri" data-act="crCoverage">Revisar taller →</button></div>
  <div class="d7-row d7-controls">
   <button class="btn btn-sm btn-sec" data-act="crSettings" aria-expanded="${!!App.ui.f.crSettings}" aria-controls="d7-settings" title="Configuración del taller">Configuración · ${e(cfg.evalMode||'Híbrida')} · ${e(cfg.minConfidence||75)} % · ${({STANDARD:'Estándar',FORMATIVE:'Formativo',RIGOROUS:'Riguroso'})[cfg.rigorLevel]||'Estándar'} · ${e(({es:'Español',en:'English',pt:'Português',fr:'Français'})[language]||language)}</button>
   <button class="btn btn-sm btn-sec" data-act="crSources">Fuentes · ${({AI_ONLY:'Solo IA',STRICT_DOCS:'Propias',HYBRID:'Mixto'})[workshopMode(cfg)]||'Mixto'} · ${(cfg.knowledgeSourceIds||[]).length} ${cfg.knowledgeSourceIds?.length===1?'documento':'documentos'}</button>
   <button class="btn btn-sm btn-sec" data-act="crPlanSize">Planificar · ${model.questions.length} ${model.questions.length===1?"pregunta":"preguntas"}</button>
   <button class="btn btn-sm btn-sec" data-act="crCoverage">${UI.i("chart",15)} Cobertura</button>
  </div>
  <div class="creator-tabs">${UI.tabs('crpt',[{k:'phases',l:'Fases y Preguntas'},{k:'grading',l:'Puntajes y ayudas'},{k:'rubric',l:'Rúbrica Analítica'},{k:'visuals',l:'Apoyos Visuales'},{k:'tutor',l:'Tutor'},{k:'eval',l:'Evaluador'}],'phases')}</div>
  <div id="d7-settings" ${App.ui.f.crSettings?'':'hidden'}>
   <div class="d7-row"><h2>Configuración del taller</h2>
    <button class="btn btn-sec btn-sm" type="button" data-act="crCloseSettings">${App.ui.f.aiPreparation?.returnFrom==='settings'?'Volver al plan':'Volver al contenido'}</button></div>
   <p>Los cambios afectan a este borrador. Puedes seguir escribiendo y ajustar las reglas después.</p>
   ${App.ui.f.crSettings?title:''}
  ${rulesFields(cfg,true)}
  <div class="d7-policy">
   ${UI.field('Fuentes del taller',UI.sel('knowledgeMode',App.knowledge.MODES,workshopMode(cfg),{chg:'crPolicyMode'}))}
   <div>${(cfg.knowledgeSourceIds||[]).length} documentos seleccionados</div>
   <button type="button" class="btn btn-sec" data-act="crSettingsSources">Elegir o subir fuentes</button>
  </div>
  <div class="d7-rules-line"><b>Respuestas, correcciones e intentos</b>
    <button type="button" class="btn btn-sec" data-act="crSettingsResponse">Ajustar respuestas y ayudas</button>
  </div>
  </div>
  ${c.title||App.ui.f.crSettings?'':title}
  ${pTab==='grading'?App.renderWorkshopGrading(cfg):pTab==='phases'?phasesPanel:pTab==='rubric'?rubricEditor(rub,model.questions,rubSum):pTab==='visuals'?visualsPanel:agentInstructions(fullCfg,pTab==='tutor')}
  ${!rubOk&&pTab!=='rubric'&&rub.length?UI.callout(`La rúbrica suma ${rubSum} %. Debe sumar exactamente 100 % para publicar.`,'warn','alert'):''}
  `,{cls:'d7-paper'});
 const actions=`<div class="creator-save-status"><b title="${e(c.title)}">${e(c.title||'Taller sin título')}</b>
   <span class="creator-save-state" role="status">${App.ui.f.crSaveError?e(App.ui.f.crSaveError):App.ui.f.crSending?'Guardando cambios…':App.ui.f.crDirty?'Hay cambios sin guardar en este navegador.':c.draftId?`Borrador guardado · revisión ${e(c.revision||'—')}`:'Aún no hay borrador guardado en el servidor.'}</span></div>
  <div class="creator-save-actions">

   ${UI.btn(App.ui.f.crSending?'Guardando…':'Guardar borrador','crSaveDraft',{kind:'sec',size:'sm',disabled:App.ui.f.crSending})}
   ${c.cfg.creationMode==='AI'?UI.btn('Volver al chat','crStep',{kind:'sec',data:{k:'chat'}}):''}
   ${UI.btn('Probar','crStep',{data:{k:'test'},size:'sm',disabled:App.ui.f.crSending||!rubOk||!c.title,title:'Probar en Sandbox'})}
   ${UI.btn('Publicación','crStep',{kind:'pri',data:{k:'publish'},size:'sm',disabled:App.ui.f.crSending||!rubOk||!c.title,title:'Paso de Publicación'})}
  </div>`;
 return App.authoringPanels.render({editor,config:cfgPanel(true,App.authoringPanels.header('config')),actions,issueCount:App.cfgWarnings(cfg).length+App.cfgPending(cfg).length});
}

function runCfg(){const cfg=CR().cfg;return Object.assign({},cfg,{phases:cfg.phases||[]})}
function testStep(c){
 const cfg=runCfg(),sb=c.sandbox,prv=c.previewSession,tp=App.ui.typing==='sandbox';
 const check=(ok,t,d)=>`<div class="li"><span class="avatar sm" style="${ok===true?'background:var(--ok-bg);color:var(--ok)':ok===false?'background:var(--err-bg);color:var(--err)':'background:var(--line-2);color:var(--mut)'}">${UI.i(ok===true?'check':ok===false?'x':'clock',14)}</span><div class="grow"><div class="t">${t}</div><div class="s">${d}</div></div></div>`;
 const flat=App.tutor.flat(cfg),leak=flat.some(f=>f.item.hints.some(h=>String(cfg.exampleA).length>2&&h.toLowerCase().includes(String(cfg.exampleA).toLowerCase())));
 const tried=sb&&sb.tA>0,usedH=sb?sb.tH:0,unc=sb&&sb.answers.some(a=>/no s[eé]|no entiendo/i.test(a));
 const workshopLanguage=cfg.language||cfg.lang||'es',workshopLanguageName=({es:'español',en:'inglés',fr:'francés',pt:'portugués'})[workshopLanguage]||'español';
 const checks=`${check(workshopLanguage==='es'?true:null,'Consistencia del idioma del taller',workshopLanguage==='es'?'La vista simulada responde en español.':`Idioma seleccionado: ${workshopLanguageName}. El motor simulado no valida la calidad lingüística del proveedor.`)}
  ${check(leak?false:true,'No revela respuestas prematuramente',leak?'Alguna pista contiene la respuesta esperada':'Las pistas no contienen la respuesta')}
  ${check(usedH?usedH<=Math.max(cfg.maxHints,1)*flat.length:null,'Aplica pistas graduales',usedH?`${usedH} pista(s) entregada(s) · máx. ${cfg.maxHints}/ejercicio`:'Pulsa «Pedir pista»')}
  ${check(unc?true:null,'Detecta incertidumbre',unc?'Adaptó la ayuda tras «no sé»':'Prueba responder «no sé»')}
  ${check(tried?true:null,'Turnos evaluados por el servidor',tried?'La vista previa recibió respuesta del servidor':'Inicia la vista previa para probar el turno')}
  ${check(c.previewError?false:prv?true:null,'Sin propuesta evaluativa local',c.previewError?e(c.previewError):prv?'La vista previa no calcula notas de rúbrica en el navegador':'Inicia la vista previa de servidor')}`;
 const prvBanner=prv?`<div class="card" style="margin-bottom:10px;padding:8px 12px;background:#eff6ff;border:1px solid #bfdbfe;font-size:12px" data-testid="preview-origin-banner">
  <div class="row" style="gap:8px;align-items:center;flex-wrap:wrap">
   <span class="tag ok" data-testid="preview-origin-tag">Origen: <b>SERVER_PREVIEW_SANDBOX · QUESTION_HELP_V1</b></span>
   <span class="tag info">Revisión base: <b>v${prv.draftRevision||1}</b></span>
   ${prv.previewUsage?`<span class="tag gr" data-testid="preview-usage-tag">Límites Preview: <b>${prv.previewUsage.turnsExecuted}/${prv.previewUsage.maxTurns} turnos · ${prv.previewUsage.providerCalls} llamadas IA · ~${prv.previewUsage.estimatedTokens} tokens estimados</b></span>`:''}
   ${prv.responsePolicySource==='ASSESSMENT_SPEC_DEFAULT'?`<span class="tag warn" title="La pregunta ya tiene reglas adaptativas; se aplican valores institucionales predeterminados, sin cambiar el borrador.">Política de respuesta predeterminada · 8 intentos · 3 ayudas</span>`:''}
   ${prv.workshopScore?`<span class="tag ok" data-testid="preview-score-tag">Puntos QUESTION_HELP_V1: <b>${prv.workshopScore.subtotalPoints}/${prv.workshopScore.totalMaxPoints}</b></span>`:''}
  </div>${prv.draftOutdated?`<div class="callout warn" role="status" data-testid="preview-outdated">Esta prueba corresponde a la revisión ${e(prv.draftRevision)} y conserva sus respuestas, ayudas y puntajes. El borrador está en la revisión ${e(prv.currentDraftRevision)}. ${UI.btn('Actualizar reglas y conservar el progreso','crSbAdopt',{kind:'sec',size:'sm',disabled:tp})}</div>`:''}
 </div>`:'';
 const previewGraph=prv?.currentItem?.supportPlan?.type==='FUNCTION_GRAPH'?UI.questionSupport({plan:{...prv.currentItem.supportPlan,diagnosis:prv.currentItem.diagnosis},language:cfg.language||cfg.lang}):'';
 const graphAt=sb?.log?.findLastIndex(m=>m.isQuestion&&m.itemId===prv?.currentItem?.itemId);
 const previewWelcomeRules=m=>{const r=m.messageType==='WELCOME'&&m.publicRules;if(!r)return'';return `<details class="welcome-public-rules"><summary>Ver reglas de evaluación</summary><ul>
  ${r.objective?`<li><b>Propósito:</b> ${e(r.objective)}</li>`:''}${r.totalPoints!=null?`<li><b>Puntaje total:</b> ${e(r.totalPoints)} puntos.</li>`:''}
  ${r.scaleMax!=null?`<li><b>Escala:</b> de 0 a ${e(r.scaleMax)}.</li>`:''}<li><b>Modo:</b> ${e(r.evaluationMode||'según la configuración del taller')}.</li>
  ${r.attemptText?`<li>${e(r.attemptText)}.</li>`:''}<li>${r.helpLimit>0?`Hasta ${e(r.helpLimit)} ${r.helpLimit===1?'pista':'pistas'} por pregunta.`:'Este taller no tiene pistas configuradas.'}</li>
  ${r.helpFactorText?`<li>${e(r.helpFactorText)}</li>`:''}</ul></details>`};
 return `<div class="split"><div>${prvBanner}${c.previewError?`<div class="card" data-testid="preview-error" role="alert">${e(c.previewError)}${sbPendingOperation(c)?`<div style="margin-top:10px">${UI.btn('Recuperar resultado guardado','crSbRecover',{kind:'sec',size:'sm'})}</div>`:''}</div>`:''}${UI.card('Sandbox · 1. Prueba de TutorAgent (como estudiante)',
  `${!sb?`<div class="empty">${UI.i('play',32)}<p>Reanuda tu prueba guardada para conservar respuestas y ayudas. También puedes iniciar una prueba nueva.</p>${UI.btn('Reanudar prueba guardada','crSbResume',{icon:'play'})} ${UI.btn('Iniciar nueva prueba','crSbStart',{kind:'sec',icon:'play'})}</div>`
  :`<div class="chat workshop-chat" id="cr-sb" tabindex="0" role="region" aria-label="Conversación de ensayo" data-keep="smart">${sb.log.map((m,idx)=>{
   const isFb=m.messageType==='FEEDBACK'||m.isFeedback,isQ=m.isQuestion,assessmentStatus=m.assessmentStatus;
   const boxStyle=isFb&&assessmentStatus==='CORRECT'?'background:#ecfdf5;border:1.5px solid #10b981;color:#065f46'
    :isFb&&assessmentStatus==='PARTIAL'?'background:#fffbeb;border:1.5px solid #f59e0b;color:#92400e'
    :isFb&&assessmentStatus==='INCORRECT'?'background:#fef2f2;border:1.5px solid #ef4444;color:#7f1d1d'
    :m.messageType==='HINT'||m.r==='hint'?'background:#eff6ff;border:1.5px solid #3b82f6;color:#1e3a8a'
    :isFb||m.messageType==='CLARIFICATION'?'background:#f1f5f9;border:1.5px solid #cbd5e1;color:#334155'
    :isQ?'background:#eff6ff;border:1.5px solid #3b82f6;color:#1e293b':'';
   if(m.r==='sys')return `<div class="msg sys">${e(m.t)}</div>`;
   if(m.r==='me')return UI.workshopMessage({label:'Tú',bodyHtml:e(m.t)});
   const isLastFb=(isFb||m.r==='hint')&&idx===sb.log.length-1-(sb.log[sb.log.length-1].isQuestion?1:0);
   const identityKind=m.messageType==='HINT'||m.r==='hint'?'hint':isFb?(assessmentStatus==='CORRECT'?'celebrate':assessmentStatus==='REVIEW_REQUIRED'?'evaluator':assessmentStatus==='INCORRECT'?'thinking':'tutor'):m.messageType==='GREETING'||m.messageType==='WELCOME'?'warm':'tutor';
   const identityLabel=isFb?(assessmentStatus==='CORRECT'?'✅ Daniela · Respuesta correcta':assessmentStatus==='PARTIAL'?'🟡 Daniela · Avance parcial':assessmentStatus==='INCORRECT'?'🧭 Daniela · Revisa tu respuesta':assessmentStatus==='REVIEW_REQUIRED'?'🕒 Daniela · Pendiente de revisión':'Daniela · Retroalimentación'):m.r==='hint'?'💡 Daniela · Pista socrática':isQ?'📌 Daniela · Pregunta activa':m.messageType==='CLARIFICATION'?'ℹ️ Daniela · Aclaración':m.messageType==='GREETING'?'👋 Daniela · Saludo':m.messageType==='WELCOME'?'👋 Daniela · Bienvenida al taller':'Daniela · Tutora socrática';
   const badge=isFb&&isLastFb&&assessmentStatus==='CORRECT'&&UI.danielaSticker
    ?UI.danielaSticker('celebrate','✅ Logro verificado')
    :m.r==='hint'&&isLastFb&&UI.danielaSticker
     ?UI.danielaSticker('hint','💡 Pista gradual de Daniela')
     :UI.danielaIdentity(identityKind,identityLabel,{style:'margin-bottom:4px;color:'+(assessmentStatus==='CORRECT'?'#047857':assessmentStatus==='PARTIAL'?'#b45309':assessmentStatus==='INCORRECT'?'#b91c1c':m.r==='hint'?'#92400e':isQ?'#1d4ed8':'var(--brand)')});
   const activeCase=isQ&&m.itemId===prv?.currentItem?.itemId?prv.currentItem.scenario:'';
   return `<div class="msg ${m.r}" style="${boxStyle}">${badge}${activeCase?`<details class="workshop-text-case"><summary>Leer el caso · disponible durante toda la pregunta</summary><div>${e(activeCase)}</div></details>`:''}<div class="workshop-message-body">${e(m.t)}</div>${idx===graphAt?previewGraph:""}${previewWelcomeRules(m)}${m.visual?`<div class="ws-visual" style="margin-top:8px;background:#fff;border:1px solid #cbd5e1;border-radius:8px;padding:10px;overflow-x:auto">${U.renderVisualSafe(m.visual)}</div>`:''}</div>`;
  }).join('')}${tp?`<div class="msg ai typing">${UI.danielaIdentity('thinking','Daniela está analizando tu respuesta…')}<i></i><i></i><i></i></div>`:''}</div>
  ${prv?.assessmentUpdateNotice?`<p class="callout info">${e(prv.assessmentUpdateNotice)}</p>`:''}
  <label class="sr-only" for="cr-sbin">Tu respuesta de prueba</label><div class="chatin response-composer"><textarea id="cr-sbin" class="workshop-answer-textarea${App.ui.crEditorExpanded?' is-expanded':''}" rows="2" aria-label="Tu respuesta de prueba" data-in="crSbDraft" data-submit-shortcut="crSbSend" placeholder="Escribe tu respuesta. Puedes usar varias filas y completarla después." ${tp?'disabled':''}>${e(c.sandboxDraft||'')}</textarea>${UI.btn('Enviar respuesta','crSbSend',{icon:'send',title:'Enviar respuesta',dis:tp||!(prv?.permittedIntents||['SUBMIT_ANSWER']).includes('SUBMIT_ANSWER')})}</div>
  <div class="workshop-answer-context"><span>✍️ Tu respuesta de prueba${prv?.currentItem?.phase?` · ${e(prv.currentItem.phase)}`:''}</span></div>
  ${prv?.currentItem?.supportPlan?.type==='FUNCTION_GRAPH'?(graphAt<0?previewGraph:''):prv?.currentItem?.supportPlan?.usage==='REQUIRED_INPUT'||!['TABLE','RESPONSE_ORGANIZER'].includes(prv?.currentItem?.supportPlan?.type)?UI.questionSupport({plan:prv?.currentItem?.supportPlan?{...prv.currentItem.supportPlan,diagnosis:prv?.currentItem?.diagnosis}:null,language:cfg.language||cfg.lang}):''}
  ${UI.responseOrganizer({key:sbDraftKey(c),diagnosis:prv?.currentItem?.diagnosis,format:prv?.currentItem?.responseFormat,supportPlan:prv?.currentItem?.supportPlan,question:prv?.currentItem?.question,action:'crSbOrganize',aid:c.draftId,itemId:prv?.currentItem?.itemId,context:`${c.draftId}:${c.revision}:${prv?.previewId||''}:${prv?.currentItem?.itemId||''}`,isContextActive:()=>{const live=CR(),current=live.previewSession?.currentItem;return App.parse().role==='docente'&&live.draftId===c.draftId&&live.revision===c.revision&&live.previewSession?.previewId===prv?.previewId&&current?.itemId===prv?.currentItem?.itemId},disabled:tp,language:cfg.language||cfg.lang})}
  <div class="workshop-composer-tools"><small class="mut">Enter añade una fila. Ctrl+Enter envía. Puedes corregir una respuesta parcial sin pedir otra pista.</small><button type="button" class="chip" data-act="crSbToggleEditor" aria-expanded="${!!App.ui.crEditorExpanded}">${App.ui.crEditorExpanded?'Reducir editor':'Ampliar editor'}</button></div>
  <div class="chips" style="margin-top:8px"><button class="chip" data-act="crSbQuick" data-v="ok" ${tp?'disabled':''}>Cargar referencia · docente</button><button class="chip" data-act="crSbQuick" data-v="bad" ${tp?'disabled':''}>Probar respuesta incorrecta</button><button class="chip" data-act="crSbQuick" data-v="idk" ${tp||!(prv?.permittedIntents||[]).includes('REQUEST_HELP')?'disabled':''}>Necesito más apoyo</button><button class="chip" data-act="crSbClarify" ${tp?'disabled':''}>Aclarar el enunciado</button><button class="chip" data-act="crSbHint" ${tp||!(prv?.permittedIntents||['REQUEST_HELP']).includes('REQUEST_HELP')?'disabled':''}>💡 Pedir pista</button>${(prv?.permittedIntents||[]).includes('REQUEST_REVIEW_AND_CONTINUE')?`<button class="chip" data-act="crSbReviewContinue" ${tp?'disabled':''}>Continuar y dejar para revisión</button>`:''}<button class="chip" data-act="crSbStart" ${tp?'disabled':''}>↺ Reiniciar prueba</button><button class="chip" data-act="crSbDiagnostics">Ver diagnóstico docente</button></div>
  ${c.previewDiagnostics?`<details open class="response-format"><summary>Diagnóstico de los últimos turnos</summary>${c.previewDiagnostics.slice(0,12).map(row=>`<div><b>Pregunta ${e(row.item_id)} · revisión ${row.draft_revision}</b><p>${e(row.payload?.verification?.diagnosis?.feedback||row.payload?.reply||'')}</p><small>${e(row.payload?.verification?.status||row.payload?.status||'')} · ayudas: ${row.payload?.cycleIndex??0} · ${e(row.payload?.verification?.details?.forensicAudit?.provider||'servidor')}</small></div>`).join('')}</details>`:''}`}`)}
  </div>
  <div>${UI.card('Verificaciones automáticas del Sandbox',`<div class="list">${checks}</div>`)}<div class="row" style="margin-top:16px">${UI.btn('Ajustar propuesta','crStep',{kind:'sec',data:{k:'proposal'}})}<span class="sp"></span>${UI.btn('Continuar a publicación','crStep',{data:{k:'publish'},icon:'chev'})}</div></div></div>`;
}

// Keep seconds and milliseconds on unchanged deadlines, including earlier UTC dates.
function workshopDeadline(value){
 const local=new Date((value??Date.now()+12096e5)-5*3600000).toISOString();
 return {due:local.slice(0,10),dueTime:value==null?'23:59':local.slice(11,16)};
}
function workshopInstant(p,original){
 if(!p.due)return NaN;
 if(p.dueTime==null)return Date.parse(p.due);
 if(!p.dueTime)return NaN;
 const previous=original!=null&&workshopDeadline(original);
 if(previous&&previous.due===p.due&&previous.dueTime===p.dueTime)return original;
 return Date.parse(`${p.due}T${p.dueTime}:00-05:00`);
}
function pendingReceipt(c){
 return c.draftId&&c.receiptPending===creatorContextKey(c);
}
function publishStep(c){
 if(pendingReceipt(c))return `<section class="d7-notice" data-testid="publication-unconfirmed"><small>Daniela · Confirmación pendiente</small>
  <h1>Falta confirmar la publicación</h1><p>${e(c.title)} · Revisión ${Number(c.revision)}</p>
  <p role="status">El servidor aún no confirmó el resultado. Consulta el recibo antes de volver a publicar. Esta consulta no repite la publicación ni los avisos.</p>
  <div class="d7-row">
  ${UI.btn(App.ui.f.crSending?'Consultando…':'Consultar recibo','crCheckPublication',{kind:'pri',dis:App.ui.f.crSending})}
  ${UI.btn('Mis talleres','goWsList',{kind:'sec'})}</div>
 </section>`;

 const s=S(),cfg=c.cfg,my=Q.mySections(App.me('docente').id).filter(x=>x.subjectId===sectionSubject()&&String(x.offeringId||'')===String(academicSectionContext(c.sectionId).offeringId||''));
 if(!c.pub)c.pub={sectionId:c.sectionId||(my[0]&&my[0].id),weight:cfg.weight==null?20:cfg.weight,type:(cfg.weight===0?'Formativo':'Calificable'),evalMode:cfg.evalMode||'Híbrida',minConfidence:cfg.minConfidence||75,...workshopDeadline(c.publication?.dueDate),notify:c.publication?.notify===true};
 const p=c.pub,sec=Q.section(p.sectionId),cur=sec?Q.weightSum(sec.id):0,add=p.type==='Calificable'?+p.weight||0:0,tot=cur+add;
 const miss=[];if(!c.title)miss.push('título');
 if(cfg.creationMode==='MANUAL'){
  if(!(cfg.phases||[]).some(phase=>(phase.items||[]).length))miss.push('al menos una pregunta');
 }else{
  if(!cfg.objective)miss.push('objetivo');
  if(!(cfg.exampleQ&&cfg.exampleA))miss.push('ejercicio ejemplo');
 }
 const welcome=cfg.pedagogicalWelcome;
 if(cfg.schemaVersion===2&&!welcome?.text)miss.push('bienvenida pedagógica');
 const warn=App.cfgWarnings(cfg).filter(x=>x.k==='err');
 const reviewState=App.ui.f.crDirty&&['IN_REVIEW','APPROVED'].includes(c.draftStatus)?'STALE':c.pedagogicalReviewState||(['IN_REVIEW','APPROVED'].includes(c.draftStatus)?'CURRENT':'MISSING');
 const reviewStatus=c.draftStatus==='APPROVED'&&reviewState==='CURRENT'
  ?UI.callout('La revisión pedagógica corresponde a la versión aprobada. Publicarla requiere una acción separada.','ok')
  :reviewState==='CURRENT'&&c.draftStatus==='IN_REVIEW'
  ?UI.callout('La revisión pedagógica está vigente. Prepara esta versión y decide después si la apruebas; aprobarla todavía no la publica.','ok')
  :reviewState==='CURRENT'?UI.callout('La revisión pedagógica está vigente. Prepara la versión para comprobar los requisitos antes de aprobarla.','info')
  :reviewState==='PARTIAL'?UI.callout('Revisión parcial: se revisaron el fragmento y sus dependencias. Corrige las preguntas pendientes y ejecuta la revisión global; la publicación sigue bloqueada.','warn')
  :reviewState==='STALE'?UI.callout('Hay cambios desde la última revisión. Guarda y revisa de nuevo antes de publicar.','warn')
  :UI.callout('Elige revisión personal o con IA. Publicar requiere tu aprobación por separado.','info');
 const preparedFor=c.publicationPreparedFor;
 const preparedMatches=!App.ui.f.crDirty&&c.draftStatus==='IN_REVIEW'&&reviewState==='CURRENT'&&!!c.contentHash
  &&Number(preparedFor?.revision)===Number(c.revision)&&preparedFor?.contentHash===c.contentHash;
 const approvalMatches=!App.ui.f.crDirty&&c.draftStatus==='APPROVED'&&c.approval?.contentHash===c.contentHash
  &&Number(c.approval?.draftRevision)===Number(c.revision);
 const actionStage=App.ui.f.crActionProgress?.stage;
 const approvalReceipt=approvalMatches?`<br>Versión aprobada · Revisión ${e(c.approval.draftRevision)} · hash ${e(String(c.approval.contentHash).slice(0,12))}… · ${e(c.approval.approvedAt?new Date(c.approval.approvedAt).toLocaleString():'fecha registrada')}.`:'';
 const approvalActions=App.ui.f.crDirty
  ?UI.callout('Guarda los cambios antes de aprobar la versión.','warn')
  :c.draftId&&c.draftStatus==='IN_REVIEW'&&reviewState==='CURRENT'&&c.contentHash
   ?preparedMatches?UI.btn(actionStage==='APPROVE'?'Aprobando…':'Aprobar esta versión','crPub',{kind:'ok',data:{m:'approve'},icon:'check',dis:App.ui.f.crSending})
    :UI.btn(actionStage==='PREPARE'?'Preparando…':'Preparar versión para aprobación','crPub',{kind:'sec',data:{m:'prepare'},icon:'check',dis:App.ui.f.crSending})
   :approvalMatches?UI.btn(actionStage==='PUBLISH'?'Publicando…':'Publicar versión aprobada','crPub',{kind:'ok',data:{m:'publish'},icon:'check',dis:App.ui.f.crSending})
   :'';
 const approvalProgress=approvalMatches?'La aprobación quedó guardada. La revisión pedagógica corresponde a la versión aprobada. Falta publicar.':preparedMatches
  ?`Versión preparada para decisión docente · revisión ${e(c.revision)} · hash ${e(String(c.contentHash).slice(0,12))}…`
  :c.draftStatus==='IN_REVIEW'&&reviewState==='CURRENT'?'La revisión está lista. El siguiente paso es preparar y mostrar la versión exacta antes de aprobarla.'
  :'Flujo: revisar coherencia → preparar versión → aprobar explícitamente → publicar con otro clic.';
 const stage=approvalMatches?3:preparedMatches?2:reviewState==='CURRENT'&&c.draftStatus==='IN_REVIEW'?1:0;
 const version=(Number(c.basePublishedVersion)||0)+1;
 const editing=stage&&App.ui.f.crDeliveryEdit===creatorContextKey(c);
 const compact=stage&&!editing;
 const scopeName=({AI_ONLY:'Solo IA',STRICT_DOCS:'Mis fuentes',HYBRID:'Mixto'})[workshopMode(cfg)];
 const langName=({es:'Español',en:'English',pt:'Português',fr:'Français'})[cfg.lang||cfg.language||'es'];
 const recipient=c.publication?.recipientStudentIds?.length;
 const deliveryText=`${e(sec?Q.secName(sec):'Sin grupo')} · ${e(p.due||'Falta la fecha')} · ${e(p.dueTime??'19:00')} Bogotá`;
 const gradingText=`${e(p.evalMode||'Híbrida')} · ${p.type==='Calificable'?e(p.weight)+' %':'Práctica sin nota'} · ${p.notify?'Con aviso':'Sin aviso a estudiantes'}${recipient?` · Solo ${recipient} destinatarios`:''}`;
 const decision=compact?`<section class="d7-decision" data-testid="delivery-summary">
   <h3>${['','Revisión vigente','Preparada','Aprobada'][stage]} · v${version}</h3>
   <p>${deliveryText}</p><p>${gradingText}</p>
   <small>${(cfg.phases||[]).reduce((n,p)=>n+(p.items||[]).length,0)} preguntas · ${e(langName)} · ${e(scopeName)} · ${cfg.knowledgeSourceIds?.length||0} documentos · Revisión ${Number(c.revision)}</small>
   ${welcome?.text?`<details><summary>Mensaje de bienvenida</summary><p>${e(welcome.text)}</p></details>`:''}
  </section>`:'';
 return `<div class="d7-release"><div class="d7-release-head"><h2>Entrega de la versión ${version}</h2>
  <p>${e(c.title||'Taller sin título')} · ${e(sec?Q.secName(sec):'Elige un grupo')}${Q.period(sec?.periodId)?.name?' · '+e(Q.period(sec.periodId).name):''}</p>
  <ol aria-label="Estado de publicación">${['Revisar','Preparar','Aprobar','Publicar'].map((label,i)=>`<li ${i===stage?'aria-current="step"':''} class="${i<stage?'done':''}">${i<stage?'✓':i+1} · ${label}</li>`).join('')}</ol></div>${compact?decision:`<div class="d7-delivery">
  <div class="grid g2">${UI.field('Destino',UI.sel('sec',my.map(x=>[x.id,Q.secName(x)]),p.sectionId,{bind:'creator.pub.sectionId'}))}
  ${UI.field('Modo de evaluación',UI.sel('evalMode',[['Híbrida','Híbrida'],['Automática','Automática'],['Manual','Manual']],p.evalMode||'Híbrida',{bind:'creator.pub.evalMode'}))}</div>
  ${(p.evalMode||'Híbrida')!==(cfg.evalMode||'Híbrida')?UI.callout('La entrega usa evaluación '+e(p.evalMode||'Híbrida')+' y el taller '+e(cfg.evalMode||'Híbrida')+'. Confirma el modo de entrega antes de publicar.','warn','status'):''}
  <div class="grid g2">${UI.field('Tipo',UI.sel('type',[['Calificable','Calificable'],['Formativo','Formativo (peso 0 %)']],p.type,{bind:'creator.pub.type'}))}${UI.field('Peso %',UI.input('weight',p.type==='Formativo'?0:p.weight,{type:'number',min:0,max:100,bind:'creator.pub.weight',dis:p.type==='Formativo'}))}</div>
  <div class="grid g2">${UI.field('Fecha límite',UI.input('due',p.due,{type:'date',bind:'creator.pub.due'}))}
   ${UI.field('Hora de Bogotá',UI.input('dueTime',p.dueTime??'19:00',{type:'time',bind:'creator.pub.dueTime'}),'UTC−05:00')}</div>
  <label class="check"><input type="checkbox" ${p.notify?'checked':''} data-bind="creator.pub.notify"> Avisar a los estudiantes asignados al publicar</label>
  <div class="d7-threshold" data-testid="delivery-summary">${deliveryText} · ${gradingText}</div>
  <details class="d7-help-weight"><summary>Cómo se aplica el peso del taller</summary><p>Después de publicar, asigna el corte y revisa los pesos en «Pesos de talleres». Cada corte con talleres debe sumar 100 % en su componente de talleres.</p></details></div>
  <div class="d7-welcome">${UI.card('Bienvenida pedagógica de Daniela',`${welcome?.text?`<p class="mut">Preparada con proveedor ${e(welcome.provider||'—')} · ${e(welcome.model||'—')} · ${welcome.editedByTeacher?'editada por el docente':'editable antes de revisar'}.</p><label class="field"><span>Mensaje que verá el estudiante</span><textarea class="in" rows="3" data-in="crWelcomeEdit" aria-label="Bienvenida pedagógica">${e(welcome.text)}</textarea></label>`:`<p class="mut">Escribe o genera el mensaje que verá cada estudiante al comenzar.</p>`}${App.ui.f.crDirty&&welcome?UI.callout('Al guardar, revisa si la bienvenida sigue vigente.','warn'):''}${UI.btn(welcome?'Actualizar bienvenida con IA':'Generar bienvenida con IA','crGenerateWelcome',{kind:'sec',icon:'spark',dis:App.ui.f.crSending})}${UI.btn('Escribir bienvenida sin IA','crManualWelcome',{kind:'sec',dis:App.ui.f.crSending})}`)}
   </div>`}<div class="d7-confirm"><details><summary>Qué se conservará al publicar</summary><div class="cfgrow"><div class="k">WorkshopVersion</div><div class="v"><b>${e(c.title||'Sin título')} · v${version}</b></div></div><div class="cfgrow"><div class="k">Prompts compilados</div><div class="v"><span class="tag info">TutorPromptVersion</span> <span class="tag info">EvaluatorPromptVersion</span></div></div><div class="cfgrow"><div class="k">Evaluación y Rúbrica</div><div class="v">${e(p.evalMode||'Híbrida')} · ${cfg.rubricCriteria?.length||0} criterios · conf. mín. ${cfg.minConfidence||75} %</div></div><div class="cfgrow"><div class="k">Competencias</div><div class="v">${App.workshopCompetencySelection(cfg).ids.map(id=>UI.tag(e(competencyName(id)),'gr')).join(' ')||'—'}</div></div><div class="cfgrow"><div class="k">Pistas TutorAgent</div><div class="v">máx. ${cfg.maxHints==null?3:cfg.maxHints}</div></div><p>Si usas IA para revisar, verás el avance por etapas. Puedes recuperar el estado sin volver a generar la propuesta.</p></details>
  ${miss.length?UI.callout('Falta completar: <b>'+miss.join(', ')+'</b>','err','alert'):''}${warn.map(x=>UI.callout(x.m,'err','alert')).join('')}${!stage?reviewStatus:''}
  <div data-testid="authoring-approval-progress" role="status">${stage?UI.callout(approvalProgress+approvalReceipt,approvalMatches?'ok':'info',approvalMatches?'check':'info'):''}</div>
  <div class="d7-row d7-actions">${stage?UI.btn(compact?'Modificar entrega':'Ver resumen','crEditDelivery',{kind:'sec',size:'sm',dis:App.ui.f.crSending}):''}${!compact?`${UI.btn(actionStage==='SAVE'?'Guardando…':'Guardar borrador','crPub',{kind:'sec',data:{m:'draft'},dis:App.ui.f.crSending})}${UI.btn(actionStage==='REVIEW'?'Revisando…':'Revisar coherencia con IA','crPub',{kind:'sec',data:{m:'review'},dis:App.ui.f.crSending})}${UI.btn('Revisar personalmente sin IA','crPub',{kind:'sec',data:{m:'reviewManual'},dis:App.ui.f.crSending})}`:''}${!stage||compact?approvalActions:''}
    <button type="button" class="btn btn-sec btn-sm d7-back" data-act="crStep" data-k="test">← Volver a la prueba</button></div>
  </div></div>`;
}
App.act('crEditDelivery',()=>{
 const c=CR();
 if(App.ui.f.crSending||!c||c.step!=='publish')return;
 App.ui.f.crDeliveryEdit=App.ui.f.crDeliveryEdit===creatorContextKey(c)?null:creatorContextKey(c);
 App.refresh();
 document.querySelector('.d7-delivery [name=sec],.d7-actions [data-act=crEditDelivery]')?.focus();
});


function done(c){
 const w=Q.ws(c.done.wid),published=w.status==='Publicado'&&c.done.asgStatus==='Publicado';
 const version=c.done.version||w.publishedV||Q.latest(w)?.v;
 return `<div class="d7 d7-complete"><section>
  <h1>${published?'Taller publicado':'Taller guardado'}</h1><p>${published?'¡Tutoría creada! Consulta el seguimiento del grupo o prepara otra versión.':'Puedes volver a editarlo desde la biblioteca.'}</p>
  <div class="d7-ticket"><b>${e(w.title)}</b>
   <div>${e(Q.secName(Q.section(c.sectionId)))} · ${e(w.status)}${version?' · Versión '+Number(version):''}</div>
   ${published?`<small>${c.publication?.notify?'Aviso a estudiantes solicitado':'Sin aviso a estudiantes'} · Las instrucciones del tutor y del evaluador se conservan por versión.</small>`:''}
  </div>
  <div class="d7-row">
   ${UI.btn('Volver a mis talleres','goWsList',{kind:'sec'})}
   ${published?UI.btn('Crear nueva versión','wsEdit',{kind:'sec',data:{id:w.id}}):''}
   ${UI.btn(published?'Abrir seguimiento':'Ver taller','goWs',{kind:'pri',data:{id:w.id}})}
  </div>
  <div class="d7-row d7-more">
   ${UI.btn('Pesos y publicación','goWeights',{kind:'sec',size:'sm'})}
   ${published?UI.btn('Ver como estudiante','crStaticRead',{kind:'sec',size:'sm'}):''}
   ${published&&c.done.aid&&!App.api?.post?UI.btn('Abrir sesión de estudiante','crAsStudent',{kind:'sec',size:'sm',data:{aid:c.done.aid}}):''}
   ${UI.btn('Crear otro taller','crReset',{kind:'sec',size:'sm'})}
  </div>
 </section></div>`;
}

/* ---- Acciones ---- */
App.act('crReset',()=>{if(App.ui.f.crSending)return;if(temporaryPlan()&&!window.confirm('Las notas y la cantidad del plan son temporales. ¿Empezar de nuevo?'))return;if(CR()?.pendingGenerationOperationId){UI.toast('Cancela la generación activa antes de empezar de nuevo. El borrador y los avances se conservan.','warn');return}reset();App.store.save();App.refresh()});
App.act('crSaveDraft',()=>saveAuthoringDraft());
App.act('crWelcomeEdit',el=>App.mutate(state=>{
 const artifact=state.creator?.cfg?.pedagogicalWelcome;if(!artifact)return;
 artifact.text=String(el.value||'');artifact.editedByTeacher=true;
},true));
App.act('crManualWelcome',()=>{
 UI.modal({title:'Bienvenida escrita por el docente',submit:'Guardar bienvenida sin IA',
  body:'<p>Escribe la apertura. Daniela añadirá las reglas públicas de evaluación verificadas para esta versión.</p>'+UI.field('Apertura para el estudiante',UI.area('opening',CR().cfg.pedagogicalWelcome?.opening||'',{rows:4})),
  onSubmit:async d=>{
   const opening=String(d.opening||'').trim();
   if(opening.length<12||opening.length>320||/[<>]/.test(opening)){UI.toast('Escribe entre 12 y 320 caracteres, sin etiquetas HTML.','err');return false}
   if(!await saveAuthoringDraft())return false;
   const c=CR(),draftId=c.draftId,revision=Number(c.revision);
   try{
    const result=await App.api.post(`/api/v1/authoring/drafts/${encodeURIComponent(draftId)}/pedagogical-welcome/manual`,{expectedRevision:revision,opening});
    if(CR().draftId!==draftId||Number(CR().revision)!==revision)throw new Error('El borrador cambió durante la escritura. Recarga para consultar la bienvenida guardada.');
    const saved=result.draft;
    App.mutate(state=>{state.creator.cfg=editorConfigFromApi(saved.config);state.creator.revision=Number(saved.revision);state.creator.draftStatus=saved.status;state.creator.contentHash=saved.contentHash||null;state.creator.approval=saved.approval||null;state.creator.pedagogicalReviewState=saved.pedagogicalReviewState||'MISSING';});
    App.ui.f.crDirty=false;App.store.save();await loadAuthoringDrafts(false,true);
    UI.toast('Bienvenida y reglas públicas guardadas sin IA.','ok');return true;
   }catch(error){UI.toast(error?.message||'No se pudo guardar la bienvenida. El borrador se conserva.','warn');return false}
  }});
});
App.act('crGenerateWelcome',async()=>{
 if(App.ui.f.crSending)return;
 if(!await saveAuthoringDraft())return;
 const base=CR();if(!base?.draftId)return;
 const draftId=base.draftId,revision=Number(base.revision);
 App.ui.f.crSending=true;App.ui.f.crSaveError='';setCreatorActionProgress('PEDAGOGICAL_WELCOME','Preparando una bienvenida a partir del objetivo y las reglas del taller…','Daniela está redactando');
 try{
  const requestId=globalThis.crypto?.randomUUID?.()||`welcome-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const result=await App.api.post(`/api/v1/authoring/drafts/${encodeURIComponent(draftId)}/pedagogical-welcome`,{expectedRevision:revision,requestId});
  const current=CR();
  if(!current||current.draftId!==draftId||Number(current.revision)!==revision){App.ui.f.crConflictDraftId=draftId;throw new Error('La bienvenida quedó guardada en el servidor, pero el editor cambió durante la solicitud. Recarga el borrador para verla.');}
  if(!result?.draft?.config?.pedagogicalWelcome)throw new Error('El servidor no confirmó la bienvenida generada.');
  App.mutate(state=>{state.creator.cfg=editorConfigFromApi(result.draft.config);state.creator.revision=Number(result.draft.revision);state.creator.draftStatus=result.draft.status;state.creator.contentHash=result.draft.contentHash||null;state.creator.approval=result.draft.approval||null;state.creator.pedagogicalReviewState=result.draft.pedagogicalReviewState||'MISSING';});
  App.ui.f.crDirty=false;App.store.save();await loadAuthoringDrafts(false,true);
  UI.toast(result.cached?'La bienvenida vigente ya estaba preparada.':'Bienvenida generada y guardada en el borrador.','ok');
 }catch(error){App.ui.f.crSaveError=error?.message||'No se pudo generar la bienvenida. El borrador se conservó.';UI.toast(App.ui.f.crSaveError,'warn')}
 finally{App.ui.f.crSending=false;clearCreatorActionProgress();App.refresh()}
});
App.act('crSettingsSources',()=>App.acts.crSources());
App.act('crSettingsResponse',()=>App.acts.crResponsePolicy());
App.act('crSettings',()=>{
 App.ui.f.crSettings=!App.ui.f.crSettings;
 App.refresh();
 document.querySelector(App.ui.f.crSettings?'#d7-settings input[name="title"]':'[data-act="crSettings"]')?.focus({preventScroll:true});
});
App.act('crCloseSettings',()=>{if(App.ui.f.aiPreparation?.returnFrom==='settings'){App.ui.f.crSettings=false;return openFullPlan()}if(App.ui.f.crSettings)App.acts.crSettings()});
App.act('crStep',el=>{if(App.ui.f.crSending)return;App.ui.f.crReview=false;App.ui.f.crStarted=true;App.mutate(({creator:c})=>{
  c.step=el.dataset.k;
  if(c.step==='proposal')App.ui.f.crImport=false;
  if(c.step==='chat'){
   App.ui.f.crImport=false;
   if(el.dataset.m==='AI')chooseEmptyEntry(c,'AI');
  }
 });
 if(el.dataset.k==='chat'){
  document.getElementById('view').scrollTop=0;
  document.querySelector('.drawer-talk [data-act="crCloseChat"]')?.focus({preventScroll:true});
 }
});
App.act('crComp',el=>{if(App.ui.f.crSending)return;const ids=selectedCatalogIds('comp',CR()),i=ids.indexOf(el.dataset.id);i>=0?ids.splice(i,1):ids.push(el.dataset.id);App.refresh()});
App.act('crSource',el=>{if(App.ui.f.crSending)return;const ids=selectedCatalogIds('sources',CR()),i=ids.indexOf(el.dataset.id);i>=0?ids.splice(i,1):ids.push(el.dataset.id);App.refresh()});
App.act('crOpenRubric',()=>{if(App.ui.f.crSending)return;App.ui.tab.crpt='rubric';App.mutate(s=>{s.creator.step='proposal'})});
App.act('crReloadConflict',()=>{
 const id=App.ui.f.crConflictDraftId,owner=captureCreatorContext();
 if(!id||App.ui.modal?.submitting)return;
 UI.confirm('Se reemplazarán los cambios de esta pestaña por la revisión guardada. Si quieres conservar ambos, cancela y guarda una copia.',()=>{
  if(!creatorContextIsCurrent(owner)||id!==App.ui.f.crConflictDraftId)return;
  if(App.ui.modal)delete App.ui.modal.returnModal;
  return App.openAuthoringDraft(id);
 },{title:'¿Recuperar la revisión guardada?',ok:'Recuperar'});
});
App.act('crRetryQuestions',()=>loadAuthoringQuestions(true));
App.act('crExplain',()=>{
 const q=QS[CR().qi];if(!q)return;
 const response=`<b>Para qué sirve:</b> ${e(q.purpose)}<br><b>Qué se espera:</b> ${e(q.expectedFormat)}<br><b>Ayuda:</b> ${e(q.basicHelp)}<br><small class="mut">Para obtener un ejemplo adaptado al taller, usa «Generar ejemplo adaptado».</small>`;
 App.mutate(s=>{s.creator.log.push({r:'ai',t:response})});
});
App.act('crExample',()=>{const q=QS[CR().qi];if(!q)return;askContextual('EXAMPLE',`Dame un ejemplo editable para «${q.label}» adaptado a mi taller.`)});
App.act('crUseSuggestion',el=>{if(App.ui.f.crSending)return;const c=CR(),q=QS[c.qi],item=c.log[Number(el.dataset.i)];if(!item?.suggestedValue||item.questionId!==q?.id||['comp','competencies','sources','rubric'].includes(q.kind))return;App.ui.f.crInput=item.suggestedValue;App.ui.f.crUseSuggestionArmed=true;App.refresh()});
App.act('crSend',async()=>{
 const c=CR(),q=QS[c.qi];if(!q||App.ui.f.crSending)return;const ta=document.getElementById('cr-in'),text=ta?ta.value:(App.ui.f.crInput||'');
 App.ui.f.crInput=text;
 const acceptingCopiedSuggestion=App.ui.f.crUseSuggestionArmed===true;
 if(contextHelpText(text)){askContextual('EXAMPLE',text);return}
 if(AuthoringFlow.isHelpRequest(text)){
  if(/\bejemplo\b/i.test(AuthoringFlow.normalize(text))){askContextual('EXAMPLE',text);return}
  App.ui.f.crInput='';App.mutate(s=>{c.log.push({r:'me',t:text.trim()});c.log.push({r:'ai',t:`<b>Para qué sirve:</b> ${e(q.purpose)}<br><b>Qué se espera:</b> ${e(q.expectedFormat)}<br><b>Ayuda:</b> ${e(q.basicHelp)}<br><small class="mut">Para obtener un ejemplo adaptado al taller, usa «Generar ejemplo adaptado».</small>`})});return;
 }
 const selectedExplicitly=(q.kind==='comp'&&selectedCatalogIds('comp',c).length>0)||(q.kind==='sources'&&selectedCatalogIds('sources',c).length>0)||(q.kind==='rubric'&&!text.trim());
 if(!acceptingCopiedSuggestion&&!selectedExplicitly&&(AuthoringFlow.isContextualHelpRequest(text)||c.log.some(item=>item.r==='ai'&&item.contextual&&item.questionId===q.id))){askContextual('MESSAGE',text);return}
 await commitAuthoringAnswer(q,text);
});
App.act('crSkip',()=>{if(App.ui.f.crSending)return;App.mutate(s=>{const c=s.creator;c.log.push({r:'me',t:'(saltar)'});c.log.push({r:'ai',t:`Sin problema, dejo «${QS[c.qi].label}» como pendiente.`});next()})});
App.act('crPreset',el=>{
 const p=(App.promptPresets||[]).find(x=>x.id===el.dataset.id&&x.subjectId===sectionSubject());
 if(!p?.cfg||App.ui.f.crSending)return UI.toast('El ejemplo no está disponible en esta asignatura.','warn');
 const owner=captureCreatorContext();
 const apply=()=>{
 if(!creatorContextIsCurrent(owner))return;
 App.ui.f.crStarted=true;App.ui.f.crReview=false;App.ui.tab.crpt='phases';
 App.mutate(s=>{
  const sec=Q.section(s.creator.sectionId)||Q.sectionOfTeacher();
  if(sec)s.ctx.sectionId=sec.id;
  s.creator={
   step:'proposal',
   qi:QS.length,
   log:[
    {r:'ai',t:`Plantilla institucional cargada: <b>${e(p.title)}</b>.`},
    {r:'ai',t:`La plantilla tiene ${(p.cfg.phases||[]).length} fases. Revisa las preguntas y la rúbrica antes de publicar.`}
   ],
   cfg:U.clone(p.cfg),
   title:p.title.replace(/^\d+\.\s*/,''),
   sectionId:sec?sec.id:null,
   workshopId:null,
   sandbox:null,
   previewError:null,
   done:null
  };
 });
 UI.toast('Plantilla cargada · '+p.title);
 };
 if(!r7Fresh(CR())||App.ui.f.crDirty||coverage.keysOf(coverage.focus(CR().cfg)).length){
  UI.confirm('Se abrirá un taller desde el ejemplo. Los cambios sin guardar del taller actual se perderán. Puedes cancelar para guardarlos primero.',apply,{title:'Abrir un ejemplo',ok:'Abrir ejemplo'});
 }else apply();
});
async function saveEditedCandidate(candidate,base){
 App.ui.f.crSending=true;App.ui.f.crSaveError='';App.ui.typing='creator';App.refresh();
 try{
  const saved=await persistAuthoringDraft(candidate),live=CR();
  if((live.draftId||null)!==(base.draftId||null)||Number(live.revision||0)!==Number(base.revision||0)||live.qi!==base.qi){App.ui.f.crConflictDraftId=saved.id;App.ui.f.crSaveError='El editor cambió mientras se guardaba. Recarga el borrador para continuar desde la revisión confirmada.';UI.toast(App.ui.f.crSaveError,'warn');return false}
  candidate.cfg=editorConfigFromApi(saved.config);candidate.title=saved.title||candidate.title;candidate.publication=U.clone(saved.publication||{});
  candidate.draftId=saved.id;candidate.revision=Number(saved.revision);candidate.draftStatus=saved.status;candidate.contentHash=saved.contentHash||null;candidate.approval=saved.approval||null;
  App.mutate(state=>{state.creator=candidate});App.ui.f.crDirty=false;App.store.save();UI.toast('Cambio guardado en el borrador.');return true;
 }catch(error){
  const conflict=Number(error?.status)===409||error?.code==='DRAFT_REVISION_CONFLICT';
  App.ui.f.crSaveError=conflict?'El borrador cambió en otra pestaña. Recarga la revisión vigente antes de guardar.':saveFailureMessage(error,'No se pudo guardar el cambio.');
  if(conflict)App.ui.f.crConflictDraftId=base.draftId||null;
  UI.toast(App.ui.f.crSaveError,conflict?'warn':'err');return false;
 }finally{App.ui.f.crSending=false;App.ui.typing=null;App.refresh()}
}
App.act('crEdit',el=>{
 if(App.ui.f.crSending)return;
 const c=CR(),q=QS.find(x=>x.k===el.dataset.k);let body;
 if(!q)return;
 if(q.kind==='rubric'){App.mutate(s=>{s.creator.step='proposal'});return}
 if(q.kind==='comp')body=`<div class="field"><label>${q.label}</label>${activeCompetencies().map(x=>`<label class="check"><input type="checkbox" name="c_${x.id}" ${(c.cfg.compIds||c.cfg.competencyIds||[]).includes(x.id)?'checked':''}> ${e(x.name)}</label>`).join('')}</div>`;
 else if(q.kind==='sources')body=`<div class="field"><label>${q.label}</label>${authorizedSources(c).map(x=>`<label class="check"><input type="checkbox" name="s_${x.id}" ${(c.cfg.knowledgeSourceIds||[]).includes(x.id)?'checked':''} ${x.sourceStatus==='ARCHIVED'?'disabled':''}> ${e(x.title||x.name||x.reference||'Fuente')} <small class="mut">· ${e(sourceOwnerLabel(x))} · ${x.sourceStatus==='ARCHIVED'?'Archivada':'Activa'}</small></label>`).join('')||'<p class="mut">No hay fuentes en el repositorio del curso. Cárgalas desde «Fuentes del curso».</p>'}<p>${UI.btn('Administrar fuentes del curso','goCourseKnowledge',{kind:'sec',size:'sm'})}</p></div>`;
 else if(q.k==='example')body=UI.field('Ejercicio',UI.input('a',c.cfg.exampleQ||''))+UI.field('Respuesta esperada',UI.input('b',c.cfg.exampleA||''));
 else body=UI.field(q.label,q.k==='weight'?UI.input('v',c.publication?.weight??c.cfg.weight??'',{type:'number',min:0,max:100}):q.k==='title'?UI.input('v',c.title):UI.area('v',c.cfg[q.k]??c.cfg[q.field]??'',{rows:4}),q.q);
 UI.modal({title:'Editar · '+q.label,submit:'Guardar',body,onSubmit:d=>{
  const base=CR(),candidate=U.clone(base);
  if(q.kind==='comp'){
   const ids=activeCompetencies().filter(x=>d['c_'+x.id]).map(x=>x.id);
   const er=apply(candidate,q,'',ids);if(er)return UI.toast(er,'err')||false;
  }else if(q.kind==='sources'){
   const ids=authorizedSources(c).filter(x=>d['s_'+x.id]).map(x=>x.id);
   const er=apply(candidate,q,'',ids);if(er)return UI.toast(er,'err')||false;
  }else if(q.k==='example'){
   if(!String(d.a||'').trim()||!String(d.b||'').trim())return UI.toast('Completa ejercicio y respuesta','err')||false;
   candidate.cfg.exampleQ=String(d.a).trim();candidate.cfg.exampleA=String(d.b).trim();
  }else{
   const er=apply(candidate,q,String(d.v));if(er)return UI.toast(er,'err')||false;
  }
  return saveEditedCandidate(candidate,base);
 }});
});
App.act('crSetMode', el => {
 if(App.ui.f.crSending)return;
 const m=el.dataset.m;
 if(!['MANUAL','AI','DOCUMENT'].includes(m))return;
 const start=r7Fresh(CR());if(!beginAuthoring(CR(),m))return;
 App.mutate(({creator:c})=>{
  if(!start)chooseEmptyEntry(c,m);
  c.step=m==='AI'&&!start?'chat':'proposal';
  App.ui.f.crImport=m==='DOCUMENT';
 });
 if(m==='AI'&&start)return openFullPlan();
 if(m==='DOCUMENT')openImportDialog();
 if(m==='MANUAL'&&innerWidth<900)requestAnimationFrame(()=>{
  const field=document.getElementById('d7-first-text');
  if(field&&!App.ui.modal)revealAuthoringField(field);
 });
});

function mergeCandidateIntoEditor(c, candidate, scope) {
 if (!candidate) return;
 if (scope === 'FULL') {
  if (candidate.title && (!c.lockedFields || !c.lockedFields.includes('title'))) c.title = candidate.title;
  ['objective','concepts','prereq','outOfScope','interaction','explainWhen','hintsPolicy','maxHints','feedback','adapt','evidences','recheck','achievement','evalMode','exampleQ','exampleA'].forEach(k=>{
   if(candidate[k]!==undefined&&candidate[k]!==null&&candidate[k]!=='')c.cfg[k]=candidate[k];
  });
  if(Array.isArray(candidate.competencyNames)){
   const subjectId=sectionSubject(),catalog=activeCompetencies();
   const matched=candidate.competencyNames.flatMap(name=>{
    const hits=catalog.filter(row=>row.name.trim().toLocaleLowerCase()===String(name).trim().toLocaleLowerCase());
    return hits.length===1?[hits[0].id]:[];
   });
   if(matched.length)c.cfg.compIds=[...new Set([...(c.cfg.compIds||[]),...matched])];
  }
  if (candidate.phases && Array.isArray(candidate.phases)) {
   c.cfg.phases = candidate.phases;
  }
  if (candidate.rubricCriteria && Array.isArray(candidate.rubricCriteria)) {
   c.cfg.rubricCriteria = candidate.rubricCriteria;
  }
  if (candidate.hintsPolicy) c.cfg.hintsPolicy = candidate.hintsPolicy;
 } else if (scope === 'PHASES') {
  if (candidate.phases && Array.isArray(candidate.phases)) {
   c.cfg.phases = candidate.phases;
  }
 } else if (scope === 'HINTS') {
  if (candidate.phases && Array.isArray(candidate.phases)) {
   c.cfg.phases = (c.cfg.phases || []).map((basePh, pi) => {
    const candPh = candidate.phases[pi];
    if (!candPh || !candPh.items) return basePh;
    return {
     ...basePh,
     items: (basePh.items || []).map((baseIt, ii) => {
      const candIt = candPh.items[ii];
      return (candIt && candIt.hints) ? { ...baseIt, hints: candIt.hints } : baseIt;
     })
    };
   });
  }
 } else if (scope === 'RUBRIC') {
  if (candidate.rubricCriteria && Array.isArray(candidate.rubricCriteria)) {
   c.cfg.rubricCriteria = candidate.rubricCriteria;
  }
 } else if (scope === 'ITEM') {
  if (candidate.item) {
   if (!c.cfg.phases || !c.cfg.phases.length) {
    c.cfg.phases = [{ name: 'Fase 1', items: [candidate.item] }];
   } else {
    c.cfg.phases[0].items.push(candidate.item);
   }
  }
 }
}

function hintChoices(item,original,phaseIndex,itemIndex){
 if(!item.id||!original)return '<p role="alert">Vuelve a abrir el borrador para verificar la pregunta de estas pistas.</p>';
 return (item.hints||[]).map((text,index)=>{
  const prior=original.hints?.[index];
  if(text===prior)return `<p class="mut">Pista ${index+1} sin cambios · ${e(text)}</p>`;
  return `<label style="display:block;margin:8px 0;padding:8px;background:#f5f7ff;border-radius:8px">
   <input type="checkbox" data-hint-item="${e(item.id)}" data-hint-index="${index}" checked
    aria-label="Fase ${phaseIndex+1}, pregunta ${itemIndex+1}, pista ${index+1}">
   <b>Pista ${index+1}</b> · ${e(text)}<br><span style="color:#475569">Actual · ${e(prior||'Sin pista')}</span></label>`;
 }).join('');
}
App.act('crChooseHints',el=>{
 const choices=el.closest('[data-testid="ai-candidate-modal"]').querySelectorAll('[data-hint-item]');
 for(const choice of choices)choice.checked=el.dataset.choice==='all';
 choices[0]?.focus();
});
// Keep unsent edits with this exact proposal, outside the persisted draft.
function candidateReviewKey(op,c=CR()){
 return JSON.stringify([creatorContextEpoch,creatorContextScope(c),c?.workspaceId,c?.draftId,c?.revision,
  op?.id,op?.draftId,op?.baseRevision,op?.requestHash||op?.request_hash]);
}
function reviewStillCurrent(op,modal=App.ui.modal){
 if(!modal?.candidateReviewKey||modal.candidateReviewKey===candidateReviewKey(op))return true;
 UI.toast('La propuesta o el borrador cambió. Vuelve a abrir la revisión antes de continuar.','warn');
 return false;
}
function candidateInputs(container){
 return [...container.querySelectorAll('[data-candidate-field],[data-candidate-question],[data-hint-item],textarea[data-edit-field],textarea[data-edit-question]')];
}
function candidateInputKey(input){
 const d=input.dataset;
 return JSON.stringify([d.candidateField,d.candidateQuestion,d.hintItem,d.hintIndex,d.editField,d.editQuestion]);
}
function showCandidateReviewModal(op) {
 const cand = op.candidate || {};
 const phases = cand.phases || [];
 const rubric = cand.rubricCriteria || [];
 const reviewIssues=candidateReviewIssues(op);
 const pedagogicalReview=cand.pedagogicalReview||null;
 const target=targetFromOperation(op,CR()?.cfg||{}),dependencyImpact=op.progress?.dependencyImpact||null;
 const rubSum = rubric.reduce((sum, r) => sum + (Number(r.weight) || 0), 0);
 const fieldLabels={title:'Título',objective:'Objetivo',phases:'Fases y preguntas',rubricCriteria:'Rúbrica',concepts:'Conceptos',prereq:'Prerrequisitos',prerequisites:'Prerrequisitos',outOfScope:'Fuera de alcance',interaction:'Interacción',interactionPolicy:'Interacción',hintsPolicy:'Política de pistas',maxHints:'Máximo de pistas',feedback:'Retroalimentación',feedbackPolicy:'Retroalimentación',adapt:'Adaptación',adaptationPolicy:'Adaptación',evidences:'Evidencias',evidencesToCollect:'Evidencias',achievement:'Criterio de logro',achievementCriterion:'Criterio de logro',evalMode:'Modo de evaluación',pedagogicalWelcome:'Bienvenida pedagógica'};
 const selectableKeys=['title','objective','concepts','prereq','prerequisites','outOfScope','interaction','interactionPolicy','explainWhen','hintsPolicy','maxHints','hintGenerationMode','effortTolerancePercent','feedback','feedbackPolicy','adapt','adaptationPolicy','evidences','evidencesToCollect','recheck','recheckExercise','achievement','achievementCriterion','evalMode','visualStyle','exampleQ','exampleA','rubricCriteria','phases','pedagogicalWelcome','caseAnchor','caseFactLedger','caseLedgerVersion','curriculumFocus','tutorRules','assessmentDefaults'];
 const full=op.scope==='FULL';
 const current=CR(),selectionRows=op.scope==='FULL'?selectableKeys.filter(key=>Object.hasOwn(cand,key)).map(key=>{
  const before=key==='title'?current.title:current.cfg?.[key],after=cand[key],hasCurrent=before!==undefined&&before!==null&&before!==''&&(!Array.isArray(before)||before.length>0);
  const changed=JSON.stringify(before)!==JSON.stringify(after);
  const label=fieldLabels[key]||key;
  const plain=key==='title'||key==='objective';
  const editable=plain&&typeof after==='string'&&current.draftId&&!op.lockedFields?.includes(key);
  const content=plain?`<div class="d7-diff"><div><span>Actual</span>${e(before||'Vacío')}</div>
    <div data-testid="candidate-${key}">${editable?`<label>Propuesta editable · ${e(label)}<textarea data-edit-field="${key}" maxlength="${key==='title'?500:8000}" rows="3">${e(after)}</textarea></label>
     <button type="button" class="btn btn-sm btn-sec" data-act="crRestoreSuggestion" hidden>Restaurar propuesta</button>`:`<span>Propuesta</span>${e(after||'Vacío')}`}</div></div>`:
   `<details><summary>Comparar valor actual y propuesta</summary><b>Actual</b><pre>${e(JSON.stringify(before??null,null,2))}</pre><b>Propuesto</b><pre>${e(JSON.stringify(after??null,null,2))}</pre></details>`;
  return `<div class="d7-change" data-testid="candidate-field-row">
    <label><input type="checkbox" data-candidate-field="${e(key)}" ${!hasCurrent?'checked':''}> ${e(key==='phases'&&hasCurrent?'Reemplazar todas las fases y preguntas':label)}</label>
    ${hasCurrent&&changed&&!plain&&key!=='phases'?'<small>Ya hay contenido. Si lo marcas, se reemplazará.</small>':''}
    ${content}</div>`;
 }).join(''):'';

 const index=coverage.getModel().index;
 const suggested=it=>coverage.keysOf(it.curriculum||it.activityPlan?.curriculum).map(k=>index.get(k)?.name||'Vínculo sin verificar');
 const proposedItems=phases.flatMap(ph=>ph.items||[]).concat(cand.item?[cand.item]:[]);
 const hintMode=op.scope==='HINTS'&&!!current.draftId;
 const originalItems=new Map((current.cfg.phases||[]).flatMap(ph=>(ph.items||[]).map(it=>[it.id,it])));
 const includesLinks=['FULL','PHASES','ITEM'].includes(op.scope)&&proposedItems.some(it=>suggested(it).length);
 const body = `
  <div style="display:flex;flex-direction:column;gap:12px" data-testid="ai-candidate-modal">
   ${full?`<div class="d7-row d7-session"><span>${e(Q.subject(sectionSubject())?.name||'Clase actual')}</span>
    <span>${e(({es:'Español',en:'English',pt:'Português',fr:'Français'})[current.cfg.lang||current.cfg.language||'es'])} · Programa ${coverage.keysOf(coverage.focus(current.cfg)).length||'por definir'}</span></div>
   ${proposalSize(op,phases)}
   <div class="d7-proposal-lead"><b>Comparar antes de aplicar</b><p>Marca lo que quieras incorporar. Tus campos con contenido quedan sin marcar.</p></div>`:''}
   <div class="row" style="gap:8px;align-items:center;background:#eff6ff;padding:8px 12px;border-radius:6px;border:1px solid #bfdbfe;flex-wrap:wrap">
    <span class="tag info" data-testid="candidate-scope">Ámbito: <b>${e(op.scope)}</b></span>
    <span class="tag ok" data-testid="candidate-status">Estado: <b>${e(op.status)}</b></span>
    ${pedagogicalReview?.humanDecisions?.length?`<div class="callout warn" style="display:block;width:100%" data-testid="candidate-human-decisions"><b>Creación continuada por decisión docente</b><p>Las observaciones aceptadas siguen pendientes; no equivalen a validación automática ni a autorización de publicación.</p><ul>${pedagogicalReview.humanDecisions.map(d=>`<li>${e(d.unit)} · ${e(d.reason)} · ${e(new Date(d.acceptedAt).toLocaleString())}</li>`).join('')}</ul></div>`:''}
    ${pedagogicalReview ? `<span class="tag ${pedagogicalReview.status==='PASS'?'ok':'warn'}" data-testid="candidate-pedagogical-review">Coherencia: <b>${e(pedagogicalReview.status==='PARTIAL'?'Revisión parcial':pedagogicalReview.status)}</b>${(pedagogicalReview.issues||[]).length?` · ${(pedagogicalReview.issues||[]).length} observaciones`:''}</span>${pedagogicalReview.status==='PARTIAL'?'<p data-testid="candidate-partial-review">Puedes aplicar este fragmento al borrador. Quedan preguntas pendientes y la revisión cruzada del taller; la publicación sigue bloqueada.</p>':''}` : ''}
    ${op.repaired ? '<span class="tag warn" data-testid="candidate-repaired">Reparado Estructuralmente</span>' : ''}
    ${op.cached ? '<span class="tag info" data-testid="candidate-cached">En Caché (Replay)</span>' : ''}
    <span class="sp"></span>
    <small class="mut">Modelo: <b>${e(op.model || 'mock')}</b> · ${op.promptTokens + op.completionTokens} tokens</small>
   </div>

   ${target?renderTargetSummary(CR().cfg,target,{actualImpact:dependencyImpact,testId:'candidate-target-summary'}):''}

   ${full?`<section data-testid="candidate-field-selection" aria-label="Cambios propuestos">${selectionRows}</section>`:''}

   ${!full&&cand.title ? `<div><b>Título Propuesto:</b> <div class="card" style="padding:8px 10px;margin-top:4px;background:#f8fafc" data-testid="candidate-title"><b>${e(cand.title)}</b></div></div>` : ''}
   ${!full&&cand.objective ? `<div><b>Objetivo Observable:</b> <div class="card" style="padding:8px 10px;margin-top:4px;background:#f8fafc" data-testid="candidate-objective">${e(cand.objective)}</div></div>` : ''}

   ${phases.length ? `
    <div>
     ${hintMode?`<div><b>Elige qué pistas incorporar</b><p>Solo se guardarán las marcadas. El enunciado, las demás pistas y la rúbrica se conservan.</p>
       <button type="button" class="btn btn-sm btn-sec" data-act="crChooseHints" data-choice="none">Desmarcar todas</button>
       <button type="button" class="btn btn-sm btn-sec" data-act="crChooseHints" data-choice="all">Marcar todas</button></div>`:`<b>Fases y Preguntas Generadas (${phases.length}):</b>`}
     ${full&&current.cfg?.phases?.length?'<p class="d7-full-note">Para añadir preguntas sin borrar tu trabajo, elige las que quieras y deja sin marcar el reemplazo de fases.</p>':''}
     <div style="max-height:220px;overflow-y:auto;display:flex;flex-direction:column;gap:8px;margin-top:6px;padding-right:4px" data-testid="candidate-phases">
      ${phases.map((ph, pi) => `
       <div class="card" style="padding:8px 10px;background:#fff;border:1px solid #e2e8f0">
        <b>Fase ${pi + 1}: ${e(ph.name)}</b>
        ${(ph.items || []).map((it, ii) => `
         <div style="margin-top:6px;padding-left:8px;border-left:2px solid var(--brand);font-size:12px">
          <div>${op.scope==='FULL'&&it.id?`<label><input type="checkbox" aria-label="Incorporar pregunta ${ii+1} de la fase ${pi+1}" data-candidate-question="${e(it.id)}" ${!(current.cfg?.phases||[]).length?'checked':''}> Incorporar esta pregunta</label> · `:''}<b>Pregunta ${ii + 1}:</b> <span class="candidate-question-text">${e(it.question || it.q || '')}</span></div>
          ${full&&it.id&&current.draftId&&!op.lockedFields?.includes('phases')?
           it.supportPlan?.type==='FUNCTION_GRAPH'||ph.supportPlan?.plan?.type==='FUNCTION_GRAPH'
            ?'<small>Revisa el enunciado y la gráfica juntos en el editor al incorporar la pregunta.</small>'
            :`<div class="d7-edit-stem"><label>Ajustar enunciado · F${pi+1} P${ii+1}
             <textarea data-edit-question="${e(it.id)}" maxlength="8000" rows="3">${e(it.question||it.q||it.prompt||'')}</textarea></label>
             <button type="button" data-act="crRestoreSuggestion" class="btn btn-sm btn-sec" hidden>Restaurar propuesta</button>
             <small>Si cambias el enunciado, revisa su referencia, evaluación y vínculos.</small></div>`:''}
          ${includesLinks?`<p data-testid="candidate-links">Aprendizajes propuestos · ${e(suggested(it).join(' · ')||'Por definir')}</p>`:''}
          <div style="color:#475569;margin-top:3px"><b>Propósito / operación:</b> ${e(it.activityPlan?.purpose || it.learningPurpose || 'Pendiente de propósito')} · ${e(it.activityPlan?.cognitiveOperation || it.cognitiveOperation || 'Operación no declarada')}</div>
          <div style="color:#64748b;margin-top:2px"><b>Evidencia / criterios locales:</b> ${e((it.activityPlan?.evidenceUnits || []).map(unit=>unit.description).join('; ') || it.expectedEvidence || 'Pendiente de evidencia')} · ${e((it.activityPlan?.criterionIds || it.curriculum?.criterionIds || []).join(', ') || 'sin criterios locales')}</div>
          ${hintMode?hintChoices(it,originalItems.get(it.id),pi,ii):`<div style="color:#64748b;margin-top:2px"><b>Pistas (${(it.hints || []).length}):</b> <span class="candidate-hints-text">${e((it.hints || []).join(' → '))}</span></div>`}
         </div>
        `).join('')}
       </div>
      `).join('')}
     </div>
    </div>
   ` : ''}

   ${rubric.length ? `
    <div>
     <div class="row" style="align-items:center;margin-bottom:4px">
      <b>Rúbrica Analítica Propuesta (${rubric.length} criterios):</b>
      <span class="sp"></span>
      <span class="tag ${rubSum === 100 ? 'ok' : 'err'}" data-testid="candidate-rubric-sum">Suma: ${rubSum} % ${rubSum === 100 ? '✔' : '⚠'}</span>
     </div>
     <div class="tbl" style="max-height:140px;overflow-y:auto" data-testid="candidate-rubric">
      <table><thead><tr><th>Criterio</th><th>Peso</th><th>Descriptor</th></tr></thead><tbody>
       ${rubric.map(r => `<tr><td><b>${e(r.name)}</b></td><td><b>${r.weight} %</b></td><td><small>${e(r.desc || r.description || '')}</small></td></tr>`).join('')}
      </tbody></table>
     </div>
    </div>
   ` : ''}

   ${reviewIssues.length?`<div data-testid="candidate-authoring-diagnostics"><b>Observaciones y opciones para resolverlas:</b>${reviewIssues.map((issue,index)=>{const issueTarget=candidateIssueTarget(issue,cand,op),suggestion=issue.suggestedAction||issue.action,targetAct=issueTarget?.ii===undefined?'crApplyCandidatePhaseSupport':'crApplyCandidateEdit',label=issueTarget?.openAct==='crItemSupport'?'Aplicar propuesta y configurar el apoyo':issueTarget?.openAct==='crPhaseSupport'?'Aplicar propuesta y configurar el apoyo de fase':issueTarget?.openAct==='crItemAssessment'?'Aplicar propuesta y revisar evaluación':'Aplicar propuesta y editar esta pregunta';return `<div class="callout ${issue.severity==='ERROR'||issue.severity==='BLOCKER'?'err':'warn'}" data-testid="candidate-issue" data-issue-code="${e(issue.code||'')}" style="margin-top:8px"><b>${e(issue.code||'Observación')}</b>${issue.path?` <small>· ${e(issue.path)}</small>`:''}<div>${e(issue.message||'Revisa este elemento de la propuesta.')}</div>${suggestion?`<div><small><b>Acción sugerida:</b> ${e(suggestion)}</small></div>`:''}${issueTarget?`<button type="button" class="btn btn-sm btn-sec" style="margin-top:8px" data-act="${targetAct}" data-pi="${issueTarget.pi}" ${issueTarget.ii===undefined?'':`data-ii="${issueTarget.ii}"`} data-open-act="${issueTarget.openAct}" data-testid="btn-candidate-issue-edit-${index}">${label}</button>`:''}</div>`}).join('')}</div>`:'<div class="callout info" data-testid="candidate-authoring-diagnostics">La propuesta estructurada no reporta brechas automáticas; puedes aplicarla, revisarla después o descartarla.</div>'}

   <div class="card" style="background:#fffbeb;border:1px solid #fde68a;padding:10px 12px;font-size:12px;color:#92400e">
    <b>⚠️ Advertencia de Inmutabilidad y Aprobación:</b>
    <div style="margin-top:2px">
     Aplicar esta propuesta fusionará los campos seleccionados en el borrador y aumentará la revisión. Cualquier aprobación previa quedará <b>invalidada</b> y volverá a estado <b>DRAFT</b>. Podrás editar cualquier campo libremente antes de enviar a revisión.
    </div>
   </div>

   ${includesLinks?`<div class="callout info">${cand.item?e(suggested(cand.item).join(' · ')):''} Al aplicar, confirmas los vínculos de las preguntas incluidas. Puedes cambiar cada relación desde Cobertura. Si aún no quieres incorporarlas, elige Revisar después.</div>`:''}
   <div class="row ${full?'d7-decisions':''}" style="gap:10px;margin-top:8px;justify-content:flex-end">
    <button type="button" class="btn btn-sec" data-act="crRejectCandidate" data-testid="btn-reject-candidate">${full?'Descartar':'✖ Descartar (No modificar borrador)'}</button>
    <button type="button" class="btn btn-sec" data-act="crDeferCandidate" data-testid="btn-defer-candidate">Revisar después</button>
    <button type="button" class="btn btn-pri" data-act="crApplyCandidate" data-testid="btn-apply-candidate" style="background:var(--brand);color:#fff">${full?'Aplicar selección':hintMode?'Aplicar pistas marcadas':includesLinks?'Aplicar preguntas y confirmar sus vínculos':target?'Revisar y aplicar al destino':'Aplicar Propuesta al Borrador'}</button>
   </div>
  </div>
 `;

 UI.modal({
  title: full?'Conversar con Daniela': '🔍 Revisión de Candidato Generado por IA',
  side:full,
  className:full?'d7-proposal':'',
  wide: true,
  cancel: false,
  body
 });
 const drawer=document.querySelector('.d7-proposal');
 const key=candidateReviewKey(op,current);
 if(App.ui.modal)App.ui.modal.candidateReviewKey=key;
 const saved=deferredCandidateReviews.get(key),panel=document.querySelector('[data-testid="ai-candidate-modal"]');
 if(panel&&saved){
  for(const input of candidateInputs(panel)){
   const value=saved.get(candidateInputKey(input));
   if(value===undefined)continue;
   if(input.type==='checkbox')input.checked=value;
   else{
    input.value=value;
    const restore=input.closest('div')?.querySelector('[data-act=crRestoreSuggestion]');
    if(restore)restore.hidden=value===input.defaultValue;
   }
  }
 }
 drawer?.addEventListener('input',event=>{
  const field=event.target;
  if(!field.matches('textarea[data-edit-field],textarea[data-edit-question]'))return;
  field.closest('div').querySelector('[data-act=crRestoreSuggestion]').hidden=field.value===field.defaultValue;
 });
}
App.act('crRestoreSuggestion',el=>{
 const field=el.parentElement.querySelector('textarea');
 field.value=field.defaultValue;el.hidden=true;field.focus();
});

App.act('crReopenCandidate',()=>{const op=CR().pendingOperation;if(op?.candidate)showCandidateReviewModal(op);else UI.toast('No hay una propuesta pendiente para revisar.','info')});
App.act('crDeferCandidate',()=>{
 const c=CR(),op=c.pendingOperation,panel=document.querySelector('[data-testid="ai-candidate-modal"]');
 if(!reviewStillCurrent(op))return;
 if(op&&panel){
  const inputs=new Map(candidateInputs(panel).map(input=>[candidateInputKey(input),input.type==='checkbox'?input.checked:input.value]));
  deferredCandidateReviews.set(candidateReviewKey(op,c),inputs);
 }
 if(App.ui.f.aiPreparation)App.ui.f.aiPreparation.open=false;
 UI.close();App.refresh();UI.toast('La propuesta queda pendiente. Los cambios sin aplicar se conservan mientras sigas en esta revisión del editor.','info');
});

App.act('crPrerequisiteManual',()=>{UI.close(true);if(App.ui.f.aiPreparation)App.ui.f.aiPreparation.open=false;App.mutate(s=>{s.creator.step='proposal'});requestAnimationFrame(()=>[...document.querySelectorAll('.creator-tabs button')].find(b=>b.textContent.includes('Rúbrica'))?.click());});
App.act('crPrerequisiteAI',()=>{UI.close(true);ensureAiPreparation(CR(),'RUBRIC');App.refresh();});
async function executeAiGeneration({ scope, instruction, lockedFields = [], target = null }) {
 let owner=captureCreatorContext();
 const c = U.clone(CR());
 if((['PHASES','ITEM'].includes(scope)||scope==='FULL'&&lockedFields.includes('rubricCriteria'))&&(!c.cfg.rubricCriteria?.length||c.cfg.rubricCriteria.some(r=>!r.id||!r.name?.trim()||!Number.isInteger(Number(r.weight))||Number(r.weight)<=0)||new Set(c.cfg.rubricCriteria.map(r=>r.id)).size!==c.cfg.rubricCriteria.length||c.cfg.rubricCriteria.reduce((n,r)=>n+Number(r.weight),0)!==100)){
  UI.modal({title:'Completa la rúbrica para continuar',body:'<section data-testid="authoring-rubric-required"><p>Este alcance conserva la rúbrica del borrador, pero aún no está completa. No se inició ninguna llamada de generación.</p><button type="button" class="btn" data-act="crPrerequisiteManual">Crear o editar rúbrica manualmente</button><button type="button" class="btn" data-act="crPrerequisiteAI">Proponer solo la rúbrica con IA</button><p>Si el intento anterior conserva un diseño y criterios, cierra este aviso y usa «Revisar y editar diseño y rúbrica» para recuperarlos.</p></section>'});return false;
 }
 const sec = Q.section(c.sectionId) || Q.sectionOfTeacher();
 if (!sec) {
  UI.toast('Selecciona una sección antes de generar', 'err');
  return;
 }

 if(target&&(!App.api||typeof App.api.post!=='function')){UI.toast('La regeneración selectiva requiere el servicio de borradores. No se modificó el contenido local.','warn');return false}
 const selectedTarget=target?U.clone(target):null;
 if(selectedTarget)lockedFields=[];
 App.mutate(s=>{s.creator.lockedFields=lockedFields},true);
 const subject=Q.subject(sec.subjectId),contextFor=draftId=>[`Curso: ${subject?.name||'Materia'}`,`Taller: ${c.title||'Taller sin título'}`,draftId?'Borrador guardado':''].filter(Boolean).join(' · ');
 let activeContext=contextFor(c.draftId||null);
 setCreatorActionProgress('QUEUED','Guardando el borrador y preparando la generación…','Daniela está trabajando',{context:activeContext});
 let activeOperationId=null;
 const progressNode=()=>document.querySelector('[data-testid="authoring-generation-progress"]');
 const setProgress=(stage,detail='')=>{
  if(!creatorContextIsCurrent(owner))return;
  const labels={QUEUED:'En cola: solicitud guardada',GENERATION:'Generando la propuesta',STRUCTURE_VALIDATION:'Validando estructura y rúbrica',REPAIR:'Corrigiendo un detalle de formato',ITEM_ASSESSMENT:'Configurando evaluación y apoyos',OUTPUT_TRUNCATED:'La respuesta quedó parcial; puedes reanudarla',COMPLETE:'Propuesta lista para revisar',FAILED:'La generación necesita atención',CANCELLED:'Generación cancelada'};
  const message=detail||labels[stage]||'Procesando solicitud',preparation=App.ui.f.aiPreparation,busy=!['COMPLETE','FAILED','CANCELLED'].includes(stage);
  if(preparation?.open)preparation.progress={stage,message,busy};
  setCreatorActionProgress(stage,message,'Daniela está trabajando',{busy,refresh:false,operationId:activeOperationId,context:activeContext});
  const node=progressNode();if(node){node.hidden=false;node.querySelector('[data-role="message"]').textContent=message;node.dataset.stage=stage;node.setAttribute('aria-busy',String(busy));node.classList.toggle('warn',stage==='FAILED');node.querySelector('.authoring-generation-spinner')?.toggleAttribute('hidden',!busy)}
 };

 const requestedCount=scope==='FULL'?planFor(CR())?.count:null;
 let draftId = c.draftId || null;
 let baseRevision = Number(c.revision || 0);

 try {
  if (App.api && typeof App.api.post === 'function') {
   c.sectionId=sec.id;
   const editorSnapshot=()=>stableJson([CR().title,CR().cfg,CR().publication]);
   const beforeSave=editorSnapshot();
   // After an unconfirmed POST the backend requires the original revision as well as its key.
   const retry=App.ui.f.crUnconfirmedGeneration;
   const intentOf=state=>stableJson([aiPrepContextKey(state),state.revision,scope,selectedTarget,instruction,lockedFields,state.title,state.cfg,state.publication]);
   const repeated=retry&&retry.intent===intentOf(c);
   const saved=repeated?retry.saved:await persistAuthoringDraft(c);
   if(!creatorContextIsCurrent(owner)){
    rememberSavedCreatorDraft(c,saved);
    return false;
   }
   const live=CR();
   const liveSectionId=live.sectionId||Q.sectionOfTeacher()?.id;
   if (editorSnapshot()!==beforeSave || (live.draftId||null)!==(c.draftId||null) || Number(live.revision||0)!==Number(c.revision||0)
       || liveSectionId!==sec.id || sectionSubject()!==sec.subjectId
       || selectedTarget&&JSON.stringify(stableValue(live.cfg))!==JSON.stringify(stableValue(c.cfg))) {
    throw new Error('El contexto del editor cambió mientras se guardaba. El borrador quedó guardado en su contexto original; vuelve a seleccionarlo antes de generar.');
   }
   if((saved.config?.language||saved.config?.lang||'es')!==contentLanguage(c.cfg))
    throw new Error('El idioma guardado difiere del elegido. Revisa la configuración antes de generar.');
   if(selectedTarget){
    const savedPhase=saved.config?.phases?.[Number(selectedTarget.targetPhaseIndex)];
    if(!savedPhase)throw new Error('El destino ya no existe en el borrador guardado. No se inició la generación.');
    if(selectedTarget.scope==='ITEM'&&selectedTarget.itemAction==='REPLACE'&&!(savedPhase.items||[]).some(item=>item.id===selectedTarget.targetItemId))
     throw new Error('La pregunta seleccionada cambió mientras se guardaba. No se inició la generación.');
   }
   draftId=saved.id;baseRevision=Number(saved.revision);activeContext=contextFor(saved.id);
   // La primera generación crea el draft y cambia su clave de contexto. Mantén
   // montada la preparación mientras el estado pasa de "nuevo" a draftId.
   const preparation=App.ui.f.aiPreparation,currentCreator=CR();
   if(preparation?.open&&preparation.key===aiPrepContextKey(currentCreator))
    preparation.key=aiPrepContextKey({...currentCreator,sectionId:sec.id,draftId:saved.id});
   App.mutate(s=>{
    s.creator.draftId=saved.id;s.creator.revision=Number(saved.revision);s.creator.draftStatus=saved.status;
    s.creator.contentHash=saved.contentHash||null;s.creator.approval=saved.approval||null;
    s.creator.cfg=editorConfigFromApi(saved.config);s.creator.title=saved.title||s.creator.title;
    s.creator.publication=U.clone(saved.publication||{});
   },true);
   // Hydrating the response can normalize fields. Only subsequent edits are dirty.
   App.ui.f.crDirty=false;
   owner=captureCreatorContext();

   setProgress('QUEUED','Guardando la solicitud de forma segura…');
   UI.toast('Preparando la generación…', 'info');
    const requestStorageKey=`authoring-generation:${draftId}`;
    const intent=intentOf(CR());
    const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(intent));
    if(!creatorContextIsCurrent(owner))return false;
    if(intentOf(CR())!==intent||!validSettings(CR()))throw new Error('La configuración cambió antes de confirmar la generación.');
    const signature=Array.from(new Uint8Array(digest),v=>v.toString(16).padStart(2,'0')).join('');
    let requestKey=repeated?retry.key:'';
    try{if(!requestKey&&sessionStorage.getItem(requestStorageKey+'.intent')===signature)requestKey=sessionStorage.getItem(requestStorageKey)||''}catch{}
    requestKey=requestKey||globalThis.crypto?.randomUUID?.()||`authoring-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    try{sessionStorage.setItem(requestStorageKey,requestKey);sessionStorage.setItem(requestStorageKey+'.intent',signature)}catch{}
   App.mutate(s=>{s.ui=s.ui||{};s.ui.f=s.ui.f||{};s.ui.f.authoringGenerationRequestKey=requestKey});

   App.ui.f.crUnconfirmedGeneration={intent,key:requestKey,saved};
   const genRes = await App.api.post(`/api/v1/authoring/drafts/${encodeURIComponent(draftId)}/generate`, {
    scope:selectedTarget?.scope||scope,
    instruction,
    lockedFields,
    ...(selectedTarget?{targetPhaseIndex:Number(selectedTarget.targetPhaseIndex),...(selectedTarget.scope==='ITEM'?{itemAction:selectedTarget.itemAction,targetItemId:selectedTarget.itemAction==='REPLACE'?selectedTarget.targetItemId:undefined}:{})}:{}),
    expectedRevision:baseRevision,
    idempotencyKey:requestKey
   },{timeout:45000});
   if(!creatorContextIsCurrent(owner))return false;

   if (!genRes || !genRes.operation) {
    throw new Error('Respuesta inválida del servicio de generación');
   }

   delete App.ui.f.crUnconfirmedGeneration;
   let op = genRes.operation;
   if(scope==='FULL')App.ui.f.crPlanReceipt={key:aiPrepContextKey(CR()),count:requestedCount,id:op.id};
   if(op.status==='PENDING'){
    activeOperationId=op.id;
    App.mutate(s=>{s.creator.pendingGenerationOperationId=op.id});
     setProgress(op.stage||'QUEUED',generationProgressMessage(op.progress,op.stage)||'Solicitud recibida; esperando al motor de generación.');
    while(op.status==='PENDING'){
     await new Promise(resolve=>setTimeout(resolve,1800));
     op=(await App.api.get(`/api/v1/authoring/operations/${encodeURIComponent(op.id)}`,{timeout:45000})).operation;
     if(!creatorContextIsCurrent(owner))return false;
     setProgress(op.stage||'QUEUED',generationProgressMessage(op.progress,op.stage));
    }
    App.mutate(s=>{s.ui.f.authoringGenerationRequestKey=null;s.creator.pendingGenerationOperationId=null});
   }
   if (op.status === 'CANCELLED') {
     try{sessionStorage.removeItem(requestStorageKey)}catch{}
    UI.toast('La generación fue cancelada y no produjo un candidato.', 'info');
    return;
   }
   if (op.status === 'FAILED') {
     try{sessionStorage.removeItem(requestStorageKey)}catch{}
    rememberGenerationFailure(op);
    UI.toast('La generación quedó en pausa. Revisa el siguiente paso en el editor.', 'warn');
    setProgress(op.stage||'FAILED',op.errorMessage||'La propuesta quedó guardada para reintentar.');
    App.mutate(s=>{s.ui.f.authoringGenerationRequestKey=null;s.creator.pendingGenerationOperationId=null});
    return false;
   }

   if(op.progress?.candidateDisposition?.decision==='DISCARDED'){
    try{sessionStorage.removeItem(requestStorageKey)}catch{}
    App.mutate(s=>{s.ui.f.authoringGenerationRequestKey=null;s.creator.pendingGenerationOperationId=null;s.creator.pendingOperation=null},true);
    if(App.ui.modal?.title==='Daniela está procesando tu taller')UI.close(true);
    App.ui.f.crDispositionReceipt={draftId,operationId:op.id,decidedAt:op.progress.candidateDisposition.decidedAt,
     message:'Esta propuesta ya se descartó y quedó en el historial. Vuelve a solicitar la generación para crear una propuesta nueva.'};
    App.refresh();UI.toast('La propuesta anterior ya se había descartado. Puedes solicitar una nueva.','info');
    return false;
   }

    try{sessionStorage.removeItem(requestStorageKey)}catch{}
   App.mutate(s=>{s.creator.pendingOperation=op},true);
   showCandidateReviewModal(op);
  }
 } catch (err) {
  if(!creatorContextIsCurrent(owner))return false;
   if(activeOperationId&&CR().pendingGenerationOperationId===activeOperationId){
    App.ui.f.crPollLost=activeOperationId;
    setProgress('FAILED','Se perdió la conexión. Consulta el estado de la solicitud ya recibida.');
    App.refresh();return false;
   }
  console.error('Error al generar con IA:', err);
  rememberGenerationFailure({status:'FAILED',stage:'FAILED',progress:{errorCode:'GENERATION_REQUEST_UNCONFIRMED',artifactState:'NO_COMPLETE_CANDIDATE',recoverable:false,resumeAvailable:false}});
  UI.toast('No se confirmó el resultado. El borrador quedó guardado; revisa el diagnóstico antes de intentar otra generación.', 'warn');
  setProgress('FAILED','No se confirmó el inicio. Se conservaron el borrador y la instrucción para reintentar.');
  return false;
 } finally {if(creatorContextIsCurrent(owner))clearCreatorActionProgress()}
}

function aiPrepContextKey(c){const context=academicSectionContext(c.sectionId);return `${context.tenantId||''}:${context.userId||''}:${context.periodId||''}:${context.offeringId||'legacy'}:${context.sectionId||''}:${c.draftId||c.workspaceId||'new'}`}
function aiPrepInitialSelection(c){
 return coverage.focus(c.cfg);
}
function ensureAiPreparation(c,scope='FULL',target=null){
 const key=aiPrepContextKey(c);let prep=App.ui.f.aiPreparation;
 const fixedTarget=target?U.clone(target):null;
 if(!prep||prep.key!==key){prep={key,open:true,tab:'purpose',values:{scope:fixedTarget?.scope||scope,target:fixedTarget,instruction:fixedTarget?.instruction||'',knowledgeSourceIds:[...(c.cfg.knowledgeSourceIds||[])],knowledgeMode:workshopMode(c.cfg),curriculumFocus:aiPrepInitialSelection(c),lockedFields:[]}};App.ui.f.aiPreparation=prep}
 else {
  prep.open=true;
  if(fixedTarget){
   if(!prep.values.target)prep.general=prep.values;
   prep.values={...prep.values,target:fixedTarget,scope:fixedTarget.scope,lockedFields:[],instruction:fixedTarget.instruction||''};
  }else{
   if(prep.values.target){prep.values=prep.general||{curriculumFocus:aiPrepInitialSelection(c),knowledgeMode:workshopMode(c.cfg),knowledgeSourceIds:c.cfg.knowledgeSourceIds||[]};delete prep.general}
   switchPlanScope(prep,scope);
  }
 }
 prep.plan??={count:'',minutes:''};
 prep.sourcesOnly=false;return prep;
}
function switchPlanScope(prep,scope){
 const v=prep.values;
 if(scope===v.scope)return;
 prep.scopeNotes??={};if(v.scope)prep.scopeNotes[v.scope]=v.instruction;
 v.scope=scope;v.instruction=prep.scopeNotes[scope]||'';
}
function captureAiPreparation(form){
 const prep=App.ui.f.aiPreparation;if(!form||!prep)return;
 const d=UI.formData(form),focusKeys=['competencyIds','conceptIds','learningObjectiveIds','curriculumCriterionIds'];
 const target=prep.values.target||null;
 if(!target&&!prep.sourcesOnly){
  if(form.elements.targetCount){prep.plan.count=form.elements.targetCount.value;prep.plan.minutes=form.elements.planMinutes.value}
  if(d.scope&&d.scope!==prep.values.scope){prep.values.instruction=d.instruction;switchPlanScope(prep,d.scope);d.instruction=prep.values.instruction}
 }
 prep.values={...prep.values,scope:target?.scope||d.scope||'FULL',target,instruction:String(d.instruction||''),knowledgeMode:target?prep.values.knowledgeMode||'HYBRID':d.knowledgeMode||'HYBRID',
  knowledgeSourceIds:target?[...(prep.values.knowledgeSourceIds||[])]:readSelectedSources(form,d.knowledgeMode),
  curriculumFocus:target?prep.values.curriculumFocus||aiPrepInitialSelection(CR()):Object.fromEntries(focusKeys.map(key=>[key,Object.keys(d).filter(field=>field.startsWith(`focus_${key}_`)&&d[field]===true).map(field=>field.slice(`focus_${key}_`.length))])),
  lockedFields:target?[]:[['lock_title','title'],['lock_rubric','rubricCriteria'],['lock_phases','phases'],['lock_hints','hintsPolicy']].filter(([name])=>d[name]===true).map(([,field])=>field),
  filters:Object.fromEntries([...form.querySelectorAll('[data-filter-group]')].map(input=>[input.dataset.filterGroup,input.value]))};
}
function readSelectedSources(form,mode){
 if(mode==='AI_ONLY')return [];
 return Array.from(form.querySelectorAll('input[name^="source_"]:checked:enabled'),el=>el.name.slice(7));
}
function validSources(values,rows){
 if(values.knowledgeMode==='AI_ONLY')return true;
 if(values.knowledgeMode==='STRICT_DOCS'&&!values.knowledgeSourceIds?.length){
  UI.toast('Selecciona al menos una fuente para usar solo documentos.','warn');
  return false;
 }
 const allowed=new Set(rows.filter(r=>r.sourceStatus!=='ARCHIVED').map(r=>r.id));
 if(values.knowledgeSourceIds?.some(id=>!allowed.has(id))){
  UI.toast('Una fuente dejó de estar disponible. Actualiza la lista y revisa la selección.','warn');
  return false;
 }
 return true;
}
const sourceModes=[
 ['STRICT_DOCS','book','Mis fuentes','Usar solo las lecturas y los casos seleccionados.'],
 ['AI_ONLY','spark','Solo IA','Trabajar con conocimiento general, sin consultar documentos.'],
 ['HYBRID','layers','Mixto','Combinar las fuentes con ejemplos y explicaciones generales.']
];
function sourceChoices(mode,selected,available){
 const active=sourceModes.find(([id])=>id===mode)||sourceModes[2];
 const scope=mode==='AI_ONLY'?'Sin recuperación documental. Los textos que ya escribiste o importaste permanecen en el taller.':
  mode==='STRICT_DOCS'?'Elige al menos un documento. El tutor se ceñirá a las fuentes que autorices.':
  'El tutor podrá complementar el material seleccionado con conocimiento general.';
 return `<div class="d7-source-picker"><div class="d7-row"><h2>¿En qué debe apoyarse?</h2>
   <details><summary>¿Qué me recomienda Daniela?</summary><p>${available?'Si necesitas evaluar una lectura concreta, elige Mis fuentes. Para ampliar con ejemplos externos, elige Mixto.':'Si todavía no tienes documentos, puedes empezar con Solo IA o añadir una lectura al curso.'}</p></details></div>
  <div class="d7-source-options" role="group" aria-label="Uso de fuentes">${sourceModes.map(([id,icon,label,desc])=>`<button type="button" data-act="crSourceMode" data-mode="${id}" aria-pressed="${mode===id}">
    ${UI.i(icon,20)}<b>${label}${mode===id?' ✓':''}</b><span>${desc}</span></button>`).join('')}</div>
  <p>El borrador conserva el contenido ya escrito. Las fuentes del curso se comparten desde el repositorio.</p>
  <div class="d7-source-scope" role="status"><b>Para este taller · ${active[2]} · <span data-count>${mode==='AI_ONLY'?0:selected}</span> documentos</b>
   <div>${scope}</div>${mode==='AI_ONLY'?'<small>Para consultar archivos, cambia a Mis fuentes o Mixto.</small>':''}</div>
 </div>`;
}
App.act('crSourceMode',el=>{
 const form=el.closest('form'),prep=App.ui.f.aiPreparation;
 if(!form||!prep?.open||prep.generating||prep.key!==aiPrepContextKey(CR())||prep.values.target)return;
 const mode=el.dataset.mode;
 if(!sourceModes.some(([key])=>key===mode))return;
 const select=form.elements.knowledgeMode;
 select.value=mode;
 select.dispatchEvent(new Event('change',{bubbles:true}));
 authoringPrepForm()?.querySelector(`[data-mode="${mode}"]`)?.focus({preventScroll:true});
});
function renderAiPreparation(c,prep){
 const sec=Q.section(c.sectionId)||Q.sectionOfTeacher(),subj=sec?Q.subject(sec.subjectId):null,state=S(),values=prep.values||{},focus=values.curriculumFocus||aiPrepInitialSelection(c),target=values.target||null;
 const planning=!prep.sourcesOnly&&fullPlan(values);
 const sections=[['purpose','Propósito y currículo'],['sources','Fuentes'],['design','Diseño y evaluación'],['generate',planning?'Planificar preguntas':'Revisar y generar']],activeIndex=Math.max(0,sections.findIndex(([key])=>key===prep.tab));
 const scope=App.authoringCurriculumCatalog()||{};
 const catalogs=[['competencyIds','Competencias',scope.competencies||[],row=>row.name],['conceptIds','Conceptos',scope.concepts||[],row=>row.name||row.text],
  ['learningObjectiveIds','Objetivos de aprendizaje',scope.objectives||[],row=>row.text],['curriculumCriterionIds','Criterios de logro curriculares',scope.criteria||[],row=>row.text]];
 const catalogFor=(rows)=>rows.filter(row=>row.subjectId===subj?.id);
 const focusList=([key,label,rows,nameOf])=>{const items=catalogFor(rows);return `<fieldset class="ai-prep-options"><legend>${e(label)} <span class="tag gr">${(focus[key]||[]).length}</span></legend><input class="in ai-prep-search" type="search" data-filter-group="curriculum-${key}" data-in="crAiPrepFilter" aria-label="Buscar ${e(label.toLowerCase())}" placeholder="Buscar en ${e(label.toLowerCase())}" value="${e(values.filters?.[`curriculum-${key}`]||'')}"><div class="ai-prep-option-list" data-filter-list="curriculum-${key}">${items.map(row=>{const name=nameOf(row)||'Elemento curricular';return `<label class="check ai-prep-option" data-search-item="${e(String(name).toLocaleLowerCase())}"><input type="checkbox" name="focus_${key}_${e(row.id)}" data-in="crAiPrepCapture" ${focus[key]?.includes(row.id)?'checked':''} ${target?'disabled':''}><span>${e(name)}</span></label>`}).join('')||'<small class="mut">No hay elementos disponibles para esta asignatura.</small>'}</div></fieldset>`};
 const sourceRows=authorizedSources(c),selectedSources=new Set(values.knowledgeMode==='AI_ONLY'?[]:values.knowledgeSourceIds||[]),sourceError=App.ui.f.workshopSourcesError;
 const sourceList=sourceRows.map(row=>{const archived=row.sourceStatus==='ARCHIVED',name=row.title||row.name||row.reference||'Fuente sin título';return `<label class="ai-prep-source ai-prep-option" data-search-item="${e(String(name).toLocaleLowerCase())}"><input type="checkbox" name="source_${e(row.id)}" data-in="crAiPrepCapture" ${selectedSources.has(row.id)?'checked':''} ${archived||target?'disabled':''}><span class="grow"><b>${e(name)}</b><small>${e(sourceOwnerLabel(row))} · ${Number(row.chunkCount)||0} fragmentos${archived?' · Archivada':''}</small></span></label>`}).join('');
 const modeOptions=App.knowledge?.MODES||[['STRICT_DOCS','Exclusivo: usar fuentes seleccionadas'],['HYBRID','Mixto: fuentes y conocimiento general'],['AI_ONLY','Solo IA: sin consultar documentos']];
 const modeLabel=modeOptions.find(([key])=>key===(values.knowledgeMode||'HYBRID'))?.[1]||'Mixto';
 const rubric=c.cfg.rubricCriteria||[],phases=c.cfg.phases||[],questionCount=phases.reduce((sum,phase)=>sum+(phase.items||[]).length,0);
 const currentSelections=[...new Set(Object.values(focus).flat())].length;
 const tabNav=`<div class="ai-prep-tabs" role="tablist" aria-label="Pasos de preparación">${sections.map(([key,label],i)=>`<button type="button" role="tab" aria-selected="${prep.tab===key}" aria-controls="ai-prep-panel-${key}" id="ai-prep-tab-${key}" class="${prep.tab===key?'on':''}" data-act="crAiPrepTab" data-tab="${key}" data-testid="ai-prep-tab-${key}"><span>${i+1}</span>${e(label)}</button>`).join('')}</div>`;
 const panels=`
  <section id="ai-prep-panel-purpose" class="ai-prep-panel" role="tabpanel" aria-labelledby="ai-prep-tab-purpose" ${prep.tab==='purpose'?'':'hidden'}>
   <div class="ai-prep-intro"><h2>¿Qué quieres que aprenda el estudiante?</h2><p>Selecciona los elementos curriculares que orientarán el taller. Daniela los usa para distribuir las actividades; no es necesario marcar cada criterio en todas las preguntas.</p><span class="tag info">${currentSelections} selecciones curriculares</span></div>
   <div class="ai-prep-curriculum">${catalogs.map(focusList).join('')}</div>
   <p class="mut">Los criterios curriculares orientan el diseño. La rúbrica y sus ponderaciones se revisan en el paso de diseño.</p>
  </section>
  <section id="ai-prep-panel-sources" class="ai-prep-panel" role="tabpanel" aria-labelledby="ai-prep-tab-sources" ${prep.tab==='sources'?'':'hidden'}>
   ${prep.sourcesOnly?'':`<div class="ai-prep-intro"><h2>Fuentes para este taller</h2><p>Selecciona los documentos de ${e(subj?.name||'la asignatura')} que quieres consultar.</p></div>`}
   ${target?'':sourceChoices(values.knowledgeMode||'HYBRID',selectedSources.size,sourceRows.some(r=>r.sourceStatus!=='ARCHIVED'))}
   <div data-doc-options ${!target&&values.knowledgeMode==='AI_ONLY'?'hidden':''}>
   ${target?'':'<div class="d7-row"><p>Al añadir material se guarda en el curso. Selecciónalo para usarlo en este taller.</p><button type="button" class="btn btn-sec" data-act="crSourceUpload">Añadir material al curso</button></div>'}
   <div class="ai-prep-source-controls"><label class="field" ${!target?'hidden':''}><span>Cómo debe usar Daniela las fuentes</span><select class="in" name="knowledgeMode" data-chg="crAiPrepCapture" data-testid="ai-prep-knowledge-mode" ${target?'disabled':''}>${modeOptions.map(([key,label])=>`<option value="${e(key)}" ${key===(values.knowledgeMode||'HYBRID')?'selected':''}>${e(label)}</option>`).join('')}</select></label><button type="button" class="btn btn-sec" data-go="docente/knowledge" data-testid="ai-prep-open-repository">Abrir repositorio del curso</button>${UI.btn('Actualizar fuentes','crAiPrepReloadSources',{kind:'sec',size:'sm',dis:App.store.server.get(workshopSourcesCacheKey(c.draftId||null))?.status==='loading'})}</div>
   <input class="in ai-prep-search" type="search" data-filter-group="sources" data-in="crAiPrepFilter" aria-label="Buscar fuentes" placeholder="Buscar una fuente por título" value="${e(values.filters?.sources||'')}">
   <div class="ai-prep-source-list" data-filter-list="sources">${sourceList||'<div class="ai-prep-empty">Aún no hay fuentes para esta asignatura. Puedes continuar sin documentos o abrir el repositorio para añadir una.</div>'}</div>
   ${sourceError?UI.callout(`${e(sourceError)} ${UI.btn('Reintentar','crAiPrepReloadSources',{kind:'sec',size:'sm'})}`,'warn','alert'):''}
   </div>
   ${target?'<p class="mut">Fuentes y currículo son de solo lectura en una regeneración selectiva.</p>':''}
  </section>
  <section id="ai-prep-panel-design" class="ai-prep-panel" role="tabpanel" aria-labelledby="ai-prep-tab-design" ${prep.tab==='design'?'':'hidden'}>
   <div class="ai-prep-intro"><h2>Revisa el punto de partida</h2><p>Esta vista resume el borrador y mantiene sus reglas actuales. Puedes volver al editor completo para modificar cualquier parámetro antes de generar.</p></div>
   ${target?renderTargetSummary(c.cfg,target,{testId:'authoring-target-design'}):''}
   <div class="ai-prep-summary-grid"><div><small>Título actual</small><b>${e(c.title||'Aún sin definir')}</b></div><div><small>Objetivo del taller</small><b>${e(c.cfg.objective||'Aún sin definir')}</b></div><div><small>Evaluación</small><b>${e(c.cfg.evalMode||'Automática')} · ${rubric.length} criterios de rúbrica</b></div><div><small>Actividades actuales</small><b>${phases.length} fases · ${questionCount} preguntas</b></div><div><small>Fuentes seleccionadas</small><b>${selectedSources.size} · modo ${e(modeLabel)}</b></div><div><small>Asignatura y nivel</small><b>${e(subj?.name||'Materia')} · ${e(subj?.gradeLevel||'Nivel sin registrar')}</b></div></div>
   ${target?'<div class="callout info" data-testid="target-fixed-boundary"><b>Alcance fijado por la selección del editor.</b> El destino no puede cambiar en este paso. Los demás campos del borrador se conservan al aplicar.</div>':`<div class="card ai-prep-locks"><b>Campos que Daniela debe conservar</b><p class="mut">Los campos protegidos no se alterarán en la propuesta generada.</p><div class="ai-prep-lock-grid">${[['lock_title','title','Título'],['lock_rubric','rubricCriteria','Rúbrica'],['lock_phases','phases','Fases y preguntas'] ,['lock_hints','hintsPolicy','Pistas actuales']].map(([name,key,label])=>`<label class="check"><input type="checkbox" name="${name}" data-in="crAiPrepCapture" ${values.lockedFields?.includes(key)?'checked':''}> Proteger ${e(label)}</label>`).join('')}</div></div>`}
   <div class="row">${UI.btn('Abrir editor completo del taller','crAiPrepEditWorkshop',{kind:'sec',icon:'edit'})}<small class="mut">Volver al editor no guarda ni publica cambios.</small></div>
  </section>
  <section id="ai-prep-panel-generate" class="ai-prep-panel" role="tabpanel" aria-labelledby="ai-prep-tab-generate" ${prep.tab==='generate'?'':'hidden'}>
   ${target?renderTargetSummary(c.cfg,target,{testId:'authoring-target-summary'}):`<label class="field plan-scope"><span>Alcance de esta propuesta</span><select class="in" name="scope" id="cr-ai-scope" data-chg="crAiPrepCapture" data-testid="select-scope"><option value="FULL" ${values.scope==='FULL'?'selected':''}>Taller completo · título, actividades, pistas y rúbrica</option><option value="PHASES" ${values.scope==='PHASES'?'selected':''}>Fases y preguntas · conserva título y rúbrica</option><option value="HINTS" ${values.scope==='HINTS'?'selected':''}>Pistas · conserva preguntas y rúbrica</option><option value="RUBRIC" ${values.scope==='RUBRIC'?'selected':''}>Rúbrica · conserva título y actividades</option></select><small>Generar crea una propuesta para revisar; no aplica cambios ni publica el taller.</small></label>`}
   ${planning?planFields(c,prep,focus,phases,questionCount,modeLabel,selectedSources.size):`   <div class="ai-prep-intro"><h2>Define la orientación de Daniela</h2><p>La selección curricular ya indica qué evaluar. Aquí puedes añadir preferencias sobre el contexto, el enfoque o la forma de acompañar; no tienes que volver a escribir los objetivos seleccionados.</p></div>
   <label class="field"><span>Orientaciones para Daniela</span><textarea class="in" name="instruction" id="cr-ai-inst" rows="5" data-in="crAiPrepCapture" data-testid="textarea-instruction" placeholder="Ej.: Usa un caso cercano al curso. Empieza con una actividad de identificación y avanza gradualmente hacia la aplicación.">${e(values.instruction||'')}</textarea><small>Explica preferencias que no estén ya en los campos curriculares. Puedes dejarlo vacío si la selección basta.</small></label>
   <div class="row ai-prep-compose"><button type="button" class="btn btn-sec" data-act="crComposeInstruction" ${prep.composing?'disabled':''}>✍ Redactar una orientación con lo seleccionado</button><small class="mut">Daniela redacta un texto editable a partir del currículo, fuentes y configuración actuales.</small></div>
   <div id="cr-compose-response" data-testid="instruction-composer-response" aria-live="polite"></div>
   <div class="row ai-prep-context"><span><b>Curso:</b> ${e(subj?.name||'Materia')}</span><span><b>Nivel:</b> ${e(subj?.gradeLevel||'Sin configurar en el catálogo académico')}</span><span><b>Protección de consumo:</b> se verifica antes de generar</span></div>
   `}
  </section>`;
 const progress=prep.progress||null,progressBusy=!!prep.generating,progressTone=!progressBusy&&progress?.stage==='FAILED'?'warn':'info';
 const page=`<form id="cr-ai-preparation" data-ai-preparation="true" data-testid="ai-generate-modal" novalidate>${prep.sourcesOnly?`<div hidden>${tabNav}</div>`:tabNav}<div class="callout ${progressTone} ai-prep-progress" data-testid="authoring-generation-progress" role="status" aria-live="polite" aria-busy="${progressBusy}" ${progress?`data-stage="${e(progress.stage)}"`:''} ${progress?'':'hidden'}>${progressBusy?'<span class="authoring-generation-spinner" aria-hidden="true"></span>':''}<span data-role="message">${e(progress?.message||'Daniela está lista para procesar la solicitud.')}</span></div><div class="ai-prep-content" ${progressBusy?'inert':''}>${panels}</div><footer class="ai-prep-savebar">${prep.sourcesOnly?`<button type="button" class="btn btn-sec" data-act="crAiPrepClose">Cancelar</button>
   <span class="sp"></span><button type="button" class="btn btn-pri" data-act="crSourcesApply">Aplicar al borrador</button>`:`${planning&&prep.tab==='generate'?'<button type="button" class="btn btn-link" data-act="crPlanManual">Escribir a mano</button><span class="sp"></span><button type="button" class="btn btn-sec" data-act="crPlanChat">Conversar con Daniela</button>':`<button type="button" class="btn btn-sec" data-act="crAiPrepPrev"  ${activeIndex===0?'disabled':''}>Anterior</button><span class="ai-prep-step-label">Paso ${activeIndex+1} de ${sections.length} · ${e(sections[activeIndex][1])}</span><span class="sp"></span>`}${!target&&prep.tab==='sources'?'<button class="btn btn-sec" type="button" data-act="crSourcesApply">Aplicar fuentes al borrador</button>':''}${activeIndex<sections.length-1?`<button type="button" class="btn btn-pri" data-act="crAiPrepNext">Siguiente</button>`:`<button type="button" class="btn btn-pri" data-act="crAiPrepGenerate" data-testid="ai-prep-generate" ${prep.generating?'disabled':''}>${planning&&!prep.plan.count?'Delegar cantidad y generar':'Generar propuesta para revisar'}</button>`}`}</footer></form>`;
 if(prep.sourcesOnly)return UI.page('Fuentes del taller','Puedes escribir a mano en los tres modos. Esta elección orienta la asistencia y las consultas del tutor.',page,'',{className:'authoring-ai-prep-page d7-library',banner:false});
 if(planning&&prep.tab==='generate'){
  const locked=prep.generating||App.ui.f.crSending;
  const route=(dest,label,disabled=false)=>`<button type="button" class="${['editor','review','publish'].includes(dest)?'step':'btn btn-sm btn-sec'}" data-act="crPlanNavigate" data-dest="${dest}" ${locked||disabled?'disabled':''}>${label}</button>`;
  return `<div class="d7 authoring-ai-prep-page r9-planning">
    <header class="d7-bar d7-row"><strong class="grow">${e(sec?Q.secName(sec):subj?.name||'Taller')}</strong>
     <small role="status">${c.draftId?'Borrador · r'+Number(c.revision):'Taller nuevo'}${App.ui.f.crDirty?' · Sin guardar':''}</small>
     ${route('save','Guardar')}${route('exit','Guardar y salir')}
     ${UI.btn('Volver al editor','crAiPrepClose',{kind:'sec',size:'sm'})}</header>
    <nav class="stepper d7-steps" aria-label="Ciclo del taller"><span class="step on" aria-current="step"><i>1</i>Preparar</span>
     ${route('editor','<i>2</i>Construir')}${route('review','<i>3</i>Revisar')}${route('publish','<i>4</i>Publicar',!ready())}</nav>
    ${generationDiagnosticPanel(c)}${page}${creatorActionProgress()}
    <small>Plan temporal de esta sesión. Guardar conserva el taller. Solo se genera una propuesta cuando la solicitas.</small>
   </div>`;
 }
 return UI.page('Asistente de autoría IA','Puedes cambiar de sección sin perder tus notas. El plan es temporal. Generar guarda el borrador y deja la propuesta para revisión.',generationDiagnosticPanel(c)+page+creatorActionProgress(),UI.btn('Volver al editor','crAiPrepClose',{kind:'sec'}),{className:'authoring-ai-prep-page',banner:false});
}
function authoringPrepForm(){return document.querySelector('#cr-ai-preparation')}
function filterAiPreparation(form){
 if(!form)return;for(const input of form.querySelectorAll('[data-filter-group]')){const list=form.querySelector(`[data-filter-list="${CSS.escape(input.dataset.filterGroup)}"]`),needle=input.value.trim().toLocaleLowerCase();if(!list)continue;
  for(const option of list.querySelectorAll('[data-search-item]'))option.hidden=!!needle&&!option.dataset.searchItem.includes(needle);
 }
}
function restoreAiPreparationResponse(c){
 if(App.ui.f.aiPreparation?.tab!=='generate')return;
 const sec=Q.section(c.sectionId)||Q.sectionOfTeacher(),form=authoringPrepForm(),request=instructionComposeRequest(form,sec?.subjectId,c);
 const owner=captureCreatorWorkspaceContext(c),prep=App.ui.f.aiPreparation;
 if(prep.composing)return;
 if(!request)return;const storageKey=instructionComposeStorageKey(request),restore=result=>requestAnimationFrame(()=>{
  if(!creatorWorkspaceContextIsCurrent(owner)||App.ui.f.aiPreparation!==prep||prep.composing||!result?.content)return;const activeForm=authoringPrepForm();if(!activeForm)return;
  const current=instructionComposeRequest(activeForm,sec?.subjectId,CR()),currentStamp=current?instructionComposeStamp(current):'',savedStamp=result.requestStamp||sessionStorage.getItem(`${storageKey}.stamp`);
  const targetBound=!!current&&instructionComposeTargetMatches(result.composeTarget,current);
  const instruction=activeForm.querySelector('#cr-ai-inst');
  if(targetBound&&savedStamp===currentStamp&&instruction&&!instruction.value&&result.currentInstruction){instruction.value=result.currentInstruction.split('\n').filter(line=>line!==planLine(prep?.plan)).join('\n');instruction.dispatchEvent(new Event('input',{bubbles:true}))}
  showInstructionComposeResult(activeForm,result,instruction?.value,{stale:!targetBound||!savedStamp||savedStamp!==currentStamp,unverifiedTarget:!result.composeTarget});
 });
 const legacyStorageKey=`andina.authoring.instruction.${request.subjectId}.${request.draftId||'new'}`;
 try{
  const unsaved=sessionStorage.getItem(`${storageKey}.unsaved`);
  if(unsaved)restore(JSON.parse(unsaved));
  const artifactId=sessionStorage.getItem(storageKey)||(request.draftId&&sessionStorage.getItem(legacyStorageKey));
  if(artifactId)App.api.get(`/api/v1/authoring/instruction-responses/${encodeURIComponent(artifactId)}`).then(restore).catch(()=>{
   sessionStorage.removeItem(storageKey);if(legacyStorageKey!==storageKey)sessionStorage.removeItem(legacyStorageKey);
  });
 }catch{}
}
App.act('crOpenAiModal',el=>{init();if(!beginAuthoring(CR(),"AI"))return;const prep=ensureAiPreparation(CR(),(el&&el.dataset&&el.dataset.scope)||'FULL');if(prep.returnFrom==='chat'){prep.tab='purpose';delete prep.returnFrom}App.refresh();restoreAiPreparationResponse(CR());requestAnimationFrame(()=>document.querySelector(`#ai-prep-tab-${CSS.escape(prep.tab)}`)?.focus())});
function openTargetedGeneration(target){
 const c=CR(),phase=targetPhase(c.cfg,target);if(!phase){UI.toast('La fase seleccionada ya no existe. Recarga el taller y vuelve a elegir el destino.','warn');return}
 if(target.scope==='ITEM'&&target.itemAction==='REPLACE'&&!targetItem(c.cfg,target)){UI.toast('La pregunta seleccionada ya no existe en esta fase. Recarga el taller y vuelve a elegirla.','warn');return}
 const summary=targetSummary(c.cfg,target),instruction=target.scope==='PHASES'
  ?`Regenera exclusivamente las preguntas de «${phase.name||summary.phaseName}». Conserva la cantidad actual (${summary.questionCount}), el objetivo, el título, la rúbrica y las demás fases.`
  :target.itemAction==='REPLACE'?`Regenera exclusivamente la pregunta seleccionada de «${phase.name||summary.phaseName}». Conserva su posición e identidad y no cambies las demás preguntas, fases, el título ni la rúbrica.`
   :`Añade exactamente una pregunta nueva al final de «${phase.name||summary.phaseName}». No reescribas las preguntas existentes, las demás fases, el título ni la rúbrica.`;
 target.instruction=instruction;const prep=ensureAiPreparation(c,target.scope,target);prep.tab='purpose';App.refresh();restoreAiPreparationResponse(CR());
 requestAnimationFrame(()=>document.querySelector('#ai-prep-tab-purpose')?.focus());
}
App.act('crRegenerateItem',el=>{init();const pi=Number(el.dataset.pi),ii=Number(el.dataset.ii),item=CR().cfg.phases?.[pi]?.items?.[ii];if(!item?.id){UI.toast('Esta pregunta no tiene una identidad estable para regenerarla. Guarda o recarga el borrador antes de continuar.','warn');return}openTargetedGeneration({scope:'ITEM',targetPhaseIndex:pi,itemAction:'REPLACE',targetItemId:item.id})});
App.act('crAddGeneratedItem',el=>{init();openTargetedGeneration({scope:'ITEM',targetPhaseIndex:Number(el.dataset.pi),itemAction:'ADD'})});
App.act('crRegeneratePhase',el=>{init();openTargetedGeneration({scope:'PHASES',targetPhaseIndex:Number(el.dataset.pi)})});
App.act('crAiPrepCapture',el=>{
 const form=el.closest('form');captureAiPreparation(form);
 const prep=App.ui.f.aiPreparation;
 if(!prep?.open||!form||prep.values.target)return;
 if(el.name==='scope'){App.refresh();authoringPrepForm()?.elements.scope?.focus();return}
 refreshPlan(form,prep);
 if(el.name==='knowledgeMode'){
  if(prep.sourcesOnly)App.refresh();
  else{
   const mode=prep.values.knowledgeMode;
   const picker=form.querySelector('.d7-source-picker');
   if(mode==='AI_ONLY')form.querySelectorAll('input[name^="source_"]').forEach(field=>field.checked=false);
    const docs=form.querySelector('[data-doc-options]');if(docs)docs.hidden=mode==='AI_ONLY';
   if(picker)picker.outerHTML=sourceChoices(mode,prep.values.knowledgeSourceIds.length,authorizedSources(CR()).some(r=>r.sourceStatus!=='ARCHIVED'));
  }
 }else if(el.name?.startsWith('source_')){
  const count=form.querySelector('[data-count]');
  if(count)count.textContent=String(prep.values.knowledgeSourceIds.length);
 }
});
App.act('crAiPrepFilter',el=>{captureAiPreparation(el.closest('form'));filterAiPreparation(el.closest('form'))});
function changePreparationTab(el,offset=0){
 const tabs=['purpose','sources','design','generate'],prep=App.ui.f.aiPreparation;
 if(!prep?.open||prep.generating||prep.key!==aiPrepContextKey(CR()))return;
 captureAiPreparation(el.closest('form'));
 const next=offset?tabs[tabs.indexOf(prep.tab)+offset]:el.dataset.tab;
 if(!tabs.includes(next))return;
 prep.tab=next;
 if(next==='generate')syncPlanObjective(CR(),prep);
 App.refresh();
 if(next==='generate')restoreAiPreparationResponse(CR());
 requestAnimationFrame(()=>document.getElementById('ai-prep-tab-'+next)?.focus());
}
App.act('crAiPrepTab',el=>changePreparationTab(el));
App.act('crAiPrepNext',el=>changePreparationTab(el,1));
App.act('crAiPrepPrev',el=>changePreparationTab(el,-1));
App.act('crAiPrepClose',el=>{
 const form=el.closest('form')||authoringPrepForm(),prep=App.ui.f.aiPreparation;
 captureAiPreparation(form);
 if(prep){
  if(prep.sourcesOnly)App.ui.f.aiPreparation=prep.previous;
  prep.open=false;
 }
 App.refresh();
});
App.act('crAiPrepEditWorkshop',el=>{captureAiPreparation(el.closest('form'));if(App.ui.f.aiPreparation)App.ui.f.aiPreparation.open=false;CR().step='proposal';App.refresh()});
App.act('crAiPrepReloadSources',async el=>{captureAiPreparation(el?.closest('form')||authoringPrepForm());await loadWorkshopSources(true,CR().draftId||null);App.refresh()});
App.act('crCheckGeneration',async()=>{
 const c=CR(),id=c.pendingGenerationOperationId,owner=captureCreatorContext();
 if(!id||App.ui.f.crCheckingOperation||App.ui.f.crPollLost!==id)return;
 App.ui.f.crCheckingOperation=true;
 try{await recoverLatestAuthoringOperation(c.draftId,id)}
 finally{
  if(creatorContextIsCurrent(owner)){
   delete App.ui.f.crCheckingOperation;
   if(!CR().pendingGenerationOperationId){
    delete App.ui.f.crPollLost;
    if(App.ui.f.aiPreparation)delete App.ui.f.aiPreparation.progress;
   }
   if(!App.ui.modal)App.refresh();
  }
 }
});
App.act('crAiPrepGenerate',async el=>{
 const form=el.closest('form'),c=CR(),prep=App.ui.f.aiPreparation;if(!form||!prep||prep.generating||prep.composing||App.ui.f.crSending)return;captureAiPreparation(form);
 if(c.pendingGenerationOperationId){
  if(App.ui.f.crPollLost===c.pendingGenerationOperationId)return App.acts.crCheckGeneration();
  UI.toast('Ya hay una generación en curso. Consulta su progreso antes de iniciar otra.','info');return;
 }
 const values=prep.values,instruction=preparedInstruction(values.instruction,fullPlan(values)?prep.plan:null)||'Genera una propuesta curricular estructurada y desafiante';
 if(!planReady(c,prep,form))return;
 const lockedFields=values.lockedFields||[];prep.generating=true;prep.progress={stage:'QUEUED',message:'Guardando el borrador y preparando la solicitud…'};el.disabled=true;const progress=document.querySelector('[data-testid="authoring-generation-progress"]');if(progress){progress.hidden=false;progress.querySelector('[data-role="message"]').textContent=prep.progress.message;progress.dataset.stage='QUEUED'}
 if(!values.target)applyPlanContext(values);
 try{await executeAiGeneration({scope:values.scope||'FULL',instruction,lockedFields,target:values.target||null})}
 finally{
  prep.generating=false;
  if(el.isConnected)el.disabled=false;
  else if(App.ui.f.aiPreparation===prep&&prep.open&&document.querySelector('#cr-ai-preparation'))App.refresh();
 }
});
document.addEventListener('keydown',ev=>{if(ev.key==='Escape'&&!ev.defaultPrevented&&!App.ui.modal&&document.querySelector('#cr-ai-preparation')){ev.preventDefault();App.acts.crAiPrepClose?.(document.querySelector('#cr-ai-preparation'))}});

function instructionComposeStorageKey(request){const boundary={context:creatorContextKey(CR()),subjectId:request.subjectId,draftId:request.draftId||null,revision:request.expectedRevision||null,
 scope:request.scope||'FULL',phaseIndex:request.targetPhaseIndex??null,itemAction:request.itemAction||null,itemId:request.targetItemId||null};
 return `andina.authoring.instruction.${encodeURIComponent(JSON.stringify(boundary))}`}
function instructionComposeTargetMatches(target,request){
 if(!target||target.scope!==(request.scope||'FULL')||(target.draftId||null)!==(request.draftId||null)
  ||(target.baseRevision??null)!==(request.expectedRevision??null))return false;
 if(request.targetPhaseIndex===undefined)return !target.target;
 const actual=target.target;if(!actual||Number(actual.phaseIndex)!==Number(request.targetPhaseIndex))return false;
 if(request.scope==='ITEM')return actual.itemAction===request.itemAction
  &&(request.itemAction!=='REPLACE'||actual.itemId===request.targetItemId);
 return true;
}
function instructionComposeStamp(request){return JSON.stringify({subjectId:request.subjectId,draftId:request.draftId||null,revision:request.expectedRevision||null,
 currentInstruction:request.currentInstruction,scope:request.scope,targetPhaseIndex:request.targetPhaseIndex??null,itemAction:request.itemAction||null,targetItemId:request.targetItemId||null,
 lockedFields:request.lockedFields,curriculumSelection:request.curriculumSelection,currentConfig:request.currentConfig})}
function instructionComposeRequest(form,subjectId,creator=CR()){
 if(!form||!subjectId)return null;
 const d=UI.formData(form),readFocus=key=>Object.keys(d).filter(field=>field.startsWith(`focus_${key}_`)&&d[field]===true).map(field=>field.slice(`focus_${key}_`.length));
 const selection={competencyIds:readFocus('competencyIds'),conceptIds:readFocus('conceptIds'),learningObjectiveIds:readFocus('learningObjectiveIds'),curriculumCriterionIds:readFocus('curriculumCriterionIds')};
 const target=App.ui.f.aiPreparation?.values?.target||null,scope=target?.scope||d.scope||App.ui.f.aiPreparation?.values?.scope||'FULL',lockedFields=[];
 if(!target){if(d.lock_title)lockedFields.push('title');if(d.lock_rubric)lockedFields.push('rubricCriteria');if(d.lock_phases)lockedFields.push('phases');if(d.lock_hints)lockedFields.push('hintsPolicy')}
 const knowledgeSourceIds=target?creator.cfg.knowledgeSourceIds||[]:readSelectedSources(form,d.knowledgeMode);
 const config=apiConfigFromEditor({...U.clone(creator.cfg),knowledgeSourceIds,knowledgeMode:d.knowledgeMode||creator.cfg.knowledgeMode||'HYBRID',curriculumFocus:selection});
 const configFields=['objective','prerequisites','outOfScope','interactionPolicy','explainWhen','hintsPolicy','feedbackPolicy','adaptationPolicy','evidencesToCollect','recheckExercise','achievementCriterion','evalMode','rubricCriteria','knowledgeSourceIds','knowledgeMode'];
 const currentConfig=Object.fromEntries(configFields.filter(key=>config[key]!==undefined).map(key=>[key,config[key]]));
 const request={subjectId,currentInstruction:preparedInstruction(d.instruction,scope==='FULL'&&!target?planFor(creator):null),currentConfig:{title:creator.title||'',...currentConfig,language:contentLanguage(creator.cfg)},scope,lockedFields,curriculumSelection:selection};
 if(creator.draftId){request.draftId=creator.draftId;request.expectedRevision=creator.revision}
 if(target){request.targetPhaseIndex=Number(target.targetPhaseIndex);if(target.scope==='ITEM'){request.itemAction=target.itemAction;if(target.itemAction==='REPLACE')request.targetItemId=target.targetItemId}}
 return request;
}
function showInstructionComposeResult(form,result,baseline,{stale=false,unverifiedTarget=false}={}){
 if(!form)return;
 const panel=form.querySelector('#cr-compose-response');if(!panel)return;
 panel.replaceChildren();if(result.message){const status=document.createElement('p');status.className='mut';status.setAttribute('role','status');status.setAttribute('aria-live','polite');status.textContent=result.message;panel.append(status)}
 if(result.content){
  if(result.persistenceState==='UNSAVED'){const recovery=document.createElement('p');recovery.className='callout warn';recovery.textContent='No se pudo guardar esta respuesta en el servidor. Quedó una copia temporal en esta pestaña; cópiala antes de cerrar el navegador.';panel.append(recovery)}
  const meta=document.createElement('small');meta.className='mut';meta.textContent=[result.provider,result.model,result.finishReason?`terminación: ${result.finishReason}`:null,`${result.outputTokens??'—'} / ${result.requestedOutputTokens||'—'} tokens`].filter(Boolean).join(' · ');panel.append(meta);
  const output=document.createElement('textarea');output.readOnly=true;output.rows=12;output.setAttribute('aria-label','Respuesta original de DeepSeek');output.dataset.testid='textarea-llm-original';output.style.cssText='width:100%;min-height:220px;max-height:42vh;resize:vertical;white-space:pre-wrap;margin-top:8px';output.value=result.content;panel.append(output);
  const actions=document.createElement('div');actions.className='row';actions.style.cssText='display:flex;gap:8px;flex-wrap:wrap;margin-top:8px';
  const use=document.createElement('button');use.type='button';use.className='btn btn-sm btn-pri';use.textContent=result.contentState==='PARTIAL'?'Usar el fragmento recibido':stale?'Usar respuesta anterior':'Usar respuesta en la instrucción';
  const prep=App.ui.f.aiPreparation,full=prep&&fullPlan(prep.values),signature=full?planSignature(CR(),prep):null;
  use.addEventListener('click',()=>{const textarea=form.querySelector('#cr-ai-inst');if(!textarea||!form.isConnected)return;
   if(full&&(stale||signature!==planSignature(CR(),prep))){UI.toast('El plan cambió. Puedes copiar la sugerencia o pedir otra.','warn');return}
   const apply=()=>{textarea.value=result.content;textarea.dispatchEvent(new Event('input',{bubbles:true}));if(full){prep.plan.reviewed=signature;refreshPlan(form,prep)}textarea.focus()};
   if(stale)UI.confirm('Esta respuesta se generó con otra selección o instrucción. ¿Quieres aplicarla de todos modos?',apply,{title:'Usar respuesta anterior',ok:'Usar respuesta'});
   else if(textarea.value!==baseline)UI.confirm('La instrucción cambió mientras se generaba la respuesta. ¿Quieres reemplazar la versión editada por el texto recibido de DeepSeek?',apply,{title:'Reemplazar la instrucción',ok:'Reemplazar'});else apply()});actions.append(use);
  const copy=document.createElement('button');copy.type='button';copy.className='btn btn-sm btn-sec';copy.textContent='Copiar respuesta';copy.addEventListener('click',async()=>{try{await navigator.clipboard.writeText(result.content);UI.toast('Respuesta copiada.','ok')}catch{output.focus();output.select();UI.toast('Seleccioné el texto para que puedas copiarlo.','warn')}});actions.append(copy);
  if(full){
   if(stale)use.remove();
   const discard=document.createElement('button');discard.className='btn btn-sm btn-sec';discard.type='button';discard.textContent='Descartar sugerencia';
   discard.onclick=()=>{panel.replaceChildren();form.querySelector('#cr-ai-inst')?.focus();const key=instructionComposeStorageKey(instructionComposeRequest(form,sectionSubject(),CR()));try{for(const suffix of ['','.stamp','.unsaved'])sessionStorage.removeItem(key+suffix)}catch{}};
   actions.append(discard);
  }
  if(result.contentState==='PARTIAL'||stale){const again=document.createElement('button');again.type='button';again.className='btn btn-sm btn-sec';again.textContent=stale?'Redactar con el contexto actual':'Generar una versión nueva';again.addEventListener('click',()=>{delete form.dataset.composeRequestId;delete form.dataset.composeStamp;form.querySelector('[data-act="crComposeInstruction"]')?.click()});actions.append(again)}
  panel.append(actions);
  if(stale){const warning=document.createElement('p');warning.className='callout warn';warning.textContent=unverifiedTarget
   ?'No se pudo verificar el alcance y destino de esta respuesta guardada. Se conserva para leerla o copiarla; no se considera vigente para esta pregunta o fase.'
   :'El destino, la revisión o el contexto de esta respuesta no coincide con el actual. No se aplicó; puedes pedir otra con el contexto actual.';panel.append(warning)}
 }else if(result.status==='UNAVAILABLE'&&result.reasonCode){const retry=document.createElement('button');retry.type='button';retry.className='btn btn-sm btn-sec';retry.textContent='Reintentar';retry.addEventListener('click',()=>form.querySelector('[data-act="crComposeInstruction"]')?.click());panel.append(retry)}
}
App.act('crComposeInstruction',async el=>{
 const form=el.closest('form'),c=CR(),subj=sectionSubject();if(!form||!subj)return;
 const prep=App.ui.f.aiPreparation;if(prep?.composing)return;captureAiPreparation(form);
 if(!planReady(c,prep,form,true))return;
 const owner=captureCreatorWorkspaceContext(c);
 const request=instructionComposeRequest(form,subj,c);if(!request)return;if(prep)prep.composing=true;
 const currentInstruction=request.currentInstruction,stamp=instructionComposeStamp(request);
 if(form.dataset.composeStamp!==stamp){form.dataset.composeStamp=stamp;form.dataset.composeRequestId=globalThis.crypto?.randomUUID?.()||`instruction-${Date.now()}`}
 request.requestId=prep.requestId=form.dataset.composeRequestId;const baseline=form.elements.instruction.value;el.disabled=true;
 setCreatorActionProgress('INSTRUCTION_COMPOSE','Redactando una orientación con el currículo y las fuentes seleccionadas…','Daniela está preparando tu orientación');
 try{
  const result=await App.api.post('/api/v1/authoring/compose-instruction',request,{timeout:150000});
  if(!creatorWorkspaceContextIsCurrent(owner)||App.ui.f.aiPreparation!==prep||prep.requestId!==request.requestId)return;
  const currentForm=authoringPrepForm();
   if(currentForm){captureAiPreparation(currentForm);const current=instructionComposeRequest(currentForm,subj,CR()),targetBound=!!current&&instructionComposeTargetMatches(result.composeTarget,current);
    showInstructionComposeResult(currentForm,result,baseline,{stale:!targetBound||instructionComposeStamp(current)!==stamp,unverifiedTarget:!result.composeTarget});
   // A confirmed terminal failure has no saved artifact; a manual retry needs a new quota reservation.
   // Transport failures stay in catch and retain the request ID for safe recovery.
   if(result.status==='UNAVAILABLE'){delete currentForm.dataset.composeRequestId;delete currentForm.dataset.composeStamp}
   const currentInstructionField=currentForm.querySelector('#cr-ai-inst');if(currentInstructionField)currentInstructionField.focus();
  }
  try{const storageKey=instructionComposeStorageKey(request);if(result.artifactId){sessionStorage.setItem(storageKey,result.artifactId);sessionStorage.setItem(`${storageKey}.stamp`,stamp);sessionStorage.removeItem(`${storageKey}.unsaved`)}else if(result.content){sessionStorage.setItem(`${storageKey}.unsaved`,JSON.stringify({...result,requestStamp:stamp}))}}catch{}
 }catch(error){UI.toast(error.message||'No se recibió una respuesta. Conservé la instrucción anterior; puedes reintentar.','err')}
 finally{if(prep)prep.composing=false;if(!creatorWorkspaceContextIsCurrent(owner)||App.ui.f.aiPreparation!==prep||prep.requestId!==request.requestId)return;clearCreatorActionProgress();const currentButton=authoringPrepForm()?.querySelector('[data-act="crComposeInstruction"]');if(currentButton)currentButton.disabled=false;else if(el.isConnected)el.disabled=false}
});

function selectedCandidateSelection(){
 const fields=[...document.querySelectorAll('[data-testid="ai-candidate-modal"] [data-candidate-field]')];
 if(!fields.length)return null;
 const selected=fields.filter(field=>field.checked).map(field=>field.dataset.candidateField);
 const phaseField=fields.find(field=>field.dataset.candidateField==='phases');
 const questions=[...document.querySelectorAll('[data-testid="ai-candidate-modal"] [data-candidate-question]')];
 const selectedQuestions=questions.filter(question=>question.checked).map(question=>question.dataset.candidateQuestion);
 if(phaseField?.checked&&questions.length&&!selectedQuestions.length){UI.toast('Selecciona alguna pregunta o desmarca Fases y preguntas.','warn');return false}
 if(!phaseField?.checked&&selectedQuestions.length)selected.push('phases');
 if(!selected.length){UI.toast('Selecciona al menos un campo de la propuesta.','warn');return false}
 const op=CR().pendingOperation;
 const questionIds=questions.length&&selectedQuestions.length&&(!phaseField?.checked||selectedQuestions.length<questions.length)?selectedQuestions:undefined;
 if(op?.scope==='FULL'&&selected.length===fields.length&&!questionIds){
  for(const key of ['pedagogicalDesignVersion','pedagogicalReview'])if(Object.hasOwn(op.candidate||{},key))selected.push(key);
 }
 const teacherEdits={};
 for(const input of document.querySelectorAll('.d7-proposal textarea[data-edit-field],.d7-proposal textarea[data-edit-question]')){
  const {editField,editQuestion}=input.dataset;
  if(editField?!selected.includes(editField):!selectedQuestions.includes(editQuestion))continue;
  const text=input.value.trim();
  if(text===input.defaultValue.trim())continue;
  if(!text){input.focus();UI.toast('Completa el texto o desmarca el campo para conservar el valor actual.','warn');return false}
  if(editField)teacherEdits[editField]=text;
  else (teacherEdits.questions??=[]).push({id:editQuestion,text});
 }
 return {fields:selected,questionIds,...(Object.keys(teacherEdits).length?{teacherEdits}:{})};
}
async function applyCandidateToDraft(editTarget=null,acceptDependencyImpact=false,candidateModalOwner=null,selection=null){
 const op = CR().pendingOperation;
 if(!reviewStillCurrent(op,candidateModalOwner||App.ui.modal))return false;
 if (!op || !op.candidate) {
  UI.toast('No hay propuesta pendiente para aplicar', 'err');
  UI.close();
  return;
 }

 const target=targetFromOperation(op,CR()?.cfg||{}),dependencyImpact=op.progress?.dependencyImpact;
 if(op.scope==='FULL'&&CR().draftId&&(App.ui.f.crDirty||Number(CR().revision)!==Number(op.baseRevision))){
  UI.toast('La propuesta corresponde a una revisión anterior. Guarda o revisa los cambios antes de continuar.','warn');return false;
 }
 if(selection===null&&op.scope==='FULL')selection=selectedCandidateSelection();
 if(selection===null&&op.scope==='HINTS'&&CR().draftId){
  if(App.ui.f.crDirty||Number(CR().revision)!==Number(op.baseRevision)){
   UI.toast('El borrador cambió. Conserva tus cambios y revisa la propuesta antes de aplicar.','warn');return false;
  }
  const checked=document.querySelectorAll('[data-testid="ai-candidate-modal"] [data-hint-item]:checked');
  if(!checked.length){UI.toast('Marca al menos una pista nueva o elige Revisar después.','warn');return false}
  selection={hints:Array.from(checked,input=>({questionId:input.dataset.hintItem,index:Number(input.dataset.hintIndex)}))};
 }
 if(selection===false)return false;
 const selectedHints=selection?.hints;
 const selectedFields=selection?.fields,selectedQuestionIds=selection?.questionIds;
 let focusItemId=null;
 if(op.scope==='FULL'&&editTarget){
  const items=op.candidate.phases?.[editTarget.pi]?.items||[];
  const chosen=editTarget.ii===undefined?items:items.slice(editTarget.ii,editTarget.ii+1);
  const item=chosen.find(row=>!selectedQuestionIds||selectedQuestionIds.includes(row.id));
  if(!selectedFields?.includes('phases')||!item){
   UI.toast('Marca la pregunta de esta observación antes de aplicarla.','warn');return false;
  }
  focusItemId=item.id;
 }
 if(dependencyImpact?.requiresAcknowledgement&&!acceptDependencyImpact){
  const affected=targetImpactRows(CR().cfg,target,dependencyImpact),names=affected.map(row=>`${row.phaseName}: ${row.item?.question||row.item?.prompt||row.itemId}`);
  const detail=names.length?` Preguntas dependientes: ${names.join('; ')}.`:' Hay preguntas dependientes identificadas por el servidor.';
  const candidateModal=App.ui.modal;
  UI.confirm(`Este cambio puede afectar actividades que usan la pregunta o fase como prerrequisito/contexto.${detail} El sistema no las regenerará automáticamente. Confirma si quieres aplicar solo el destino y revisar después las dependencias.`,
   ()=>applyCandidateToDraft(editTarget,true,candidateModal,selection),{title:'Confirmar impacto en dependencias',ok:'Aplicar destino y revisar dependencias'});
  return;
 }
 const applyingId=App.ui.f.crApplyOperationId;
 if(applyingId){if(applyingId===op.id)return false;UI.toast('Ya se está aplicando otra propuesta. Espera a que termine.','warn');return false}
 const owner=captureCreatorContext(),source=U.clone(CR()),sourceFingerprint=stableJson([source.draftId,source.title,source.cfg,source.publication,source.revision]);
 const operationId=op.id,draftId=source.draftId,modalAtStart=App.ui.modal;
 App.ui.f.crApplyOperationId=operationId;
 const applyButtons=()=>document.querySelectorAll('[data-act="crApplyCandidate"],[data-act="crApplyCandidateEdit"],[data-act="crApplyCandidatePhaseSupport"]');
 applyButtons().forEach(button=>{button.disabled=true;button.setAttribute('aria-busy','true')});
 setCreatorActionProgress('CANDIDATE_APPLY','Aplicando la propuesta y confirmando la revisión guardada…','Daniela está actualizando el taller');
 const isCandidateModal=modal=>Boolean(modal&&String(modal.body||'').includes('data-testid="ai-candidate-modal"'));
 const closeCandidateModal=()=>{
  const candidateRoot=candidateModalOwner||(isCandidateModal(modalAtStart)?modalAtStart:isCandidateModal(modalAtStart?.returnModal)?modalAtStart.returnModal:null);
  if(!candidateRoot)return;
  while(App.ui.modal&&(App.ui.modal===candidateRoot||App.ui.modal===modalAtStart||App.ui.modal?.returnModal===candidateRoot)){
   const current=App.ui.modal;UI.close(true);if(App.ui.modal===current)break;
  }
 };
 const rememberReceipt=(receipt,draft,confirmed=true)=>{
  const receiptRevision=Number(receipt?.appliedRevision),hasExactReceipt=Number.isInteger(receiptRevision)&&receiptRevision>=0;
  if(!creatorContextIsCurrent(owner)||CR()?.draftId!==draftId){if(draft)rememberSavedCreatorDraft(source,draft);return false}
  deferredCandidateReviews.clear();
  const current=CR(),currentFingerprint=stableJson([current.draftId,current.title,current.cfg,current.publication,current.revision]);
  if(currentFingerprint!==sourceFingerprint){
   App.ui.f.crApplyReceipt={draftId,title:'La propuesta se aplicó, pero hay cambios locales pendientes',
    message:`La operación ${operationId} quedó aplicada${hasExactReceipt?` en la revisión ${receiptRevision}`:`; el borrador actual está en la revisión ${draft?.revision??'desconocida'}, pero no se pudo confirmar la revisión exacta de aplicación`}. Conservé los cambios locales; compara o recarga antes de guardar.`,operationId};
   App.ui.f.crDirty=true;App.refresh();return true;
  }
  App.mutate(state=>{
   const creator=state.creator;
   creator.cfg=editorConfigFromApi(draft?.config||creator.cfg);
   creator.title=draft?.title||creator.title;
   creator.publication=U.clone(draft?.publication||creator.publication||{});
   creator.revision=Number(draft?.revision)||creator.revision;
   creator.draftStatus=draft?.status||creator.draftStatus;
   creator.contentHash=draft?.contentHash||null;
   creator.approval=draft?.approval||null;
   creator.pedagogicalReviewState=draft?.pedagogicalReviewState||'MISSING';
   creator.lockedFields=[];creator.pendingOperation=null;creator.step='proposal';
  },true);
  App.ui.f.crDirty=false;
  if(App.ui.f.aiPreparation)App.ui.f.aiPreparation.open=false;
  App.ui.f.crApplyReceipt={draftId,title:confirmed?'Propuesta aplicada y guardada':hasExactReceipt?'Aplicación confirmada al recuperar la operación':'Aplicación guardada; recibo exacto pendiente',
   operationId,appliedRevision:hasExactReceipt?receiptRevision:null};
  App.store.save();closeCandidateModal();App.refresh();
  if(!editTarget)requestAnimationFrame(()=>document.querySelector('[data-testid="candidate-application-receipt"]')?.focus({preventScroll:true}));
  if(editTarget&&creatorContextIsCurrent(owner))requestAnimationFrame(()=>{
   if(!creatorContextIsCurrent(owner)||CR()?.draftId!==draftId)return;
   const phases=CR()?.cfg?.phases||[],target=targetFromOperation(op,CR()?.cfg||{});
   const phaseIndex=focusItemId?phases.findIndex(ph=>ph.items?.some(it=>it.id===focusItemId)):Number(editTarget.pi);
   const items=phases[phaseIndex]?.items||[];
   const targetItemId=focusItemId||(target?.itemAction==='REPLACE'?target.targetItemId:null);
   const itemIndex=targetItemId?items.findIndex(item=>item.id===targetItemId):Number(editTarget.ii);
   if(targetItemId&&itemIndex<0){UI.toast('Revisa la propuesta guardada para localizar la pregunta.','warn');return}
   const action=editTarget.openAct||'crEditItem',selector=`[data-act="${action}"][data-pi="${phaseIndex}"]${editTarget.ii===undefined?'':`[data-ii="${itemIndex}"]`}`;
   document.querySelector(selector)?.click();
  });
  return true;
 };
 try {
  if (App.api && typeof App.api.post === 'function' && draftId) {
   const applyRes = await App.api.post(`/api/v1/authoring/operations/${encodeURIComponent(op.id)}/apply`, {
    draftId,
    expectedRevision: op.baseRevision,
    ...(selection?.teacherEdits?{teacherEdits:selection.teacherEdits}:{}),
    ...(selectedHints?{selectedHints}:{}),
    ...(Array.isArray(selectedFields)?{selectedFields}:{}),
    ...(Array.isArray(selectedQuestionIds)?{selectedQuestionIds}:{}),
    ...(acceptDependencyImpact===true?{acceptDependencyImpact:true}:{})
   });

   if (applyRes && applyRes.draft) {
    if(!creatorContextIsCurrent(owner)||CR()?.draftId!==draftId){rememberSavedCreatorDraft(source,applyRes.draft);return false}
    rememberReceipt(applyRes.applicationReceipt||null,applyRes.draft,true);
    return;
   }
   throw new Error('El servidor no confirmó el borrador aplicado. La propuesta permanece disponible para recuperarla.');
  }

  if(target||selectedHints||selectedFields)throw new Error('La regeneración selectiva requiere una aplicación persistida por servidor. El borrador local no se modificó.');
  App.mutate(s=>{
   const current=s.creator;
   mergeCandidateIntoEditor(current,editorConfigFromApi(op.candidate),op.scope);
   current.pendingOperation=null;
   current.step='proposal';
  },true);
  if(!creatorContextIsCurrent(owner))return false;
  if(App.ui.f.aiPreparation)App.ui.f.aiPreparation.open=false;
  App.ui.f.crDirty=true;
  App.ui.f.crApplyReceipt={draftId,title:'Propuesta aplicada al editor local',message:'Estos cambios todavía no se guardan en el servidor. Usa «Guardar borrador» para conservarlos.',operationId};
  closeCandidateModal();App.refresh();
 } catch (err) {
  console.error('Error aplicando candidato:', err);
  if(creatorContextIsCurrent(owner)&&draftId&&App.api&&typeof App.api.get==='function'){
   try{
    const operationResult=await App.api.get(`/api/v1/authoring/operations/${encodeURIComponent(operationId)}`),receipt=operationResult?.operation?.applicationReceipt;
    if(receipt?.operationId===operationId&&receipt.draftId===draftId&&Number.isInteger(Number(receipt.appliedRevision))){
     if(op.scope==='FULL'&&(receipt.teacherEditsHash||selection?.teacherEdits)){
      const bytes=new TextEncoder().encode(stableJson(selection?.teacherEdits||{}));
      const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),n=>n.toString(16).padStart(2,'0')).join('');
      const previous=operationResult.operation.progress?.candidateApplySelection?.selection;
      const requested=selectedQuestionIds?{fields:[...selectedFields].sort(),questionIds:[...selectedQuestionIds].sort()}:[...(selectedFields||[])].sort();
      if(receipt.teacherEditsHash!==digest||stableJson(previous)!==stableJson(requested)){
       UI.toast('La selección guardada es distinta. Abre el borrador para comparar las dos versiones.','warn');return false;
      }
     }
     if(op.scope==='HINTS'){
      const keys=rows=>(rows||[]).map(row=>JSON.stringify([row.questionId,row.index])).sort();
      if(stableJson(keys(receipt.selectedHints))!==stableJson(keys(selectedHints))){
       UI.toast('Otra selección ya se guardó. Vuelve a abrir el borrador para revisarla.','warn');return false;
      }
     }
     const draftResult=await App.api.get(`/api/v1/authoring/drafts/${encodeURIComponent(draftId)}`),currentDraft=draftResult?.draft;
     if(currentDraft?.id===draftId){rememberReceipt(receipt,currentDraft,false);return}
    }
   }catch{}
  }
  if(!creatorContextIsCurrent(owner))return;
  UI.toast(err.message || 'Error al aplicar candidato (posible conflicto de revisión)', 'err');
 } finally {
  if(creatorContextIsCurrent(owner)&&App.ui.f.crApplyOperationId===operationId){
   delete App.ui.f.crApplyOperationId;clearCreatorActionProgress();applyButtons().forEach(button=>{button.disabled=false;button.removeAttribute('aria-busy')});
  }
 }
}
App.act('crApplyCandidate',async()=>applyCandidateToDraft());
App.act('crApplyCandidateEdit',async el=>applyCandidateToDraft({pi:Number(el.dataset.pi),ii:Number(el.dataset.ii),openAct:el.dataset.openAct||'crEditItem'}));
App.act('crApplyCandidatePhaseSupport',async el=>applyCandidateToDraft({pi:Number(el.dataset.pi),openAct:el.dataset.openAct||'crPhaseSupport'}));

async function discardPendingCandidateDurably(){
 const source=CR(),op=source?.pendingOperation,draftId=source?.draftId,requestHash=op?.requestHash||op?.request_hash;
 if(!op?.candidate||!draftId||!requestHash){UI.toast('No se encontró una propuesta guardada que pueda descartarse.','warn');return false}
 if(typeof App.api?.post!=='function'||typeof App.api?.get!=='function')throw new Error('No hay conexión con el servicio para guardar el descarte. La propuesta sigue disponible.');
 const owner=captureCreatorContext(),operationId=op.id,expectedRevision=Number(source.revision);
 if(!Number.isInteger(expectedRevision)||expectedRevision<1)throw new Error('No se conoce la revisión actual del borrador. Recarga antes de descartar.');
 const requestMap=App.ui.f.crDispositionRequests||(App.ui.f.crDispositionRequests={});
 let request=requestMap[operationId];
 if(!request||request.draftId!==draftId||request.expectedRevision!==expectedRevision||request.requestHash!==requestHash){
  const requestId=globalThis.crypto?.randomUUID?.()||'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,char=>{const random=Math.random()*16|0;return(char==='x'?random:(random&3|8)).toString(16)});
  request=requestMap[operationId]={draftId,expectedRevision,requestHash,requestId};
 }
 const body={draftId,expectedRevision,decision:'DISCARDED',requestId:request.requestId,requestHash};
 const confirms=(result)=>result?.decision==='DISCARDED'&&result.operationId===operationId&&result.draftId===draftId&&result.requestHash===requestHash;
 let disposition;
 try{
  const result=await App.api.post(`/api/v1/authoring/operations/${encodeURIComponent(operationId)}/disposition`,body,{timeout:45000});
  disposition=result?.disposition;
  if(!confirms(disposition))throw new Error('El servidor no confirmó el descarte. La propuesta sigue disponible para reintentar.');
 }catch(error){
  try{
   const saved=(await App.api.get(`/api/v1/authoring/operations/${encodeURIComponent(operationId)}`,{timeout:45000}))?.operation?.progress?.candidateDisposition;
   if(confirms(saved)&&saved.requestId===request.requestId)disposition=saved;
  }catch{}
  if(!disposition)throw error;
 }
 if(!creatorContextIsCurrent(owner)||CR()?.draftId!==draftId||CR()?.pendingOperation?.id!==operationId)return true;
 deferredCandidateReviews.delete(candidateReviewKey(op));
 App.mutate(state=>{state.creator.pendingOperation=null},true);
 if(App.ui.f.aiPreparation)App.ui.f.aiPreparation.open=false;
 App.ui.f.crDispositionReceipt={draftId,operationId,decidedAt:disposition.decidedAt,
  message:'La propuesta ya no volverá a aparecer como pendiente. El borrador y el contenido guardado no cambiaron; consulta el historial o genera una nueva propuesta.'};
 delete requestMap[operationId];
 if(App.ui.modal?.confirmation){const confirmation=App.ui.modal,parent=confirmation.returnModal;UI.close(true);if(parent&&App.ui.modal===parent)UI.close(true)}
 else if(App.ui.modal)UI.close(true);
 App.store.save();App.refresh();
 requestAnimationFrame(()=>document.querySelector('[data-testid="candidate-disposition-receipt"]')?.focus({preventScroll:true}));
 UI.toast('Descarte guardado. El borrador permanece intacto.','ok');
 return true;
}
App.act('crRejectCandidate',()=>{
 const operation=CR()?.pendingOperation;
 const review=App.ui.modal;
 if(!reviewStillCurrent(operation,review))return;
 if(!operation?.candidate){UI.toast('No hay una propuesta pendiente para descartar.','info');return}
 UI.confirm(`Se descartará de forma permanente la propuesta «${e(operation.candidate.title||'Propuesta sin título')}». No se aplicará ni se modificará el borrador. La propuesta seguirá disponible en el historial solo para consulta.`,
  ()=>reviewStillCurrent(CR()?.pendingOperation,review)&&discardPendingCandidateDurably(),{title:'Descartar propuesta guardada',ok:'Descartar propuesta',danger:true});
});
App.act('crAddExample',el=>{
 const cfg=CR().cfg,phase=cfg.phases?.[Number(el.dataset.pi)];
 const sample=App.buildPhaseTemplate(cfg)?.[0]?.items?.[0];
 if(!sample||!phase)return;
 const item=U.clone(sample);item.id=freshItemId();
 App.mutate(()=>{phase.items=phase.items||[];phase.items.push(item)});
 UI.toast('Plantilla añadida. Completa el enunciado y su referencia.','ok');
});
App.act('crInsertPhaseTemplate',()=>{
 if((CR().cfg.phases||[]).some(p=>p.items?.length))return;
 App.mutate(s=>{const cfg=s.creator.cfg,previous=cfg.phases||[];
  const template=App.buildPhaseTemplate({...cfg,...(previous.length?{phaseNames:previous.map(p=>p.name)}:{})});
  cfg.phases=template.map((phase,i)=>({...previous[i],...phase}));
 });
 UI.toast('Plantilla incompleta insertada. Completa cada ejercicio y su referencia antes de revisarlo.','warn');
});
App.act('crInsertRubricTemplate',()=>{
 if(CR().cfg.rubricCriteria?.length)return;
 App.mutate(s=>{s.creator.cfg.rubricCriteria=App.defaultRubric(s.creator.cfg)});
 UI.toast('Rúbrica de ejemplo insertada para tu revisión.','info');
});
App.act('crAddPhase', () => {
 UI.modal({
  title: 'Añadir Nueva Fase',
  submit: 'Crear Fase',
  body: UI.field('Nombre de la fase', UI.input('name', `Fase ${(CR().cfg.phases || []).length + 1}`, { ph: 'Ej: Deducción, Práctica guiada...' })),
  onSubmit: d => {
   if (!d.name.trim()) return UI.toast('Indica un nombre para la fase', 'err') || false;
   App.ui.f.crSingle=false;
   App.mutate(s => {
    s.creator.cfg.phases = s.creator.cfg.phases || [];
    s.creator.cfg.phases.push({
     name: d.name.trim(),
     items: []
    });
   });
   UI.toast('Nueva fase añadida');
  }
 });
});
App.act('crEditPhase', el => {
 const pi = Number(el.dataset.pi);
 const ph = CR().cfg.phases?.[pi];
 if (!ph) return;
 UI.modal({
  title: `Editar Fase ${pi + 1}`,
  submit: 'Guardar',
  body: UI.field('Nombre de la fase', UI.input('name', ph.name)),
  onSubmit: d => {
   if (!d.name.trim()) return UI.toast('Indica un nombre para la fase', 'err') || false;
   App.mutate(s => {
    if (s.creator.cfg.phases?.[pi]) s.creator.cfg.phases[pi].name = d.name.trim();
   });
   UI.toast('Fase actualizada');
  }
 });
});
App.act('crDeletePhase', el => {
 const pi = Number(el.dataset.pi);
 if ((CR().cfg.phases || []).length <= 1) return UI.toast('El taller debe tener al menos una fase', 'err');
 if (!confirm(`¿Eliminar la Fase ${pi + 1} y todas sus preguntas?`)) return;
 App.mutate(s => {
  s.creator.cfg.phases.splice(pi, 1);
 });
 UI.toast('Fase eliminada');
});
App.act('crMovePhase', el => {
 const pi = Number(el.dataset.pi);
 const dir = Number(el.dataset.dir);
 const target = pi + dir;
 App.mutate(s => {
  const arr = s.creator.cfg.phases;
  if (!arr || target < 0 || target >= arr.length) return;
  const temp = arr[pi];
  arr[pi] = arr[target];
  arr[target] = temp;
 });
});
function returnToQuestion(pi,ii){
 requestAnimationFrame(()=>{
  const card=document.querySelector(`[data-testid="question-card-${pi}-${ii}"]`);
  if(card&&card.getClientRects().length){
   card.focus({preventScroll:true});card.scrollIntoView({block:'nearest'});
  }
 });
}
// Write through the same draft as the full form. A typed stem survives save, tab and mode changes.
App.act('crFocusFirst',()=>document.getElementById('d7-first-text')?.focus());
App.act('crMoreTools',el=>{
 const opening=el.getAttribute('aria-expanded')!=='true';
 el.setAttribute('aria-expanded',String(opening));
 el.textContent=opening?'Menos opciones':'Más opciones';
});
function commitFirst(){
 const field=document.getElementById('d7-first-text');
 const c=CR();
 if(!field||App.ui.f.crSending)return false;
 if(c.cfg.phases?.length)return c.cfg.phases[0].items?.[0]?.id===field.dataset.created;
 const text=field.value.trim();
 if(!text)return false;
 const item={id:freshItemId(),question:text,expectedAnswerRegexes:['.*'],hints:[],explanation:''};
 App.mutate(()=>{
  c.cfg.phases=[{name:'Primera fase',items:[item]}];c.previewSession=null;c.sandbox=null;
 },true);
 field.dataset.created=item.id;
 focusItem(item);
 field.closest('.d7-blank').querySelector('[role=status]').textContent='Pregunta añadida al borrador local. Continúa para revisar sus detalles.';
 return true;
}
document.addEventListener('change',event=>{
 const field=event.target;
 if(field.id!=='d7-first-text'||!field.isConnected)return;
 if(!field.dataset.created){commitFirst();return}
 const item=CR().cfg.phases?.[0]?.items?.[0];
 if(item?.id!==field.dataset.created||App.ui.f.crSending)return;
 if(field.value.trim())App.mutate(()=>{item.question=field.value.trim()},true);
 else field.value=item.question;
},true);
App.act('crCommitFirst',()=>{
 if(!commitFirst()){document.getElementById('d7-first-text')?.focus();UI.toast('Escribe el enunciado para continuar.','warn');return}
 locateQuestion({pi:0,ii:0});
});
App.act('crFirstDecision',el=>{
 const action=el.dataset.decision;
 if(!['crItemReference','crItemSupport','crItemAssessment'].includes(action))return;
 if(!commitFirst()){
  document.getElementById('d7-first-text')?.focus();
  UI.toast('Escribe el enunciado antes de configurar esta pregunta.','warn');return;
 }
 locateQuestion({pi:0,ii:0});
 const trigger=document.querySelector(`[data-testid="question-card-0-0"] [data-act="${action}"]`);
 if(trigger){trigger.focus({preventScroll:true});trigger.click()}
});
App.act('crFirstQuestion',()=>{
 if(!commitFirst())return addQuestion(0,true);
 locateQuestion({pi:0,ii:0});
 document.querySelector('.d7-active [data-act="crEditItem"]')?.click();
});
App.act('crAddItem',el=>addQuestion(Number(el.dataset.pi)));
App.act('crUseVerifiedStem',el=>{
 const c=CR(),d=c.generationDiagnostic;
 if(!d||d.historyReadOnly||d.resuming||App.ui.f.crSending)return;
 const q=continuityView(c,d).questions[Number(el.dataset.at)];
 if(!q)return;
 const first=!c.cfg.phases?.length;
 const pi=first?0:c.cfg.phases[q.phaseIndex]?q.phaseIndex:c.cfg.phases.length-1;
 addQuestion(pi,first,q.question);
});
function addQuestion(pi,first=false,initialStem=''){
 const c=CR(),cfg=c.cfg,ph=cfg.phases?.[pi],owner=captureCreatorContext();
 if(first?cfg.phases?.length:!ph)return;
 UI.modal({
  title:first?"Primera pregunta":`Añadir Pregunta a Fase ${pi + 1}`,
  wide: true,
  submit: 'Crear Pregunta',
   body: (initialStem?UI.callout('Solo se copiará el enunciado. Revisa el caso, la referencia y las pistas antes de crear la pregunta.','info','info'):'')+
    UI.field('Enunciado de la pregunta / actividad', UI.area('question', initialStem, { rows: 3 })) +
   UI.field('Caso y condiciones de la pregunta',UI.area('scenario','',{rows:2})) +
   UI.field('Respuesta esperada o expresión', UI.input('expected', '')) +
   UI.field('Pistas graduales (una por línea)', UI.area('hints', 'Lee con atención los datos.\nIdentifica la relación principal.\nResuelve paso a paso.', { rows: 3 })) +
   UI.field('Explicación pedagógica', UI.area('explanation', '', { rows: 2 })),
  onSubmit: d => {
   if (!d.question.trim()) return UI.toast('El enunciado es obligatorio', 'err') || false;
   const hints = d.hints.split('\n').map(h => h.trim()).filter(Boolean);
   if(!creatorContextIsCurrent(owner)||CR().cfg!==cfg||cfg.phases?.[pi]!==ph||App.ui.f.crSending)return false;
   App.mutate(s => {
    if(first)cfg.phases=[{name:'Primera fase',items:[]}];
    const p=cfg.phases[pi];
    p.items=p.items||[];
    p.items.push({
     id:freshItemId(),
     question: d.question.trim(),
     ...(d.scenario?.trim()?{scenario:d.scenario.trim()}:{}),
     expectedAnswerRegexes: [d.expected.trim() || '.*'],
     hints: hints.length ? hints : ['Pista inicial'],
     explanation: d.explanation.trim()
    });
    if(App.ui.f.crSingle)focusItem(p.items.at(-1));
   });
   returnToQuestion(pi,cfg.phases[pi].items.length-1);
   UI.toast('Pregunta añadida');
  }
 });
}
function reviewChangedItem(it,changed,referenceChanged=false){
 if((changed||referenceChanged)&&it.assessmentSpec){
  it.assessmentSpecNeedsReview={spec:structuredClone(it.assessmentSpec),reason:'La pregunta o referencia cambió. Revisa la evaluación anterior.'};
  delete it.assessmentSpec;
 }
 if(changed){coverage.mark(it);if(it.provenance)it.sourceEdited=true}
}
// Keep the focused control and the next click alive. Commit locally on change,
// never by sending a request per character. Graphs use the full editor below.
document.addEventListener('keydown',event=>{
 const field=event.target;
 if(!field.matches?.('textarea[data-stem-id]')||event.isComposing)return;
 if(event.key==='Escape'){
  event.preventDefault();event.stopPropagation();field.value=field.defaultValue;field.blur();
 }else if(event.key==='Enter'&&(event.ctrlKey||event.metaKey)){
  event.preventDefault();field.blur();
 }
},true);
document.addEventListener('change',event=>{
 const field=event.target;
 if(!field.matches?.('textarea[data-stem-id]')||!field.isConnected)return;
 const {pi,ii,stemId}=field.dataset,phase=CR().cfg.phases?.[pi],item=phase?.items?.[ii];
 const value=field.value.trim(),card=field.closest('.cr-question-card');
 if(!value||item?.id!==stemId||!activeQuestion(item)||editorSupportPlan(phase,item)?.type==='FUNCTION_GRAPH'){
  field.value=field.defaultValue;
  UI.toast(value?'Vuelve a seleccionar la pregunta antes de editarla.':'Se conservó el enunciado anterior. Escribe el nuevo texto antes de continuar.','warn');return;
 }
 if(value===(item.question||item.q||item.prompt||'').trim())return;
 App.mutate(()=>{
  reviewChangedItem(item,true);
  item.question=item.prompt=item.q=value;
  CR().previewSession=null;CR().sandbox=null;
 },true);
 field.value=field.defaultValue=value;
 const summary=card.querySelector('.d7-align small');
 if(summary&&item.curriculumReview)summary.textContent='Programa · Por revisar';
 const review=card.querySelector('.cr-evaluation-state');
 if(review&&item.assessmentSpecNeedsReview)review.textContent='Evaluación pendiente de revisión';
 const label=document.querySelector('.d7-index [aria-current="true"] span');
 if(label)label.textContent=value;
 const status=card.querySelector('.d7-stem-status');
 status.textContent='Cambio local pendiente de guardar. Revisa los vínculos y la evaluación.';
 const save=document.querySelector('.d7 .creator-save-state');
 if(save)save.textContent='Hay cambios sin guardar en este navegador.';
 const top=document.querySelector('.d7 .wsbar [role="status"]');
 if(top)top.textContent='Sin guardar';
 const badge=card.querySelector('[data-act="crItemAssessment"]');
 if(badge){
  if(!card.querySelector('.is-next'))badge.classList.add('is-next');badge.querySelector('.qbadge').classList.remove('ready');badge.querySelector('.qbadge').textContent='Por revisar';
 }
});
App.act('crEditItem', el => {
 const pi = Number(el.dataset.pi);
 const ii = Number(el.dataset.ii);
 const item = CR().cfg.phases?.[pi]?.items?.[ii];
 if (!item) return;
 const currentQ = item.question || item.q || item.prompt || '';
 const currentExp = item.expectedSolution || (item.expectedAnswerRegexes || [])[0] || '';
 const currentHints = (item.hints || []).join('\n');
 const currentExpl = item.explanation || '';
 UI.modal({
  title: `Editar Pregunta ${ii + 1} (Fase ${pi + 1})`,
  wide: true,
  submit: 'Guardar Cambios',
  body: UI.field('Enunciado de la pregunta / actividad', UI.area('question', currentQ, { rows: 3 })) +
   UI.field('Caso y condiciones de la pregunta',UI.area('scenario',item.scenario||'',{rows:3})) +
   UI.field('Respuesta esperada o expresión', UI.input('expected', currentExp)) +
   UI.field('Pistas graduales (una por línea)', UI.area('hints', currentHints, { rows: 3 })) +
   UI.field('Explicación pedagógica', UI.area('explanation', currentExpl, { rows: 2 })),
  onSubmit: async d => {
   if (!d.question.trim()) return UI.toast('El enunciado es obligatorio', 'err') || false;
   const hints = d.hints.split('\n').map(h => h.trim()).filter(Boolean);
   const originalModal=App.ui.modal;
   const changed=d.question.trim()!==currentQ.trim()||d.scenario.trim()!==(item.scenario||'').trim();
   let synced=null;
   if(changed&&item.supportPlan?.type==='FUNCTION_GRAPH'){
    try{synced=await UI.graph.sync({...item,question:d.question.trim(),scenario:d.scenario.trim()},item.supportPlan)}
    catch{UI.toast('No se pudo vincular la gráfica. Vuelve a intentar.','err');return false}
    if(App.ui.modal!==originalModal||CR().cfg.phases?.[pi]?.items?.[ii]!==item)return false;
   }
   const referenceChanged=d.expected.trim()!==currentExp.trim();
   App.mutate(s => {
    const it = s.creator.cfg.phases?.[pi]?.items?.[ii];
    if (!it) return;
    reviewChangedItem(it,changed,referenceChanged);
    if(synced)it.supportPlan=synced;
    if(d.scenario.trim())it.scenario=d.scenario.trim();else delete it.scenario;
    it.question = d.question.trim();
    it.prompt = d.question.trim();
    it.q = d.question.trim();
     // Do not rewrite the semantic reference when the teacher only edits
     // hints/explanation. The field may be showing a legacy acceptance regex.
     if(referenceChanged){
      if(it.expectedSolution){delete it.expectedAnswerRegexes;delete it.expect}
      else{it.expectedAnswerRegexes = [d.expected.trim() || '.*'];it.expect = [...it.expectedAnswerRegexes]}
      it.sampleAnswer = d.expected.trim();
      it.expectedSolution = d.expected.trim();
     }
    if(d.hints!==currentHints)it.hints = hints.length ? hints : ['Pista inicial'];
    it.explanation = d.explanation.trim();
     it.explain = it.explanation;
   });
   returnToQuestion(pi,ii);
   UI.toast('Pregunta actualizada');
  }
 });
});
App.act('crDeleteItem', el => {
 const pi = Number(el.dataset.pi);
 const ii = Number(el.dataset.ii);
 if ((CR().cfg.phases?.[pi]?.items || []).length <= 1) return UI.toast('La fase debe conservar al menos una pregunta', 'err');
 if (!confirm(`¿Eliminar la pregunta ${ii + 1}?`)) return;
 App.mutate(s => {
  s.creator.cfg.phases?.[pi]?.items?.splice(ii, 1);
  pruneWorkshopContextDependencies(s.creator.cfg);
 });
 UI.toast('Pregunta eliminada');
});
function sequenceValid(phases){
 const known=new Set();
 for(const item of phases.flatMap(p=>p.items||[])){
  const refs=[...(item.contextDependencyIds||[]),...(item.activityPlan?.prerequisiteActivityIds||[]),...(item.activityPlan?.preparation?.contextActivityIds||[])];
  if(refs.some(id=>!known.has(id)))return false;
  if(item.id)known.add(item.id);
  if(item.activityPlan?.activityId)known.add(item.activityPlan.activityId);
 }
 return true;
}
App.act('crTransferItem',el=>{
 const pi=Number(el.dataset.pi),ii=Number(el.dataset.ii),owner=captureCreatorContext(),cfg=CR().cfg;
 const source=cfg.phases?.[pi],item=source?.items?.[ii];
 if(!item||App.ui.f.crSending)return;
 const stamp=stableJson(cfg.phases);
 UI.modal({title:'Mover a otra fase',submit:'Mover pregunta',
  body:UI.field('Fase de destino',UI.sel('target',cfg.phases.flatMap((p,i)=>i===pi?[]:[[String(i),`${i+1}. ${p.name}`]])))+
   '<p>Se añade al final con sus vínculos, puntos y apoyos. Una fase vacía deberá completarse antes de publicar.</p>',
  onSubmit:d=>{
   const dest=Number(d.target),phase=cfg.phases[dest];
   if(!creatorContextIsCurrent(owner)||cfg!==CR().cfg||stamp!==stableJson(cfg.phases)||!phase||phase===source||App.ui.f.crSending)return false;
   const changed=cfg.phases.map(p=>({...p,items:[...(p.items||[])]}));
   changed[pi].items.splice(ii,1);changed[dest].items.push(item);
   if(!sequenceValid(changed)){UI.toast('Revisa primero las preguntas que dependen de esta secuencia.','warn');return false}
   const support=editorSupportPlan(source,item);
   App.mutate(()=>{
    source.items.splice(ii,1);
    if(source.supportPlan?.questionIds?.includes(item.id)){
     source.supportPlan.questionIds=source.supportPlan.questionIds.filter(id=>id!==item.id);
     if(support){item.supportPlan=U.clone(support);item.supportPlanMode='CUSTOM'}
    }
    (phase.items||=[]).push(item);CR().sandbox=null;CR().previewSession=null;
   });
   const key=authoringPhaseUiKey(phase,dest);
   if(!App.authoringPanels.phaseExpanded(key)){App.authoringPanels.togglePhase(key);App.refresh()}
   returnToQuestion(dest,phase.items.length-1);
  }});
});
App.act('crMoveItem', el => {
 const pi = Number(el.dataset.pi);
 const ii = Number(el.dataset.ii);
 const dir = Number(el.dataset.dir);
 const target = ii + dir;
 App.mutate(s => {
  const items = s.creator.cfg.phases?.[pi]?.items;
  if (!items || target < 0 || target >= items.length) return;
  const order=[...items];
  [order[ii],order[target]]=[order[target],order[ii]];
  if(!sequenceValid(s.creator.cfg.phases.map((p,i)=>i===pi?{items:order}:p))){
   UI.toast('Revisa las dependencias antes de cambiar el orden.','warn');return;
  }
  [items[ii],items[target]]=[items[target],items[ii]];
  returnToQuestion(pi,target);
 });
});
App.act('crAddCriterion', () => {
 UI.modal({
  title: 'Añadir Criterio de Rúbrica',
  submit: 'Añadir Criterio',
  body: UI.field('Nombre del criterio', UI.input('name', '', { ph: 'Ej: Planteamiento físico o conceptual' })) +
   UI.field('Peso (%)', UI.input('weight', 25, { type: 'number', min: 1, max: 100 })) +
   UI.field('Descripción / Descriptor', UI.area('desc', '', { rows: 2 })),
  onSubmit: d => {
   if (!d.name.trim()) return UI.toast('Indica el nombre del criterio', 'err') || false;
   const w = parseInt(d.weight, 10);
   if (isNaN(w) || w <= 0 || w > 100) return UI.toast('El peso debe ser entre 1 y 100', 'err') || false;
   App.mutate(s => {
    s.creator.cfg.rubricCriteria = s.creator.cfg.rubricCriteria || [];
    s.creator.cfg.rubricCriteria.push({
     id: 'crit_' + Date.now(),
     name: d.name.trim(),
     weight: w,
     desc: d.desc.trim()
    });
   });
   UI.toast('Criterio añadido');
  }
 });
});
App.act('crEditCriterion', el => {
 const ri = Number(el.dataset.ri);
 const r = CR().cfg.rubricCriteria?.[ri];
 if (!r) return;
 UI.modal({
  title: `Editar Criterio: ${r.name}`,
  submit: 'Guardar',
  body: UI.field('Nombre del criterio', UI.input('name', r.name)) +
   UI.field('Peso (%)', UI.input('weight', r.weight, { type: 'number', min: 1, max: 100 })) +
   UI.field('Descripción / Descriptor', UI.area('desc', r.desc || r.description || '', { rows: 2 })),
  onSubmit: d => {
   if (!d.name.trim()) return UI.toast('Indica el nombre del criterio', 'err') || false;
   const w = parseInt(d.weight, 10);
   if (isNaN(w) || w <= 0 || w > 100) return UI.toast('El peso debe ser entre 1 y 100', 'err') || false;
   App.mutate(s => {
    const crit = s.creator.cfg.rubricCriteria?.[ri];
    if (!crit) return;
    crit.name = d.name.trim();
    crit.weight = w;
    crit.desc = d.desc.trim();
    crit.description = d.desc.trim();
   });
   UI.toast('Criterio actualizado');
  }
 });
});
App.act('crDeleteCriterion', el => {
 const ri = Number(el.dataset.ri);
 if ((CR().cfg.rubricCriteria || []).length <= 1) return UI.toast('La rúbrica debe tener al menos un criterio', 'err');
 const criterion=CR().cfg.rubricCriteria[ri];
 if(!criterion)return;
 const linked=coverage.getModel().questions.filter(q=>rubricLinks(q.item,criterion.id));
 if(linked.length)return UI.toast('Revisa los vínculos con '+linked.map(q=>'P'+q.number).join(', ')+' antes de retirar este criterio.','warn');
 App.mutate(s=>{s.creator.cfg.rubricCriteria.splice(ri,1);invalidateRubric(s.creator)});
 UI.toast('Criterio eliminado');
});
App.act('crNormalizeRubric', () => {
 const rows=CR().cfg.rubricCriteria||[];
 if(!rows.length||rows.length>100||rows.some(row=>!(row.weight>0&&row.weight<=100)))return UI.toast('Cada peso debe estar entre 1 y 100.','warn');
 // Largest remainder, with a minimum of one point per criterion.
 const total=rows.reduce((sum,r)=>sum+Number(r.weight),0);
 const weights=rows.map(r=>Number(r.weight)*100/total);
 const points=weights.map(n=>Math.max(1,Math.floor(n)));
 let delta=100-points.reduce((sum,n)=>sum+n,0);
 while(delta){
  const dir=Math.sign(delta);
  let best=-1;
  points.forEach((n,i)=>{
   if(dir<0&&n===1)return;
   if(best===-1||dir*(weights[i]-n)>dir*(weights[best]-points[best]))best=i;
  });
  points[best]+=dir;delta-=dir;
 }
 App.mutate(s=>{rows.forEach((r,i)=>{r.weight=points[i]});invalidateRubric(s.creator)});
 UI.toast('Pesos de rúbrica ajustados exactamente a 100 %');
});
App.act('crMathNumericKind',el=>{
 const form=el.closest('form');
 const fields=form?.querySelector('[data-testid="math-numeric-acceptance-fields"]');
 const equation=form?.querySelector('[data-testid="math-equation-fields"]');
 const quantity=form?.querySelector('[data-testid="math-quantity-fields"]');
 if(fields)fields.hidden=el.value!=='NUMERIC';
 if(equation)equation.hidden=el.value!=='EQUATION';
 if(quantity)quantity.hidden=el.value!=='QUANTITY';
});
App.act('crItemReference',el=>{
 const item=CR().cfg.phases?.[Number(el.dataset.pi)]?.items?.[Number(el.dataset.ii)];if(!item)return;
 const spec=item.mathVerification||{};
 const policy=item.mathVerificationPolicy||{};
 const mathMode=policy.verificationMode||(item.mathVerification?'DETERMINISTIC':'AUTO');
 UI.modal({className:'d7-dialog d7-reference',title:'Referencia privada de evaluación y comprobación matemática',wide:true,submit:'Aplicar al borrador',body:`
  <p class="d7-sub">Solo docente y evaluador · ${e(item.question||item.q||item.prompt||'Actividad')}</p>
  ${UI.field('Respuesta o razonamiento esperado',UI.area('expectedSolution',item.expectedSolution||'',{rows:3,ph:'Procedimiento o solución que el estudiante debe demostrar...'}))}
  ${UI.field('Explicación pedagógica',UI.area('explanation',item.explanation??item.explain??'',{rows:2,ph:'Explica el procedimiento o la idea que sustenta la respuesta.'}))}
  <details open><summary>Comprobación matemática</summary>
  ${UI.field('Política de verificación matemática',UI.sel('mathVerificationMode',[['AUTO','Automática (compatibilidad con el taller actual)'],['NONE','No usar comprobación matemática'],['DETERMINISTIC','Motor determinístico']],mathMode).replace('<select ','<select data-testid="math-verification-mode" '))}
  ${UI.field('Lectura de notación matemática',UI.sel('mathNormalizationMode',[['RULES_ONLY','Reglas determinísticas'],['LLM_ASSISTED','LLM transcribe; el motor determinístico decide']],policy.normalizationMode||'RULES_ONLY').replace('<select ','<select data-testid="math-normalization-mode" '))}
  <div class="callout info" data-testid="math-capability-warning"><b>Alcance:</b> con <i>LLM transcribe</i>, el modelo únicamente propone una transcripción fiel; nunca resuelve ni califica. El motor determinístico compara la respuesta con la referencia. La publicación bloquea referencias inválidas o fuera de cobertura; revísalas antes de continuar. <i>No usar comprobación matemática</i> queda guardado como política explícita.</div>
  ${UI.field('Comprobación matemática formal',UI.sel('kind',[['','No usar comprobación matemática'],['NUMERIC','Resultado numérico'],['EXPRESSION','Expresión equivalente'],['DERIVATIVE','Derivada'],['INTEGRAL','Integral'],['EQUATION','Ecuación de una variable'],['QUANTITY','Magnitud con unidad']],spec.kind||'').replace('<select ','<select data-chg="crMathNumericKind" '))}
  ${UI.field('Expresión de referencia',UI.input('expectedExpression',spec.expectedExpression||'',{ph:'Ej. 5/6 o 2*x'}))}
  <div data-testid="math-equation-fields" ${spec.kind==='EQUATION'?'':'hidden'}>
   <div class="callout info"><b>Ecuaciones admitidas:</b> una variable, expresiones racionales lineales y pasos equivalentes. Se comparan conjuntos de soluciones y se conservan restricciones de denominador. Sistemas, ecuaciones no lineales y exclusiones no lineales requieren revisión.</div>
   <div class="grid two">
    ${UI.field('Variable',UI.input('equationVariable',spec.variable||'x',{max:1,ph:'x'}).replace('<input ','<input data-testid="math-equation-variable" '),'Una sola letra ASCII (x, y, t...).')}
    ${UI.field('Valores excluidos (opcional)',UI.input('excludedValues',(spec.excludedValues||[]).join(', '),{ph:'Ej. 0, 1/2'}).replace('<input ','<input data-testid="math-equation-excluded-values" '),'Lista de valores que no pertenecen al dominio, separados por coma.')}
   </div>
  </div>
  <div data-testid="math-quantity-fields" ${spec.kind==='QUANTITY'?'':'hidden'}>
   <div class="callout info"><b>Unidades exactas disponibles:</b> mm, cm, m, km; mg, g, kg; ms, s, min, h; m/s, km/h y m/s². Escribe la magnitud y la unidad separadas por un espacio. Se comparan dimensiones y conversiones racionales exactas.</div>
   ${UI.field('Unidad de referencia',UI.sel('unit',[['mm','mm'],['cm','cm'],['m','m'],['km','km'],['mg','mg'],['g','g'],['kg','kg'],['ms','ms'],['s','s'],['min','min'],['h','h'],['m/s','m/s'],['km/h','km/h'],['m/s^2','m/s²']],spec.unit||'m').replace('<select ','<select data-testid="math-quantity-unit" '))}
  </div>
  <div class="math-numeric-acceptance-fields" data-testid="math-numeric-acceptance-fields" ${spec.kind==='NUMERIC'?'':'hidden'}>
   <div class="callout info" data-testid="math-numeric-acceptance"><b>Respuestas NUMERIC:</b> el criterio predeterminado es exacto. Puedes autorizar tolerancia absoluta/relativa o una precisión explícita; estas reglas se aplican sólo al resultado final, nunca a los pasos intermedios. Si configuras precisión y tolerancia, primero se redondean ambos valores y luego se aplica la tolerancia.</div>
   <div class="grid two">
   ${UI.field('Tolerancia absoluta (opcional)',UI.input('absoluteTolerance',spec.numericAcceptance?.absoluteTolerance??'',{type:'number',min:0,max:1e12,step:'any'}).replace('<input ','<input data-testid="math-absolute-tolerance" '),'Diferencia máxima en unidades del resultado.')}
   ${UI.field('Tolerancia relativa (opcional)',UI.input('relativeTolerance',spec.numericAcceptance?.relativeTolerance??'',{type:'number',min:0,max:1,step:'any'}).replace('<input ','<input data-testid="math-relative-tolerance" '),'Proporción máxima respecto al valor esperado (0 a 1).')}
   </div>
   ${UI.field('Precisión opcional',UI.sel('numericPrecisionMode',[['','Sin redondeo'],['DECIMAL_PLACES','Decimales'],['SIGNIFICANT_DIGITS','Cifras significativas']],spec.numericAcceptance?.decimalPlaces!=null?'DECIMAL_PLACES':spec.numericAcceptance?.significantDigits!=null?'SIGNIFICANT_DIGITS':'').replace('<select ','<select data-testid="math-numeric-precision-mode" '))}
   <div class="grid two">
   ${UI.field('Cantidad de decimales/cifras',UI.input('numericPrecision',spec.numericAcceptance?.decimalPlaces??spec.numericAcceptance?.significantDigits??'',{type:'number',min:0,max:15,step:1}).replace('<input ','<input data-testid="math-numeric-precision" '))}
   ${UI.field('Convención de redondeo',UI.sel('roundingMode',[['HALF_UP','Mitad alejándose de cero'],['HALF_EVEN','Mitad al par'],['TOWARD_ZERO','Hacia cero']],spec.numericAcceptance?.roundingMode||'HALF_UP').replace('<select ','<select data-testid="math-rounding-mode" '))}
   </div>
  </div>
  ${UI.field('Expresión original (derivada o integrando)',UI.input('sourceExpression',spec.sourceExpression||'',{ph:'Ej. x^2 o 2*x'}))}
  <label class="check" style="margin-bottom:6px"><input type="checkbox" name="requireIntegrationConstant" ${(spec.requireIntegrationConstant??/[+-]\s*c\b/i.test(spec.expectedExpression||''))?'checked':''}> Exigir constante de integración C</label>
  <label class="check" style="margin-bottom:8px"><input type="checkbox" name="semanticVerificationRequired" ${item.semanticVerificationRequired?'checked':''}> <b>Exigir verificación semántica complementaria</b></label>
  <p class="mut" style="font-size:12px;margin-top:4px">La referencia matemática correcta acredita el alcance formal de su expresión pero no omite la validación semántica de criterios conceptuales. El veto matemático conserva precedencia ante errores de cálculo.</p></details>`,
  onSubmit:d=>{
   if(d.mathVerificationMode==='DETERMINISTIC'&&!d.kind){UI.toast('Selecciona el tipo y la referencia matemática para activar el motor determinístico.','err');return false}
   if(d.kind&&!d.expectedExpression.trim()){UI.toast('Indica la expresión de referencia.','err');return false}
   if(d.kind==='DERIVATIVE'&&!d.sourceExpression.trim()){UI.toast('Indica la expresión original.','err');return false}
   if(d.kind==='EQUATION'){
    if(!/^[a-df-z]$/i.test(String(d.equationVariable||'x').trim())){UI.toast('La variable debe ser una sola letra ASCII distinta de e.','err');return false}
    const exclusions=String(d.excludedValues||'').split(/[,;\n]/).map(value=>value.trim()).filter(Boolean);
    if(exclusions.length>32){UI.toast('Puedes indicar hasta 32 valores excluidos.','err');return false}
    if(exclusions.some(value=>!/^[-+]?(?:\d+(?:[.,]\d+)?|\d+\s*\/\s*\d+(?:[.,]\d+)?)$/.test(value))){UI.toast('Cada exclusión debe ser un número o una fracción racional.','err');return false}
   }
   if(d.kind==='QUANTITY'&&!['mm','cm','m','km','mg','g','kg','ms','s','min','h','m/s','km/h','m/s^2'].includes(d.unit)){UI.toast('Selecciona una unidad admitida.','err');return false}
   const numericAcceptance={};
   const absoluteTolerance=d.absoluteTolerance==null||String(d.absoluteTolerance).trim()===''?undefined:Number(d.absoluteTolerance);
   const relativeTolerance=d.relativeTolerance==null||String(d.relativeTolerance).trim()===''?undefined:Number(d.relativeTolerance);
   if(d.kind==='NUMERIC'){
    if(absoluteTolerance!=null){if(!Number.isFinite(absoluteTolerance)||absoluteTolerance<0||absoluteTolerance>1e12){UI.toast('La tolerancia absoluta debe estar entre 0 y 1e12.','err');return false}numericAcceptance.absoluteTolerance=absoluteTolerance}
    if(relativeTolerance!=null){if(!Number.isFinite(relativeTolerance)||relativeTolerance<0||relativeTolerance>1){UI.toast('La tolerancia relativa debe estar entre 0 y 1.','err');return false}numericAcceptance.relativeTolerance=relativeTolerance}
    if(d.numericPrecisionMode){
     if(d.numericPrecision==null||String(d.numericPrecision).trim()===''){UI.toast('Indica la cantidad de decimales o cifras significativas.','err');return false}
     const precision=Number(d.numericPrecision),min=d.numericPrecisionMode==='DECIMAL_PLACES'?0:1,max=d.numericPrecisionMode==='DECIMAL_PLACES'?12:15;
     if(!Number.isInteger(precision)||precision<min||precision>max){UI.toast(`La precisión debe ser un entero entre ${min} y ${max}.`,'err');return false}
     numericAcceptance[d.numericPrecisionMode==='DECIMAL_PLACES'?'decimalPlaces':'significantDigits']=precision;
     numericAcceptance.roundingMode=d.roundingMode||'HALF_UP';
    }
   }
   App.mutate(()=>{
    if(d.expectedSolution.trim()!==(item.expectedSolution||'').trim()&&item.assessmentSpec){
     item.assessmentSpecNeedsReview={spec:structuredClone(item.assessmentSpec),reason:'La referencia cambió. Revisa los requisitos.'};
     delete item.assessmentSpec;
    }
    if(d.expectedSolution.trim())item.expectedSolution=d.expectedSolution.trim();else delete item.expectedSolution;
    if(d.explanation.trim()!==(item.explanation??item.explain??'').trim()){
     item.explanation=d.explanation.trim();if('explain' in item)item.explain=item.explanation;
    }
    item.semanticVerificationRequired=!!d.semanticVerificationRequired;
    if(d.mathVerificationMode==='AUTO')delete item.mathVerificationPolicy;
    else item.mathVerificationPolicy={version:1,verificationMode:d.mathVerificationMode,normalizationMode:d.mathNormalizationMode||'RULES_ONLY'};
    if(d.kind)item.mathVerification={kind:d.kind,expectedExpression:d.expectedExpression.trim(),...(d.sourceExpression.trim()?{sourceExpression:d.sourceExpression.trim()}:{}),...(d.kind==='INTEGRAL'?{requireIntegrationConstant:!!d.requireIntegrationConstant}:{}),...(d.kind==='EQUATION'?{variable:String(d.equationVariable||'x').trim(),...(String(d.excludedValues||'').trim()?{excludedValues:String(d.excludedValues).split(/[,;\n]/).map(value=>value.trim()).filter(Boolean)}:{})}:{}),...(d.kind==='QUANTITY'?{unit:d.unit}:{}),...(Object.keys(numericAcceptance).length?{numericAcceptance}:{})};
    else delete item.mathVerification;
   });UI.toast('Referencia aplicada al borrador.');
  }
 });
});
function supportPlanFromForm(d){
 const type=d.supportType||'NONE',rows=(d.supportRows||'').split('\n').map(x=>x.trim()).filter(Boolean),columns=type==='TABLE'?(d.supportColumns||'').split(',').map(x=>x.trim()).filter(Boolean):[];
 if(type==='NONE')return {type:'NONE',trigger:d.supportTrigger||'ON_REQUEST',rows:[],columns:[],reviewed:false};
 if(type==='TABLE'&&(!rows.length||!columns.length))return {error:'La tabla necesita al menos una fila y una columna.'};
 const usage=d.supportUsage||'SCAFFOLD';
 const values=type==='TABLE'&&(d.supportValues||'').trim()?(d.supportValues||'').split('\n').map(row=>row.split('|').map(cell=>cell.trim())):undefined;
 if(type==='FUNCTION_GRAPH'){
  const graph=UI.graph.read(d);
  if(graph.panels.some(p=>!p.family))return {error:'Elige la función de cada panel o solicita una propuesta.'};
  if(!graph.panels.length||graph.panels.some(p=>p.altText.length<4))return {error:'Escribe una descripción accesible para cada gráfica.'};
  if(graph.panels.some(p=>[...Object.values(p.parameters),...Object.values(p.x),...Object.values(p.y)].some(v=>!Number.isFinite(v))))return {error:'Completa los parámetros y los ejes.'};
  return {type,graph,usage,trigger:usage==='REQUIRED_INPUT'?'INITIAL':d.supportTrigger,title:(d.supportTitle||'').trim(),content:(d.supportContent||'').trim(),reviewed:false};
 }
 if(usage==='REQUIRED_INPUT'&&!['TABLE','TEXT'].includes(type))return {error:'Elige una gráfica de función, texto o tabla para los datos necesarios.'};
 if(type==='TABLE'&&(rows.length>8||columns.length>6||rows.some(row=>row.length>100)||columns.some(col=>col.length>80)))return {error:'Usa hasta 8 filas con nombres de 100 caracteres y 6 columnas con nombres de 80 caracteres.'};
 if(type==='TABLE'&&(usage==='REQUIRED_INPUT'||values)&&(!values||values.length!==rows.length||values.some(row=>row.length!==columns.length||row.some(cell=>!cell))))return {error:usage==='REQUIRED_INPUT'?'Completa los valores de cada celda de la tabla requerida.':'Completa los valores de cada celda de la tabla o deja los valores en blanco.'};
 if(values?.some(row=>row.some(cell=>cell.length>400)))return {error:'Usa hasta 400 caracteres por celda de la tabla.'};
 if(usage==='REQUIRED_INPUT'&&type==='TEXT'&&!(d.supportContent||'').trim())return {error:'Escribe el contenido del material requerido.'};
 return {type,usage,...(values?{values}:{}),trigger:usage==='REQUIRED_INPUT'?'INITIAL':d.supportTrigger||'ON_REQUEST',title:(d.supportTitle||'').trim(),content:(d.supportContent||'').trim(),rows,columns,altText:(d.supportAltText||'').trim(),reviewed:false};
}
function supportPreview(plan){
 if(!plan||plan.type==='NONE')return '<div class="support-editor-preview mut">No hay apoyo visual activo. El recurso no consume pistas ni modifica la calificación.</div>';
 if(plan.type==='FUNCTION_GRAPH')return '<div class="support-editor-preview" aria-live="polite">Configura la curva y su descripción para ver la gráfica.</div>';
 if(plan.usage==='REQUIRED_INPUT'||plan.type==='TABLE')return `<div class="support-editor-preview">${UI.questionSupport({plan:{...plan,trigger:'INITIAL'},language:CR()?.cfg?.language||CR()?.cfg?.lang})}</div>`;
 const rows=(plan.rows||[]).map(row=>`<li>${e(row)}</li>`).join('');
 const columns=(plan.columns||[]).map(col=>`<span class="tag info">${e(col)}</span>`).join(' ');
 return `<div class="support-editor-preview"><b>${e(plan.title||'Vista previa del apoyo')}</b><p>${e(plan.content||'El estudiante verá este recurso según la condición seleccionada.')}</p>${columns?`<div class="chips">${columns}</div>`:''}${rows?`<ul>${rows}</ul>`:''}<small class="mut">${e(plan.altText||'La descripción accesible aparecerá para tecnologías de asistencia.')}</small></div>`;
}
function supportEditorFields(plan,mode,phase,phaseEditor){
 const precision=plan?.numericAcceptance;
 const precisionLabels={absoluteTolerance:'Tolerancia absoluta',relativeTolerance:'Tolerancia relativa',decimalPlaces:'Decimales',significantDigits:'Cifras significativas',roundingMode:'Redondeo'};
 const roundingLabels={HALF_UP:'Mitad alejándose de cero',HALF_EVEN:'Mitad al par',TOWARD_ZERO:'Hacia cero'};
 const precisionNotice=precision?`<div class="callout info" data-testid="support-numeric-precision"><b>Precisión declarada de los datos</b><p>${Object.entries(precision).map(([key,value])=>`${e(precisionLabels[key]||key)}: ${e(roundingLabels[value]||String(value))}`).join(' · ')}</p><small>Se conserva al editar esta tabla. Es la precisión de sus datos, no la política de calificación del estudiante.</small></div>`:'';
 const typeOptions=[['FUNCTION_GRAPH','Gráfica de función'],['TEXT','Texto de entrada'],['NONE','Sin apoyo'],['TABLE','Tabla'],['SEQUENCE','Secuencia o pasos'],['RESPONSE_ORGANIZER','Organizador de respuesta'],['ANALOGOUS_EXAMPLE','Ejemplo análogo']];
 const modeField=phaseEditor?'':UI.field('Uso en esta pregunta',UI.sel('supportMode',[['INHERIT','Heredar apoyo de fase (si aplica)'],['CUSTOM','Usar apoyo propio'],['NONE','Desactivar apoyo en esta pregunta']],mode||'INHERIT',{chg:'crSupportModeChanged'}));
 const itemPicker=phaseEditor?`<p>Marca únicamente las preguntas donde este recurso ayuda a pensar. Las preguntas sin marcar no lo recibirán.</p><fieldset class="support-question-picker"><legend>Preguntas de esta fase</legend>${phase.items.map((item,index)=>`<label><input type="checkbox" name="questionIds" value="${e(item.id)}" ${phase.selectedIds.includes(item.id)?'checked':''}> <span>Pregunta ${index+1}: ${e(item.question||item.q||item.prompt||'Sin enunciado')}</span></label>`).join('')}</fieldset>`:'';
 return `${modeField}${itemPicker}<section class="support-custom-fields" ${!phaseEditor&&mode!=='CUSTOM'?'hidden':''}><div class="grid g2">${UI.field('Tipo de recurso',UI.sel('supportType',typeOptions,plan?.type||'TABLE',{chg:'crSupportTypeChanged'}))}${UI.field('Cuándo aparece',UI.sel('supportTrigger',[['ON_REQUEST','Cuando el estudiante lo solicite'],['INITIAL','Al abrir la pregunta'],['WHEN_STUCK','Cuando se detecte bloqueo']],plan?.trigger||'ON_REQUEST'))}</div>
  ${UI.field('Finalidad',UI.sel('supportUsage',[['SCAFFOLD','Ayuda opcional / organizador'],['REQUIRED_INPUT','Datos necesarios para responder · visibles desde el inicio']],plan?.usage||'SCAFFOLD'))}
  <div class="graph-builder" ${plan?.type==='FUNCTION_GRAPH'?'':'hidden'}>${UI.graph.fields(plan?.graph)}</div>
  ${UI.field('Valores de tabla (una fila por línea; separa celdas con |)',UI.area('supportValues',(plan?.values||[]).map(row=>row.join(' | ')).join('\n'),{rows:3,ph:'2 | 4\n3 | 9'}))}
  ${precisionNotice}
  ${UI.field('Título del apoyo',UI.input('supportTitle',plan?.title||'',{ph:'Ej. Organiza la evidencia del caso'}))}
  ${UI.field('Orientación de uso',UI.area('supportContent',plan?.content||'',{rows:3,ph:'Explica cómo usar el recurso sin indicar qué concluir.'}))}
  ${UI.field('Filas, pasos o partes (una por línea)',UI.area('supportRows',(plan?.rows||[]).join('\n'),{rows:3,ph:'Dato observado\nQué falta por saber'}))}
  ${UI.field('Columnas (para tablas, separadas por coma)',UI.input('supportColumns',(plan?.columns||[]).join(', '),{ph:'Observación, Evidencia, Duda'}))}
  ${UI.field('Descripción accesible',UI.input('supportAltText',plan?.altText||'',{ph:'Describe la estructura y el propósito del recurso'}))}
  <div class="row" style="gap:8px;flex-wrap:wrap">${UI.btn('Insertar plantilla sugerida','crSupportTemplate',{kind:'sec',size:'sm'})}${UI.btn('Proponer con IA','crSupportGenerate',{kind:'sec',size:'sm'})}</div>
  <div class="support-ai-proposal" aria-live="polite"></div>${supportPreview(plan)}</section>`;
}
function openVisualSupportEditor({phase,item,phaseIndex,itemIndex,onApply,graph=false}={}){
 if(phase)for(const [index,row] of (phase.items||[]).entries())if(!row.id){row.id=`visual_${phaseIndex||0}_${index}_${Date.now().toString(36)}`;App.ui.f.crDirty=true}
 const current=App.ui.modal,oldPlan=item?editorSupportPlan(phase,item):phase?.supportPlan?.plan;
 const priorMode=item?(item.supportPlanMode||item.assessmentSpec?.supportPlanMode||(item.supportPlan||item.assessmentSpec?.supportPlan?'CUSTOM':'INHERIT')):'CUSTOM';
 const context=item?`Fase ${phaseIndex+1} · Pregunta ${itemIndex+1}`:`Fase ${phaseIndex+1}`;
 const phaseModel=phase?{...phase,selectedIds:phase.supportPlan?.questionIds||[]}:null;
 const renderPreview=()=>{
  const form=document.querySelector('#overlay form'),slot=form?.querySelector('.support-editor-preview');if(!form||!slot)return;
  const d=UI.formData(form),plan=supportPlanFromForm(d);slot.outerHTML=supportPreview(plan.error?{type:'NONE'}:plan);
 };
 UI.modal({className:'d7-dialog d7-attached',title:`Apoyo visual · ${context}`,wide:true,stack:!!current,trackDirty:true,submit:'Aplicar al borrador',body:
  `<div class="callout">El recurso facilita la organización o consulta de información. No da la respuesta, no consume pistas y no cambia los intentos ni la nota.</div>`+
  `<p class="mut"><b>Enunciado:</b> ${e(item?.question||item?.q||item?.prompt||'Este apoyo puede compartirse con las preguntas seleccionadas de la fase.')}</p>`+
  (graph&&oldPlan&&oldPlan.type!=='FUNCTION_GRAPH'?'<p class="callout info">Al aplicar esta gráfica sustituirás el apoyo de esta pregunta. La fase y las demás preguntas se conservan.</p>':'')+
  supportEditorFields(graph&&oldPlan?.type!=='FUNCTION_GRAPH'?{type:'FUNCTION_GRAPH',usage:App.graphCount(item)?'REQUIRED_INPUT':'SCAFFOLD',trigger:App.graphCount(item)?'INITIAL':'ON_REQUEST',graph:{panels:Array(App.graphCount(item)||1).fill(null)}}:oldPlan,graph?'CUSTOM':priorMode,phaseModel,!item),
  onRequestClose:()=>{const modal=App.ui.modal;UI.confirm('Hay cambios sin aplicar en este apoyo. ¿Descartarlos?',()=>{modal.dirty=false;UI.close(true);UI.close(true)},{title:'Descartar cambios',ok:'Descartar',danger:true})},
  onSubmit:async(d,form)=>{
   const currentModal=App.ui.modal;
   const mode=item?(d.supportMode||'INHERIT'):'CUSTOM';let plan;
   if(mode==='CUSTOM'){
    plan=supportPlanFromForm(d);if(plan.error){UI.toast(plan.error,'err');return false}
    if(plan.type==='FUNCTION_GRAPH'){
     const stamp=visualSupportStamp(form);
     try{await UI.graph.preview(form,plan,CR().cfg.language)}
     catch(error){UI.toast(error.message||'Revisa los ejes y parámetros de la gráfica.','err');return false}
     if(!form.isConnected||stamp!==visualSupportStamp(form))return false;
    }
    if(plan.type==='TABLE'&&oldPlan?.numericAcceptance)plan.numericAcceptance=structuredClone(oldPlan.numericAcceptance);
    if(item&&plan.type==='NONE'){UI.toast('Elige «Desactivar apoyo» o selecciona un tipo de recurso personalizado.','err');return false}
   }
   let selectedIds=[];
   if(phase&&!item){selectedIds=[...form.querySelectorAll('input[name="questionIds"]:checked')].map(el=>el.value);if((d.supportType||'NONE')!=='NONE'&&!selectedIds.length){UI.toast('Selecciona al menos una pregunta para compartir el apoyo.','err');return false}}
   if(onApply)onApply({mode,plan,selectedIds});
   else if(item){
    App.mutate(()=>{
     const oldStimulus=stableJson(editorSupportPlan(phase,item));
     if(mode==='CUSTOM'){item.supportPlanMode='CUSTOM';item.supportPlan=plan}
     else {item.supportPlanMode=mode;delete item.supportPlan}
     if([3,4].includes(item.assessmentSpec?.version)){delete item.assessmentSpec.supportPlanMode;delete item.assessmentSpec.supportPlan}
     if(stableJson(editorSupportPlan(phase,item))!==oldStimulus)coverage.mark(item,'Apoyo modificado');
    });
   }else if(phase){
    App.mutate(()=>{const stimuli=phase.items.map(it=>stableJson(editorSupportPlan(phase,it)));if((d.supportType||'NONE')==='NONE')delete phase.supportPlan;else phase.supportPlan={questionIds:selectedIds,plan};phase.items.forEach((it,i)=>{if(stimuli[i]!==stableJson(editorSupportPlan(phase,it)))coverage.mark(it,'Apoyo modificado')})});
   }
   currentModal.dirty=false;App.ui.f.crDirty=true;UI.toast(mode==='INHERIT'?'La pregunta heredará el apoyo de fase, si está seleccionada.':'Apoyo visual aplicado al borrador. Guarda el borrador para conservarlo.');
  }});
 const updateType=()=>{
  const form=document.querySelector('#overlay form'),type=form?.elements.supportType?.value,rows=form?.querySelector('[name="supportRows"]')?.closest('.field'),cols=form?.querySelector('[name="supportColumns"]')?.closest('.field');
  if(rows)rows.querySelector('label').textContent=type==='SEQUENCE'?'Pasos sugeridos (uno por línea)':type==='ANALOGOUS_EXAMPLE'?'Partes del ejemplo (una por línea)':'Filas, pasos o partes (una por línea)';
  if(cols)cols.hidden=type!=='TABLE';
 };
 updateType();
 const renderedForm=document.querySelector('#overlay form');if(renderedForm){
  renderedForm.supportTarget={phase,item,draft:CR().draftId?{draftId:CR().draftId,revision:Number(CR().revision)}:{}};
  if(item&&graph&&oldPlan?.type!=='FUNCTION_GRAPH')UI.graph.suggest(renderedForm,item);
  UI.graph.update(renderedForm);
  if(renderedForm.elements.supportType.value==='FUNCTION_GRAPH')renderSupportPreviewFromForm(renderedForm);
  const changed=()=>{UI.graph.describe(renderedForm);if(renderedForm.supportAiProposal){renderedForm.supportAiProposal=null;renderedForm.querySelector('.support-ai-proposal').innerHTML='<p role="status">El apoyo cambió. Solicita una nueva propuesta para usar el contexto actualizado.</p>'}renderSupportPreviewFromForm(renderedForm)};
  renderedForm.addEventListener('input',changed);renderedForm.addEventListener('change',event=>{updateType();UI.graph.update(renderedForm,event.target);changed()});
 }
}
App.act('crSupportTemplate',el=>{
 const form=el.closest('form'),type=form?.elements.supportType?.value||'TABLE',values={TABLE:['Organiza la evidencia','Separa lo que observas de lo que todavía necesitas confirmar.','Dato observado\nEvidencia disponible\nPregunta pendiente','Observación, Evidencia, Duda'],SEQUENCE:['Ordena el procedimiento','Completa cada paso con información del caso antes de tomar una decisión.','Qué sabemos\nQué falta\nQué alternativas comparar','Paso, Información del caso'],RESPONSE_ORGANIZER:['Construye tu respuesta','Relaciona cada idea con el dato que la respalda.','Idea principal\nDato que la apoya\nConclusión provisional','Idea, Evidencia, Relación'],ANALOGOUS_EXAMPLE:['Ejemplo análogo editable','Usa un ejemplo distinto para observar la estructura del razonamiento. No copies una conclusión al caso actual.','Situación parecida\nDato relevante\nDecisión y motivo','Elemento, Ejemplo']};
 const row=values[type]||values.TABLE;for(const [name,value] of [['supportTitle',row[0]],['supportContent',row[1]],['supportRows',row[2]],['supportColumns',row[3]]]){const input=form?.elements[name];if(input){input.value=value;input.dispatchEvent(new Event('input',{bubbles:true}))}}
});
function visualSupportContext(form){
 const {phase,item}=form.supportTarget||{},d=UI.formData(form),c=CR(),clip=(value,max)=>String(value||'').trim().slice(0,max);
 const selectedIds=[...form.querySelectorAll('input[name="questionIds"]:checked')].map(el=>el.value);
 const selected=item?[item]:(phase?.items||[]).filter(row=>selectedIds.includes(row.id));
 const graph=d.supportType==='FUNCTION_GRAPH';
 return {language:c.cfg.language||c.cfg.lang||'es',title:clip(c.title,180),objective:clip(c.cfg.objective,500),visualSupport:{
  ...(graph?{panelCount:Number(d.graphCount),currentGraph:UI.graph.read(d),targetPanel:d.graphCount==='2'?d.graphTarget:null}:{}),
  scope:item?'QUESTION':'PHASE',type:d.supportType||'TABLE',phase:{name:clip(phase?.name,120),learningGoal:clip(phase?.learningGoal,200)},
  selectedQuestions:(graph?selected:selected.slice(0,8)).map(row=>({id:clip(row.id,80),text:clip(row.question||row.q||row.prompt,graph?Infinity:280),scenario:clip(row.scenario,graph?Infinity:180),learningPurpose:clip(row.learningPurpose,80),expectedEvidence:clip(row.expectedEvidence,100)})),
  current:{title:clip(d.supportTitle,120),content:clip(d.supportContent,500),rows:String(d.supportRows||'').split('\n').filter(x=>x.trim()).slice(0,8).map(x=>clip(x,60)),columns:String(d.supportColumns||'').split(',').filter(x=>x.trim()).slice(0,6).map(x=>clip(x,40)),altText:clip(d.supportAltText,180)}
 }};
}
function visualSupportStamp(form){return JSON.stringify({context:visualSupportContext(form),fields:UI.formData(form),draftId:CR().draftId,revision:CR().revision,subjectId:sectionSubject()})}
function supportAiFailure(form,message){
 form.supportAiProposal=null;
 form.querySelector('.support-ai-proposal').innerHTML=`<div class="callout err" role="alert" style="display:block"><b>No se generó una propuesta insertable</b><p>${e(message||'La IA no devolvió una propuesta válida para este apoyo.')}</p><p>Tus campos se conservan. Puedes reintentar, insertar una plantilla o continuar editando manualmente.</p><div class="row" style="gap:8px;flex-wrap:wrap"><button type="button" class="btn sm sec" data-act="crSupportGenerate">Reintentar</button><button type="button" class="btn sm sec" data-act="crSupportTemplate">Insertar plantilla sugerida</button></div></div>`;
}
App.act('crSupportGenerate',async el=>{
 const form=el.closest('form');if(!form||form.supportAiBusy)return;
 const c=CR(),subjectId=sectionSubject(),context=visualSupportContext(form),slot=form.querySelector('.support-ai-proposal');
 if(!subjectId){UI.toast('Selecciona la sección y asignatura antes de solicitar una propuesta con IA.','err');return}
 if(context.visualSupport.targetPanel&&supportPlanFromForm(UI.formData(form)).error){supportAiFailure(form,'Completa ambas gráficas antes de pedir que se conserve una.');return}
 if(context.visualSupport.type==='NONE'||!context.visualSupport.selectedQuestions.length){supportAiFailure(form,'Selecciona un tipo de recurso y al menos una pregunta para contextualizar el apoyo.');return}
 const stamp=visualSupportStamp(form),generateButton=form.querySelector('[data-act="crSupportGenerate"]');
 form.supportAiBusy=true;form.supportAiProposal=null;generateButton.disabled=true;generateButton.textContent='Generando…';
 slot.innerHTML='<p role="status">Daniela está preparando el apoyo para las preguntas seleccionadas…</p>';
 try{
  const payload={subjectId,questionId:'visualStyle',action:'EXAMPLE',message:context.visualSupport.type==='FUNCTION_GRAPH'?'Propón la gráfica de la pregunta, con su escala, símbolos, datos y descripción. Indica los supuestos para revisión del docente.':'Propón la orientación de uso editable de este apoyo visual para las preguntas seleccionadas. Usa los campos actuales. Pon solo el contenido para el estudiante en suggestedValue, sin revelar soluciones.',requestId:globalThis.crypto?.randomUUID?.()||`support-${Date.now()}`,currentDraft:context,knowledgeSourceIds:(c.cfg.knowledgeSourceIds||[]).slice(0,12)};
  if(c.draftId){payload.draftId=c.draftId;payload.expectedRevision=Number(c.revision)}
  const result=await App.api.post('/api/v1/authoring/turn',payload,{timeout:45000});
  if(!form.isConnected)return;
  if(stamp!==visualSupportStamp(form)){supportAiFailure(form,'El apoyo cambió durante la generación. Reintenta para usar el contexto actualizado.');return}
  if(context.visualSupport.type==='FUNCTION_GRAPH'){
   if(result.source!=='llm'||!result.graph){supportAiFailure(form,result.reply);return}
   const preview=await UI.graph.preview(form,{graph:result.graph},context.language);
   if(!form.isConnected||stamp!==visualSupportStamp(form))return;
   form.supportAiProposal={graph:result.graph,stamp};
   slot.innerHTML=`<div class="callout info" style="display:block"><b>Propuesta para revisar</b><p>${e(result.reply)}</p>${(result.assumptions||[]).map(s=>`<p>${e(s)}</p>`).join('')}${preview}<button type="button" class="btn sm pri" data-act="crSupportUseAi">Usar propuesta y editar</button></div>`;
   return;
  }
  const value=typeof result.suggestedValue==='string'?result.suggestedValue.trim():'';
  if(result.source!=='llm'||result.questionId!=='visualStyle'||!['EXAMPLE','ANSWER_CANDIDATE'].includes(result.intent)||!value||value.length>1000){supportAiFailure(form,result.reply);return}
  form.supportAiProposal={value,stamp};
  slot.innerHTML=`<div class="callout ok" style="display:block"><b>Propuesta de IA para revisar</b><p style="white-space:pre-wrap">${e(value)}</p><button type="button" class="btn sm sec" data-act="crSupportUseAi">Insertar en el contenido</button><details><summary>Explicación para el docente</summary><p>${e(result.reply||'')}</p></details></div>`;
 }catch(error){if(form.isConnected)supportAiFailure(form,error.message||'No se pudo consultar la IA.');}
 finally{form.supportAiBusy=false;if(generateButton.isConnected){generateButton.disabled=false;generateButton.textContent=form.elements.supportType.value==='FUNCTION_GRAPH'?'Proponer gráfica con IA':'Proponer con IA'}}
});
App.act('crSupportUseAi',el=>{
 const form=el.closest('form'),textarea=form?.elements.supportContent,proposal=form?.supportAiProposal;
 if(!textarea||!proposal)return;
 if(proposal.stamp!==visualSupportStamp(form)){supportAiFailure(form,'El apoyo cambió. Solicita una nueva propuesta.');return}
 if(proposal.graph){
  form.supportAiProposal=null;
  form.querySelector('.graph-builder').innerHTML=UI.graph.fields(proposal.graph);
  UI.graph.describe(form);
  form.querySelector('.support-ai-proposal').innerHTML='<p role="status">Revisa los parámetros y aplica la gráfica al borrador.</p>';
  form.elements.graphCount.dispatchEvent(new Event('input',{bubbles:true}));
  return;
 }
 form.supportAiProposal=null;textarea.value=[textarea.value.trim(),proposal.value].filter(Boolean).join('\n\n');
 textarea.dispatchEvent(new Event('input',{bubbles:true}));
 form.querySelector('.support-ai-proposal').innerHTML='<p role="status">Propuesta insertada para editar. Aplica al borrador cuando termines de revisarla.</p>';
});
App.act('crSupportTypeChanged',el=>{const form=el.closest('form'),rows=form?.elements.supportRows?.closest('.field'),cols=form?.elements.supportColumns?.closest('.field');if(rows)rows.querySelector('label').textContent=el.value==='SEQUENCE'?'Pasos sugeridos (uno por línea)':el.value==='ANALOGOUS_EXAMPLE'?'Partes del ejemplo (una por línea)':'Filas, pasos o partes (una por línea)';if(cols)cols.hidden=el.value!=='TABLE';UI.graph.update(form,el);renderSupportPreviewFromForm(form)});
App.act('crSupportModeChanged',el=>{const section=el.closest('form')?.querySelector('.support-custom-fields');if(section)section.hidden=el.value!=='CUSTOM';});
function phaseContextLabel(item){for(const [pi,phase] of (CR().cfg.phases||[]).entries()){const ii=(phase.items||[]).indexOf(item);if(ii>=0)return `Fase ${pi+1}: ${phase.name||'Fase'} · Pregunta ${ii+1}`}return 'Pregunta del taller'}
function pruneWorkshopContextDependencies(config){
 const ordered=(config?.phases||[]).flatMap(phase=>phase.items||[]),positions=new Map(ordered.map((item,index)=>[String(item.id||''),index]));
 ordered.forEach((item,index)=>{if(!Array.isArray(item.contextDependencyIds))return;item.contextDependencyIds=item.contextDependencyIds.filter(id=>positions.has(String(id))&&positions.get(String(id))<index)});
}
function renderSupportPreviewFromForm(form){
 const slot=form?.querySelector('.support-editor-preview');if(!slot)return;
 clearTimeout(form.graphPreviewTimer);
 const plan=supportPlanFromForm(UI.formData(form)),version=form.previewVersion=(form.previewVersion||0)+1;
 if(plan.error){slot.textContent=plan.error;return}
 if(plan.type!=='FUNCTION_GRAPH'){slot.outerHTML=supportPreview(plan);return}
 slot.textContent='Preparando vista previa…';
 form.graphPreviewTimer=setTimeout(async()=>{
  if(!form.isConnected)return;
  try{
   const html=await UI.graph.preview(form,plan,CR()?.cfg?.language);
   if(version===form.previewVersion)slot.innerHTML=html;
  }catch(error){if(version===form.previewVersion)slot.textContent=error.message||'Revisa los parámetros de la gráfica.'}
 },250);
}
function openAssessmentEditor(item,proposal){
 let spec=structuredClone(proposal||item.assessmentSpec||item.assessmentSpecNeedsReview?.spec||{});const legacy=spec.version!==3&&spec.version!==4;
 const allItems=(CR().cfg.phases||[]).flatMap((phase,phaseIndex)=>(phase.items||[]).map((row,itemIndex)=>({item:row,phaseIndex,itemIndex})));
 const currentPosition=allItems.findIndex(row=>row.item===item),priorItems=allItems.slice(0,currentPosition);
 const planPrerequisites=priorItems.filter(row=>row.item.activityPlan?.activityId);
 let activityScenario=String(item.scenario||'');
 let activityPlan=item.activityPlan?structuredClone(item.activityPlan):null;
 const rubricCatalog=CR().cfg.rubricCriteria||[],criteria=[...new Set([...(item.curriculum?.criterionIds||[]),...rubricCatalog.map(r=>r.id)])];
 let contextDependencyIds=Array.isArray(item.contextDependencyIds)?[...item.contextDependencyIds]:(()=>{const previous=priorItems.at(-1);return previous&&previous.phaseIndex===allItems[currentPosition]?.phaseIndex?[previous.item.id].filter(Boolean):[]})();
 const makeId=prefix=>`${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2,7)}`;
 let requirements=(spec.requirements||[]).map(r=>({id:r.id,criterionId:r.criterionId,label:r.label,evidenceIds:Array.isArray(r.evidenceIds)?[...r.evidenceIds]:[],description:legacy?'Aplica la regla específica que se configura abajo.':r.description,
  kind:r.kind||'CONTENT',demandRole:r.demandRole,rules:legacy?[{id:`legacy_rule_${r.id}`,text:r.description}]:r.rules||[],behavior:r.behavior||{},supportGuidance:r.supportGuidance||'',
  hints:legacy?(r.hints||[]).map((text,i)=>({id:`legacy_hint_${r.id}_${i+1}`,level:i+1,strategy:'REFLECTION',text,status:'REVIEWED'})):r.supportHints||[]}));
 const itemHints=spec.version===3||spec.version===4?spec.supportHints||[]:(item.hints||[]).map((text,i)=>({id:`legacy_item_hint_${i+1}`,level:i+1,strategy:'REFLECTION',text,status:'REVIEWED'}));
 const evenWeights=count=>Array.from({length:count},(_,i)=>Math.floor(10000/count)+(i<10000%count?1:0));
 const plannedComponents=()=>{
  if(Array.isArray(activityPlan?.scoringComponents))return activityPlan.scoringComponents;
  // A single scored achievement is valid without an optional multi-part plan.
  if(spec.version===4&&spec.componentScoring?.components?.length>1)return spec.componentScoring.components.map(component=>({id:component.id,label:component.label,criterionId:component.criterionId,...(component.mathRole?{mathRole:component.mathRole}:{}),
   competencyIds:component.competencyIds||[],learningObjectiveIds:component.learningObjectiveIds||[],conceptIds:component.conceptIds||[],curriculumCriterionIds:component.curriculumCriterionIds||[],
   demandRole:requirements.find(r=>component.requirementIds?.includes(r.id))?.demandRole||'PRODUCT',evidenceIds:[...new Set(component.requirementIds?.flatMap(id=>requirements.find(r=>r.id===id)?.evidenceIds||[])||[])],weightBps:component.weightBps}));
  return [];
 };
 const plannedComponentsText=()=>plannedComponents().map(component=>`${component.id} | ${component.label} | ${component.criterionId} | ${component.demandRole||'PRODUCT'} | ${(Number(component.weightBps||0)/100).toFixed(2)} | ${(component.evidenceIds||[]).join(', ')} | ${component.mathRole||''} | ${(component.competencyIds||[]).join(';')} | ${(component.learningObjectiveIds||[]).join(';')} | ${(component.conceptIds||[]).join(';')} | ${(component.curriculumCriterionIds||[]).join(';')}`).join('\n');
 const parsePlannedComponents=value=>String(value||'').split('\n').map(line=>line.trim()).filter(Boolean).map(line=>{
  const [id,label,criterionId,demandRole,weight,evidence='',mathRole='',competencies='',objectives='',concepts='',criteria='']=line.split('|').map(part=>part.trim());
  return {id,label,criterionId,demandRole,evidenceIds:evidence.split(',').map(part=>part.trim()).filter(Boolean),weightBps:Number.isFinite(Number(weight))?Math.round(Number(weight)*100):NaN,
   competencyIds:competencies.split(';').map(part=>part.trim()).filter(Boolean),learningObjectiveIds:objectives.split(';').map(part=>part.trim()).filter(Boolean),
   conceptIds:concepts.split(';').map(part=>part.trim()).filter(Boolean),curriculumCriterionIds:criteria.split(';').map(part=>part.trim()).filter(Boolean),...(mathRole?{mathRole}:{})};
 });
 let components=spec.version===4?structuredClone(spec.componentScoring.components):requirements.map((r,i)=>({id:`component_${r.id}`,label:r.label||`Componente ${i+1}`,criterionId:r.criterionId||item.curriculum?.criterionIds?.[0]||'',weightBps:evenWeights(requirements.length)[i],requirementIds:[r.id],levels:[
   {id:'none',achievementBps:0,label:'Sin evidencia',descriptor:'No hay evidencia suficiente para acreditar este componente.'},
   {id:'partial',achievementBps:5000,label:'Parcial',descriptor:'Resuelve una parte relevante, pero deja un elemento del componente sin demostrar.'},
   {id:'full',achievementBps:10000,label:'Logrado',descriptor:'Cumple el producto y las condiciones solicitadas para este componente.'}],defaultPartialLevelId:'partial',helpPenalty:'APPLY_POLICY'}));
  const rubricBandKey=value=>String(value||'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
 const read=(d,i,evidenceUnits=activityPlan?.evidenceUnits||[])=>{const key=`r${i}_`,prior=requirements[i]||{},rules=(d[key+'rules']||'').split('\n').map(x=>x.trim()).filter(Boolean);
  return {id:d[key+'id']||makeId('requirement'),criterionId:d[key+'criterion']||item.curriculum?.criterionIds?.[0]||'',label:(d[key+'label']||'').trim(),
   description:(d[key+'description']||'').trim(),kind:d[key+'kind']||'CONTENT',demandRole:d[key+'demandRole']||prior.demandRole||'PRODUCT',
   evidenceIds:evidenceUnits.length?evidenceUnits.filter((_,j)=>d[key+`evidence_${j}`]===true).map(unit=>unit.id):prior.evidenceIds||[],
   rules:rules.map((text,j)=>({...prior.rules?.[j],id:prior.rules?.[j]?.id||makeId('rule'),text})),
   behavior:{...(d[key+'evidence']?{evidencePolicy:d[key+'evidence']}:{}),...(d[key+'inference']?{inference:d[key+'inference']}:{}),
    ...(d[key+'placement']?{evidencePlacement:d[key+'placement']}:{}),...(d[key+'reuse']?{evidenceReuse:d[key+'reuse']}:{}),
    ...(d[key+'absence']?{allowExplicitAbsence:d[key+'absence']==='true'}:{}),...(d[key+'minimum']!==''?{minimumDistinctEvidence:Number(d[key+'minimum'])}:{})},
   supportGuidance:(d[key+'guidance']||'').trim()||undefined,hints:[0,1,2].map(j=>({id:d[key+`h${j}_id`]||prior.hints?.[j]?.id||makeId('hint'),
    level:Number(d[key+`h${j}_level`]||j+1),strategy:d[key+`h${j}_strategy`]||'GUIDED_QUESTION',text:(d[key+`h${j}_text`]||'').trim(),status:d[key+`h${j}_status`]||'DRAFT'})).filter(h=>h.text)} };
 const capture=()=>{
  const form=document.querySelector('#overlay form');if(!form)return null;const d=UI.formData(form);
  const previousEvidenceUnits=activityPlan?.evidenceUnits||[];
  const planEnabled=form.elements.planEnabled?.checked===true;
  if(planEnabled){
   const evidenceUnits=String(d.planEvidenceUnits||'').split('\n').map(line=>{const split=line.indexOf('|');return split<0?{id:'',description:line.trim()}:{id:line.slice(0,split).trim(),description:line.slice(split+1).trim()}}).filter(unit=>unit.id||unit.description);
   activityPlan={...(activityPlan||{}),activityId:activityPlan?.activityId||item.id||makeId('activity'),role:d.planRole||activityPlan?.role||'PRACTICE',
    purpose:(d.planPurpose||'').trim(),cognitiveOperation:(d.planOperation||'').trim(),evidenceUnits,
    criterionIds:criteria.filter((_,j)=>d[`planCriterion_${j}`]===true),
    prerequisiteActivityIds:planPrerequisites.filter((row,j)=>d[`planPrerequisite_${j}`]===true).map(row=>row.item.activityPlan.activityId),
    difficultyBand:d.planDifficulty||activityPlan?.difficultyBand||'FOUNDATION',curriculum:(()=>{const source=activityPlan?.curriculum||item.curriculum||{};return {competencyIds:source.competencyIds||[],learningObjectiveIds:source.learningObjectiveIds||[],conceptIds:source.conceptIds||[],curriculumCriterionIds:source.curriculumCriterionIds||[]}})()};
   activityScenario=String(d.planScenario||'').trim();
   {
    activityPlan.responseDemand={version:2,product:String(d.planProduct||'').trim(),justification:d.planJustification||'NOT_REQUIRED',support:d.planSupport||'NOT_REQUIRED',procedure:d.planProcedure||'NOT_REQUIRED'};
    activityPlan.preparation={...activityPlan.preparation,assumedKnowledge:String(d.planAssumed||'').split('\n').map(s=>s.trim()).filter(Boolean),newLearning:String(d.planNew||'').trim(),support:String(d.planPreparationSupport||'').trim(),rationale:String(d.planRationale||'').trim()};
    // An unchanged textarea can be a preview derived from the cards. Parsing it
    // as an explicit plan would discard cards added since the previous render.
    const planField=form.elements.planScoringComponents;
    if(planField&&planField.value!==planField.defaultValue){
     const planned=parsePlannedComponents(d.planScoringComponents);
     if(planned.length)activityPlan.scoringComponents=planned;else delete activityPlan.scoringComponents;
    }
   }
  }
  contextDependencyIds=priorItems.filter(row=>row.item.id&&d[`contextDependency_${row.item.id}`]===true).map(row=>String(row.item.id));
  if(activityPlan?.preparation)activityPlan.preparation.contextActivityIds=priorItems.filter(row=>contextDependencyIds.includes(String(row.item.id))).map(row=>row.item.activityPlan?.activityId).filter(Boolean);
  requirements=requirements.map((_,i)=>read(d,i,previousEvidenceUnits));
   const scorePlan=activityPlan?.scoringComponents||[];
  if(scorePlan.length){
   const defaultLevels=[{id:'none',achievementBps:0,label:'Sin evidencia',descriptor:'No hay evidencia suficiente para acreditar este componente.'},{id:'partial',achievementBps:5000,label:'Parcial',descriptor:'Resuelve una parte relevante, pero deja un elemento del componente sin demostrar.'},{id:'full',achievementBps:10000,label:'Logrado',descriptor:'Cumple el producto y las condiciones solicitadas para este componente.'}];
   components=scorePlan.map((planned,index)=>{
    const prior=components.find(component=>component.id===planned.id)||components[index]||{};
     const compatible=requirement=>requirement?.criterionId===planned.criterionId&&requirement.evidenceIds?.length&&requirement.evidenceIds.every(id=>(planned.evidenceIds||[]).includes(id));
     const retained=(prior.requirementIds||[]).filter(id=>compatible(requirements.find(requirement=>requirement.id===id)));
     const uniquelyMapped=requirements.filter(requirement=>compatible(requirement)&&scorePlan.filter(other=>other.criterionId===requirement.criterionId
       &&requirement.evidenceIds.every(id=>(other.evidenceIds||[]).includes(id))).length===1).map(requirement=>requirement.id);
     return {...prior,id:planned.id,label:planned.label,criterionId:planned.criterionId,weightBps:planned.weightBps,
      requirementIds:retained.length?retained:uniquelyMapped,competencyIds:planned.competencyIds||prior.competencyIds||[],learningObjectiveIds:planned.learningObjectiveIds||prior.learningObjectiveIds||[],
      conceptIds:planned.conceptIds||prior.conceptIds||[],curriculumCriterionIds:planned.curriculumCriterionIds||prior.curriculumCriterionIds||[],
      levels:prior.levels||defaultLevels,defaultPartialLevelId:prior.defaultPartialLevelId||'partial',helpPenalty:prior.helpPenalty||'APPLY_POLICY'};
   });
  }
  components=components.map((component,i)=>{const k=`c${i}_`,requirementIds=requirements.filter(r=>d[k+`req_${r.id}`]===true).map(r=>r.id),weight=Number(d[k+'weight']);
   const partial=Number(d[k+'partial']);
   const curriculum=item.activityPlan?.curriculum||item.curriculum||{},readCurriculum=(field)=>{
    const source=curriculum[field]||[],key={competencyIds:'competency',learningObjectiveIds:'objective',conceptIds:'concept',curriculumCriterionIds:'curriculumCriterion'}[field];
    return source.filter(id=>d[k+key+'_'+id]===true);
   };
   const weightField=form.elements[k+'weight'];
   const weightEdited=weightField&&weightField.value!==weightField.defaultValue;
   return {...component,label:(d[k+'label']||component.label||'').trim(),criterionId:d[k+'criterion']||component.criterionId||'',weightBps:scorePlan.length&&!weightEdited?component.weightBps:(Number.isFinite(weight)?Math.round(weight*100):0),requirementIds,
    competencyIds:readCurriculum('competencyIds'),learningObjectiveIds:readCurriculum('learningObjectiveIds'),conceptIds:readCurriculum('conceptIds'),curriculumCriterionIds:readCurriculum('curriculumCriterionIds'),
    mathRole:d[k+'mathRole']||undefined,
    levels:[{id:'none',achievementBps:0,label:'Sin evidencia',descriptor:(d[k+'zeroDesc']||'No hay evidencia suficiente para acreditar este componente.').trim()},
      {id:'partial',achievementBps:Number.isFinite(partial)?Math.round(partial*100):5000,label:(d[k+'partialLabel']||'Parcial').trim(),descriptor:(d[k+'partialDesc']||'Resuelve una parte relevante, pero deja un elemento del componente sin demostrar.').trim()},
      {id:'full',achievementBps:10000,label:(d[k+'fullLabel']||'Logrado').trim(),descriptor:(d[k+'fullDesc']||'Cumple el producto y las condiciones solicitadas para este componente.').trim()}],
    defaultPartialLevelId:'partial',helpPenalty:d[k+'helpPenalty']||'APPLY_POLICY'};
  });
  if(activityPlan&&scorePlan.length)activityPlan.scoringComponents=scorePlan.map(planned=>{
    const component=components.find(row=>row.id===planned.id)||{};
    return {...planned,competencyIds:component.competencyIds||[],learningObjectiveIds:component.learningObjectiveIds||[],
      conceptIds:component.conceptIds||[],curriculumCriterionIds:component.curriculumCriterionIds||[]};
  });
  const lines=(value,prior,prefix)=>String(value||'').split('\n').map(text=>text.trim()).filter(Boolean).map((text,i)=>({...prior?.[i],id:prior?.[i]?.id||makeId(prefix),text}));
  const splitLines=value=>String(value||'').split('\n').map(text=>text.trim()).filter(Boolean);
  const methodMode=d.methodMode||spec.methodPolicy?.mode||'ANY_VALID',allowedMethods=splitLines(d.methodAllowedMethods),methodExamples=splitLines(d.methodExamples);
  const methodPolicy=methodMode==='RESTRICTED'?{mode:methodMode,allowedMethods,examples:methodExamples}:methodExamples.length?{mode:methodMode,examples:methodExamples}:undefined;
  const responseRows=splitLines(d.rows),responseColumns=String(d.columns||'').split(',').map(x=>x.trim()).filter(Boolean);
  spec={version:4,responseType:d.responseType||spec.responseType||'OPEN_TEXT',evidencePolicy:d.evidence||spec.evidencePolicy||'PARAPHRASE_ALLOWED',requirements,
   componentScoring:{version:1,components},...(methodPolicy?{methodPolicy}:{}),
   rules:lines(d.rules,spec.rules,'rule'),behavior:spec.behavior||{},supportGuidance:(d.guidance||'').trim()||undefined,
   supportHints:[0,1,2].map(j=>({id:d[`g${j}_id`]||spec.supportHints?.[j]?.id||makeId('hint'),level:Number(d[`g${j}_level`]||j+1),strategy:d[`g${j}_strategy`]||'GUIDED_QUESTION',text:(d[`g${j}_text`]||'').trim(),status:d[`g${j}_status`]||'DRAFT',
      targetComponentIds:components.filter(c=>d[`g${j}_target_${c.id}`]===true).map(c=>c.id)})).filter(h=>h.text),
   ...(String(d.options||'').trim()?{options:String(d.options).split(',').map(x=>x.trim()).filter(Boolean)}:{}),
   ...((responseRows.length&&responseColumns.length)?{responseFormat:{rows:responseRows,columns:responseColumns}}:spec.responseFormat?{responseFormat:spec.responseFormat}:{}),
   ...(spec.supportPlan?{supportPlan:spec.supportPlan}:{}),...(spec.supportPlanMode?{supportPlanMode:spec.supportPlanMode}:{})};
  return {d,form};
 };
 const render=()=>{
  const oldModal=App.ui.modal,oldBody=document.querySelector('#overlay .mb'),scrollTop=oldBody?.scrollTop||0,active=document.activeElement,activeName=active?.name||'';
  const activeMatch=activeName.match(/^r(\d+)_(.+)$/),activeId=activeMatch?requirements[Number(activeMatch[1])]?.id:null,activeSuffix=activeMatch?.[2]||'';
  const openDetails=new Set([...(oldBody?.querySelectorAll('details[open][data-detail-key]')||[])].map(node=>node.dataset.detailKey));
  const isOpen=(key,fallback=false)=>openDetails.has(key)||(!oldBody&&fallback);
  const rubric=rubricCatalog;
   const componentCards=components.map((c,i)=>{const k=`c${i}_`,partial=c.levels.find(l=>l.id===c.defaultPartialLevelId)||c.levels[1]||{},
     members=requirements.map(r=>`<label class="checkline"><input type="checkbox" name="${k}req_${e(r.id)}" ${c.requirementIds.includes(r.id)?'checked':''}> ${e(r.label||r.id)}</label>`).join(''),
     curriculum=item.activityPlan?.curriculum||item.curriculum||{},curriculumCollections={competencyIds:['competencies',row=>row.name],learningObjectiveIds:['learningObjectives',row=>row.text],conceptIds:['concepts',row=>row.name||row.text],curriculumCriterionIds:['curriculumCriteria',row=>row.text]},
     attributionFields=Object.entries(curriculumCollections).map(([field,[collection,label]])=>{const ids=curriculum[field]||[],rows=S()[collection]||[],selected=new Set(c[field]||[]);return ids.length?`<fieldset><legend>${({competencyIds:'Competencias demostradas',learningObjectiveIds:'Objetivos demostrados',conceptIds:'Conceptos evaluados',curriculumCriterionIds:'Criterios curriculares aplicados'})[field]}</legend>${ids.map(id=>{const row=rows.find(entry=>entry.id===id);return `<label class="checkline"><input type="checkbox" name="${k}${({competencyIds:'competency',learningObjectiveIds:'objective',conceptIds:'concept',curriculumCriterionIds:'curriculumCriterion'})[field]}_${e(id)}" ${selected.has(id)?'checked':''}> ${e(row?label(row):id)}</label>`}).join('')}</fieldset>`:''}).join('');
    return `<details class="card assessment-requirement" data-detail-key="component:${e(c.id)}" style="margin:10px 0;padding:12px" ${isOpen(`component:${c.id}`,i===0)?'open':''}><summary><b>${e(c.label||`Componente ${i+1}`)}</b><span class="sp"></span>${UI.btn('Quitar','crAssessmentComponentRemove',{kind:'ghost',size:'sm',data:{i},disabled:components.length<=1})}</summary><div class="assessment-requirement-body">
      <input type="hidden" name="${k}id" value="${e(c.id)}">${UI.field('Nombre del componente',UI.input(k+'label',c.label||'',{ph:'Qué logro independiente se califica'}))}
      ${UI.field('Criterio de rúbrica',UI.sel(k+'criterion',criteria.map(id=>[id,rubric.find(row=>row.id===id)?.name||id]),c.criterionId||criteria[0]))}
      <p class="mut">Atribuye referentes sólo cuando los requisitos y la evidencia de este componente los demuestren. Los demás referentes de la actividad quedan como contexto.</p>${attributionFields}
      ${UI.field('Peso dentro de la pregunta (%)',UI.input(k+'weight',((c.weightBps||0)/100).toFixed(2),{type:'number',min:0.01,max:100,step:0.01}))}
      ${UI.field('Función ante la verificación matemática',UI.sel(k+'mathRole',[['','Sin función matemática asignada'],['RESULT','Resultado matemático'],['PROCESS','Planteamiento o procedimiento'],['EXPLANATION','Explicación']],c.mathRole||''),'El motor determinístico veta solo el componente Resultado. Los otros roles conservan evidencia semántica comprobada.')}
      <fieldset><legend>Requisitos que evalúa este componente</legend>${members||'<p class="mut">Agrega al menos un requisito.</p>'}</fieldset>
      ${UI.field('Logro parcial predeterminado (%)',UI.input(k+'partial',((partial.achievementBps??5000)/100).toFixed(2),{type:'number',min:0.01,max:99.99,step:0.01}))}
      ${UI.field('Etiqueta parcial',UI.input(k+'partialLabel',partial.label||'Parcial'))}${UI.field('Descriptor del parcial',UI.area(k+'partialDesc',partial.descriptor||'Resuelve una parte relevante, pero deja un elemento del componente sin demostrar.',{rows:2}))}
      ${UI.field('Criterio sin evidencia',UI.area(k+'zeroDesc',c.levels.find(l=>l.achievementBps===0)?.descriptor||'No hay evidencia suficiente para acreditar este componente.',{rows:2}))}
      ${UI.field('Criterio de logro completo',UI.area(k+'fullDesc',c.levels.find(l=>l.achievementBps===10000)?.descriptor||'Cumple el producto y las condiciones solicitadas para este componente.',{rows:2}))}
      ${UI.field('Efecto de las ayudas dirigidas',UI.sel(k+'helpPenalty',[['APPLY_POLICY','Aplicar factor institucional al componente'],['NO_DISCOUNT','No descontar puntos por ayudas']],c.helpPenalty||'APPLY_POLICY'))}</div></details>`;
   }).join('');
   const cards=requirements.map((r,i)=>{const k=`r${i}_`,hints=[0,1,2].map(j=>{const h=r.hints?.[j]||{};return `<div class="cfgrow"><b>Pista ${j+1}</b><input type="hidden" name="${k}h${j}_id" value="${e(h.id||makeId('hint'))}">${UI.field('Nivel',UI.sel(k+`h${j}_level`,[[String(j+1),String(j+1)]],String(h.level||j+1)))}${UI.field('Estrategia',UI.sel(k+`h${j}_strategy`,[['GUIDED_QUESTION','Pregunta guiada'],['ANALOGOUS_EXAMPLE','Ejemplo análogo'],['BREAKDOWN','Descomposición'],['REFLECTION','Reflexión']],h.strategy||'GUIDED_QUESTION'))}${UI.field('Texto de la pista',UI.area(k+`h${j}_text`,h.text||'',{rows:2,ph:'Una orientación breve que no revele la respuesta.'}))}${UI.field('Revisión',UI.sel(k+`h${j}_status`,[['DRAFT','Borrador'],['REVIEWED','Revisada por docente']],h.status||'DRAFT'))}</div>`}).join('');
   const evidenceMapping=activityPlan?.evidenceUnits?.length?`<fieldset><legend>Evidencias de la ficha que evalúa este requisito</legend>${activityPlan.evidenceUnits.map((unit,j)=>`<label class="checkline"><input type="checkbox" name="${k}evidence_${j}" ${(r.evidenceIds||[]).includes(unit.id)?'checked':''}> ${e(unit.id)} · ${e(unit.description)}</label>`).join('')}</fieldset>`:'';
   return `<details class="card assessment-requirement" data-detail-key="requirement:${e(r.id)}" style="margin:12px 0;padding:14px" ${isOpen(`requirement:${r.id}`,i===0)?'open':''}><summary><b>Requisito ${i+1} · ${e(r.label||'Sin nombre todavía')}</b><span class="sp"></span>${UI.btn('↑','crAssessmentMove',{kind:'ghost',size:'sm',data:{i,delta:-1},disabled:i===0})} ${UI.btn('↓','crAssessmentMove',{kind:'ghost',size:'sm',data:{i,delta:1},disabled:i===requirements.length-1})} ${UI.btn('Quitar','crAssessmentRemove',{kind:'ghost',size:'sm',data:{i}})}</summary><div class="assessment-requirement-body">
    <input type="hidden" name="${k}id" value="${e(r.id)}">${UI.field('Nombre visible',UI.input(k+'label',r.label,{ph:'Qué trabajo del estudiante se comprueba'}))}
    ${UI.field('Criterio de rúbrica',UI.sel(k+'criterion',criteria.map(id=>[id,(rubric.find(c=>c.id===id)?.name||rubric.find(c=>c.id===id)?.label||id)]),r.criterionId||criteria[0]))}
    ${UI.field('Tipo',UI.sel(k+'kind',[['CONTENT','Contenido'],['CHOICE','Elección'],['EVIDENCE','Evidencia'],['NEUTRAL_QUESTION','Pregunta neutral']],r.kind))}
    ${UI.field('Qué evalúa este requisito',UI.sel(k+'demandRole',[['PRODUCT','Producto solicitado'],['JUSTIFICATION','Justificación requerida'],['SUPPORT','Respaldo requerido'],['PROCEDURE','Procedimiento solicitado']],r.demandRole||'PRODUCT'))}
    ${UI.field('Descripción de aceptación',UI.area(k+'description',r.description,{rows:2,ph:'Resumen breve del criterio.'}))}
    ${evidenceMapping}
    ${UI.field('Reglas específicas (una por línea)',UI.area(k+'rules',(r.rules||[]).map(x=>x.text).join('\n'),{rows:3,ph:'Condiciones particulares para considerar este requisito logrado.'}))}
    <details data-detail-key="evidence:${e(r.id)}" ${isOpen(`evidence:${r.id}`)?'open':''}><summary>Parámetros de evidencia para este requisito</summary><p class="mut">Vacío = heredar configuración de la pregunta/taller.</p>
    ${UI.field('Evidencia',UI.sel(k+'evidence',[['','Heredar'],['NONE','No requiere sustento adicional'],['PARAPHRASE_ALLOWED','Acepta paráfrasis'],['LITERAL_REQUIRED','Exige literalidad']],r.behavior?.evidencePolicy||''))}
    ${UI.field('Inferencias',UI.sel(k+'inference',[['','Heredar'],['EXPLICIT_ONLY','Sólo información explícita'],['SUPPORTED','Acepta inferencia sustentada'],['SUPPORTED_AND_MARKED','Sustentada y señalada']],r.behavior?.inference||''))}
    ${UI.field('Ubicación de evidencia',UI.sel(k+'placement',[['','Heredar'],['EMBEDDED_ALLOWED','Puede ir en la misma respuesta'],['SEPARATE_REQUIRED','Debe presentarse por separado']],r.behavior?.evidencePlacement||''))}
    ${UI.field('Reutilización de evidencia',UI.sel(k+'reuse',[['','Heredar'],['ALLOW_REUSE','Un dato puede respaldar varios requisitos'],['REQUIRE_DISTINCT','Requiere datos distintos']],r.behavior?.evidenceReuse||''))}
    ${UI.field('Ausencia explícita',UI.sel(k+'absence',[['','Heredar'],['true','Indicar que no hay evidencia es válido'],['false','No se acepta ausencia como respuesta']],r.behavior?.allowExplicitAbsence==null?'':String(r.behavior.allowExplicitAbsence)))}
    ${UI.field('Cantidad mínima de datos distintos (0–6)',UI.input(k+'minimum',r.behavior?.minimumDistinctEvidence??'',{type:'number',min:0,max:6,ph:'Heredar'}))}</details>
    ${UI.field('Guía pública para orientar',UI.area(k+'guidance',r.supportGuidance,{rows:2,ph:'Estrategia que puede recibir el tutor sin ver la condición privada.'}))}
    <details data-detail-key="hints:${e(r.id)}" ${isOpen(`hints:${r.id}`)?'open':''}><summary>Pistas de este requisito (${hints? 'configurables':'0'})</summary>${hints||'<p class="mut">No hay pistas configuradas para este requisito.</p>'}</details></div></details>`;
  }).join('');
  const priorContextEditor=`<details class="card" data-detail-key="prior-context" ${isOpen('prior-context',false)?'open':''} style="margin:14px 0;padding:14px"><summary><b>Respuestas previas que pueden dar contexto</b> · ${contextDependencyIds.length} seleccionadas</summary><p class="mut">Selecciona sólo antecedentes necesarios para interpretar referencias de esta pregunta. Daniela y el evaluador los recibirán como contexto no verificado; no sustituyen la evidencia de la respuesta actual ni se califican otra vez. Si no seleccionas ninguno, se usarán el caso actual y las instrucciones de la pregunta.</p><fieldset>${priorItems.filter(row=>row.item.id).map(row=>`<label class="checkline"><input type="checkbox" name="contextDependency_${e(row.item.id)}" ${contextDependencyIds.includes(String(row.item.id))?'checked':''}> Fase ${row.phaseIndex+1} · Pregunta ${row.itemIndex+1}: ${e(String(row.item.question||row.item.q||row.item.prompt||'Pregunta').slice(0,180))}</label>`).join('')||'<p class="mut">No hay preguntas anteriores con identificador estable.</p>'}</fieldset><small class="mut">Máximo 6 antecedentes por pregunta. El caso y la rúbrica actual siguen siendo la fuente evaluativa.</small></details>`;
  const initialPlanEvidence=activityPlan?.evidenceUnits?.length?activityPlan.evidenceUnits:(item.expectedEvidence?[{id:'ev_1',description:item.expectedEvidence}]:[]);
  const activityPlanEditor=`<details class="card" data-detail-key="activity-plan" ${isOpen('activity-plan',Boolean(activityPlan))?'open':''} style="margin:14px 0;padding:14px"><summary><b>Plan de esta actividad</b> · ${activityPlan?'Configurado':'Opcional para talleres manuales'}</summary><p class="mut">Define el paso de aprendizaje antes de ajustar la evaluación. La consigna debe pedir el producto y las evidencias de esta ficha; los prerrequisitos solo pueden apuntar a actividades anteriores.</p><label class="checkline"><input type="checkbox" name="planEnabled" data-in="crActivityPlanToggle" ${activityPlan?'checked disabled':''}> Usar ficha pedagógica estructurada</label><input type="hidden" name="planActivityId" value="${e(activityPlan?.activityId||item.id||'')}"><div class="activity-plan-fields" ${activityPlan?'':'hidden'}>
   ${UI.field('Función en la secuencia',UI.sel('planRole',[['FOUNDATION','Base'],['PRACTICE','Práctica'],['INTEGRATION','Integración'],['TRANSFER','Transferencia']],activityPlan?.role||'PRACTICE'))}
   ${UI.field('Propósito de aprendizaje',UI.input('planPurpose',activityPlan?.purpose||item.learningPurpose||'',{ph:'Qué aprenderá o demostrará en este paso'}))}
   ${UI.field('Respuesta suficiente para este paso',UI.area('planProduct',activityPlan?.responseDemand?.product||'',{rows:2,ph:'Define el producto concreto que demuestra el aprendizaje de esta pregunta.'}))}
   ${UI.field('Justificación',UI.sel('planJustification',[['NOT_REQUIRED','No se pide'],['OPTIONAL','Opcional, sin afectar nota ni avance'],['REQUIRED','Requerida']],activityPlan?.responseDemand?.justification||'NOT_REQUIRED'))}
   ${UI.field('Respaldo adicional',UI.sel('planSupport',[['NOT_REQUIRED','No se pide'],['OPTIONAL','Opcional, sin afectar nota ni avance'],['REQUIRED','Requerido']],activityPlan?.responseDemand?.support||'NOT_REQUIRED'))}
   ${UI.field('Procedimiento',UI.sel('planProcedure',[['NOT_REQUIRED','No se pide'],['OPTIONAL','Opcional, sin afectar nota ni avance'],['REQUIRED','Requerido']],activityPlan?.responseDemand?.procedure||'NOT_REQUIRED'))}
   ${UI.field('Conocimientos ya disponibles (uno por línea)',UI.area('planAssumed',(activityPlan?.preparation?.assumedKnowledge||[]).join('\n'),{rows:2}))}
   ${UI.field('Aprendizaje nuevo',UI.input('planNew',activityPlan?.preparation?.newLearning||''))}
   ${UI.field('Apoyo para iniciar',UI.area('planPreparationSupport',activityPlan?.preparation?.support||'',{rows:2,id:'plan-preparation-support'}))}<small id="plan-preparation-support-error" data-testid="preparation-support-error" class="mut" role="alert" hidden>El apoyo para iniciar debe contener entre 3 y 900 caracteres.</small>
   ${UI.field('Por qué está preparado para este paso',UI.area('planRationale',activityPlan?.preparation?.rationale||'',{rows:2}))}
   ${UI.field('Caso o contexto de esta actividad',UI.area('planScenario',activityScenario,{rows:3,ph:'Contexto que necesita el estudiante para producir la evidencia'}))}
   ${UI.field('Operación cognitiva principal',UI.input('planOperation',activityPlan?.cognitiveOperation||item.cognitiveOperation||'',{ph:'Distinguir, comparar, explicar, diseñar…'}))}
   ${UI.field('Evidencias observables (una por línea: ID | descripción)',UI.area('planEvidenceUnits',initialPlanEvidence.map(unit=>`${unit.id} | ${unit.description}`).join('\n'),{rows:3,ph:'ev_1 | Dato del caso y qué permite concluir'}).replace('<textarea ','<textarea data-chg="crActivityPlanRefresh" '),'Conserva el ID si cambias la descripción; los requisitos evaluativos se enlazan con estos IDs.')}
   <fieldset><legend>Criterios de rúbrica para esta actividad</legend>${criteria.map((id,j)=>`<label class="checkline"><input type="checkbox" name="planCriterion_${j}" ${activityPlan?.criterionIds?.includes(id)||item.curriculum?.criterionIds?.includes(id)?'checked':''}> ${e(rubric.find(row=>row.id===id)?.name||rubric.find(row=>row.id===id)?.label||id)}</label>`).join('')||'<small class="mut">Agrega criterios a la rúbrica para poder asociarlos.</small>'}</fieldset>
   <fieldset><legend>Actividades previas necesarias</legend>${planPrerequisites.map((row,j)=>`<label class="checkline"><input type="checkbox" name="planPrerequisite_${j}" ${(activityPlan?.prerequisiteActivityIds||[]).includes(row.item.activityPlan.activityId)?'checked':''}> Fase ${row.phaseIndex+1} · ${e(row.item.activityPlan.purpose||row.item.question||'Actividad previa')}</label>`).join('')||'<small class="mut">No hay actividades anteriores con una ficha configurada.</small>'}</fieldset>
   <p class="mut">Si esta actividad evalúa dos o más logros independientes, define sus ponderaciones antes de generar reglas de evaluación. Formato: <code>ID | nombre | criterio de rúbrica | PRODUCT/JUSTIFICATION/SUPPORT/PROCEDURE | peso % | IDs de evidencia | RESULT/PROCESS/EXPLANATION (opcional)</code>. Los pesos deben sumar 100 %.</p>
   ${UI.field('Componentes de calificación planeados (uno por línea)',UI.area('planScoringComponents',plannedComponentsText(),{rows:3,ph:'id | logro | criterio rúbrica | tipo | peso | evidencias | función | competencias (;) | objetivos (;) | conceptos (;) | criterios curriculares (;)'}).replace('<textarea ','<textarea data-chg="crActivityPlanRefresh" '))}
   ${UI.field('Dificultad prevista',UI.sel('planDifficulty',[['FOUNDATION','Base'],['GUIDED','Guiada'],['TRANSFER','Transferencia']],activityPlan?.difficultyBand||'FOUNDATION'))}</div></details>`;
  UI.modal({className:'d7-dialog d7-attached',title:'Evaluación · '+String(item.question||item.q||item.prompt||'Pregunta').slice(0,72),pendingAssessment:!!proposal,wide:true,xwide:true,noFocus:true,trackDirty:true,dirty:!!oldModal?.dirty,submit:'Aplicar al borrador',body:
   `<div class="callout"><div><b>${e(phaseContextLabel(item))}</b><br>${e(item.question||item.q||item.prompt||'')}</div></div>`+
   '<section class="eval-group"><h3>1. Propósito y aprendizajes</h3>'+
   `<div class="d7-align"><div>${coverage.same(item.curriculum,item.activityPlan?.curriculum||item.curriculum)?'Vínculos de la pregunta · '+coverage.keysOf(item.curriculum).length:'La ficha y la pregunta tienen vínculos diferentes.'}</div><button type="button" class="btn btn-sm btn-sec" data-act="crAssessmentLinks" data-pi="${allItems[currentPosition]?.phaseIndex}" data-ii="${allItems[currentPosition]?.itemIndex}">Revisar vínculos</button></div>`+
   priorContextEditor+
   activityPlanEditor+
   '</section><section class="eval-group"><h3>2. Evidencias y requisitos</h3>'+
   (item.assessmentSpecNeedsReview?'<div class="callout warn">La pregunta o su contexto cambiaron. Estas reglas anteriores se conservaron para que las revises; al aplicar esta configuración quedarán vinculadas de nuevo.</div>':'')+
   '<p>Define cómo se demuestra cada requisito. Puedes plegar los apartados de evidencia y pistas para centrarte en el trabajo actual.</p>'+cards+
   UI.btn('Añadir requisito','crAssessmentAdd',{kind:'sec',disabled:requirements.length>=12})+
   `<div class="support-editor-preview"><b>Apoyo para esta pregunta:</b> ${e(editorSupportPlan(null,item)?.title||editorSupportPlan(null,item)?.type||'Sin apoyo propio')}</div>`+
   UI.btn('Configurar apoyo de esta pregunta','crAssessmentSupport',{kind:'sec'})+
   UI.field('Formato de respuesta',UI.sel('responseType',[['OPEN_TEXT','Texto libre'],['CHOICE_WITH_REASON','Selección con justificación'],['STRUCTURED_ROWS','Respuesta por filas y columnas']],spec.responseType||'OPEN_TEXT'))+
   UI.field('Política de evidencia predeterminada',UI.sel('evidence',[['NONE','Sin sustento adicional'],['PARAPHRASE_ALLOWED','Acepta paráfrasis'],['LITERAL_REQUIRED','Exige cita literal']],spec.evidencePolicy||'PARAPHRASE_ALLOWED'))+
   '</section><section class="eval-group"><h3>3. Calificación, métodos y ayudas</h3>'+
   '<details class="card" data-detail-key="component-scoring" '+(isOpen('component-scoring',true)?'open':'')+' style="margin:14px 0;padding:14px"><summary><b>Calificación por componentes y ayudas</b></summary><p class="mut">Los componentes deben sumar 100 %. Cada requisito se asigna una sola vez. El puntaje parcial y el factor de ayuda se aplican sólo al componente que corresponde.</p>'+componentCards+UI.btn('Añadir componente','crAssessmentComponentAdd',{kind:'sec',disabled:components.length>=12})+'</details>'+
    UI.field('Reglas generales de esta pregunta (una por línea)',UI.area('rules',(spec.version>=3?spec.rules||[]:[]).map(x=>x.text).join('\n'),{rows:3}))+
    `<details class="card" data-detail-key="method-policy" ${isOpen('method-policy',Boolean(spec.methodPolicy))?'open':''} style="margin:14px 0;padding:14px"><summary><b>Métodos de resolución</b></summary><p class="mut">Por defecto se acepta cualquier método matemáticamente válido. Restringe la lista solo cuando la consigna exige una técnica; los ejemplos ilustran, pero nunca se vuelven obligatorios ni alternativas permitidas.</p>${UI.field('Política',UI.sel('methodMode',[['ANY_VALID','Aceptar cualquier método válido'],['RESTRICTED','Restringir a métodos permitidos']],spec.methodPolicy?.mode||'ANY_VALID'))}${UI.field('Métodos permitidos (uno por línea; uno significa obligatorio y varios son alternativas)',UI.area('methodAllowedMethods',(spec.methodPolicy?.allowedMethods||[]).join(String.fromCharCode(10)),{rows:2,ph:'Ej.: aplicar la misma operación a ambos miembros'}))}${UI.field('Ejemplos ilustrativos, no obligatorios (uno por línea)',UI.area('methodExamples',(spec.methodPolicy?.examples||[]).join(String.fromCharCode(10)),{rows:2,ph:'Ej.: resolver por inspección'}))}</details>`+
   UI.field('Guía pública general',UI.area('guidance',spec.version>=3?spec.supportGuidance||'':'',{rows:2,ph:'Estrategias que puede usar el tutor.'}))+
   UI.field('Pistas generales (máximo 3)',[0,1,2].map(j=>{const h=itemHints[j]||{},targets=h.targetComponentIds||[];return `<details data-detail-key="general-hint:${j}" ${isOpen(`general-hint:${j}`)?'open':''}><summary>Pista general ${j+1}</summary><input type="hidden" name="g${j}_id" value="${e(h.id||makeId('hint'))}">${UI.field('Nivel',UI.sel(`g${j}_level`,[[String(j+1),String(j+1)]],String(h.level||j+1)))}${UI.field('Estrategia',UI.sel(`g${j}_strategy`,[['GUIDED_QUESTION','Pregunta guiada'],['ANALOGOUS_EXAMPLE','Ejemplo análogo'],['BREAKDOWN','Descomposición'],['REFLECTION','Reflexión']],h.strategy||'GUIDED_QUESTION'))}${UI.field('Texto',UI.area(`g${j}_text`,h.text||'',{rows:2}))}<fieldset><legend>Componentes a los que orienta</legend>${components.map(c=>`<label class="checkline"><input type="checkbox" name="g${j}_target_${e(c.id)}" ${targets.includes(c.id)?'checked':''}> ${e(c.label||c.id)}</label>`).join('')}</fieldset>${UI.field('Revisión',UI.sel(`g${j}_status`,[['DRAFT','Borrador'],['REVIEWED','Revisada por docente']],h.status||'DRAFT'))}</details>`}).join(''))+
   UI.field('Opciones (sólo selección)',UI.input('options',(spec.options||[]).join(', ')))+
   UI.field('Filas del formato (una por línea)',UI.area('rows',(spec.responseFormat?.rows||[]).join('\n'),{rows:3}))+
   UI.field('Columnas del formato (separadas por coma)',UI.input('columns',(spec.responseFormat?.columns||[]).join(', ')))+'</section>',
   onRequestClose:()=>{const modal=App.ui.modal;UI.confirm('Hay cambios de evaluación sin aplicar. ¿Descartarlos?',()=>{modal.dirty=false;UI.close(true);UI.close(true)},{title:'Descartar cambios',ok:'Descartar',danger:true})},
   onSubmit:(d,form)=>{
     const captured=capture();if(captured?.d)d=captured.d;
     const planEnabled=form.elements.planEnabled?.checked===true;
      if(planEnabled&&activityPlan?.scoringComponents?.length===1){
       UI.toast('Revisa el plan de componentes. Incluye al menos dos logros o deja el campo vacío para usar las tarjetas.','err');
       form.elements.planScoringComponents?.focus();return false
      }
      if(contextDependencyIds.length>6){UI.toast('Selecciona como máximo 6 respuestas previas para contextualizar esta pregunta.','err');return false}
    const built=requirements.map((_,i)=>{const {hints,...requirement}=read(d,i);return {...requirement,supportHints:hints}}),availableCriterionIds=new Set(criteria.map(id=>String(id)));
    if(!built.length||built.some(r=>!r.label||!r.criterionId||!availableCriterionIds.has(String(r.criterionId))||!r.description)){UI.toast('Cada requisito necesita nombre, un criterio disponible seleccionado y descripción.','err');return false}
    if(built.some(r=>r.rules.some(x=>x.text.length<8)||r.behavior.minimumDistinctEvidence!=null&&(!Number.isInteger(r.behavior.minimumDistinctEvidence)||r.behavior.minimumDistinctEvidence<0||r.behavior.minimumDistinctEvidence>6))){UI.toast('Revisa las reglas y los parámetros de cantidad de evidencia.','err');return false}
      if((d.methodMode||'ANY_VALID')==='ANY_VALID'&&String(d.methodAllowedMethods||'').split('\n').some(value=>value.trim())){UI.toast('Selecciona “Restringir a métodos permitidos” para que la lista tenga efecto; los ejemplos no limitan métodos.','err');return false}
      if(spec.methodPolicy?.mode==='RESTRICTED'){
       const methods=spec.methodPolicy.allowedMethods||[],keys=methods.map(value=>String(value).normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim());
       if(!methods.length||new Set(keys).size!==keys.length){UI.toast('Escribe métodos permitidos distintos para aplicar la restricción.','err');return false}
       if(!built.some(requirement=>requirement.demandRole==='PROCEDURE')){UI.toast('Vincula el método a un requisito de procedimiento.','err');return false}
       if(!components.some(component=>component.mathRole==='PROCESS'&&component.requirementIds.some(id=>built.find(requirement=>requirement.id===id)?.demandRole==='PROCEDURE'))){UI.toast('Vincula el requisito de procedimiento a un componente con función PROCESS.','err');return false}
       if(planEnabled&&activityPlan?.responseDemand?.procedure!=='REQUIRED'){UI.toast('El plan pedagógico debe marcar el procedimiento como requerido para restringir el método.','err');return false}
      }
     const assigned=components.flatMap(c=>c.requirementIds),sum=components.reduce((n,c)=>n+c.weightBps,0);
     const repeatedBandText=components.some(component=>['label','descriptor'].some(key=>{
       const values=component.levels.map(level=>rubricBandKey(level[key])).filter(Boolean);return new Set(values).size!==values.length;
     }));
    const deterministicMath=item.mathVerification&&item.mathVerificationPolicy?.verificationMode==='DETERMINISTIC'&&item.semanticVerificationRequired===true;
    const mathRoles=components.map(component=>component.mathRole);
    if(deterministicMath&&mathRoles.some(Boolean)&&(mathRoles.some(role=>!role)||!mathRoles.includes('RESULT'))){UI.toast('Asigna una función matemática a cada componente e incluye al menos un Resultado matemático.','err');return false}
     if(repeatedBandText){UI.toast('Cada banda de un componente necesita una etiqueta y un descriptor distintos para que el nivel de logro sea claro.','err');return false}
     if(!components.length||sum!==10000||components.some(c=>!c.label||!c.criterionId||!c.requirementIds.length||c.levels[1].achievementBps<=0||c.levels[1].achievementBps>=10000||c.levels.some(l=>l.descriptor.length<8))
      ||assigned.length!==built.length||new Set(assigned).size!==built.length||built.some(r=>!assigned.includes(r.id))
      ||components.some(c=>c.requirementIds.some(id=>built.find(r=>r.id===id)?.criterionId!==c.criterionId))){
      UI.toast('Distribuye todos los requisitos una sola vez, mantén los componentes en 100 % y revisa los niveles y criterios.','err');return false
    }
    if(planEnabled){
      const evidenceUnits=activityPlan?.evidenceUnits||[],evidenceIds=evidenceUnits.map(unit=>String(unit.id||'')),availableCriteria=new Set(rubricCatalog.map(row=>String(row.id))),priorActivityIds=new Set(planPrerequisites.map(row=>String(row.item.activityPlan.activityId)));
      const duplicateActivity=(CR().cfg.phases||[]).flatMap(phase=>phase.items||[]).some(row=>row!==item&&row.activityPlan?.activityId===activityPlan?.activityId);
      if(evidenceIds.some(id=>!/^ev_[a-zA-Z0-9_-]{1,58}$/.test(id))){
       UI.toast('Cada ID de evidencia debe empezar por ev_ y continuar con 1 a 58 letras sin tildes, números, guiones o guiones bajos. Por ejemplo, ev_1.','err');
       form.elements.planEvidenceUnits?.focus();return false
      }
      const invalidEvidence=evidenceUnits.some(unit=>!String(unit.description||'').trim())||new Set(evidenceIds).size!==evidenceIds.length;
      if(!activityPlan?.activityId||duplicateActivity||!String(activityPlan.purpose||'').trim()||!String(activityPlan.cognitiveOperation||'').trim()||!evidenceUnits.length||invalidEvidence
        ||!activityPlan.criterionIds?.length||activityPlan.criterionIds.some(id=>!availableCriteria.has(String(id)))
        ||(activityPlan.prerequisiteActivityIds||[]).some(id=>!priorActivityIds.has(String(id)))){
        UI.toast('Completa el propósito y la operación, define evidencias con IDs únicos, asigna criterios de rúbrica y revisa los prerrequisitos.','err');return false
      }
      const preparationSupport=String(activityPlan?.preparation?.support||'').trim(),preparationSupportField=form.elements.planPreparationSupport,preparationSupportError=form.querySelector('[data-testid="preparation-support-error"]');
      if(preparationSupport.length<3||preparationSupport.length>900){
        preparationSupportField?.setAttribute('aria-invalid','true');
        preparationSupportField?.setAttribute('aria-describedby','plan-preparation-support-error');
        if(preparationSupportError)preparationSupportError.hidden=false;
        preparationSupportField?.focus();
        UI.toast('Revisa «Apoyo para iniciar»: escribe entre 3 y 900 caracteres.','err');return false
      }
      preparationSupportField?.removeAttribute('aria-invalid');preparationSupportField?.removeAttribute('aria-describedby');if(preparationSupportError)preparationSupportError.hidden=true;
      if(activityPlan.responseDemand?.version!==2||!String(activityPlan.responseDemand.product||'').trim()||!activityPlan.preparation?.newLearning||!activityPlan.preparation?.rationale){
        UI.toast('Completa el producto esperado, qué aprendizaje aporta este paso y por qué el estudiante está preparado para abordarlo.','err');return false
      }
      const allowedEvidence=new Set(evidenceIds);
      if(built.some(requirement=>!activityPlan.criterionIds.includes(requirement.criterionId)||!requirement.evidenceIds?.length||requirement.evidenceIds.some(id=>!allowedEvidence.has(String(id))))){
        UI.toast('Cada requisito debe apuntar a un criterio y al menos una evidencia de esta actividad. Ajusta las asociaciones antes de guardar.','err');return false
      }
       const planned=plannedComponents();
      if(planned.length){
        const validRoles=new Set(['PRODUCT','JUSTIFICATION','SUPPORT','PROCEDURE']),plannedIds=planned.map(component=>String(component.id||'')),plannedWeight=planned.reduce((total,component)=>total+(Number(component.weightBps)||0),0);
        const planMalformed=planned.length<2||planned.length>12||new Set(plannedIds).size!==plannedIds.length||plannedWeight!==10000||planned.some(component=>!component.label||!availableCriteria.has(String(component.criterionId))||!activityPlan.criterionIds.includes(component.criterionId)||!validRoles.has(component.demandRole)||!Array.isArray(component.evidenceIds)||!component.evidenceIds.length||component.evidenceIds.some(id=>!/^ev_[a-zA-Z0-9_-]{1,58}$/.test(String(id))||!allowedEvidence.has(String(id)))||new Set(component.evidenceIds).size!==component.evidenceIds.length);
        const invalidMapping=components.some(component=>{const plan=planned.find(row=>row.id===component.id);return !plan||component.requirementIds.some(id=>{const requirement=built.find(row=>row.id===id);return !requirement||requirement.criterionId!==plan.criterionId||!requirement.evidenceIds?.length||requirement.evidenceIds.some(evidenceId=>!plan.evidenceIds.includes(evidenceId))})});
        if(planMalformed||invalidMapping||components.length!==planned.length||components.some(component=>{const plan=planned.find(row=>row.id===component.id);return !plan||component.label!==plan.label||component.criterionId!==plan.criterionId||component.weightBps!==plan.weightBps})){UI.toast('Revisa el plan de componentes: cada requisito debe quedar asignado una sola vez a un logro con criterio, evidencia y peso válidos.','err');return false}
       activityPlan.scoringComponents=planned;
      }
    }
     const next={version:4,responseType:d.responseType||'OPEN_TEXT',evidencePolicy:d.evidence,requirements:built,componentScoring:{version:1,components},...(spec.methodPolicy?{methodPolicy:spec.methodPolicy}:{}),
     rules:(d.rules||'').split('\n').map((text,i)=>({...spec.rules?.[i],id:spec.rules?.[i]?.id||makeId('rule'),text:text.trim()})).filter(x=>x.text),
     behavior:spec.behavior||{},supportGuidance:(d.guidance||'').trim()||undefined,
     supportHints:[0,1,2].map(j=>({id:d[`g${j}_id`]||makeId('hint'),level:Number(d[`g${j}_level`]||j+1),strategy:d[`g${j}_strategy`]||'GUIDED_QUESTION',text:(d[`g${j}_text`]||'').trim(),status:d[`g${j}_status`]||'DRAFT',
      targetComponentIds:components.filter(c=>d[`g${j}_target_${c.id}`]===true).map(c=>c.id)})).filter(h=>h.text),
     ...(spec.supportPlan?{supportPlan:spec.supportPlan}:{}),...(spec.supportPlanMode?{supportPlanMode:spec.supportPlanMode}:{})};
    if(next.responseType==='CHOICE_WITH_REASON')next.options=(d.options||'').split(',').map(x=>x.trim()).filter(Boolean);
    if(next.responseType==='STRUCTURED_ROWS')next.responseFormat={rows:(d.rows||'').split('\n').map(x=>x.trim()).filter(Boolean),columns:(d.columns||'').split(',').map(x=>x.trim()).filter(Boolean)};
    App.ui.modal.dirty=false;App.mutate(()=>{item.assessmentSpec=next;item.contextDependencyIds=[...contextDependencyIds];if(planEnabled&&activityPlan){item.activityPlan=structuredClone(activityPlan);item.learningPurpose=activityPlan.purpose;item.cognitiveOperation=activityPlan.cognitiveOperation;item.expectedEvidence=activityPlan.evidenceUnits.map(unit=>unit.description).join('; ');if((item.scenario||'')!==activityScenario)coverage.mark(item);item.scenario=activityScenario;item.curriculum={...(item.curriculum||{}),criterionIds:[...activityPlan.criterionIds]}}if(spec.supportPlanMode==='CUSTOM'&&spec.supportPlan){item.supportPlanMode='CUSTOM';item.supportPlan=spec.supportPlan}else if(spec.supportPlanMode){item.supportPlanMode=spec.supportPlanMode;delete item.supportPlan}delete next.supportPlan;delete next.supportPlanMode;delete item.assessmentSpecNeedsReview;
      const cfg=CR().cfg,allActivities=(cfg.phases||[]).flatMap(phase=>phase.items||[]);if(allActivities.length&&allActivities.every(row=>row.activityPlan?.activityId&&row.activityPlan?.purpose&&row.activityPlan?.cognitiveOperation&&row.activityPlan?.evidenceUnits?.length&&row.activityPlan?.criterionIds?.length))cfg.pedagogicalDesignVersion=Math.max(Number(cfg.pedagogicalDesignVersion)||1,allActivities.every(row=>row.activityPlan?.responseDemand&&row.activityPlan?.preparation)?2:1);
      cfg.pedagogicalReview={version:1,status:'NEEDS_REVIEW',issues:[{severity:'WARN',code:'TEACHER_ACTIVITY_PLAN_EDITED',path:`phases.${phaseContextLabel(item)}`,message:'La ficha, la consigna o su evaluación cambió después de la revisión. Confirma que las evidencias solicitadas y los criterios locales siguen alineados.',action:'Revisa la coherencia del candidato antes de publicar'}]};
    });
    UI.toast('Configuración aplicada al borrador. Guarda para probarla.');
   }});
  const body=document.querySelector('#overlay .mb');if(body)body.scrollTop=scrollTop;
  const nextName=activeId?`r${requirements.findIndex(row=>row.id===activeId)}_${activeSuffix}`:activeName;
  if(nextName){const next=App.ui.modal&&document.querySelector(`#overlay [name="${CSS.escape(nextName)}"]`);if(next){next.focus();try{next.setSelectionRange(active.selectionStart,active.selectionEnd)}catch{}}}
 };
 App.act('crActivityPlanToggle',el=>{capture();const fields=el.closest('form')?.querySelector('.activity-plan-fields');if(fields)fields.hidden=!el.checked;render()});
 App.act('crActivityPlanRefresh',()=>{capture();render()});
 App.act('crAssessmentAdd',()=>{capture();if(requirements.length<12){const r={id:makeId('requirement'),criterionId:item.curriculum?.criterionIds?.[0]||'',label:'',description:'',kind:'CONTENT',rules:[],behavior:{},supportGuidance:'',hints:[]};requirements.push(r);if(!activityPlan?.scoringComponents?.length){components.push({id:makeId('component'),label:'',criterionId:r.criterionId,weightBps:0,requirementIds:[r.id],levels:[{id:'none',achievementBps:0,label:'Sin evidencia',descriptor:'No hay evidencia suficiente para acreditar este componente.'},{id:'partial',achievementBps:5000,label:'Parcial',descriptor:'Resuelve una parte relevante, pero deja un elemento del componente sin demostrar.'},{id:'full',achievementBps:10000,label:'Logrado',descriptor:'Cumple el producto y las condiciones solicitadas para este componente.'}],defaultPartialLevelId:'partial',helpPenalty:'APPLY_POLICY'});components.forEach((c,i)=>c.weightBps=evenWeights(components.length)[i])}render()}});
 App.act('crAssessmentRemove',el=>{capture();render();const i=Number(el.dataset.i);UI.confirm('Se quitarán el requisito y sus reglas y pistas del borrador. ¿Continuar?',()=>{requirements.splice(i,1);render()},{title:'Quitar requisito',ok:'Quitar'})});
 App.act('crAssessmentMove',el=>{capture();const i=Number(el.dataset.i),j=i+Number(el.dataset.delta);if(j>=0&&j<requirements.length){[requirements[i],requirements[j]]=[requirements[j],requirements[i]];render()}});
 App.act('crAssessmentComponentAdd',()=>{capture();if(components.length<12){const assigned=new Set(components.flatMap(c=>c.requirementIds)),candidate=requirements.find(r=>!assigned.has(r.id));components.push({id:makeId('component'),label:'',criterionId:candidate?.criterionId||item.curriculum?.criterionIds?.[0]||'',weightBps:0,requirementIds:candidate?[candidate.id]:[],levels:[{id:'none',achievementBps:0,label:'Sin evidencia',descriptor:'No hay evidencia suficiente para acreditar este componente.'},{id:'partial',achievementBps:5000,label:'Parcial',descriptor:'Resuelve una parte relevante, pero deja un elemento del componente sin demostrar.'},{id:'full',achievementBps:10000,label:'Logrado',descriptor:'Cumple el producto y las condiciones solicitadas para este componente.'}],defaultPartialLevelId:'partial',helpPenalty:'APPLY_POLICY'});components.forEach((c,i)=>c.weightBps=evenWeights(components.length)[i]);render()}});
 App.act('crAssessmentComponentRemove',el=>{capture();const i=Number(el.dataset.i);if(components.length>1){components.splice(i,1);components.forEach((c,j)=>c.weightBps=evenWeights(components.length)[j]);render()}});
 App.act('crAssessmentSupport',()=>{capture();render();const currentPhase=CR().cfg.phases?.find(phase=>(phase.items||[]).includes(item)),pi=(CR().cfg.phases||[]).indexOf(currentPhase),ii=(currentPhase?.items||[]).indexOf(item);openVisualSupportEditor({phase:currentPhase,item,phaseIndex:pi,itemIndex:ii,onApply:({mode,plan})=>{spec.supportPlanMode=mode;if(mode==='CUSTOM'){spec.supportPlan=plan}else delete spec.supportPlan;render()}})});
 render();
}
function openAssessmentDefaults(){
 const c=CR().cfg,defaults=structuredClone(c.assessmentDefaults||{}),b=defaults.behavior||{};
 const makeId=prefix=>`${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2,7)}`;
 UI.modal({className:'d7-dialog',title:'Valores generales de evaluación',wide:true,submit:'Aplicar al borrador',body:
  '<p>Estos valores se heredan en preguntas y requisitos, salvo que un editor los sobrescriba.</p>'+UI.field('Política de evidencia',UI.sel('evidencePolicy',[['NONE','No requiere evidencia adicional'],['PARAPHRASE_ALLOWED','Acepta paráfrasis'],['LITERAL_REQUIRED','Exige cita literal']],b.evidencePolicy||'PARAPHRASE_ALLOWED'))+UI.field('Inferencias',UI.sel('inference',[['EXPLICIT_ONLY','Sólo información explícita'],['SUPPORTED','Acepta inferencias sustentadas'],['SUPPORTED_AND_MARKED','Sustentadas y señaladas']],b.inference||'SUPPORTED'))+
  UI.field('Ubicación del sustento',UI.sel('placement',[['EMBEDDED_ALLOWED','Puede ir integrado en la respuesta'],['SEPARATE_REQUIRED','Debe presentarse por separado']],b.evidencePlacement||'EMBEDDED_ALLOWED'))+
  UI.field('Reutilización de evidencia',UI.sel('reuse',[['ALLOW_REUSE','Un dato puede respaldar varios requisitos'],['REQUIRE_DISTINCT','Requiere datos distintos']],b.evidenceReuse||'ALLOW_REUSE'))+
  UI.field('Aceptar ausencia de evidencia explícita',UI.sel('absence',[['false','No'],['true','Sí']],String(b.allowExplicitAbsence||false)))+
  UI.field('Cantidad mínima de datos distintos (0–6)',UI.input('minimum',b.minimumDistinctEvidence??0,{type:'number',min:0,max:6}))+
  UI.field('Reglas generales del taller (una por línea)',UI.area('rules',(defaults.rules||[]).map(x=>x.text).join('\n'),{rows:4}))+
  UI.field('Orientación pública general',UI.area('guidance',defaults.supportGuidance||'',{rows:3})),
  onSubmit:d=>{const minimum=Number(d.minimum);if(!Number.isInteger(minimum)||minimum<0||minimum>6){UI.toast('La cantidad debe estar entre 0 y 6.','err');return false}
   App.mutate(()=>{c.assessmentDefaults={behavior:{evidencePolicy:d.evidencePolicy,inference:d.inference,evidencePlacement:d.placement,evidenceReuse:d.reuse,allowExplicitAbsence:d.absence==='true',minimumDistinctEvidence:minimum},
    rules:(d.rules||'').split('\n').map((text,i)=>({id:defaults.rules?.[i]?.id||makeId('rule'),text:text.trim()})).filter(x=>x.text),supportGuidance:(d.guidance||'').trim()||undefined}});
   UI.toast('Valores generales aplicados al borrador.');
  }});
}
App.act('crAssessmentDefaults',openAssessmentDefaults);
App.act('crItemAssessment',el=>{const pi=Number(el.dataset.pi),ii=Number(el.dataset.ii),cfg=CR().cfg,item=cfg.phases?.[pi]?.items?.[ii];if(item)openAssessmentEditor(item)});
App.act('crItemAttempts',el=>{
 const cfg=CR().cfg,phase=cfg.phases?.[Number(el.dataset.pi)],item=phase?.items?.[Number(el.dataset.ii)],policy=cfg.responsePolicy;
 if(!item||policy?.version!==2){UI.toast('Configura primero la política de respuestas del taller.','info');return}
 const inherited=Number(policy.maxAttemptsPerItem||8),prior=item.responsePolicyOverride?.maxAttemptsPerItem;
 UI.modal({className:'d7-dialog',title:'Intentos de esta pregunta',submit:'Aplicar al borrador',body:
  '<p>El límite se fija en la versión que se publique. Cambiarlo no reinicia una prueba ni una sesión en curso.</p>'+UI.field('Aplicación',UI.sel('attemptMode',[['INHERIT',`Heredar del taller · ${inherited} respuestas`],['CUSTOM','Personalizar esta pregunta']],prior==null?'INHERIT':'CUSTOM'))+
  UI.field('Máximo de respuestas (2–20)',UI.input('attempts',prior??inherited,{type:'number',min:2,max:20}))+
  '<small class="mut">Las aclaraciones, pistas, replays idempotentes y fallos técnicos no cuentan como respuesta evaluable.</small>',
  onSubmit:data=>{const value=Number(data.attempts);if(data.attemptMode==='CUSTOM'&&(!Number.isInteger(value)||value<2||value>20)){UI.toast('Ingresa un entero entre 2 y 20.','err');return false}
   App.mutate(()=>{if(data.attemptMode==='INHERIT')delete item.responsePolicyOverride;else item.responsePolicyOverride={maxAttemptsPerItem:value}});
   UI.toast(data.attemptMode==='INHERIT'?'La pregunta heredará el límite del taller.':'Límite personalizado aplicado al borrador.');
  }});
});
App.act('crItemSupport',el=>{
 const pi=Number(el.dataset.pi),ii=Number(el.dataset.ii),phase=CR().cfg.phases?.[pi],item=phase?.items?.[ii];if(!phase||!item)return;
 if(!item.id){item.id=`visual_${pi}_${ii}_${Date.now().toString(36)}`;App.ui.f.crDirty=true}
 openVisualSupportEditor({phase,item,phaseIndex:pi,itemIndex:ii,graph:el.dataset.graph==='1'});
});
App.act('crPhaseSupport',el=>{
 const pi=Number(el.dataset.pi),phase=CR().cfg.phases?.[pi];if(!phase)return;
 for(const [ii,item] of (phase.items||[]).entries())if(!item.id){item.id=`visual_${pi}_${ii}_${Date.now().toString(36)}`;App.ui.f.crDirty=true}
 openVisualSupportEditor({phase,phaseIndex:pi});
});
App.act('crGenerateAssessment',async el=>{
 const pi=Number(el.dataset.pi),ii=Number(el.dataset.ii);
 try{if(!await saveAuthoringDraft())return;const c=CR(),item=c.cfg.phases[pi].items[ii];
  setCreatorActionProgress('ITEM_ASSESSMENT','Proponiendo requisitos y apoyos para esta pregunta…','Daniela está preparando la evaluación');
  const result=await App.api.post('/api/v1/authoring/drafts/'+encodeURIComponent(c.draftId)+'/item-assessment',{itemId:item.id,expectedRevision:c.revision});
  if(c.revision!==result.draftRevision)throw new Error('El borrador cambió durante la propuesta. Conservamos tus cambios.');
  openAssessmentEditor(item,result.assessmentSpec);
 }catch(error){UI.toast(error.message||'No se pudieron proponer requisitos.','err')}
 finally{clearCreatorActionProgress()}
});
App.act('crResponsePolicy',async()=>{
 const cfg=CR().cfg,ids=cfg.knowledgeSourceIds||[];let institutionDefault=8;
 try{institutionDefault=Number((await App.api.get('/api/v1/academic/response-policy-defaults')).defaultMaxAttemptsPerItem)||8}catch(error){UI.toast(error.message||'No se pudo consultar el predeterminado institucional.','err');return}
 const p=cfg.responsePolicy||{};
 UI.modal({className:'d7-dialog',title:'Respuestas y apoyo',wide:true,submit:'Aplicar al borrador',body:
 '<p>Las respuestas parciales se pueden completar sin pedir pistas. Los errores técnicos no consumen intentos. Al alcanzar el límite de respuestas, el trabajo pendiente pasa a revisión docente.</p>'+
 `<p>Predeterminado institucional vigente: <b>${institutionDefault}</b>. Al aplicar, el valor queda fijado en este borrador y no cambia talleres publicados ni sesiones activas.</p>`+
 UI.field('Máximo de respuestas por pregunta (2–20)',UI.input('attempts',p.maxAttemptsPerItem||institutionDefault,{type:'number',min:2,max:20}))+
 UI.field('Ofrecer apoyo después de estos intentos (sin obligarlo)',UI.input('recommend',p.recommendHelpAfterAttempts||2,{type:'number'}))+
  UI.field('Máximo de pistas por pregunta (0–3)',UI.input('helps',p.maxHelpDeliveries??3,{type:'number'}))+
 UI.field('Al agotar pistas',UI.sel('afterHelpLimit',[['REVIEW_AND_CONTINUE','Permitir continuar y dejar la pregunta para revisión'],['KEEP_REVISING','Mantener la pregunta abierta hasta resolverla o agotar intentos']],p.afterHelpLimit||'REVIEW_AND_CONTINUE'))+
 UI.field('Contexto de la respuesta',UI.sel('context',[['CUMULATIVE','Permitir completar respuestas anteriores del mismo ejercicio'],['LATEST_ONLY','Evaluar sólo la respuesta más reciente']],p.evidenceMode||'CUMULATIVE'))+
 ids.map((id,i)=>UI.field('Uso de '+((S().knowledgeSources||[]).find(s=>s.id===id)?.title||'documento '+(i+1)),UI.sel('source_'+i,[['AUTHORING_GUIDANCE','Instrucciones para diseñar el taller'],['COURSE_CONTENT','Contenido de la asignatura'],['CASE','Caso para analizar'],['PRIVATE_REFERENCE','Referencia privada de evaluación']],cfg.knowledgeSourceRoles?.[id]||'COURSE_CONTENT'))).join(''),
 onSubmit:d=>{const attempts=Number(d.attempts),recommend=Number(d.recommend),helps=Number(d.helps);
  if(!Number.isInteger(attempts)||attempts<2||attempts>20||!Number.isInteger(recommend)||recommend<2||recommend>10||!Number.isInteger(helps)||helps<0||helps>3){UI.toast('Revisa los límites indicados.','err');return false}
  App.mutate(()=>{cfg.responsePolicy={version:2,maxAttemptsPerItem:attempts,recommendHelpAfterAttempts:recommend,maxHelpDeliveries:helps,afterHelpLimit:d.afterHelpLimit,evidenceMode:d.context};cfg.knowledgeSourceRoles=Object.fromEntries(ids.map((id,i)=>[id,d['source_'+i]]))});
 }});
});
App.act('crPhases',el=>{const arr=el.value.split(',').map(x=>x.trim()).filter(Boolean);App.mutate(s=>{const cfg=s.creator.cfg,previous=cfg.phases||[];cfg.phaseNames=arr.length?arr:undefined;const generated=App.buildPhases(cfg);cfg.phases=generated.map((phase,i)=>previous[i]?{...previous[i],name:phase.name}:phase)},true)});
App.act('crVisChip',el=>{
 const k=el.dataset.k,l=el.dataset.l;
 CR().cfg.visualMode=k;
 App.ui.f.crInput=l+' — Incluir apoyos visuales claros en cada fase.';
 App.refresh();
});
function editAgentText(el,key){
 App.mutate(s=>{s.creator.cfg[key]=el.value},true);
 const panel=el.closest('.d7-agent');
 panel.querySelector('[data-prompt-origin]').textContent='Edición manual';
 panel.querySelector('[data-act=crRegen]').disabled=false;
 syncUnsavedLabel(panel);
}
App.act('crPrompt',el=>editAgentText(el,'promptOverride'));
App.act('crEvalPrompt',el=>editAgentText(el,'evalPromptOverride'));
App.act('crOtherAgent',el=>document.querySelector('.creator-tabs [data-tab="'+el.dataset.tab+'"]').click());
App.act('crRegen',el=>{
 const key=el.dataset.agent==='eval'?'evalPromptOverride':'promptOverride';
 App.mutate(s=>{delete s.creator.cfg[key]});
 document.querySelector('.d7-agent textarea')?.focus();
});
/* Sandbox server-only: error/absence of preview never falls back to local tutoring or evaluation. */
function sandboxFromPreview(cfg,preview){
 const flat=App.tutor.flat(cfg),current=preview.currentItem;
 const item=flat.find(row=>row.pi===current.phaseIndex&&row.ii===current.itemIndex);
 return {origin:'SERVER_PREVIEW_SANDBOX',log:[...(preview.conversation||[]).map(entry=>({r:entry.role,t:entry.text,at:entry.timestamp,
  messageType:entry.messageType||null,assessmentStatus:entry.assessmentStatus||null,itemId:entry.itemId||null,phaseIndex:entry.phaseIndex,itemIndex:entry.itemIndex,
  isFeedback:entry.messageType==='FEEDBACK',isQuestion:entry.messageType==='QUESTION',isWelcome:entry.messageType==='WELCOME'})),
  {r:'ai',t:'Vista previa aislada del servidor. Los turnos y puntos provienen del servicio de talleres.',at:Date.now()},
  {r:'sys',t:`Fase ${current.phaseIndex+1} · ${(cfg.phases||[])[current.phaseIndex]?.name||'Fase'}`,at:Date.now()},
  {r:'ai',t:current.question,itemId:current.itemId,scenario:current.scenario||item?.item.scenario||'',visual:item?.item.visual||null,phaseName:(cfg.phases||[])[current.phaseIndex]?.name||'Fase',isQuestion:true,at:Date.now()}
 ],cur:flat.findIndex(row=>row.pi===current.phaseIndex&&row.ii===current.itemIndex),wrong:0,hints:current.cycleIndex,tH:preview.totals?.hints||0,tA:preview.totals?.attempts||0,answers:[],status:preview.status==='COMPLETED'?'Completada':'En curso'};
}
function sbDraftKey(c=CR()){return ['preview_draft',S().session.tenantId,App.me('docente').id,c.draftId,c.previewSession?.previewId,c.previewSession?.currentItem?.itemId].join('_')}
function sbPendingKey(c=CR(),previewId=c.previewSession?.previewId){return ['preview_turn_pending',S().session.tenantId,App.me('docente').id,c.draftId,previewId].join('_')}
function sbPendingOperation(c=CR(),previewId=c.previewSession?.previewId){
 try{const stored=sessionStorage.getItem(sbPendingKey(c,previewId));if(stored)return JSON.parse(stored)}catch{}
 return c.sandboxPendingOp?.previewId===previewId?c.sandboxPendingOp:null;
}
function saveSbPendingOperation(operation,c=CR()){
 c.sandboxPendingOp=operation;
 try{sessionStorage.setItem(sbPendingKey(c,operation.previewId),JSON.stringify(operation));return true}catch{return false}
}
function clearSbPendingOperation(c=CR(),previewId=c.previewSession?.previewId){
 c.sandboxPendingOp=null;try{sessionStorage.removeItem(sbPendingKey(c,previewId))}catch{}
}
function saveSbDraft(c=CR()){try{sessionStorage.setItem(sbDraftKey(c),c.sandboxDraft||'');return true}catch{return false}}
function restoreSbDraft(c=CR()){try{return sessionStorage.getItem(sbDraftKey(c))??c.previewSession?.lastResponse??''}catch{return c.previewSession?.lastResponse||''}}
App.act('crSbResume',async()=>{
 const c=CR();if(!c.draftId){UI.toast('Guarda el borrador antes de iniciar su prueba.','info');return}
 try{
  const result=await App.api.get('/api/v1/authoring/drafts/'+encodeURIComponent(c.draftId)+'/preview');
  if(!result.preview){UI.toast('Todavía no hay una prueba guardada. Puedes iniciar una nueva.','info');return}
  c.previewSession={...result.preview,draftOutdated:result.preview.draftOutdated||result.preview.draftRevision!==c.revision,currentDraftRevision:result.preview.currentDraftRevision||c.revision};
  c.sandbox=sandboxFromPreview(runCfg(),c.previewSession);c.sandboxDraft=restoreSbDraft(c);
  const pending=sbPendingOperation(c,c.previewSession.previewId);
  c.sandboxDraft=pending?.payload?.studentMessage??c.sandboxDraft;
  c.previewError=pending?'Hay un turno pendiente de confirmar. Recupera su resultado antes de continuar.':null;App.refresh();
 }catch(error){previewFailure(error)}
});
App.act('crSbAdopt',async()=>{
 const c=CR(),prv=c.previewSession;if(!prv?.previewId||!prv.draftOutdated)return;
 const input=document.getElementById('cr-sbin');if(input){c.sandboxDraft=input.value;saveSbDraft(c)}
 try{const result=await App.api.post(`/api/v1/authoring/previews/${encodeURIComponent(prv.previewId)}/adopt-assessment-revision`,{});
  c.previewSession={...result.preview,draftOutdated:false,currentDraftRevision:c.revision};c.sandbox=sandboxFromPreview(runCfg(),c.previewSession);c.sandboxDraft=restoreSbDraft(c);App.refresh();
  UI.toast('Reglas actualizadas. Las respuestas, ayudas y puntajes anteriores se conservaron sin recalcular.','ok');
 }catch(error){previewFailure(error)}
});
App.act('crSbOrganize',(el,options={})=>{
 if(!options.fromOrganizer)return false;
 const c=CR(),preview=c.previewSession,addition=UI.organizedResponse(el.dataset.key,el.dataset.signature);
 if(!addition){UI.toast('Completa al menos una parte antes de añadirla.','info');return false}
 if(!preview?.currentItem||preview.currentItem.itemId!==el.dataset.itemId||`${c.draftId}:${c.revision}:${preview.previewId}:${preview.currentItem.itemId}`!==el.dataset.context){UI.toast('La prueba o la pregunta cambió. Tus partes siguen guardadas en su contexto original.','warn');return false}
 const labels=JSON.parse(el.dataset.labels||'[]'),signature=el.dataset.signature,original=document.getElementById('cr-sbin')?.value??c.sandboxDraft??'',next=[original,addition].filter(Boolean).join('\n\n'),prior=UI.organizerState(el.dataset.key,signature);
 if(!UI.clearOrganizer(el.dataset.key,signature,labels)){UI.toast('No se pudieron actualizar las partes guardadas. Revisa el texto antes de continuar.','err');return false}
 c.sandboxDraft=next;
 if(!saveSbDraft(c)){c.sandboxDraft=original;UI.restoreOrganizer(el.dataset.key,signature,prior);UI.toast('No se pudo guardar la respuesta en esta pestaña. Tus partes se conservaron.','err');return false}
 App.refresh();App.ui.modalReturnFocus=document.getElementById('cr-sbin');
 App.ui.organizerNotice={message:'Añadido a la respuesta de prueba. Revísala antes de enviarla. No se consumieron pistas.',kind:'info'};
 return true;
});
function previewFailure(error){
 App.ui.typing=null;
 App.mutate(s=>{s.creator.previewError=error?.message||'No fue posible conectar con la vista previa.'});
}
async function sbPush(text,options={}){
 const c=CR(),sb=c.sandbox,prv=c.previewSession;
 if(!sb||!prv?.previewId||!prv.currentItem||!App.api||typeof App.api.post!=='function'){
  previewFailure(new Error('Inicia una vista previa activa del servidor para enviar turnos.'));
  return false;
 }
 if(prv.draftOutdated&&!options.recover){UI.toast('Actualiza las reglas de la prueba conservando el progreso antes de continuar.','warn');return false}
 if(App.ui.typing==='sandbox')return false;
 const pending=sbPendingOperation(c,prv.previewId),recover=options.recover===true;
 if(pending&&!recover){
  const same=pending.payload?.intent===(options.intent||'SUBMIT_ANSWER')&&pending.payload?.itemId===prv.currentItem.itemId&&pending.payload?.studentMessage===text;
  if(!same){previewFailure(new Error('Hay una respuesta anterior pendiente de confirmar. Recupera su resultado antes de enviar otra respuesta o pedir una pista.'));App.refresh();return false}
 }
 if(recover&&(!pending||pending.previewId!==prv.previewId)){previewFailure(new Error('No hay una operación pendiente para esta vista previa.'));App.refresh();return false}
 const intent=recover?pending.payload.intent:(options.intent||'SUBMIT_ANSWER');
 const payload=recover?pending.payload:{intent,itemId:prv.currentItem.itemId,expectedRevision:prv.currentItem.revision,studentMessage:text,unableToAnswer:!!options.unableToAnswer,requestId:U.uid(intent==='REQUEST_HELP'?'help':'turn')};
 if(recover)text=payload.studentMessage||'';
 if(intent==='SUBMIT_ANSWER'&&!options.unableToAnswer){c.sandboxDraft=text;saveSbDraft(c)}
 const operation=pending&&pending.payload?.intent===payload.intent&&pending.payload?.itemId===payload.itemId&&pending.payload?.expectedRevision===payload.expectedRevision&&pending.payload?.studentMessage===payload.studentMessage
  ?pending:{previewId:prv.previewId,payload};
 if(!pending||operation!==pending)saveSbPendingOperation(operation,c);
 c.previewError=null;
 App.ui.typing='sandbox';
 App.refresh();
 try{
  const res=await App.api.post(`/api/v1/authoring/previews/${encodeURIComponent(prv.previewId)}/turn`,payload,{timeoutProfile:'aiInteractive'});
  if(!res?.previewId)throw new Error('Respuesta de vista previa inválida.');
  App.mutate(()=>{
   if(c.previewSession?.previewId!==prv.previewId)return;
   c.previewSession={...res,draftOutdated:prv.draftOutdated||res.draftOutdated,currentDraftRevision:prv.currentDraftRevision||res.currentDraftRevision};c.previewError=null;
   if(intent==='SUBMIT_ANSWER'&&!payload.unableToAnswer)c.sandboxDraft=res.currentItem?.itemId===prv.currentItem.itemId&&res.currentItem?.status==='AWAITING_REVISION'?text:'';
   const lastMessage=(res.conversation||[]).at(-1)||{};
   if(intent==='REQUEST_HELP')sb.log.push({r:'hint',t:res.reply||'El servidor entregó una pista.',at:Date.now(),itemId:prv.currentItem.itemId});
   else sb.log.push({r:'me',t:text,at:Date.now(),messageType:'STUDENT_RESPONSE',itemId:prv.currentItem.itemId},
    {r:'ai',t:res.reply||'Respuesta procesada por la vista previa.',messageType:lastMessage.messageType||'FEEDBACK',assessmentStatus:lastMessage.assessmentStatus||null,
      itemId:prv.currentItem.itemId,isFeedback:true,at:Date.now()});
   sb.tA=Number(res.sessionStats?.totalAttempts??(sb.tA+(intent==='REQUEST_HELP'?0:1)));sb.tH=Number(res.sessionStats?.totalHints??(sb.tH+(intent==='REQUEST_HELP'?1:0)));
   if(intent==='SUBMIT_ANSWER')sb.answers.push(text);
   if(res.sessionStats?.status==='COMPLETED')sb.status='Completada';
   const next=res.currentItem;
   if(next&&next.itemId!==prv.currentItem.itemId){
    const flat=App.tutor.flat(runCfg()),index=flat.findIndex(row=>row.pi===next.phaseIndex&&row.ii===next.itemIndex);
    if(index>=0)sb.cur=index;
    if(res.sessionStats?.status!=='COMPLETED')sb.log.push({r:'ai',t:next.question,phaseName:(runCfg().phases||[])[next.phaseIndex]?.name||'Fase',isQuestion:true,at:Date.now()});
   }
  });
  clearSbPendingOperation(c,prv.previewId);
  saveSbDraft(c);App.store.save();
  return true;
 }catch(error){
   // Typed truncation is confirmed: the preview transaction rolled back.
   // Preserve the draft, clear the pending key, and require an explicit retry.
   const isKnownRejected=error?.code==='AI_OUTPUT_TRUNCATED';
   const isAmbiguous=!isKnownRejected&&(error?.code==='TIMEOUT'||error?.status===0||!error?.status||error?.status>=500);
  if(isAmbiguous)previewFailure(new Error('La solicitud tardó más de lo esperado. El turno puede haberse guardado; recupera el resultado antes de volver a responder.'));
  else{clearSbPendingOperation(c,prv.previewId);previewFailure(error)}
  return false;
 }finally{App.ui.typing=null;App.refresh()}
}
App.act('crSbStart',async()=>{
 const c=CR(),sec=Q.section(c.sectionId)||Q.sectionOfTeacher();
 if(App.ui.typing==='sandbox')return;
 App.mutate(s=>{s.creator.previewError=null});
 if(!App.api||typeof App.api.post!=='function'||!sec){previewFailure(new Error('No hay contexto de sección o servicio de vista previa disponible.'));return}
 try{
  let draftId=c.draftId;
  if(draftId){
   const saved=await App.api.put('/api/v1/authoring/drafts/'+encodeURIComponent(draftId),{title:c.title||'Borrador en vista previa',subjectId:sec.subjectId,...(typeof sec.offeringId==='string'&&sec.offeringId.trim()?{offeringId:sec.offeringId.trim()}:{}),config:apiConfigFromEditor(c.cfg),publication:c.publication||{targetSectionIds:[sec.id],dueDate:Date.now()+864e5*14,weight:0,isGraded:false,evalMode:'Híbrida'},expectedRevision:c.revision});
   if(!saved?.draft)throw new Error('No se guardaron los cambios para la prueba.');
   c.revision=saved.draft.revision;
   const card=(App.ui.f.authoringDrafts||[]).find(row=>row.id===draftId);if(card)Object.assign(card,saved.draft);
  }
  if(!draftId){
   const cleanCfg=apiConfigFromEditor(c.cfg);
   (cleanCfg.phases||[]).forEach(ph=>{(ph.items||[]).forEach(it=>{if(it.question&&it.q)delete it.q;if(it.expectedAnswerRegexes&&it.expect)delete it.expect;if(it.explanation&&it.explain)delete it.explain})});
   const draftRes=await App.api.post('/api/v1/authoring/drafts',{title:c.title||'Borrador en vista previa',subjectId:sec.subjectId,...(typeof sec.offeringId==='string'&&sec.offeringId.trim()?{offeringId:sec.offeringId.trim()}:{}),config:cleanCfg,publication:{targetSectionIds:[sec.id],dueDate:Date.now()+864e5*14,weight:0,isGraded:false,evalMode:'Híbrida'}});
   if(draftRes&&(draftRes.draft||draftRes.draftId)){draftId=(draftRes.draft&&draftRes.draft.id)||draftRes.draftId;c.draftId=draftId;c.revision=(draftRes.draft&&draftRes.draft.revision)||1}
  }
  if(!draftId)throw new Error('El borrador no quedó guardado para la vista previa.');
  const prvRes=await App.api.post(`/api/v1/authoring/drafts/${encodeURIComponent(draftId)}/preview`,{expectedRevision:c.revision});
  const preview=prvRes?.preview;
  if(!preview?.previewId||!preview.currentItem)throw new Error('El servidor no inició la vista previa.');
  App.mutate(s=>{s.creator.previewSession=preview;s.creator.sandbox=sandboxFromPreview(runCfg(),preview);s.creator.previewError=null});
 }catch(error){
  App.mutate(s=>{s.creator.sandbox=null;s.creator.previewSession=null;s.creator.previewError=error?.message||'No fue posible iniciar la vista previa.'});
 }
});
App.act('crSbSend',()=>{const i=document.getElementById('cr-sbin');if(!i||!i.value.trim())return;sbPush(i.value.trim())});
App.act('crSbRecover',()=>sbPush('',{recover:true}));
App.act('crSbToggleEditor',el=>{
 App.ui.crEditorExpanded=!App.ui.crEditorExpanded;
 const input=document.getElementById('cr-sbin');input?.classList.toggle('is-expanded',App.ui.crEditorExpanded);
 el.setAttribute('aria-expanded',String(App.ui.crEditorExpanded));el.textContent=App.ui.crEditorExpanded?'Reducir editor':'Ampliar editor';
 UI.fitWorkshopTextarea(input);input?.focus({preventScroll:true});
});
App.act('crSbDraft',el=>{CR().sandboxDraft=el.value;saveSbDraft();App.store.save()});
App.act('crSbClarify',()=>sbPush('Aclara lo que debo entregar, sin resolver el ejercicio.',{intent:'CLARIFY_STATEMENT'}));
App.act('crSbReviewContinue',()=>sbPush('',{intent:'REQUEST_REVIEW_AND_CONTINUE'}));
App.act('crSbDiagnostics',async()=>{try{const c=CR();const result=await App.api.get('/api/v1/authoring/drafts/'+encodeURIComponent(c.draftId)+'/preview-diagnostics');c.previewDiagnostics=result.diagnostics||[];App.refresh()}catch(error){UI.toast(error.message||'No se pudo cargar el diagnóstico.','err')}});
App.act('crSbHint',()=>{
 const input=document.getElementById('cr-sbin');if(input){CR().sandboxDraft=input.value;saveSbDraft()}
 return sbPush('',{intent:'REQUEST_HELP'});
});
App.act('crSbQuick',el=>{const cfg=runCfg(),v=el.dataset.v,sb=CR().sandbox;if(!sb||sb.status==='Completada')return;
 const fl=App.tutor.flat(cfg),it=fl[Math.min(sb.cur,fl.length-1)]?.item,expected=it?.expectedAnswerRegexes||it?.expect||[];
 if(v==='ok'){CR().sandboxDraft=it?.expectedSolution||'';App.store.save();App.refresh();UI.toast('Referencia docente cargada. No se ha enviado.','info');return}
 if(v==='idk'){sbPush('Necesito otra orientación para continuar.',{intent:'REQUEST_HELP'});return}
 const txt=v==='ok'?(expected[0]==='.{20,}'?'Primero convertí a una forma común y después sumé los resultados paso a paso.':expected[0]==='.{15,}'?'Aplico el mismo método y obtengo el resultado comprobando cada paso.':(cfg.exampleA||'respuesta')):v==='bad'?'xx':v==='idk'?'No sé':(String(cfg.outOfScope||'otro tema').split(/,|;/)[0].trim()||'otro tema');
 sbPush(txt)});
// A lost HTTP response is not evidence of a failed publish. Reconcile by GET only.
function publicIds(result,sectionId){
 const wid=result?.workshop?.id||result?.workshopId;
 const aid=result?.assignments?.find(row=>row.sectionId===sectionId)?.id||result?.assignments?.[0]?.id;
 if(!wid||!aid)throw new Error('El recibo no incluye el taller y su asignación.');
 return {wid,aid,receiptVersion:Number(result.publishedVersionNumber)||null};
}
async function readPublicationReceipt(c){
 const owner=captureCreatorContext(c),revision=c.revision,sectionId=c.pub.sectionId;
 const url='/api/v1/authoring/drafts/'+encodeURIComponent(c.draftId);
 const state=(await App.api.get(url+'/publication-readiness',{noRetry:true}))?.readiness;
 if(!creatorContextIsCurrent(owner)||CR()!==c||c.revision!==revision||c.pub.sectionId!==sectionId)return false;
 if(state?.state==='PUBLISHED'&&state.publishedResult){
  const {wid,aid,receiptVersion}=publicIds(state.publishedResult,sectionId);
  if(App.ui.f.crDirty){
   UI.toast('La revisión publicada se confirmó. Conserva tus cambios locales en una nueva versión.','warn');return false;
  }
  App.mutate(s=>{
   const subjectId=Q.section(sectionId)?.subjectId,p=c.pub;
   let w=s.workshops.find(x=>x.id===wid);
   if(!w){w={id:wid,subjectId,versions:[]};s.workshops.push(w)}
   Object.assign(w,{status:'Publicado',title:c.title,publishedV:receiptVersion||w.publishedV||1,config:U.clone(c.cfg)});
   let a=s.assignments.find(x=>x.id===aid);
   if(!a){a={id:aid,workshopId:wid,sectionId};s.assignments.push(a)}
   Object.assign(a,{weight:p.type==='Formativo'?0:+p.weight||0,type:p.type,evalMode:c.cfg.evalMode,due:c.publication?.dueDate,status:'Publicado'});
   c.draftStatus='PUBLISHED';c.done={wid,aid,version:receiptVersion,asgStatus:'Publicado'};c.sectionId=sectionId;
   delete c.receiptPending;App.ui.f.crSaveError='';
  },true);
  App.store.server?.set('workshops',S().workshops);
  UI.toast('El servidor confirmó la publicación. Recuperé el recibo sin repetirla.','ok');return true;
 }
 if(state?.status==='APPROVED'&&state.state==='READY'&&!App.ui.f.crDirty){
  const latest=(await App.api.get(url))?.draft;
  if(!creatorContextIsCurrent(owner)||CR()!==c||c.revision!==revision||App.ui.f.crDirty)return false;
  if(latest?.status==='APPROVED'&&latest.approval?.contentHash===latest.contentHash){
   c.revision=Number(latest.revision);c.draftStatus=latest.status;c.contentHash=latest.contentHash;c.approval=latest.approval;
   c.pedagogicalReviewState=latest.pedagogicalReviewState;c.cfg=editorConfigFromApi(latest.config||c.cfg);c.publication=U.clone(latest.publication||c.publication);
   delete c.receiptPending;App.ui.f.crSaveError='';c.publicationPreparedFor=null;App.store.save();
   await loadAuthoringDrafts(false,true);
   UI.toast('La versión está aprobada. La publicación queda pendiente de tu decisión.','ok');return true;
  }
 }
 return false;
}
App.act('crCheckPublication',async()=>{
 const c=CR();if(App.ui.f.crSending||!pendingReceipt(c))return;
 App.ui.f.crSending=true;App.refresh();
 try{
  if(!await readPublicationReceipt(c))UI.toast('Aún no hay confirmación. Consulta la biblioteca del curso.','warn');
 }catch{UI.toast('Sin conexión con el servidor. Puedes volver a consultar el recibo.','warn')}
 finally{App.ui.f.crSending=false;App.refresh()}
});
/* publicar vía API (T074) */
App.act('crPub',async el=>{
 delete App.ui.f.crDeliveryEdit;
 if(App.ui.f.crSending)return;
 const c=CR(),p=c.pub,m=el.dataset.m,sec=Q.section(p.sectionId);let cfg=c.cfg;
 if(pendingReceipt(c))return App.acts.crCheckPublication();
 if(!validSettings(c))return;
 if(m!=='draft'&&p.evalMode&&cfg.evalMode&&p.evalMode!==cfg.evalMode&&
    !window.confirm(`El taller usa evaluación ${cfg.evalMode}. ¿Continuar con ${p.evalMode} como modo de entrega?`))return;
 const isManual = cfg.creationMode === 'MANUAL';
 const miss=[];
 if(!c.title)miss.push('título');
 if(!isManual){
  if(!cfg.objective)miss.push('objetivo');
  if(!(cfg.exampleQ&&cfg.exampleA))miss.push('ejercicio ejemplo');
 }else{
  if(!cfg.phases||!cfg.phases.length)miss.push('al menos una fase');
  if(cfg.phases&&!cfg.phases.some(ph=>ph.items&&ph.items.length))miss.push('al menos una pregunta');
 }
 const rub=cfg.rubricCriteria||App.defaultRubric(cfg);
 const rubSum=rub.reduce((sum,r)=>sum+(Number(r.weight)||0),0);
 if(m==='publish'&&rubSum!==100)return UI.toast(`La rúbrica suma ${rubSum} % (debe ser exactamente 100 %)`, 'err');
 if(m!=='draft'&&miss.length)return UI.toast('Falta: '+miss.join(', '),'err');
 if(!sec)return UI.toast('Elige una sección','err');
 const add=p.type==='Calificable'?+p.weight||0:0;
 if(p.type==='Calificable'&&m==='publish'&&add<=0)return UI.toast('Un calificable necesita peso mayor que 0','err');
 if(App.cfgWarnings(cfg).some(x=>x.k==='err')&&m==='publish'&&!confirm('Hay contradicciones sin resolver en la configuración. ¿Publicar de todos modos?'))return;

 cfg.rubricCriteria=rub;
 cfg.evalMode=p.evalMode||cfg.evalMode||'Híbrida';
 const effectiveDue=workshopInstant(p,c.publication?.dueDate);
 if(!Number.isSafeInteger(effectiveDue))return UI.toast('Completa la fecha y la hora de entrega en Bogotá.','warn');
 let receiptVersion,wid,aid,astatus,draftId=c.draftId||null,draftRevision=Number(c.revision||0),publication;
 publication={...(c.publication||{}),targetSectionIds:[sec.id],dueDate:effectiveDue,
  ...(p.notify||c.publication?.notify!==undefined?{notify:!!p.notify}:{}),weight:p.type==='Formativo'?0:+p.weight||0,isGraded:p.type==='Calificable',evalMode:cfg.evalMode};

 if(App.api&&typeof App.api.post==='function'){
  if(['prepare','approve','publish'].includes(m)&&(!draftId||App.ui.f.crDirty))
   return UI.toast(!draftId?'Guarda el borrador y revisa coherencia antes de continuar.':'Hay cambios sin guardar. Guarda y vuelve a revisar antes de preparar, aprobar o publicar.','warn');
  App.ui.f.crSending=true;App.ui.f.crSaveError='';
  const shouldSave=m==='draft'||(['review','reviewManual'].includes(m)&&(!draftId||App.ui.f.crDirty));
  setCreatorActionProgress(shouldSave?'SAVE':m==='prepare'?'PREPARE':m==='approve'?'APPROVE':m==='publish'?'PUBLISH':'REVIEW',
   shouldSave?'Guardando el contenido y la asignación del borrador.':m==='prepare'?'Comprobando requisitos sin consultar al proveedor LLM.':m==='approve'?'Registrando la decisión docente sobre la versión mostrada.':m==='publish'?'Publicando la versión que ya fue aprobada.':'Consultando el borrador guardado.',
   shouldSave?'Guardando borrador':m==='prepare'?'Preparando aprobación':m==='approve'?'Aprobando versión':m==='publish'?'Publicando versión':'Consultando borrador');
  let sentPublication=false;
  const owner=captureCreatorContext(c);
  try{
   if(App.store&&App.store.server)App.store.server.loading('workshops');
   let draftResponse;
   const draftContent={title:c.title,subjectId:sec.subjectId,...(typeof sec.offeringId==='string'&&sec.offeringId.trim()?{offeringId:sec.offeringId.trim()}:{}),config:apiConfigFromEditor(cfg),publication};
   if(shouldSave){
    if(draftId){
     draftResponse=await App.api.put('/api/v1/authoring/drafts/'+encodeURIComponent(draftId),{...draftContent,expectedRevision:draftRevision});
     draftResponse=draftResponse?.draft;
    }else{
     const created=await App.api.post('/api/v1/authoring/drafts',draftContent);
     draftResponse=created?.draft;
    }
   }else if(draftId){draftResponse=(await App.api.get('/api/v1/authoring/drafts/'+encodeURIComponent(draftId)))?.draft}
   if(!draftResponse?.id||!Number.isInteger(Number(draftResponse.revision)))throw new Error('El borrador no quedó guardado en el servidor.');
   draftId=draftResponse.id;draftRevision=Number(draftResponse.revision);
   c.draftId=draftId;c.revision=draftRevision;c.draftStatus=draftResponse.status;c.publication=U.clone(draftResponse.publication||publication);
   c.contentHash=draftResponse.contentHash||null;c.approval=draftResponse.approval||null;c.pedagogicalReviewState=draftResponse.pedagogicalReviewState||'MISSING';
   cfg=editorConfigFromApi(draftResponse.config||cfg);c.cfg=cfg;
   if(c.publicationPreparedFor&&(Number(c.publicationPreparedFor.revision)!==draftRevision||c.publicationPreparedFor.contentHash!==c.contentHash))c.publicationPreparedFor=null;
   if(m==='draft'){
    c.cfg=editorConfigFromApi(draftResponse.config||cfg);App.ui.f.crDirty=false;App.store.save();
    await loadAuthoringDrafts(false,true);UI.toast('Borrador guardado sin llamadas al LLM.','ok');App.refresh();return;
   }
   if(m==='review'||m==='reviewManual'){
    if(m==='reviewManual'&&!confirm('Confirma que revisaste el contenido, la rúbrica, las respuestas privadas y la vista del estudiante. El servidor verificará estructura y permisos antes de permitir la aprobación.'))return;
    setCreatorActionProgress('REVIEW',m==='reviewManual'?'Validando estructura, permisos y contenido de tu revisión sin IA.':'Analizando la coherencia pedagógica del taller. Esta revisión puede consultar al proveedor de IA.',m==='reviewManual'?'Registrando revisión docente':'Daniela está revisando el taller');
    const reviewed=await App.api.post('/api/v1/authoring/drafts/'+encodeURIComponent(draftId)+'/review',{expectedRevision:draftRevision,...(m==='reviewManual'?{method:'TEACHER',teacherConfirmed:true}:{})},{timeoutProfile:'aiInteractive',timeoutMs:270000});
    const reviewedDraft=reviewed?.draft;draftRevision=Number(reviewedDraft?.revision);
    if(!Number.isInteger(draftRevision)||!reviewedDraft?.contentHash)throw new Error('La revisión no devolvió una versión y hash aprobables. El contenido permanece guardado.');
    c.revision=draftRevision;c.draftStatus=reviewedDraft.status;c.contentHash=reviewedDraft.contentHash;c.approval=reviewedDraft.approval||null;
    c.pedagogicalReviewState=reviewedDraft.pedagogicalReviewState||'CURRENT';c.cfg=editorConfigFromApi(reviewedDraft.config||cfg);
    c.publicationPreparedFor=null;
    App.ui.f.crDirty=false;App.store.save();await loadAuthoringDrafts(false,true);
    UI.toast('Revisión pedagógica guardada. Prepara la versión antes de aprobarla.','ok');App.refresh();return;
   }
   if(m==='prepare'){
    if(draftResponse.status!=='IN_REVIEW'||!draftResponse.contentHash||!['CURRENT','NOT_REQUIRED'].includes(draftResponse.pedagogicalReviewState))
     throw new Error('La versión debe tener revisión pedagógica vigente antes de prepararla para aprobación.');
    const prepared=await App.api.post('/api/v1/authoring/drafts/'+encodeURIComponent(draftId)+'/prepare-publication',{expectedRevision:draftRevision});
    const preparedDraft=prepared?.draft;
    if(!preparedDraft?.id||preparedDraft.status!=='IN_REVIEW'||!preparedDraft.contentHash)
     throw new Error('La preparación no quedó confirmada como una versión pendiente de aprobación. El borrador se conserva; consulta el estado antes de volver a intentar.');
    c.revision=Number(preparedDraft.revision);c.draftStatus=preparedDraft.status;c.contentHash=preparedDraft.contentHash;
    c.approval=preparedDraft.approval||null;c.pedagogicalReviewState=preparedDraft.pedagogicalReviewState||'CURRENT';
    c.cfg=editorConfigFromApi(preparedDraft.config||cfg);c.publication=U.clone(preparedDraft.publication||publication);
    c.publicationPreparedFor={revision:c.revision,contentHash:c.contentHash};
    App.store.save();await loadAuthoringDrafts(false,true);
    UI.toast(`Versión preparada · revisión ${c.revision} · hash ${c.contentHash.slice(0,12)}… Revisa los datos antes de aprobar.`,'ok');App.refresh();return;
   }
   if(m==='approve'){
    const preparedMatches=Number(c.publicationPreparedFor?.revision)===draftRevision&&c.publicationPreparedFor?.contentHash===draftResponse.contentHash;
    if(draftResponse.status!=='IN_REVIEW'||draftResponse.pedagogicalReviewState!=='CURRENT'||!draftResponse.contentHash||!preparedMatches)
     throw new Error('Prepara y revisa la versión actual antes de aprobarla.');
    const approved=await App.api.post('/api/v1/authoring/drafts/'+encodeURIComponent(draftId)+'/approve',{expectedRevision:draftRevision,contentHash:draftResponse.contentHash});
    draftRevision=Number(approved?.draft?.revision);c.revision=draftRevision;c.draftStatus=approved?.draft?.status;
    c.contentHash=approved?.draft?.contentHash||draftResponse.contentHash;c.approval=approved?.draft?.approval||null;
    if(!Number.isInteger(draftRevision)||approved?.draft?.status!=='APPROVED')throw new Error('No se confirmó la aprobación docente de esta revisión.');
    c.publicationPreparedFor=null;App.store.save();await loadAuthoringDrafts(false,true);
    UI.toast('Versión aprobada y guardada. Todavía no está publicada; puedes salir o publicar con otro clic.','ok');App.refresh();return;
   }
   if(m==='publish'){
    if(draftResponse.status!=='APPROVED'||draftResponse.approval?.contentHash!==draftResponse.contentHash
      ||Number(draftResponse.approval?.draftRevision)!==draftRevision||!draftResponse.contentHash)
     throw new Error('Solo puedes publicar una versión aprobada que siga vigente. Revisa y aprueba los cambios antes de continuar.');
    sentPublication=true;
    const pubRes=await App.api.post('/api/v1/authoring/drafts/'+encodeURIComponent(draftId)+'/publish',{expectedRevision:draftRevision});
    if(!creatorContextIsCurrent(owner)||CR()!==c)return;
    ({receiptVersion,wid,aid}=publicIds(pubRes,sec.id));
    c.draftStatus='PUBLISHED';
    astatus='Publicado';
   }

   App.mutate(s=>{
    let w=s.workshops.find(x=>x.id===wid);
    if(!w){
     w={id:wid,subjectId:sec.subjectId,title:c.title,status:astatus,publishedV:m==="publish"?(receiptVersion||1):null,config:U.clone(cfg),versions:[]};
     s.workshops.push(w);
    }else{
     Object.assign(w,{status:astatus,publishedV:m==="publish"?(receiptVersion||w.publishedV||1):w.publishedV,config:U.clone(cfg)});
    }
    if(w.config.promptOverride===undefined)delete w.config.promptOverride;
    w.config.weight=p.type==="Formativo"?0:+p.weight;
    let a=s.assignments.find(x=>x.id===aid||(x.workshopId===w.id&&x.sectionId===sec.id));
    if(!a){
     a={id:aid,workshopId:w.id,sectionId:sec.id,weight:p.type==="Formativo"?0:+p.weight||0,type:p.type,evalMode:cfg.evalMode,minConfidence:cfg.minConfidence||75,due:effectiveDue,status:astatus};
     s.assignments.push(a);
    }else{
     Object.assign(a,{id:aid,status:astatus,weight:p.type==="Formativo"?0:+p.weight||0,type:p.type,due:effectiveDue});
    }
    if(m==='publish'){
     App.ws.snap(w,'Publicación inicial (TutorPrompt + EvaluatorPrompt)');
     // La API crea las asignaciones, los destinatarios y las notificaciones durables.
     App.log('Publicó taller en sección',`${w.title} → ${Q.secName(sec)}`);
    }
    c.done={wid,aid,version:receiptVersion,asgStatus:astatus};c.sectionId=sec.id;
   });

   if(App.store&&App.store.server)App.store.server.set('workshops',S().workshops);
   App.ui.f.crDirty=false;App.store.save();UI.toast('Taller publicado y visible a estudiantes. No se hicieron llamadas al LLM durante la publicación.','ok');
   App.refresh();
   return;
  }catch(errApi){
   if((m==='approve'||sentPublication)&&draftId&&typeof App.api.get==='function'){
    if(!creatorContextIsCurrent(owner)||CR()!==c)return;
    setCreatorActionProgress('RECOVER','Consultando el estado confirmado del borrador tras perder la respuesta.','Confirmación pendiente');
    try{if(await readPublicationReceipt(c))return}
    catch{ /* No inferir el resultado a partir de un fallo de transporte. */ }
    if(sentPublication&&creatorContextIsCurrent(owner)&&CR()===c){
     c.receiptPending=creatorContextKey(c);App.store.save();return;
    }
   }
   if(App.store&&App.store.server)App.store.server.error('workshops',errApi);
   const message=errApi.message||'Error al comunicar con el servidor';App.ui.f.crSaveError=message;UI.toast(message,'err');
   return;
  }finally{
   App.ui.f.crSending=false;App.ui.typing=null;delete App.ui.f.crActionProgress;App.refresh();
   if(CR()===c&&(pendingReceipt(c)||c.done)){
    const view=document.getElementById('view');
    if(view)view.scrollTop=0;
    view?.querySelector('[data-act="crCheckPublication"]')?.focus({preventScroll:true});
   }
   if(['review','reviewManual','prepare','approve'].includes(m)&&creatorContextIsCurrent(owner)&&CR()===c&&c.step==='publish'){
    const view=document.getElementById('view');
    if(view?.querySelector('.d7-release')&&window.matchMedia('(min-width: 1200px)').matches)view.scrollTop=0;
   }
  }
 }

 App.mutate(s=>{
  const w={id:U.uid('w'),subjectId:sec.subjectId,title:c.title,status:'Borrador',publishedV:null,config:U.clone(cfg),versions:[]};
  if(w.config.promptOverride===undefined)delete w.config.promptOverride;
  w.config.weight=p.type==='Formativo'?0:+p.weight;s.workshops.push(w);wid=w.id;
  const a=App.ws.assign(w.id,sec.id,{type:p.type,weight:p.weight,evalMode:cfg.evalMode,minConfidence:cfg.minConfidence||75,due:effectiveDue,status:'Borrador'});aid=a.id;astatus='Borrador';
  App.log('Creó taller con AuthoringAgent',w.title);
  if(m==='review'){App.ws.snap(w,'Enviado a revisión desde AuthoringAgent');w.status='En revisión'}
  if(m==='publish'){App.ws.snap(w,'Publicación inicial (TutorPrompt + EvaluatorPrompt)');w.publishedV=1;w.status='Publicado';a.status='Publicado';astatus='Publicado';if(p.notify)Q.secStudents(sec.id).forEach(u=>App.notify(u.id,`Taller publicado: ${w.title}`,'publicado','estudiante/workshop/'+a.id));App.log('Publicó taller en sección',`${w.title} → ${Q.secName(sec)}`)}
  c.done={wid,aid,asgStatus:astatus};c.sectionId=sec.id;
 });
 UI.toast(m==='publish'?'Taller publicado y estudiantes notificados':m==='review'?'Enviado a revisión':'Borrador guardado');
});
App.act('goWeights',()=>App.go('docente','weights'));
App.act('crAsStudent',el=>{if(App.api?.post)return App.acts.crStaticRead(el);App.mutate(s=>{s.session.role='estudiante'},true);App.go('estudiante','workshop',el.dataset.aid)});
App.act('crToggleSrc',el=>App.mutate(s=>{
 const cfg=s.creator.cfg;cfg.knowledgeSourceIds=cfg.knowledgeSourceIds||[];
 const id=el.dataset.id,i=cfg.knowledgeSourceIds.indexOf(id);
 i>=0?cfg.knowledgeSourceIds.splice(i,1):cfg.knowledgeSourceIds.push(id);
}));
function isDocumentImportOperation(operation){
 return operation?.progress?.kind==='DOCUMENT_IMPORT'||String(operation?.id||'').startsWith('aop_doc_');
}
async function showDocumentImportOperation(operation){
 const draftId=CR()?.draftId,revision=Number(CR()?.revision);
 if(!operation?.candidate||operation.draftId!==draftId||Number(operation.baseRevision)!==revision)return;
 await loadWorkshopSources(true,draftId);
 if(CR()?.draftId!==draftId||Number(CR()?.revision)!==revision)return;
 const parsed=U.clone(operation.candidate),fileName=operation.progress?.fileName||parsed.provenance?.fileName||'Documento';
 applyParsedCurriculum(parsed,fileName,{extractionMethod:operation.progress?.extractionMethod||'HEURISTIC',operationId:operation.id});
}
// Match explicit numeric annotations only against the source. Never pair by ordinal.
function documentAnnotations(text){
 const clean=value=>String(value||'').replace(/\s+/gu,' ').trim();
 const lines=String(text||'').split(/\r?\n/).map(line=>clean(line.replace(/^#+\s*/,''))).filter(Boolean);
 const starts=lines.flatMap((line,i)=>/^(rúbrica(?: de evaluación)?|assessment rubric|grille d’évaluation|critérios de avaliação)$/iu.test(line)?[i]:[]);
 const criteria=[];
 if(starts.length===1)for(const line of lines.slice(starts[0]+1)){
  const match=line.match(/^(.{2,100}?)\s*\((\d{1,3})\s*%\)$/u);
  if(!match)break;
  criteria.push({name:match[1].trim(),weight:Number(match[2]),desc:match[1].trim(),provenance:'EXTRACTED'});
 }
 const rubric=criteria.length>=2&&criteria.length<=6&&criteria.every(c=>c.weight>0)&&
  new Set(criteria.map(c=>c.name)).size===criteria.length&&criteria.reduce((sum,c)=>sum+c.weight,0)===100?criteria:[];
 // A PDF may wrap a numbered instruction. Accept a continuation only with
 // one exact first line, a bounded span and an explicit terminal point value.
 const ending=/\((\d+(?:[.,]\d{1,4})?)\s*(?:puntos|points|pontos)\)$/iu;
 const label=/^(?:pregunta|actividad|ejercicio|consigna|tarea|question|activity|exercise|task|pergunta|questão|atividade|exercício|activité|exercice|tâche)\s*\d+\s*[:.)-]\s*/iu;
 const originals=new Map();
 for(const [i,first] of lines.entries()){
  if(!label.test(first))continue;
  let full=first;
  for(let j=i+1;j<Math.min(i+6,lines.length)&&!ending.test(full);j++){
   if(label.test(lines[j])||/^(?:entrega|remise|submission|rúbrica|assessment rubric|criterio|actividad|fase|objetivo|caso|respuesta|solución|pista|clave|ejemplo|ayuda)\b/iu.test(lines[j]))break;
   full+=' '+lines[j];
  }
  const m=full.match(ending);
  if(!m)continue;
  const n=Number(m[1].replace(',','.'));
  if(n>0&&n<=1000000)for(const key of new Set([first,full])){
   originals.set(key,originals.has(key)?null:{n,full});
  }
 }
 const match=item=>{
  const question=clean(item.question||item.q),quote=clean(item.sourceQuote||question);
  return quote===question&&item.provenance==='EXTRACTED'?originals.get(quote):null;
 };
 return {rubric,points:item=>match(item)?.n,complete:item=>{
  const entry=match(item);
  if(!entry||entry.full===clean(item.question||item.q))return item;
  return {...item,question:entry.full,q:entry.full,sourceQuote:entry.full};
 }};
}
function applyParsedCurriculum(parsed,fileName,analysis={},accepted=null){
 const sub=sectionSubject(),comps=App.authoringCurriculumCatalog()?.competencies||[];
 const original=CR(),sourceIds=[...new Set([...(original.cfg.knowledgeSourceIds||[]),...(parsed.knowledgeSourceIds||[])])];
 const proposed=Object.keys(parsed).filter(key=>!['creationMode','knowledgeSourceIds','documentChunks','provenance','coverage','phaseNames'].includes(key));
 if(accepted!==null&&analysis.operationId&&(original.appliedDocumentOperationIds||[]).includes(analysis.operationId)){
  UI.toast('Esta propuesta documental ya se incorporó al editor. Guarda o revisa el borrador antes de volver a aplicarla.','warn');return;
 }
 if(accepted===null){
  const annotations=documentAnnotations(analysis.documentText);
  if(analysis.documentText&&Array.isArray(parsed.phases)){
   parsed={...parsed,phases:parsed.phases.map(ph=>({...ph,items:(ph.items||[]).map(annotations.complete)}))};
  }
  const catalog=coverage.getModel(),linkSuggestions=phase=>(phase.items||[]).map(item=>{
   const links=coverage.keysOf(item.curriculum||item.activityPlan?.curriculum);
   if(links.length)return links.filter(ref=>catalog.index.has(ref));
   return catalog.active.filter(row=>row.name.length>=5&&String(item.question||item.q||'').toLowerCase().includes(row.name.toLowerCase())).map(row=>row.ref);
  });
  // A proposed paraphrase must never be silently imported next to the quoted task.
  // A quote can be real while the model's question is different.
  const literal=item=>{
   const key=value=>String(value||'').normalize('NFC').replace(/\s+/gu,' ').trim()
    .replace(/^(?:pregunta|actividad|ejercicio|consigna|tarea|question|activity|exercise|task|pergunta|questão|atividade|exercício|activité|exercice|tâche)\s*\d+\s*[:.)-]\s*/iu,'').toLowerCase();
   return item.provenance==='EXTRACTED'&&!!key(item.sourceQuote)&&key(item.sourceQuote)===key(item.question||item.q);
  };
  // Only the teacher's selection can determine which prerequisites survive.
  const canonical=value=>String(value||'').normalize('NFC').replace(/\s+/gu,' ').trim();
  const text=canonical(analysis.documentText);
  const position=item=>{
   if(!literal(item))return -1;
   const quote=canonical(item.sourceQuote),pos=text.indexOf(quote);
   return pos>=0&&text.lastIndexOf(quote)===pos?pos:-1;
  };
  const tasks=(parsed.phases||[]).flatMap(phase=>phase.items||[]);
  const literalCount=tasks.filter(literal).length;
  const suggestedCount=tasks.length-literalCount;
  const previewLinks=(parsed.phases||[]).map(linkSuggestions);
  const phaseNotice=phase=>{
   const plan=phase.supportPlan;
   if(!plan||Array.isArray(plan.questionIds)&&plan.plan)return '';
   const note=typeof plan==='string'?plan:plan.description;
   return `<aside class="callout warn" data-testid="document-support-note"><b>Apoyo pendiente de configurar</b>${note?`<p>${e(String(note))}</p>`:''}<small>La descripción se conserva para revisión docente. Crea el recurso desde Apoyos visuales antes de usarlo con estudiantes.</small></aside>`;
  };
  const privateChoices=(item,pi,ii)=>{
   const graph=item.supportPlan?.type==='FUNCTION_GRAPH';
   const reference=item.expectedSolution;
   if(!graph&&!reference)return '';
   return `<fieldset class="d7-inferred" data-testid="document-inferred-details"><legend>Información propuesta · revisión docente</legend>
    ${reference?`<label><input type="checkbox" name="reference_${pi}_${ii}"> Incorporar referencia privada · ${e(reference)}</label>`:''}
    ${graph?`<p>La curva es una propuesta. Verifica la fórmula y los datos del original. Si falta la figura, solicita el anexo o completa el apoyo antes de publicar.</p><details><summary>Examinar parámetros de la gráfica</summary><pre style="white-space:pre-wrap;overflow-wrap:anywhere">${e(JSON.stringify(item.supportPlan.graph,null,2))}</pre></details><label><input type="checkbox" name="graph_${pi}_${ii}"> Añadir gráfica para revisar en el editor</label>`:''}
   </fieldset>`;
  };
  const linkChoices=(pi,ii)=>{
   const refs=previewLinks[pi][ii];
   if(!refs.length)return '<p class="mut">Sin coincidencia segura. Puedes vincularla después.</p>';
   return `<fieldset class="d7-inferred"><legend>Vínculos sugeridos · elige cuáles confirmar</legend>
    ${refs.map((ref,j)=>`<label><input type="checkbox" name="confirm_${pi}_${ii}_${j}" data-testid="document-link"> ${e(catalog.index.get(ref).singular)} · ${e(catalog.index.get(ref).name)}</label>`).join('')}
    <small>Los demás quedan como sugerencias sin contar en la cobertura.</small></fieldset>`;
  };
  const importStamp=stableJson([original.workspaceId,original.revision,original.cfg]);
  const usesCriteria=it=>it.assessmentSpec||it.curriculum?.criterionIds?.length||it.activityPlan?.criterionIds?.length;
  const rubricAllowed=annotations.rubric.length&&!original.cfg.rubricCriteria?.length;
  // Unclassified source lines are review prompts only. They must not turn
  // into student-facing exercises, especially if the text contains answers.
  const unplaced=!tasks.length?String(analysis.documentText||'').split(/\r?\n/).map(line=>line.trim())
   .filter(line=>/^\d{1,3}[.)]\s+\S/u.test(line)):[];
  const pendingLines=unplaced.length?`<section class="callout warn" style="display:block" data-testid="document-unplaced">
   <b>Revisa estas líneas numeradas del documento</b><p>La propuesta no contiene preguntas. Si alguna línea es una consigna, añádela al borrador y completa su evaluación. Comprueba que no incluya respuestas privadas.</p>
   <ul>${unplaced.slice(0,50).map(line=>`<li data-testid="document-unplaced-line">${e(line)}</li>`).join('')}</ul>
   ${unplaced.length>50?'<small>Hay más líneas numeradas. Consulta el texto leído completo.</small>':''}</section>`:'';
  const shownPoints=(parsed.phases||[]).flatMap(ph=>(ph.items||[]).map(annotations.points)).filter(Boolean);
  const numericChoices=`${shownPoints.length?`<label class="d7-numeric" style="display:block;margin:10px 0"><input type="checkbox" name="literalPoints"> Usar los puntos escritos en las preguntas elegidas · ${shownPoints.join(' / ')}</label>`:''}
   ${rubricAllowed?`<label class="d7-numeric" style="display:block;margin:10px 0"><input type="checkbox" name="literalRubric"> Preferir la rúbrica del archivo a la sugerida · ${annotations.rubric.map(r=>e(r.name)+' ('+r.weight+' %)').join(' · ')}</label>`:''}`;
  const origin=k=>parsed.provenance?.extractedFields?.includes(k)?'Extraído':parsed.provenance?.inferredFields?.includes(k)?'Inferido':'Propuesta';
  const names={title:'Título',objective:'Objetivo',phases:'Fases y preguntas (incluye respuestas privadas)',rubricCriteria:'Rúbrica',competencyNames:'Competencias propuestas',language:'Idioma',knowledgeMode:'Uso de fuentes',evalMode:'Evaluación'};
  const preview=value=>typeof value==='string'?value:JSON.stringify(value??null,null,2);
  const rows=proposed.map((key,index)=>{
   const before=key==='title'?original.title:original.cfg[key],after=parsed[key];
   const empty=before==null||before===''||(Array.isArray(before)&&!before.length);
   if(key==='phases'&&Array.isArray(after)){
    const phaseRows=after.map((phase,pi)=>{
     const items=Array.isArray(phase.items)?phase.items:[];
     const itemRows=items.map((item,ii)=>`<label style="display:block;margin:7px 0" data-testid="document-review-question"><input type="checkbox" name="take_phase_${pi}_item_${ii}" ${empty&&literal(item)?'checked':''}> <span class="tag ${literal(item)?'info':'warn'}">${literal(item)?'Del documento':'Sugerida · opcional'}</span> Pregunta ${ii+1} · ${e(item.question||item.q||'Sin enunciado')}</label>${item.sourceQuote?`<details class="d7-origin"><summary>${literal(item)?'Extraída':'Inferida'} · Ver fragmento</summary><blockquote>${e(item.sourceQuote)}</blockquote></details>`:'<small>Sin cita verificada. Revisa la consigna.</small>'}${privateChoices(item,pi,ii)}${linkChoices(pi,ii)}`).join('');
     return `<div class="card" style="margin:6px 0;padding:8px"><b>${e(phase.name||`Fase ${pi+1}`)}</b>${phaseNotice(phase)}${itemRows||`<label style="display:block;margin:7px 0"><input type="checkbox" name="take_phase_${pi}_empty" ${empty?'checked':''}> Conservar fase sin preguntas para completarla manualmente</label>`}</div>`;
    }).join('');
    return `<div class="card" style="margin:8px 0;padding:10px" data-testid="document-review-field"><b>Fases y preguntas</b><p data-testid="document-question-summary">${literalCount} del documento · ${suggestedCount} sugeridas. ${empty?'Solo se marcan las consignas verificadas. Se respeta el orden del archivo cuando las fases y dependencias lo permiten.':'Elige qué añadir. Las preguntas actuales se conservan.'}${suggestedCount?' Una sugerencia puede reformular la misma pregunta.':''}</p>${phaseRows}<details><summary>Comparar fases completas, incluidas respuestas privadas</summary><b>Actual</b><pre style="white-space:pre-wrap;max-height:25vh;overflow:auto">${e(preview(before))}</pre><b>Documento</b><pre style="white-space:pre-wrap;max-height:40vh;overflow:auto">${e(preview(after))}</pre></details></div>`;
   }
   // Preserve selection on a usable, unweighted guide. With missing tasks
   // or written percentages, the teacher must choose the rubric explicitly.
   const selectDefault=empty&&(key!=='rubricCriteria'||(literalCount>0&&!/\d\s*%/u.test(text)));
   return `<div class="card" style="margin:8px 0;padding:10px" data-testid="document-review-field"><label><input type="checkbox" name="take_${index}" ${selectDefault?'checked':''}> <b>${e(names[key]||key)}</b> · ${origin(key)}${empty?' · vacío en el borrador':' · conservar valor actual si no lo seleccionas'}</label><details><summary>Comparar valor actual y propuesta completos</summary><b>Actual</b><pre style="white-space:pre-wrap;max-height:25vh;overflow:auto">${e(preview(before))}</pre><b>Documento</b><pre style="white-space:pre-wrap;max-height:40vh;overflow:auto">${e(preview(after))}</pre></details></div>`;
  }).join('');
  UI.modal({className:'d7-dialog',title:'Revisar propuesta del documento',wide:true,submit:'Aplicar campos seleccionados',
   body:`<div class="callout info" data-testid="document-review-summary">El archivo «${e(fileName)}» quedó guardado como evidencia de conversión. Elige qué campos incorporar y si el taller podrá usarlo como fuente; guarda el borrador para confirmar esa selección. Las respuestas privadas y la rúbrica requieren revisión antes de publicar.</div>${(analysis.warnings||[]).length?`<div role="status" class="callout warn">${analysis.warnings.map(w=>e(String(w))).join('<br>')}</div>`:''}${analysis.documentText?`<details class="d7-origin"><summary>Contrastar con el texto leído · ${e(String(analysis.documentText.length))} caracteres</summary>
    <p>Comprueba datos, anexos y condiciones que puedan entrar en conflicto. La extracción de texto puede omitir elementos visuales.</p>
    <pre tabindex="0" style="white-space:pre-wrap;overflow-wrap:anywhere;max-height:32vh;overflow:auto">${e(analysis.documentText)}</pre></details>`:''}
    ${pendingLines}${numericChoices}<label><input type="checkbox" name="selectSource" checked> Seleccionar este archivo como fuente del taller</label><div style="max-height:55vh;overflow:auto">${rows}</div>`,
   onSubmit:data=>{
    if(CR().draftId!==original.draftId||Number(CR().revision)!==Number(original.revision)||sectionSubject()!==sub){UI.toast('El borrador cambió; vuelve a abrir la propuesta documental.','warn');return false}
    if(stableJson([CR().workspaceId,CR().revision,CR().cfg])!==importStamp){UI.toast('El taller cambió. Vuelve a revisar la guía.','warn');return false}
    const selected=proposed.filter((key,index)=>key!=='phases'&&data[`take_${index}`]);
    const selectedPhases=(parsed.phases||[]).map((phase,pi)=>({phaseIndex:pi,decisions:(phase.items||[]).map((_,ii)=>({reference:!!data[`reference_${pi}_${ii}`],graph:!!data[`graph_${pi}_${ii}`]})),confirmed:previewLinks[pi].map((refs,ii)=>refs.filter((_,j)=>data[`confirm_${pi}_${ii}_${j}`])),links:previewLinks[pi],itemIndexes:(phase.items||[]).map((_,ii)=>ii).filter(ii=>data[`take_phase_${pi}_item_${ii}`]),includeEmpty:Boolean(data[`take_phase_${pi}_empty`])})).filter(row=>row.itemIndexes.length||row.includeEmpty);
    const chosenItems=selectedPhases.flatMap(ph=>ph.itemIndexes.map(i=>parsed.phases[ph.phaseIndex].items[i]));
    const chosenIds=new Set(chosenItems.map(it=>it.activityPlan?.activityId).filter(Boolean));
    const explicitDependency=it=>it.activityPlan?.prerequisiteActivityIds?.some(id=>chosenIds.has(id))||it.contextActivityIds?.length;
    const canOrder=chosenItems.length>1&&chosenItems.every(it=>position(it)>=0&&!explicitDependency(it));
    if(canOrder){
     const at=ph=>position(parsed.phases[ph.phaseIndex].items[ph.itemIndexes[0]]);
     for(const ph of selectedPhases)ph.itemIndexes.sort((a,b)=>position(parsed.phases[ph.phaseIndex].items[a])-position(parsed.phases[ph.phaseIndex].items[b]));
     selectedPhases.sort((a,b)=>at(a)-at(b));
    }
    if(selectedPhases.length)selected.push('phases');
    const literalRubric=rubricAllowed&&data.literalRubric?annotations.rubric:null;
    if(literalRubric&&selectedPhases.some(ph=>ph.itemIndexes.some(i=>usesCriteria(parsed.phases[ph.phaseIndex].items[i])))){
     UI.toast('Una pregunta elegida ya tiene criterios vinculados. Conserva su rúbrica o desmarca esa pregunta antes de usar la del archivo.','warn');return false;
    }
    if(literalRubric&&!selected.includes('rubricCriteria'))selected.push('rubricCriteria');
    if(!selected.length&&!data.selectSource){UI.toast('Elige al menos una pregunta, campo o fuente. También puedes cancelar.','warn');return false}
    const live=coverage.getModel().index;
    if(selectedPhases.some(ph=>ph.itemIndexes.some(i=>ph.links[i].some(k=>!live.has(k))))){
     UI.toast('El programa cambió. Revisa los vínculos antes de aceptar la guía.','warn');return false;
    }
    applyParsedCurriculum(parsed,fileName,analysis,{fields:selected,selectedPhases,selectSource:data.selectSource,chosenIds,literalRubric,points:data.literalPoints?annotations.points:null});
    return true;
   }});
  return;
 }
 App.mutate(s=>{
  const c=s.creator;
  if(accepted.fields.includes('title'))c.title=parsed.title||fileName.replace(/\.[^.]+$/,'');
  const compIds=[],unmatched=[];
  (accepted.fields.includes('competencyNames')?parsed.competencyNames||[]:[]).forEach(nm=>{
   const normalize=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
   const query=normalize(nm),exact=comps.filter(x=>normalize(x.name)===query);
   const partial=query?exact:[];
   const found=partial.length===1?partial[0]:null;
   if(found&&!compIds.includes(found.id))compIds.push(found.id);
   else unmatched.push(nm);
  });
  if(Array.isArray(parsed.phases)){
   parsed.phases.forEach(ph=>{
    (ph.items||[]).forEach(it=>{
     if(!it.question&&it.q)it.question=it.q;
     if(!it.expectedAnswerRegexes&&it.expect)it.expectedAnswerRegexes=it.expect;
     if(!it.explanation&&it.explain)it.explanation=it.explain;
     delete it.q;delete it.expect;delete it.explain;
    });
   });
  }
  const patch=Object.fromEntries(accepted.fields.map(key=>[key,parsed[key]]));
  if(accepted.literalRubric)patch.rubricCriteria=accepted.literalRubric.map(row=>({...row,id:'crit_'+crypto.randomUUID()}));
  if(accepted.fields.includes('phases')){
   App.ui.f.crSettings=true;App.ui.f.crStarted=true;App.ui.f.crReview=false;
   const chosen=(accepted.selectedPhases||[]).map(({phaseIndex,itemIndexes,links,confirmed,decisions})=>{
    const phase=U.clone(parsed.phases[phaseIndex]);
    // IDs are local to the proposal. Never bind a shared resource by array position.
    const ids=new Map(),duplicates=new Set();
    const sourceId=it=>it.id||it.activityPlan?.activityId;
    for(const it of phase.items){
     const key=sourceId(it);
     if(!key)continue;
     if(ids.has(key))duplicates.add(key);
     ids.set(key,null);
    }
    phase.items=itemIndexes.map(index=>{
     const it=phase.items[index],key=sourceId(it);it.id=freshItemId();
     if(key&&!duplicates.has(key))ids.set(key,it.id);
     if(it.activityPlan?.prerequisiteActivityIds?.some(id=>!accepted.chosenIds.has(id))){
      // No structural inference across omitted tasks. Keep the requirement visible for review.
      it.activityPlan.prerequisiteActivityIds=it.activityPlan.prerequisiteActivityIds.filter(id=>accepted.chosenIds.has(id));
      it.importDependencyReview=true;
     }
     if(it.expectedSolution&&!decisions[index].reference){
      delete it.expectedSolution;it.expectedAnswerRegexes=[];
     }
     if(it.supportPlan?.type==='FUNCTION_GRAPH'&&!decisions[index].graph){
      delete it.supportPlan;it.supportPlanMode='NONE';
     }
     const points=accepted.points?.(it);
     if(points)it.maxPoints=points;
     const refs=links?.[index]||[];
     const acceptedRefs=confirmed[index]||[];
     // Keep proposals out of the persisted grading and evidence mappings.
     const familyValues=keys=>Object.fromEntries(Object.keys(coverage.focus(c.cfg)).map(k=>[k,keys.filter(ref=>ref.startsWith(k+':')).map(ref=>ref.slice(k.length+1))]));
     if(refs.length||coverage.keysOf(it.curriculum).length||coverage.keysOf(it.activityPlan?.curriculum).length){
      const selected=familyValues(acceptedRefs);
      it.curriculum={...it.curriculum,...selected};
      if(it.activityPlan?.curriculum)it.activityPlan.curriculum={...it.activityPlan.curriculum,...structuredClone(selected)};
      const pending=refs.filter(ref=>!acceptedRefs.includes(ref));
      if(pending.length)it.proposedCurriculum=familyValues(pending);
      else delete it.proposedCurriculum;
     }
     return it;
    });
    if(phase.supportPlan){
     const plan=phase.supportPlan;
     const selectedIds=Array.isArray(plan.questionIds)?[...new Set(plan.questionIds.map(id=>ids.get(id)).filter(Boolean))]:[];
     if(selectedIds.length&&plan.plan)phase.supportPlan={questionIds:selectedIds,plan:plan.plan};
     else{
      // Same descriptive field used by normalizeWorkshopConfig for a text-only plan.
      phase.legacySupportDescription=typeof plan==='string'?plan:String(plan.description||JSON.stringify(plan));
      delete phase.supportPlan;
     }
    }
    return phase;
   });
   patch.phases=[...(Array.isArray(c.cfg.phases)?c.cfg.phases:[]),...chosen];
  }
  if(accepted.fields.includes('competencyNames')&&compIds.length)Object.assign(patch,{compIds,competencyIds:[...compIds]});
  if(patch.compIds&&c.cfg.curriculumFocus)patch.curriculumFocus={...c.cfg.curriculumFocus,competencyIds:[...compIds]};
  if(accepted.selectSource)patch.knowledgeSourceIds=sourceIds;
  if(accepted.fields.length){patch.creationMode='DOCUMENT';patch.provenance=parsed.provenance;patch.coverage=parsed.coverage}
  c.cfg=Object.assign({},c.cfg,patch);
  if(accepted.fields.length){c.qi=QS.length;c.step='proposal'}
  if(analysis.operationId)c.appliedDocumentOperationIds=[...new Set([...(c.appliedDocumentOperationIds||[]),analysis.operationId])];
  c.log.push({r:'me',t:`📄 Documento cargado: ${fileName}`});
  const extraction=analysis.extractionMethod==='LLM'?'IA (LLM)':'reglas locales';
  const warnings=Array.isArray(analysis.warnings)?analysis.warnings.filter(Boolean):[];
  const details=[`Extracción: ${extraction}.`,`${(parsed.phases||[]).length} fases y ${(parsed.rubricCriteria||[]).length} criterios propuestos.`,accepted.selectSource?`La fuente «${fileName}» se seleccionó en el editor; guarda el borrador para confirmar su uso.`:`La fuente «${fileName}» permanece solo como evidencia de conversión; no se seleccionó para el taller.`];
  if(unmatched.length)details.push(`Competencias del documento sin asociación automática: ${unmatched.join('; ')}. Selecciónalas o vincúlalas en el editor.`);
  if(warnings.length)details.push(`Avisos: ${warnings.join(' ')}`);
  if(analysis.extractionMethod!=='LLM')details.push('Revisa especialmente los campos inferidos; esta propuesta se completó con reglas locales y no con una respuesta LLM.');
  c.log.push({r:'ai',t:`Propuesta del archivo revisada: ${accepted.fields.length} campo(s) incorporado(s). ${details.join(' ')}`,safeText:true});
 });
 App.ui.f.crDirty=true;App.store.save();
}
let pendingCurriculumUpload=null;
function closeReading(job){
 if(activeReading!==job)return;
 clearTimeout(job.timer);activeReading=null;
 if(App.ui.typing==='pdf')App.ui.typing=null;
 if(App.ui.f.crActionProgress?.stage.startsWith('DOCUMENT_'))clearCreatorActionProgress();
}
function ownsReading(job){
 return activeReading===job&&creatorWorkspaceContextIsCurrent(job.owner)&&CR().draftId===job.draftId&&Number(CR().revision)===job.revision;
}
async function readingOperation(job){
 if(!job.fileId||!ownsReading(job))return null;
 const {operation:op}=await App.api.get(`/api/v1/authoring/drafts/${encodeURIComponent(job.draftId)}/generation/latest`,{timeout:5000,noRetry:true});
 if(!ownsReading(job)||op?.draftId!==job.draftId||Number(op.baseRevision)!==job.revision||
  !op.id||op.status!=='PENDING'||op.progress?.kind!=='DOCUMENT_IMPORT'||op.progress.fileId!==job.fileId)return null;
 return op;
}
function observeReading(job){
 const watch=async()=>{
  if(!ownsReading(job)||job.cancelled)return;
  try{
   const op=await readingOperation(job);
   if(job.cancelled||!ownsReading(job))return;
   const total=Number(op?.progress.totalParts),done=Number(op?.progress.completedParts);
   if(Number.isInteger(total)&&total>0&&Number.isInteger(done)&&done>=0&&done<=total){
    setCreatorActionProgress('DOCUMENT_ANALYSIS',`${done} de ${total} secciones procesadas. Tu borrador se conserva.`,'Leyendo la guía',{refresh:false,context:'Actualizado a las '+new Date().toLocaleTimeString('es-CO')});
    const bar=document.querySelector('.d7-reading-progress progress');
    if(bar){bar.max=total;bar.value=done}
   }
  }catch{/* A missing status update never starts another extraction. */}
  if(ownsReading(job)&&!job.cancelled)job.timer=setTimeout(watch,5000);
 };
 job.timer=setTimeout(watch,1800);
}
App.act('crCancelReading',async el=>{
 const job=activeReading;if(!job||job.cancelled||!ownsReading(job))return;
 job.cancelled=true;clearTimeout(job.timer);el.disabled=true;el.textContent='Cancelando…';
 let stopped=false;
 try{
  if(job.sent){
   const op=await readingOperation(job);
   if(op&&ownsReading(job)){
    const result=await App.api.post(`/api/v1/authoring/operations/${encodeURIComponent(op.id)}/cancel`,{},{timeout:8000});
    stopped=result?.cancelled===true;
   }
  }
 }catch{/* Never claim server-side cancellation without its receipt. */}
 if(activeReading!==job)return;
 const same=ownsReading(job);closeReading(job);
 if(!same)return;
 if(stopped)pendingCurriculumUpload=null;
 App.refresh();document.querySelector('[data-m=DOCUMENT]')?.focus({preventScroll:true});
 UI.toast(!job.sent?'Lectura cancelada antes de analizar. Tu borrador se conserva.':stopped?
 'Lectura cancelada. Tu borrador se conserva.':'El borrador sigue intacto. El servidor puede terminar la lectura. Consulta el historial.','warn');
});
window.addEventListener('hashchange',()=>{if(activeReading&&App.parse().key!=='create')closeReading(activeReading)});

function stageImport(file){
 const modal=App.ui.modal;
 if(!modal?.importOwner||!creatorWorkspaceContextIsCurrent(modal.importOwner))return;
 const label=document.querySelector('.d7-import [data-file-state]');
 const valid=/\.(pdf|docx|txt|md)$/i.test(file.name);
 const max=/\.(pdf|docx)$/i.test(file.name)?10:2;
 const message=!valid?'Selecciona un archivo PDF, DOCX, TXT o Markdown.':!file.size?'El archivo está vacío.':
  file.size>max*1024*1024?`El límite de este formato es ${max} MiB.`:'';
 modal.pendingFile=message?null:file;
 if(label)label.textContent=message||`${file.name} · ${Math.ceil(file.size/1024)} KiB`;
 const submit=document.querySelector('.d7-import [type=submit]');
 if(submit)submit.disabled=!modal.pendingFile;
}
function openImportDialog(file){
 if(App.ui.typing==='pdf'||App.ui.f.crSending||App.ui.modal)return;
 const c=CR(),importOwner=captureCreatorWorkspaceContext();
 const scope=({HYBRID:'Mixto',AI_ONLY:'Solo IA',STRICT_DOCS:'Mis fuentes'})[workshopMode(c.cfg)];
 UI.modal({title:'Importar archivo con IA',className:'d7-dialog d7-import',importOwner,submit:'Leer archivo',cancelLabel:'Después',
  body:`<p class="d7-sub">Guía de trabajo · ${e(workshopLanguages[contentLanguage(c.cfg)]||contentLanguage(c.cfg))} · ${scope} · ${coverage.keysOf(coverage.focus(c.cfg)).length} selecciones del programa</p>
   <p>Compara los enunciados del archivo con las sugerencias de Daniela. Tú eliges qué añadir al borrador.</p>
   <div class="d7-drop"><b>PDF o DOCX hasta 10 MiB · TXT o MD hasta 2 MiB</b>
    <button class="btn btn-sec" type="button" data-act="crChooseFile">Elegir archivo</button>
    <div role="status" data-file-state>Ningún archivo seleccionado</div>
   </div>
   <p class="d7-sub">Al leer se guarda el borrador y se procesa la guía como fuente. Evita incluir datos personales. La importación puede consumir cuota de IA.</p>`,
  onSubmit:()=>{
   const chosen=App.ui.modal?.pendingFile;
   if(!chosen||!creatorWorkspaceContextIsCurrent(importOwner)){UI.toast('Vuelve a elegir el archivo para esta clase.','warn');return false}
   UI.close(true);handleCurriculumFile(chosen);return false;
  },onClosed:()=>{if(creatorWorkspaceContextIsCurrent(importOwner))document.querySelector('[data-m=DOCUMENT]')?.focus({preventScroll:true})}
 });
 const submit=document.querySelector('.d7-import [type=submit]');if(submit)submit.disabled=true;
 if(file)stageImport(file);
}
App.act('crChooseFile',()=>ensureImportInput().click());
async function handleCurriculumFile(file){
 if(!file||App.ui.typing==='pdf'||App.ui.f.crSending||!validSettings(CR()))return;
 const name=file.name||'guia.pdf';
 if(!/\.(pdf|docx|txt|md)$/i.test(name)){UI.toast('Formato no admitido o documento ilegible. Sube PDF, DOCX, TXT o MD.','err');return}
 let initial=CR();
 if(!initial?.draftId||App.ui.f.crDirty){
  if(!await saveAuthoringDraft())return;
  initial=CR();
 }
 const initialSection=Q.section(initial.sectionId)||Q.sectionOfTeacher();
 const importContext={sectionId:initialSection?.id||null,subjectId:initialSection?.subjectId||null,draftId:initial.draftId||null,revision:Number(initial.revision||0),localContent:JSON.stringify({title:initial.title,cfg:initial.cfg})};
 if(!importContext.subjectId){UI.toast('Selecciona una sección docente válida antes de subir documentos.','err');return}
 if(!importContext.draftId){UI.toast('Guarda el borrador antes de asociar una guía al taller.','err');return}
 if(activeReading)return;
 const importOwner=captureCreatorWorkspaceContext();
 const job=activeReading={owner:importOwner,draftId:importContext.draftId,revision:importContext.revision};
 const stop=()=>{if(job.cancelled)return true;if(ownsReading(job))return false;closeReading(job);return true};
 App.ui.typing='pdf';setCreatorActionProgress('DOCUMENT_UPLOAD','Subiendo el documento de origen…','Daniela está analizando el documento');
 document.querySelector('[data-act=crCancelReading]')?.focus({preventScroll:true});
 const processDocument=async()=>{
  const subjectId=importContext.subjectId,sub=Q.subject(subjectId);
  const comps=activeCompetencies().map(x=>({id:x.id,name:x.name}));
  if(App.api&&typeof App.api.post==='function'){
   try{
   // Names, sizes and modification dates can collide. Resume only for the same
   // bytes in the same authorized draft and revision. No persistent client cache.
   const fileHash=crypto.subtle?Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await file.arrayBuffer())),v=>v.toString(16).padStart(2,'0')).join(''):crypto.randomUUID();
    if(stop())return;
   const uploadKey=JSON.stringify([creatorContextScope(initial),importContext.draftId,importContext.revision,name,fileHash]);
   if(!creatorWorkspaceContextIsCurrent(importOwner)||CR().draftId!==importContext.draftId||Number(CR().revision)!==importContext.revision)throw new Error('La clase o el taller cambió.');
   let fileId=pendingCurriculumUpload?.key===uploadKey?pendingCurriculumUpload.fileId:null;
   if(!fileId){
    setCreatorActionProgress('DOCUMENT_UPLOAD','Subiendo el archivo y asociándolo al borrador…','Daniela está analizando el documento',{refresh:false});
    const form=new FormData();form.append('file',file,file.name);
    const uploaded=await App.api.post('/api/v1/files/upload',form,{timeout:120000});
    if(stop())return;
    fileId=uploaded?.file?.id;if(!fileId)throw new Error('El servidor no confirmó el archivo subido.');
    pendingCurriculumUpload={key:uploadKey,fileId};
   }
   if(!creatorWorkspaceContextIsCurrent(importOwner)||CR().draftId!==initial.draftId||Number(CR().revision)!==importContext.revision)throw new Error('El borrador cambió antes de la lectura.');
   setCreatorActionProgress('DOCUMENT_ANALYSIS','Extrayendo contenido y preparando campos para revisión por secciones…','Leyendo la guía',{refresh:false,context:'Tu borrador se conserva.'});
    job.fileId=fileId;job.sent=true;observeReading(job);
   const d=await App.api.post('/api/v1/authoring/parse-document',{
    purpose:'workshop',fileId,fileName:name,
    subjectId,
    subjectName:sub?sub.name:'Materia',
    competencies:comps,
    knowledgeMode:initial.cfg.knowledgeMode||'HYBRID',language:apiConfigFromEditor(initial.cfg).language||S()?.brand?.workshopLang||S()?.brand?.defaultWorkshopLang||'es',persistChunks:true,
    draftId:importContext.draftId,baseRevision:importContext.revision
   },{timeout:600000});
    if(stop())return;
    if(!d||!d.success||!d.config)throw new Error((d&&d.error)||'Formato no admitido o documento ilegible');
    const text=String(d.markdownText||'').trim();
    if(text.length<20)throw new Error('El documento no contiene texto suficiente para vincular una fuente verificable.');
    if(!d.sourceId)throw new Error('El servidor no confirmó una fuente asociada al borrador del taller.');
    const sourceId=d.sourceId;
    await loadWorkshopSources(true,importContext.draftId);
    if(stop())return;
    const live=CR(),liveSectionId=live.sectionId||Q.sectionOfTeacher()?.id;
    if(liveSectionId!==importContext.sectionId||(live.draftId||null)!==importContext.draftId||Number(live.revision||0)!==importContext.revision||App.ui.f.crDirty||JSON.stringify({title:live.title,cfg:live.cfg})!==importContext.localContent){
     closeReading(job);App.refresh();
     UI.toast(`La guía quedó guardada como evidencia de conversión para «${sub?.name||'la asignatura original'}», pero el editor cambió durante la importación. Vuelve a ese borrador para aplicar la propuesta.`,'warn');
     return;
    }
    const selectedIds=Array.isArray(live.cfg.knowledgeSourceIds)?live.cfg.knowledgeSourceIds:[];
    const sameSubjectSources=authorizedSources(live).filter(source=>selectedIds.includes(source.id)).map(source=>source.id);
    const parsed={
     ...d.config,
     creationMode:'DOCUMENT',
     provenance:d.provenance||d.config.provenance,
     coverage:d.coverage||d.config.coverage,
     knowledgeSourceIds:[...new Set([...sameSubjectSources,sourceId])]
    };
    delete parsed.documentChunks;
    pendingCurriculumUpload=null;
    App.ui.typing=null;
    applyParsedCurriculum(parsed,name,{documentText:text,extractionMethod:d.extractionMethod,warnings:d.warnings,operationId:d.operationId});
    closeReading(job);App.refresh();
    UI.toast(d.extractionMethod==='LLM'?`Propuesta generada con IA desde ${name}; revisa los campos inferidos.`:`Se preparó una propuesta local desde ${name}; revisa los campos inferidos.`,'warn');
   }catch(err){if(stop())return;closeReading(job);App.refresh();UI.toast(`${err.message||'No fue posible procesar el documento.'} Selecciona el mismo archivo para continuar desde las secciones guardadas.`,'err')}
   return;
  }
  closeReading(job);App.refresh();UI.toast('El servicio de documentos no está disponible.','err');
 };
 processDocument();
}
App.act('crPickPdf',()=>openImportDialog());
App.acts.crInputSync=null;
document.addEventListener('dragover',ev=>{const d=ev.target&&ev.target.closest&&ev.target.closest('#cr-pdf-drop');if(d){ev.preventDefault();d.style.background='#eff6ff'}});
document.addEventListener('drop',ev=>{const d=ev.target&&ev.target.closest&&ev.target.closest('#cr-pdf-drop');if(d){ev.preventDefault();d.style.background='#f8fafc';if(ev.dataTransfer&&ev.dataTransfer.files&&ev.dataTransfer.files[0])openImportDialog(ev.dataTransfer.files[0])}});
document.addEventListener('input',ev=>{if(ev.target.id==='cr-in')App.ui.f.crInput=ev.target.value});
})();
