/* Administrador · Estructura académica: facultades, períodos, materias, secciones, inscripciones.
   Conectado a la API REST (T073) con estados de servidor loading/success/error. */
(()=>{
const e=U.esc,S=()=>App.S(),Q=App.q;
const DAYS=['Lun','Mar','Mié','Jue','Vie','Sáb'];
const err=m=>{UI.toast(m,'err');return false};

const A=key=>academicText(key);
function selectedGrade(){
 const filter=App.ui.f.academicGrade;
 if(!isGradeCatalog()||filter?.tenantId!==S().session.tenantId)return null;
 return Q.faculty(filter.id)||null;
}
App.act('viewGradeSubjects',el=>{
 if(!isGradeCatalog()||!Q.faculty(el.dataset.id))return;
 App.ui.f.academicGrade={tenantId:S().session.tenantId,id:el.dataset.id};
 App.ui.tab.ac='sub';
 App.refresh();
});
App.act('clearAcademicGrade',()=>{delete App.ui.f.academicGrade;App.refresh()});
function rowActions(prefix,id){
 const button=(action,icon,key)=>UI.btn('',prefix+action,{kind:'ghost',size:'sm',icon,title:A(key),data:{id}});
 return button('Edit','edit','edit')+button('Del','trash','remove');
}
function catalogUnits(s){
 const counts=new Map();
 for(const x of s.subjects)counts.set(x.facultyId,(counts.get(x.facultyId)||0)+1);
 const rows=s.faculties.map(f=>`<tr><td><b>${e(f.name)}</b></td><td>${counts.get(f.id)||0}</td>
  <td style="text-align:right">${isGradeCatalog()?UI.btn(A('view'),'viewGradeSubjects',{kind:'sec',size:'sm',data:{id:f.id}}):''}
  ${rowActions('fac',f.id)}</td></tr>`).join('');
 return `<div class="card"><div class="chead"><h3>${A('units')}</h3><span class="sp"></span>${UI.btn(A('createUnit'),'facEdit',{icon:'plus',size:'sm'})}</div>
  <div class="tbl"><table><thead><tr><th>${A('name')}</th><th>${A('subjects')}</th><th></th></tr></thead>
  <tbody>${sub(rows,A('emptyUnits'))}</tbody></table></div></div>`;
}
function catalogSubjects(s){
 const grade=selectedGrade(),subjects=grade?s.subjects.filter(x=>x.facultyId===grade.id):s.subjects;
 const filter=grade?`<div class="row" style="margin-bottom:12px"><strong>${e(grade.name)} · ${subjects.length}</strong>${UI.btn(A('all'),'clearAcademicGrade',{kind:'sec',size:'sm'})}</div>`:'';
 const names=new Map(s.faculties.map(f=>[f.id,f.name])),counts=new Map();
 for(const x of s.sections)counts.set(x.subjectId,(counts.get(x.subjectId)||0)+1);
 const rows=subjects.map(x=>`<tr><td>${e(x.code)}</td><td><b>${e(x.name)}</b></td>
  <td class="hide-sm">${e(names.get(x.facultyId)||'—')}</td><td class="hide-sm">${x.credits}</td><td>${counts.get(x.id)||0}</td>
  <td style="text-align:right">${rowActions('sub',x.id)}</td></tr>`).join('');
 return `<div class="card"><div class="chead"><h3>${A('subjects')}</h3><span class="sp"></span>${UI.btn(A('createSubject'),'subEdit',{icon:'plus',size:'sm'})}</div>
  ${filter}<div class="tbl"><table><thead><tr><th>${A('code')}</th><th>${A('subject')}</th><th class="hide-sm">${A('unit')}</th>
  <th class="hide-sm">${A('credits')}</th><th>${A('sections')}</th><th></th></tr></thead>
  <tbody>${sub(rows,A('emptySubjects'))}</tbody></table></div></div>`;
}

function conflict(sec,excludeId){
 const mine=sec.days.split('/');
 return S().sections.find(o=>o.id!==excludeId&&o.periodId===sec.periodId&&o.days.split('/').some(d=>mine.includes(d))&&U.toMin(sec.start)<U.toMin(o.end)&&U.toMin(o.start)<U.toMin(sec.end)&&((sec.teacherId&&o.teacherId===sec.teacherId)||(sec.room&&o.room===sec.room)));
}
function conflictMsg(sec,excludeId){const o=conflict(sec,excludeId);if(!o)return null;return o.teacherId===sec.teacherId&&sec.teacherId?`Cruce de horario: ${Q.user(sec.teacherId).name} ya dicta ${Q.secName(o)} (${o.days} ${o.start}–${o.end}).`:`Cruce de aula: ${o.room} está ocupada por ${Q.secName(o)} (${o.days} ${o.start}–${o.end}).`}

const sub=(rows,empty)=>rows.length?rows:`<tr><td colspan="9">${UI.empty(empty)}</td></tr>`;
const policyKey=()=> 'assessment_policy_'+S().session.tenantId;
const capacityPolicyKey=()=> 'capacity_policy_'+S().session.tenantId;
const responseDefaultsKey=()=> 'response_policy_defaults_'+S().session.tenantId;
const cohortPolicyKey=()=> 'cohort_calibration_policy_'+S().session.tenantId;
async function loadCapacityPolicy(force=false){const key=capacityPolicyKey();if(!force&&['loading','success','error'].includes(App.store.server.get(key).status))return;
 App.store.server.loading(key);try{App.store.server.set(key,await App.api.get('/api/v1/academic/capacity-policy'))}catch(error){App.store.server.error(key,error)}App.refresh()}
async function loadResponseDefaults(force=false){const key=responseDefaultsKey();if(!force&&['loading','success','error'].includes(App.store.server.get(key).status))return;
 App.store.server.loading(key);try{App.store.server.set(key,await App.api.get('/api/v1/academic/response-policy-defaults'))}catch(error){App.store.server.error(key,error)}App.refresh()}
async function loadAssessmentPolicy(force=false){
 const key=policyKey();if(!force&&['loading','success','error'].includes(App.store.server.get(key).status))return;
 App.store.server.loading(key);
 try{App.store.server.set(key,await App.api.get('/api/v1/settings/assessment-policy'))}
 catch(error){App.store.server.error(key,error)}App.refresh();
}
async function loadCohortPolicy(force=false){
 const key=cohortPolicyKey();if(!force&&['loading','success','error'].includes(App.store.server.get(key).status))return;
 App.store.server.loading(key);try{App.store.server.set(key,await App.api.get('/api/v1/settings/cohort-policy'))}
 catch(error){App.store.server.error(key,error)}App.refresh();
}
function renderCohortPolicy(){
 const state=App.store.server.get(cohortPolicyKey());
 if(state.status==='error')return UI.card('Ajustes de cohorte',UI.callout(e(state.error?.message||'No se pudo cargar la política.'),'err')+UI.btn('Reintentar','cohortPolicyReload'));
 if(state.status!=='success')return UI.loading('Cargando política de calibración…');
 const snapshot=state.data?.snapshot,policy=snapshot?.policy||{},checked=value=>value?'checked':'';
 return UI.card('Política institucional de ajustes de cohorte',`<form data-testid="cohort-policy-form" data-submit="cohortPolicySave">
  <p>${snapshot?'Revisión vigente: '+Number(snapshot.revision||0):'No hay cambios guardados; se aplican valores seguros y la función está deshabilitada.'}</p>
  <p>Controla quién puede proponer ajustes, el tamaño mínimo para proteger la privacidad y si una reversión puede disminuir notas. La política inicial mantiene la función deshabilitada.</p>
  <div class="grid g3">
   ${UI.field('Permitir nuevas calibraciones',UI.sel('calibrationEnabled',[['false','No · deshabilitado'],['true','Sí · habilitado']],String(policy.calibrationEnabled===true)))}
   ${UI.field('Mínimo de estudiantes (privacidad)',UI.input('minCohortSize',policy.minCohortSize??5,{type:'number',min:2,max:100000,step:1,req:1}))}
   ${UI.field('Tamaño máximo de operación',UI.input('maxOperationSize',policy.maxOperationSize??1000,{type:'number',min:1,max:10000,step:1,req:1}))}
   ${UI.field('Historial visible al estudiante',UI.sel('studentHistoryVisibility',[['OWN_SUMMARY','Solo resumen propio'],['OWN_DETAILED','Detalle propio']],policy.studentHistoryVisibility||'OWN_SUMMARY'))}
   ${UI.field('Permitir disminución al revertir',UI.sel('allowDecreaseOnRevert',[['false','No'],['true','Sí, con confirmación docente']],String(policy.allowDecreaseOnRevert===true)))}
   <fieldset class="field"><legend>Métodos de ajuste permitidos</legend><label><input type="checkbox" name="allowPositiveDelta" ${checked((policy.allowedModes||[]).includes('POSITIVE_DELTA'))}> Incremento positivo</label><label><input type="checkbox" name="allowTargetMean" ${checked((policy.allowedModes||[]).includes('TARGET_MEAN'))}> Media objetivo</label></fieldset>
  </div><p id="cohort-policy-error" role="alert" class="mut"></p>
  ${UI.btn('Guardar política','',{type:'submit',data:{testid:'cohort-policy-save'}})}</form>`);
}
function renderAssessmentPolicy(){
 const state=App.store.server.get(policyKey());
 if(state.status==='error')return UI.card('Política de evaluación',UI.callout(e(state.error?.message||'No se pudo cargar la política.'),'err')+UI.btn('Reintentar','assessmentPolicyReload'));
 if(state.status!=='success')return UI.loading('Cargando política institucional…');
 const snapshot=state.data?.snapshot,policy=snapshot?.policy,delegation=policy?.delegation;
 const numeric=(name,label,value,min,max,step=1)=>UI.field(label,UI.input(name,value??'',{type:'number',min,max,step,req:1}));
 const boolean=(name,label,value)=>UI.field(label,UI.sel(name,[['','Seleccionar'],['false','No'],['true','Sí']],value==null?'':String(value)));
 return UI.card('Política institucional de talleres',`<form id="assessment-policy-form" data-testid="assessment-policy-form" data-submit="assessmentPolicySave">
  <p>${snapshot?'Versión vigente: '+snapshot.revision:'Aún no hay una política guardada. Completa todas las decisiones institucionales.'}</p>
  <p>Sin ayuda se conserva el 100 % de los puntos. El descuento seleccionado se aplica una sola vez a los puntos de esa pregunta. Una respuesta incorrecta al agotar las tres ayudas obtiene 0. Nota del taller = 5 × puntos obtenidos / puntos máximos; se redondea una sola vez al cierre.</p>
  ${policy?.helpFactorsBps?.slice(1).some(v=>v<=100)?UI.callout('La política actual conserva 1 % o menos tras alguna ayuda. Revisa los descuentos antes de guardar.','warn'):''}
  <div class="grid g3">${[1,2,3].map(level=>numeric('penalty'+level+'Percent','Descuento con ayuda '+level+' (%)',policy?Number(((10000-policy.helpFactorsBps[level])/100).toFixed(2)):null,0.01,99.99,0.01)).join('')}
   ${UI.field('Aplicar el descuento según',UI.sel('helpPenaltyBasis',[['HIGHEST_LEVEL','Nivel máximo de ayuda'],['DELIVERED_COUNT','Cantidad de ayudas recibidas']],policy?.helpPenaltyBasis||'HIGHEST_LEVEL'))}
   ${numeric('decimals','Decimales de la nota publicada',policy?.decimals,0,4)}${numeric('minConfidence','Confianza mínima (%)',policy?.minConfidence,0,100)}
   ${boolean('allowAutomaticEvaluation','Permitir evaluación automática',policy?.allowAutomaticEvaluation)}${boolean('allowAutomaticPublication','Permitir publicación automática',policy?.allowAutomaticPublication)}
   ${boolean('delegateHelpFactors','Permitir descuentos por taller',delegation?.helpFactors)}${numeric('minFactorPercent','Mínimo puntaje conservado permitido (%)',delegation?.minFactorBps==null?null:delegation.minFactorBps/100,0.01,99.99,0.01)}${numeric('maxFactorPercent','Máximo puntaje conservado permitido (%)',delegation?.maxFactorBps==null?null:delegation.maxFactorBps/100,0.01,100,0.01)}${boolean('delegateMinConfidence','Permitir ajuste docente de confianza',delegation?.minConfidence)}
   ${boolean('delegateHelpPenaltyBasis','Permitir cambiar la regla por taller',delegation?.helpPenaltyBasis??false)}
  </div><p id="assessment-policy-error" role="alert" class="mut"></p>
  ${UI.btn('Guardar política institucional','',{type:'submit',data:{testid:'assessment-policy-save'}})}</form>`);
}
function renderCapacityPolicy(){const state=App.store.server.get(capacityPolicyKey()),attempts=App.store.server.get(responseDefaultsKey());
 if(state.status==='error')return UI.card('Cupos académicos',UI.callout(e(state.error?.message||'No se pudo cargar el cupo institucional.'),'err')+UI.btn('Reintentar','capacityPolicyReload'));
 if(state.status!=='success'||attempts.status==='loading'||attempts.status==='idle')return UI.loading('Cargando configuración académica…');
 const attemptsCard=attempts.status==='error'?UI.card('Intentos por pregunta',UI.callout(e(attempts.error?.message||'No se pudo cargar el predeterminado.'),'err')+UI.btn('Reintentar','responseDefaultsReload')):
 UI.card('Intentos predeterminados por pregunta',`<form data-submit="responseDefaultsSave"><p>Se usa al preparar una nueva versión de taller cuando el docente activa la evaluación por preguntas. El valor queda guardado en la versión; no cambia talleres publicados ni sesiones activas.</p>
 ${UI.field('Respuestas evaluables (2–20)',UI.input('attempts',attempts.data.defaultMaxAttemptsPerItem,{type:'number',min:2,max:20,req:1}))}<p id="response-defaults-error" role="alert" class="mut"></p>${UI.btn('Guardar predeterminado','',{type:'submit'})}</form>`);
 return UI.card('Cupo predeterminado por institución',`<form data-submit="capacityPolicySave"><p>${A('capacityPolicy')}</p>
 ${UI.field('Estudiantes por grupo',UI.input('capacity',state.data.defaultSectionCapacity,{type:'number',min:1,max:1000,req:1}))}<p id="capacity-policy-error" role="alert" class="mut"></p>${UI.btn('Guardar predeterminado','',{type:'submit'})}</form>`)+attemptsCard}
App.act('capacityPolicyReload',()=>loadCapacityPolicy(true));
App.act('capacityPolicySave',async(data,form)=>{const value=Number(data.capacity);if(!Number.isInteger(value)||value<1||value>1000)return UI.toast('Ingresa un entero entre 1 y 1000.','err');
 const button=form.querySelector('[type=submit]');button.disabled=true;try{await App.api.put('/api/v1/academic/capacity-policy',{defaultSectionCapacity:value});await loadCapacityPolicy(true);UI.toast('Cupo institucional actualizado.');}
 catch(error){form.querySelector('#capacity-policy-error').textContent=error.message||'No se pudo guardar el cupo.';UI.toast(error.message||'No se pudo guardar el cupo.','err')}finally{button.disabled=false}});
App.act('responseDefaultsReload',()=>loadResponseDefaults(true));
App.act('responseDefaultsSave',async(data,form)=>{const value=Number(data.attempts);if(!Number.isInteger(value)||value<2||value>20)return UI.toast('Ingresa un entero entre 2 y 20.','err');
 const button=form.querySelector('[type=submit]');button.disabled=true;try{await App.api.put('/api/v1/academic/response-policy-defaults',{defaultMaxAttemptsPerItem:value});await loadResponseDefaults(true);UI.toast('Predeterminado institucional de intentos actualizado.');}
 catch(error){form.querySelector('#response-defaults-error').textContent=error.message||'No se pudo guardar el predeterminado.';UI.toast(error.message||'No se pudo guardar el predeterminado.','err')}finally{button.disabled=false}});
App.act('assessmentPolicyReload',()=>loadAssessmentPolicy(true));
App.act('cohortPolicyReload',()=>loadCohortPolicy(true));
App.act('cohortPolicySave',async(data,form)=>{
 if(form.dataset.saving)return;
 const allowedModes=[];if(data.allowPositiveDelta===true)allowedModes.push('POSITIVE_DELTA');if(data.allowTargetMean===true)allowedModes.push('TARGET_MEAN');
 if(!allowedModes.length){UI.toast('Selecciona al menos un método de ajuste.','err');return}
 const minCohortSize=Number(data.minCohortSize),maxOperationSize=Number(data.maxOperationSize);
 if(!Number.isInteger(minCohortSize)||minCohortSize<2||minCohortSize>100000||!Number.isInteger(maxOperationSize)||maxOperationSize<1||maxOperationSize>10000){UI.toast('Verifica los límites de privacidad y tamaño de operación.','err');return}
 const snapshot=App.store.server.get(cohortPolicyKey()).data?.snapshot;
 const policy={schemaVersion:1,calibrationEnabled:data.calibrationEnabled==='true',minCohortSize,allowedModes,
  allowDecreaseOnRevert:data.allowDecreaseOnRevert==='true',studentHistoryVisibility:data.studentHistoryVisibility,maxOperationSize};
 const persist=async()=>{
  const button=form.querySelector('[type=submit]');form.dataset.saving='true';if(button)button.disabled=true;
  try{await App.api.put('/api/v1/settings/cohort-policy',{expectedRevision:Number(snapshot?.revision||0),policy});await loadCohortPolicy(true);UI.toast('Política de ajustes de cohorte guardada.','ok');return true}
  catch(error){const target=form.querySelector('#cohort-policy-error');if(target)target.textContent=error.message||'No se pudo guardar la política.';UI.toast(error.message||'No se pudo guardar la política.','err');return false}
  finally{delete form.dataset.saving;if(button)button.disabled=false}
 };
 if(policy.allowDecreaseOnRevert&&snapshot?.policy?.allowDecreaseOnRevert!==true){
  UI.confirm('Al habilitar esta excepción, una reversión autorizada por un docente podrá reducir calificaciones oficiales. La política se versionará y cada reversión seguirá exigiendo una confirmación docente y un motivo.',persist,{title:'Permitir disminuciones al revertir',ok:'Habilitar excepción',danger:true});
  return;
 }
 await persist();
});
App.act('assessmentPolicySave',async(data,form)=>{
 if(form.dataset.saving)return;
 const booleanFields=['allowAutomaticEvaluation','allowAutomaticPublication','delegateHelpFactors','delegateMinConfidence','delegateHelpPenaltyBasis'];
 const numberFields=['penalty1Percent','penalty2Percent','penalty3Percent','decimals','minConfidence','minFactorPercent','maxFactorPercent'];
 if(booleanFields.some(key=>!['true','false'].includes(data[key]))||numberFields.some(key=>data[key]===''||!Number.isFinite(Number(data[key])))){UI.toast('Completa todos los valores y decisiones de la política.','err');return}
 const snapshot=App.store.server.get(policyKey()).data?.snapshot;
 const policy={schemaVersion:1,kind:'QUESTION_HELP_V1',helpFactorsBps:[10000,...[1,2,3].map(level=>10000-Math.round(Number(data['penalty'+level+'Percent'])*100))],helpPenaltyBasis:data.helpPenaltyBasis,scaleMax:5,decimals:Number(data.decimals),rounding:'HALF_UP',
  minConfidence:Number(data.minConfidence),allowAutomaticEvaluation:data.allowAutomaticEvaluation==='true',allowAutomaticPublication:data.allowAutomaticPublication==='true',
  delegation:{helpFactors:data.delegateHelpFactors==='true',helpPenaltyBasis:data.delegateHelpPenaltyBasis==='true',minFactorBps:Math.round(Number(data.minFactorPercent)*100),maxFactorBps:Math.round(Number(data.maxFactorPercent)*100),minConfidence:data.delegateMinConfidence==='true'},...(snapshot?.policy.recovery?{recovery:snapshot.policy.recovery}:{})};
 const button=form.querySelector('[type=submit]');form.dataset.saving='true';button.disabled=true;
 try{await App.api.put('/api/v1/settings/assessment-policy',{expectedRevision:snapshot?.revision??0,policy});await loadAssessmentPolicy(true);UI.toast('Política institucional guardada.');}
 catch(error){form.querySelector('#assessment-policy-error').textContent=error.message||'No se pudo guardar la política.';UI.toast(error.message,'err');}
 finally{delete form.dataset.saving;button.disabled=false}
});

const academicKey=(tab=UI.tabOf('ac','sec'))=> 'academic_'+S().session.tenantId+'_'+App.me(S().session.role)?.id+'_'+tab;
const academicSummaryKey=()=> 'academic_summary_'+S().session.tenantId+'_'+App.me(S().session.role)?.id;
const rolloverScope=()=>({tenantId:S().session.tenantId,userId:S().session.userId});
const rolloverCacheKey=()=>App.store.scopedKey('academic-rollover',rolloverScope());
const rolloverOfferingsKey=()=>App.store.scopedKey('academic-rollover-offerings',rolloverScope());
const rolloverStorageKey=()=>`academic_rollover_receipt_${encodeURIComponent(S().session.tenantId||'')}_${encodeURIComponent(S().session.userId||'')}`;
const rolloverId=()=>{try{return sessionStorage.getItem(rolloverStorageKey())||''}catch{return ''}};
const rolloverRequestId=label=>`${label}-${globalThis.crypto?.randomUUID?.()||`${Date.now()}-${Math.random().toString(16).slice(2)}`}`;
const rolloverSelection=()=>App.ui.f.rolloverSelection||{curriculum:true,publishedWorkshops:true,tutorProfiles:true,knowledgeBindings:true,drafts:false,sections:false};
let rolloverPollTimer=null,rolloverPollEpoch=0;
function rememberRollover(receipt){
 if(!receipt?.id)return;
 App.store.server.set(rolloverCacheKey(),{receipt});
 try{sessionStorage.setItem(rolloverStorageKey(),receipt.id)}catch{}
 App.ui.f.rolloverReceiptId=receipt.id;
 App.refresh();
 if(['QUEUED','RUNNING'].includes(receipt.status))scheduleRolloverPoll(receipt.id);
}
function scheduleRolloverPoll(id){
 if(rolloverPollTimer)clearTimeout(rolloverPollTimer);
 const epoch=++rolloverPollEpoch,tenantId=S().session.tenantId,userId=S().session.userId;
 rolloverPollTimer=setTimeout(async()=>{
  rolloverPollTimer=null;
  if(epoch!==rolloverPollEpoch||S().session.tenantId!==tenantId||S().session.userId!==userId||rolloverId()!==id)return;
  try{
   const result=await App.api.academicRollovers.get(id);
   if(epoch!==rolloverPollEpoch||S().session.tenantId!==tenantId||S().session.userId!==userId)return;
   rememberRollover(result.preview);
  }catch(error){
   if(error?.code==='SESSION_CONTEXT_CHANGED')return;
   const current=App.store.server.get(rolloverCacheKey()).data?.receipt;
   App.store.server.set(rolloverCacheKey(),{receipt:current,error:error?.message||'No fue posible actualizar el recibo.'},'error');
   App.refresh();
  }
 },1200);
}
async function loadRolloverData(force=false){
 if(!App.api?.academicRollovers)return;
 const offerKey=rolloverOfferingsKey(),existing=App.store.server.get(offerKey);
 if(force||!['success','empty','loading'].includes(existing.status)){
  App.store.server.loading(offerKey);
  try{
   const data=await App.api.academicRollovers.offerings();
   App.store.server.set(offerKey,{offerings:data.offerings||[]});
   const route=App.parse();if(route.role==='admin'&&route.key==='academic'&&UI.tabOf('ac','sec')==='rollover')App.refresh();
  }
  catch(error){
   App.store.server.error(offerKey,error);
   const route=App.parse();if(route.role==='admin'&&route.key==='academic'&&UI.tabOf('ac','sec')==='rollover')App.refresh();
  }
 }
 const id=rolloverId();
 if(id){
  const prior=App.store.server.get(rolloverCacheKey()).data?.receipt;
  if(force||!prior||prior.id!==id){
   try{const result=await App.api.academicRollovers.get(id);rememberRollover(result.preview)}
   catch(error){if(error?.code!=='SESSION_CONTEXT_CHANGED')App.store.server.error(rolloverCacheKey(),error)}
  }else if(['QUEUED','RUNNING'].includes(prior.status))scheduleRolloverPoll(id);
 }
}
function renderRolloverPanel(s){
 const offerings=App.store.server.get(rolloverOfferingsKey()),state=App.store.server.get(rolloverCacheKey()),receipt=state.data?.receipt;
 if(offerings.status==='error')return UI.card('Preparar el siguiente período',UI.callout(e(offerings.error?.message||'No se pudieron cargar las ediciones académicas.'),'err','alert')+UI.btn('Reintentar','academicRolloverReload',{size:'sm',kind:'sec'}));
 if(!['success','empty'].includes(offerings.status))return UI.card('Preparar el siguiente período',UI.loading(A('loadingOfferings')));
 const all=offerings.data?.offerings||[],subjects=new Map(s.subjects.map(x=>[x.id,x])),periods=new Map(s.periods.map(x=>[x.id,x]));
 const sourceOptions=all.filter(x=>x.status==='ACTIVE'),targetOptions=all.filter(x=>x.status==='PREPARING');
 const selectedSource=App.ui.f.rolloverSourceId||'',selectedTarget=App.ui.f.rolloverTargetId||'';
 const optionLabel=x=>`${subjects.get(x.subjectId)?.name||x.subjectId} · ${periods.get(x.periodId)?.name||x.periodId} · ${x.status}`;
 const option=(x,selected)=>`<option value="${e(x.id)}" ${x.id===selected?'selected':''}>${e(optionLabel(x))}</option>`;
 const selections=rolloverSelection(),flags=[['curriculum','Currículo'],['publishedWorkshops','Talleres publicados'],['tutorProfiles','Perfiles de tutores'],['knowledgeBindings','Fuentes vinculadas'],['drafts','Borradores de taller'],['sections',A('sections')]];
 const preview=receipt?`<section class="card" data-testid="rollover-receipt" aria-live="polite"><div class="chead"><h3>Estado de la preparación</h3><span class="sp"></span>${UI.tag(({PREVIEWED:'Vista previa',QUEUED:'En cola',RUNNING:'En curso',PARTIAL:'Parcial',COMPLETED:'Completada',CANCELLED:'Cancelada',FAILED:'Fallida'})[receipt.status]||receipt.status,receipt.status==='COMPLETED'?'ok':(['FAILED','PARTIAL'].includes(receipt.status)?'warn':'gr'))}</div>
  <p>Origen: <b>${e(optionLabel(receipt.manifest.sourceOffering))}</b><br>Destino: <b>${e(optionLabel(receipt.manifest.targetOffering))}</b></p>
  <p>Componentes: ${receipt.progress.completed} completados · ${receipt.progress.pending} pendientes · ${receipt.progress.failed} fallidos · ${receipt.progress.cancelled} cancelados.</p>
  ${receipt.manifest.omissions?.length?UI.callout(`Algunos elementos se omiten con motivo registrado (${receipt.manifest.omissions.reduce((sum,x)=>sum+x.count,0)}). Revisa el manifiesto antes de confirmar.`,'warn'):''}
  ${state.error?UI.callout(e(state.error),'warn','alert'):''}
  ${receipt.status==='PREVIEWED'?`<p>La vista previa no copia nada todavía. Al confirmar, se crean copias independientes como borradores. No se publican ni se transfieren estudiantes, notas o resultados.</p>${UI.btn('Confirmar y preparar copias','academicRolloverExecute',{icon:'check',kind:'pri',data:{id:receipt.id}})}`:''}
  ${['QUEUED','RUNNING'].includes(receipt.status)?`${UI.loading(receipt.cancelRequested?'Se está cancelando el trabajo pendiente…':'Daniela está copiando los recursos seleccionados…')} ${UI.btn('Cancelar preparación','academicRolloverCancel',{kind:'sec',size:'sm',data:{id:receipt.id}})}`:''}
  ${['PARTIAL','FAILED'].includes(receipt.status)&&receipt.progress.retryable>0?UI.btn(`Reintentar ${receipt.progress.retryable} componentes fallidos`,'academicRolloverRetry',{kind:'sec',size:'sm',data:{id:receipt.id}}):''}
  ${receipt.status==='COMPLETED'?UI.callout('Las copias quedaron como borradores de la edición destino. El docente debe revisarlas y aprobarlas desde su biblioteca; nada se publica automáticamente.','ok'):''}
  ${receipt.status==='CANCELLED'?UI.callout('La preparación se detuvo. Los componentes completados se conservan; no se revirtió contenido ya copiado.','info'):''}</section>`:'';
 return UI.card('Preparar el siguiente período',`<p>${A('copyOfferings')}</p>
  ${all.length?`<div class="grid g2"><label class="field"><span>Edición de origen · activa</span><select class="in" data-chg="rolloverSourceChange" aria-label="Edición de origen"><option value="">Selecciona origen</option>${sourceOptions.map(x=>option(x,selectedSource)).join('')}</select></label><label class="field"><span>Edición de destino · preparación</span><select class="in" data-chg="rolloverTargetChange" aria-label="Edición de destino"><option value="">Selecciona destino</option>${targetOptions.filter(x=>!selectedSource||x.subjectId===sourceOptions.find(y=>y.id===selectedSource)?.subjectId).map(x=>option(x,selectedTarget)).join('')}</select></label></div>`:UI.empty('Todavía no hay ediciones académicas disponibles. Crea una edición de destino en estado «Preparando» y actívala sólo cuando corresponda.','grid')}
  <fieldset style="margin:14px 0;padding:12px;border:1px solid var(--border);border-radius:10px"><legend>Recursos que se copiarán</legend><div class="grid g3">${flags.map(([key,label])=>`<label class="row" style="gap:8px"><input type="checkbox" data-in="rolloverSelectionChange" data-key="${key}" ${selections[key]?'checked':''}> ${e(label)}</label>`).join('')}</div></fieldset>
  <div class="row">${UI.btn('Generar vista previa','academicRolloverPreview',{icon:'eye',kind:'sec',dis:!selectedSource||!selectedTarget||selectedSource===selectedTarget})}<span class="mut">La vista previa no ejecuta la copia.</span></div>${preview}`);
}
const academicTabData={fac:['faculties','subjects'],per:['periods','sections'],sub:['faculties','subjects','sections'],sec:['subjects','sections','periods','enrollments','users'],enr:['subjects','sections','enrollments','users']};
const academicEndpoints={faculties:'/api/v1/academic/faculties',subjects:'/api/v1/academic/subjects',sections:'/api/v1/academic/sections',periods:'/api/v1/academic/periods',enrollments:'/api/v1/academic/enrollments',users:'/api/v1/academic/users'};
const academicSummaryPending=new Map();
async function loadAcademicSummary(force=false){
 const key=academicSummaryKey(),state=App.store.server.get(key);
 if(!force&&state.status==='success'&&Date.now()-state.updatedAt<30000)return state.data;
 if(!force&&state.status==='error')return null;
 if(academicSummaryPending.has(key))return academicSummaryPending.get(key);
 const pending=App.api.getResource('/api/v1/academic/dashboard-summary',{ttlMs:30000,force})
  .then(result=>{if(!result?.summary)throw new Error('El resumen académico no quedó confirmado.');App.store.server.set(key,result.summary);if(App.parse().role==='admin'&&App.parse().key==='academic')App.refresh();return result.summary})
  .catch(error=>{App.store.server.error(key,error);return null}).finally(()=>{if(academicSummaryPending.get(key)===pending)academicSummaryPending.delete(key)});
 academicSummaryPending.set(key,pending);return pending;
}
const academicRequestEpoch=new Map();
App.loadAcademicData = async (force=false) => {
 if (!App.api || typeof App.api.get !== 'function') return;
 const tab=UI.tabOf('ac','sec'),datasets=academicTabData[tab];
 if(!datasets)return;
 const key=academicKey(tab),owner=S(),cache=App.store.server.get(key);
 if(!force&&(cache.status==='loading'||cache.status==='error'||(cache.status==='success'&&Date.now()-cache.updatedAt<30000)))return;
 if(force){App.api.invalidateResourceCache?.();for(const other of Object.keys(academicTabData))if(other!==tab){const otherKey=academicKey(other);App.store.server.invalidate(otherKey);academicRequestEpoch.set(otherKey,(academicRequestEpoch.get(otherKey)||0)+1)}}
 const epoch=(academicRequestEpoch.get(key)||0)+1;academicRequestEpoch.set(key,epoch);App.store.server.loading(key);
 try {
  const [results]=await Promise.all([
   Promise.all(datasets.map(name=>App.api.getResource(academicEndpoints[name],{ttlMs:30000,force,routeScoped:true}))),
   loadAcademicSummary(force)
  ]);
  if(S()!==owner||academicRequestEpoch.get(key)!==epoch)return;
  const s=S(),byName=Object.fromEntries(datasets.map((name,index)=>[name,results[index]]));
  if(byName.faculties&&Array.isArray(byName.faculties.faculties))s.faculties=byName.faculties.faculties;
  if(byName.users&&Array.isArray(byName.users.users))s.users=byName.users.users.map(u=>({id:u.id,name:u.name,email:u.email,role:u.role,provider:u.provider||'institutional',status:u.status==='ACTIVE'?'Activo':(u.status||'Activo')}));
  if(byName.subjects&&Array.isArray(byName.subjects.subjects))s.subjects=byName.subjects.subjects;
  if(byName.sections&&Array.isArray(byName.sections.sections))s.sections=byName.sections.sections.map(x=>({
   id:x.id,subjectId:x.subjectId||x.subject_id,group:x.groupName||x.group_name||x.group||'A',periodId:x.periodId||x.period_id,offeringId:x.offeringId||x.offering_id||null,
   days:(x.schedule&&x.schedule.days)?(Array.isArray(x.schedule.days)?x.schedule.days.join('/'):x.schedule.days):(x.days||'Lun/Mié'),
   start:(x.schedule&&x.schedule.startTime)||x.start||'08:00',end:(x.schedule&&x.schedule.endTime)||x.end||'10:00',room:(x.schedule&&x.schedule.room)||x.room||'Aula 101',
   teacherId:x.teacherId||x.teacher_id||null,capacity:x.capacity||30
  }));
  if(byName.periods&&Array.isArray(byName.periods.periods))s.periods=byName.periods.periods;
  if(byName.enrollments&&Array.isArray(byName.enrollments.enrollments))s.enrollments=byName.enrollments.enrollments.map(x=>({id:x.id,studentId:x.studentId||x.student_id,subjectId:x.subjectId||x.subject_id,sectionId:x.sectionId||x.section_id||null}));
  App.store.server.set(key,{datasets});
  if(App.parse().role==='admin'&&['academic','home'].includes(App.parse().key))App.refresh();
 } catch (err) {
  if(S()!==owner||academicRequestEpoch.get(key)!==epoch)return;App.store.server.error(key,err);if(['academic','home'].includes(App.parse().key)&&App.parse().role==='admin')App.refresh();
 }
};
App.act('academicReload',()=>App.loadAcademicData(true));

App.reg('admin','academic',{
 label:'nav.academic',
 icon:'grid',
 nav:1,
 order:4,
 mount(){
  App.loadAcademicData();
  loadAcademicSummary();
 },
 render(){
  const s=S(),tab=UI.tabOf('ac','sec');
  const dataTab=Object.hasOwn(academicTabData,tab),academicState=App.store.server.get(academicKey(tab));
  if(dataTab&&academicState.status==='idle')App.loadAcademicData();
  if(dataTab&&academicState.status==='error')return UI.page(A('structure'),'',UI.callout(e(academicState.error?.message||'No se pudo cargar esta sección académica.'),'err'),UI.btn('Reintentar','academicReload'));
  if(dataTab&&academicState.status!=='success')return UI.page(A('structure'),'',UI.loading('Cargando los datos necesarios para esta sección…'));
  if(tab==='rollover')loadRolloverData();
  if(tab==='policy')loadAssessmentPolicy();
  if(tab==='cohort')loadCohortPolicy();
  if(tab==='capacity'){loadCapacityPolicy();loadResponseDefaults()}
  const un=s.sections.filter(x=>!x.teacherId).length,pend=s.enrollments.filter(x=>!x.sectionId).length;
  const summary=App.store.server.get(academicSummaryKey()).data||{};
  const T=[{k:'fac',l:A('units'),n:summary.faculties??s.faculties.length},{k:'per',l:'Períodos',n:summary.periods??s.periods.length},{k:'sub',l:A('subjects'),n:summary.subjects??s.subjects.length},{k:'sec',l:A('sections'),n:summary.sections??s.sections.length},{k:'enr',l:'Inscripciones',n:summary.enrollments??s.enrollments.length},{k:'rollover',l:'Preparar período'},{k:'capacity',l:'Cupos'},{k:'policy',l:'Política de evaluación'},{k:'cohort',l:'Ajustes de cohorte'}];
  let body='';
  if(tab==='rollover')body=renderRolloverPanel(s);
  if(tab==='policy')body=renderAssessmentPolicy();
  if(tab==='cohort')body=renderCohortPolicy();
  if(tab==='capacity')body=renderCapacityPolicy();
  if(tab==='fac')body=catalogUnits(s);
  if(tab==='per')body=`<div class="card"><div class="chead"><h3>Períodos académicos</h3><span class="sp"></span>${UI.btn('Nuevo período','perEdit',{icon:'plus',size:'sm'})}</div><div class="tbl"><table><thead><tr><th>Período</th><th>${A('sections')}</th><th>Estado</th><th></th></tr></thead><tbody>${s.periods.map(p=>`<tr><td><b>${e(p.name)}</b></td><td>${s.sections.filter(x=>x.periodId===p.id).length}</td><td>${p.current?UI.tag('Vigente','ok'):UI.tag('Cerrado','gr')}</td><td style="text-align:right">${p.current?'':UI.btn('Marcar vigente','perCur',{size:'sm',kind:'sec',data:{id:p.id}})}</td></tr>`).join('')}</tbody></table></div></div>`;
  if(tab==='sub')body=catalogSubjects(s);
  if(tab==='sec'){
   const teachers=s.users.filter(u=>u.role==='docente');
   body=`${un?UI.callout(`<b>${un} sección sin docente.</b> Asígnalo en la columna «Docente».`,'warn','alert'):''}
   <div class="card"><div class="chead"><h3>${A('sectionList')}</h3><span class="sub">${A('subject')} + ${A('group')} + Horario + Período + un docente</span><span class="sp"></span>${UI.btn(A('createSection'),'secEdit',{icon:'plus',size:'sm'})}</div><div class="tbl"><table><thead><tr><th>${A('subject')}</th><th>Grupo</th><th>Horario</th><th class="hide-sm">Aula</th><th>Docente</th><th>Est.</th><th></th></tr></thead><tbody>
   ${sub(s.sections.map(x=>{const n=Q.secStudents(x.id).length;return `<tr><td><b>${e(Q.catalogSubjectName(Q.subject(x.subjectId)))}</b><br><small>${e(Q.period(x.periodId).name)}</small></td><td>${e(x.group)}</td><td>${e(x.days)}<br><small>${x.start}–${x.end}</small></td><td class="hide-sm">${e(x.room)}</td>
    <td>${UI.sel('t',[['','Sin asignar'],...teachers.map(t=>[t.id,t.name])],x.teacherId||'',{chg:'secAssign',data:{id:x.id},id:'as-'+x.id})}</td><td>${n}<small>/${x.capacity}</small></td>
    <td style="text-align:right;white-space:nowrap">${rowActions('sec',x.id)}</td></tr>`}).join(''),A('emptySections'))}</tbody></table></div>
   <p class="mut" style="margin:10px 0 0"><small>${A('rules')}</small></p></div>`;
  }
  if(tab==='enr'){
   const q=(App.ui.f.enq||'').toLowerCase(),fs=App.ui.f.ens||'';
   const rows=s.enrollments.filter(x=>(!fs||x.subjectId===fs)&&(!q||Q.user(x.studentId).name.toLowerCase().includes(q)));
   body=`${pend?UI.callout(`<b>${pend} estudiantes</b> inscritos sin grupo. Selecciona su grupo en la columna «Grupo».`,'warn','alert'):''}
   <div class="card"><div class="chead"><h3>Inscripciones</h3><span class="sp"></span>${UI.btn('Importar CSV','enrImport',{kind:'sec',size:'sm',icon:'upload'})}${UI.btn('Inscribir','enrAdd',{icon:'plus',size:'sm'})}</div>
   <div class="row" style="margin-bottom:10px"><div style="flex:1;min-width:180px">${`<input id="f-enq" data-in="acadFilter" data-key="enq" placeholder="Buscar estudiante…" value="${e(App.ui.f.enq||'')}" aria-label="Buscar">`}</div><div style="min-width:200px">${UI.sel('s',[['',A('allSubjects')],...s.subjects.map(x=>[x.id,Q.catalogSubjectName(x)])],fs,{chg:'acadFilterSel',id:'f-ens'})}</div></div>
   <div class="tbl"><table><thead><tr><th>Estudiante</th><th>${A('subject')}</th><th>Grupo</th><th>Estado</th></tr></thead><tbody>
   ${sub(rows.map(x=>{const opts=s.sections.filter(y=>y.subjectId===x.subjectId);return `<tr><td>${UI.avatar(Q.user(x.studentId).name,true)} <b>${e(Q.user(x.studentId).name)}</b></td><td>${e(Q.catalogSubjectName(Q.subject(x.subjectId)))}</td>
    <td>${UI.sel('g',[['','Sin grupo'],...opts.map(o=>[o.id,`Grupo ${o.group} · ${o.days} ${o.start} (${Q.secStudents(o.id).length}/${o.capacity})`])],x.sectionId||'',{chg:'enrAssign',data:{id:x.id},id:'en-'+x.id})}</td>
    <td>${x.sectionId?UI.tag('Asignado','ok'):UI.tag('Sin grupo','warn')}</td></tr>`}).join(''),'No hay inscripciones con ese filtro')}</tbody></table></div></div>`;
  }
  return UI.page(A('structure'),A('intro'),`${UI.tabs('ac',T,'sec')}${body}`);
 }
});

App.act('academicRolloverReload',()=>loadRolloverData(true));
App.act('rolloverSourceChange',el=>{
 App.ui.f.rolloverSourceId=el.value;
 const offers=App.store.server.get(rolloverOfferingsKey()).data?.offerings||[],source=offers.find(x=>x.id===el.value);
 const target=offers.find(x=>x.id===App.ui.f.rolloverTargetId);
 if(target&&source&&target.subjectId!==source.subjectId)App.ui.f.rolloverTargetId='';
 App.refresh();
});
App.act('rolloverTargetChange',el=>{App.ui.f.rolloverTargetId=el.value;App.refresh()});
App.act('rolloverSelectionChange',el=>{App.ui.f.rolloverSelection={...rolloverSelection(),[el.dataset.key]:!!el.checked}});
App.act('academicRolloverPreview',async()=>{
 const sourceOfferingId=App.ui.f.rolloverSourceId,targetOfferingId=App.ui.f.rolloverTargetId;
 if(!sourceOfferingId||!targetOfferingId){UI.toast('Selecciona una edición de origen y otra de destino.','warn');return}
 const cacheKey=rolloverCacheKey();App.store.server.loading(cacheKey);App.refresh();
 try{
  const result=await App.api.academicRollovers.preview({requestId:rolloverRequestId('ha09a-preview'),sourceOfferingId,targetOfferingId,selection:rolloverSelection()});
  rememberRollover(result.preview);UI.toast('Vista previa lista. Revisa los recursos antes de confirmar.','ok');
 }catch(error){if(error?.code==='SESSION_CONTEXT_CHANGED')return;App.store.server.error(cacheKey,error);App.refresh();UI.toast(error?.message||'No se pudo preparar la vista previa.','err')}
});
App.act('academicRolloverExecute',el=>{
 const receipt=App.store.server.get(rolloverCacheKey()).data?.receipt;if(!receipt||receipt.id!==el.dataset.id)return;
 UI.confirm('Se crearán copias independientes en la edición destino. Se conservarán como borradores; no se publicarán ni se moverán resultados académicos. ¿Continuar?',async()=>{
  try{
   const result=await App.api.academicRollovers.execute(receipt.id,{requestId:rolloverRequestId('ha09a-execute'),expectedRevision:receipt.revision,manifestHash:receipt.manifestHash});
   rememberRollover(result.operation);UI.toast('Preparación iniciada. Puedes volver a esta pantalla para revisar el recibo.','ok');
  }catch(error){if(error?.code==='SESSION_CONTEXT_CHANGED')return;App.store.server.set(rolloverCacheKey(),{receipt,error:error?.message||'No se pudo iniciar la copia.'},'error');App.refresh();UI.toast(error?.message||'No se pudo iniciar la copia.','err')}
 },{ok:'Confirmar copia'});
});
App.act('academicRolloverRetry',async el=>{
 const receipt=App.store.server.get(rolloverCacheKey()).data?.receipt;if(!receipt||receipt.id!==el.dataset.id)return;
 try{const result=await App.api.academicRollovers.retry(receipt.id,{requestId:rolloverRequestId('ha09a-retry'),expectedRevision:receipt.revision,manifestHash:receipt.manifestHash});rememberRollover(result.operation);UI.toast('Se reanudaron sólo los componentes fallidos.','ok')}
 catch(error){if(error?.code==='SESSION_CONTEXT_CHANGED')return;UI.toast(error?.message||'No se pudo reintentar.','err');await loadRolloverData(true)}
});
App.act('academicRolloverCancel',el=>{
 const receipt=App.store.server.get(rolloverCacheKey()).data?.receipt;if(!receipt||receipt.id!==el.dataset.id)return;
 UI.modal({title:'Cancelar preparación académica',submit:'Cancelar componentes pendientes',danger:true,body:`<p>Los componentes ya completados se conservarán. Se detendrán los que aún estén pendientes.</p>${UI.field('Motivo',UI.area('reason','',{req:true,rows:2,ph:'Explica brevemente por qué cancelas esta preparación.'}))}`,
  onSubmit:async data=>{try{const result=await App.api.academicRollovers.cancel(receipt.id,{requestId:rolloverRequestId('ha09a-cancel'),expectedRevision:receipt.revision,manifestHash:receipt.manifestHash,reason:String(data.reason||'').trim()});rememberRollover(result.operation);UI.toast('Solicitud de cancelación registrada.','ok');return true}catch(error){if(error?.code==='SESSION_CONTEXT_CHANGED')return false;UI.toast(error?.message||'No se pudo cancelar la preparación.','err');return false}}
 });
});

/* filtros */
App.act('acadFilter',el=>{App.ui.f[el.dataset.key]=el.value;App.refresh()});
App.act('acadFilterSel',el=>{App.ui.f.ens=el.value;App.refresh()});

/* facultades */
App.act('facEdit',el=>{
 const f=el.dataset.id?Q.faculty(el.dataset.id):null;
 UI.modal({title:A(f?'editUnit':'createUnit'),submit:A('save'),body:`${UI.field(A('code'),UI.input('code',f?f.code:'',{req:1,ph:isGradeCatalog()?'G05':'NEI'}))}${UI.field(A('name'),UI.input('name',f?f.name:'',{req:1}))}`,
  onSubmit:async d=>{
   const code=d.code.trim().toUpperCase(),name=d.name.trim();
   if(!code||!name)return err(A('required'));
   if(S().faculties.some(x=>(x.code||'').toLowerCase()===code.toLowerCase()&&(!f||x.id!==f.id)))return err(A('unitExists'));
   if(!App.api||typeof App.api.post!=='function'||typeof App.api.put!=='function')return err('No hay conexión con el servicio académico.');
   try{
    App.store.server.loading(academicKey());
    const result=f?await App.api.put('/api/v1/academic/faculties/'+encodeURIComponent(f.id),{code,name}):await App.api.post('/api/v1/academic/faculties',{code,name});
    if(!result?.success||!result.faculty?.id)throw new Error(A('unitFailed'));
    await App.loadAcademicData(true);UI.toast(A('unitSaved'));
   }catch(error){App.store.server.error(academicKey(),error);UI.toast(error.code==='ACADEMIC_DUPLICATE'?A('unitExists'):error.message||A('unitFailed'),'err');return false}
  }
 });
});
App.act('facDel',el=>{
 const f=Q.faculty(el.dataset.id);if(S().subjects.some(x=>x.facultyId===f.id))return UI.toast(A('unitUsed'),'err');
 UI.confirm(`${A('removeUnit')} · <b>${e(f.name)}</b>?`,async()=>{
  if(!App.api||typeof App.api.del!=='function')throw new Error('No hay conexión con el servicio académico.');
  try{App.store.server.loading(academicKey());await App.api.del('/api/v1/academic/faculties/'+encodeURIComponent(f.id));await App.loadAcademicData(true);UI.toast(A('unitDeleted'));}
  catch(error){App.store.server.error(academicKey(),error);throw error}
 },{danger:true,ok:'Eliminar'});
});

/* períodos */
App.act('perEdit',()=>UI.modal({title:'Nuevo período',submit:'Crear',body:UI.field('Nombre',UI.input('name','',{ph:'2027-1',req:1})),onSubmit:async d=>{const n=d.name.trim();if(!/^\d{4}-\d$/.test(n))return err('Formato esperado: AAAA-N (ej. 2027-1)');if(S().periods.some(p=>p.name===n))return err('El período ya existe');
 if(!App.api||typeof App.api.post!=='function')return err('No hay conexión con el servicio académico.');
 try{
  App.store.server.loading(academicKey());
  const res=await App.api.post('/api/v1/academic/periods',{name:n});
  if(!res?.success||!res.period?.id)throw new Error('El servidor no confirmó el período.');
  await App.loadAcademicData(true);UI.toast('Período creado');
 }catch(errApi){
  App.store.server.error(academicKey(),errApi);UI.toast(errApi.message||'Error al crear período en el servidor','err');
 }
}}));

App.act('perCur',async el=>{
 const targetId=el.dataset.id;
 if(App.api&&typeof App.api.put==='function'){
  try{
   if(App.store&&App.store.server)App.store.server.loading('periods');
   await App.api.put('/api/v1/academic/periods/'+encodeURIComponent(targetId)+'/current');
   await App.loadAcademicData(true);
   UI.toast('Período vigente actualizado');
  }catch(errApi){
   if(App.store&&App.store.server)App.store.server.error('periods',errApi);
   UI.toast(errApi.message||'Error al actualizar período vigente','err');
  }
 }else{
  UI.toast('No hay conexión con el servicio académico.','err');
 }
});

/* materias */
// A grade suggests the level only on creation or an explicit grade change.
function gradeFields(originalId,facultyId){
 const original=originalId?Q.subject(originalId):null;
 const changed=!!original&&original.facultyId!==facultyId;
 const previous=original&&!changed?original.gradeLevel?.trim():'';
 const name=Q.faculty(facultyId)?.name?.trim()||'';
 const unassigned=!!original&&!changed&&!previous;
 const level=unassigned?'':previous||name,shorten=level.length>100;
 const hint=unassigned?A('levelOptional'):shorten?A('levelShort'):previous&&previous!==name?A('levelPrevious'):A('levelHint');
 return `<div class="field"><label for="academic-level">${A('level')}</label>
  <input id="academic-level" type="text" name="gradeLevel" maxlength="100" value="${e(shorten?'':level)}" ${unassigned?'':shorten?'required':'readonly'} aria-describedby="academic-level-hint">
  <small id="academic-level-hint">${hint}</small></div>
  ${changed?`<label class="check"><input type="checkbox" name="confirmLevel" required> ${A('levelChange')}</label>`:''}`;
}
App.act('selectAcademicGrade',el=>{
 const region=el.form.querySelector('[data-grade-fields]');
 region.innerHTML=gradeFields(el.dataset.subject,el.value);
});
App.act('subEdit',el=>{
 const x=el.dataset.id?Q.subject(el.dataset.id):null,s=S(),school=isGradeCatalog();
 const selected=x?.facultyId||selectedGrade()?.id||'';
 const options=s.faculties.map(f=>[f.id,f.name]);
 if(school)options.unshift(['',A('missingUnit')]);
 const unitSelect=UI.sel('facultyId',options,selected,{id:'academic-unit',...(school?{chg:'selectAcademicGrade',data:{subject:x?.id||''}}:{})});
 const level=school?`<div data-grade-fields aria-live="polite">${gradeFields(x?.id,selected)}</div>`:
  UI.field(A('level'),UI.input('gradeLevel',x?.gradeLevel||'',{ph:'Ej.: Semestre 2 o Grado 10'}),A('levelHint'));
 UI.modal({title:A(x?'editSubject':'createSubject'),submit:A('save'),body:`
  ${UI.field(A('code'),UI.input('code',x?x.code:'',{req:1,ph:school?'MAT-05':'MAT101'}))}
  ${UI.field(A('name'),UI.input('name',x?x.name:'',{req:1}))}
  <div class="field"><label for="academic-unit">${A('unit')}</label>${unitSelect}</div>
  ${UI.field(A('credits'),UI.input('credits',x?x.credits:3,{type:'number',min:1,max:12}))}
  ${level}
  ${UI.field(A('capacity'),UI.input('defaultSectionCapacity',x?.defaultSectionCapacity??'',{type:'number',min:1,max:1000}),A('capacityHint'))}`,
 onSubmit:async d=>{
  if(!d.code.trim()||!d.name.trim())return err(A('required'));
  if(s.subjects.some(y=>y.code.toLowerCase()===d.code.trim().toLowerCase()&&(!x||y.id!==x.id)))return err(A('subjectExists'));
  const subjectCapacity=d.defaultSectionCapacity===''?null:Number(d.defaultSectionCapacity);
  if(subjectCapacity!==null&&(!Number.isInteger(subjectCapacity)||subjectCapacity<1||subjectCapacity>1000))return err(A('invalidCapacity'));
  const o={code:d.code.trim().toUpperCase(),name:d.name.trim(),facultyId:d.facultyId,credits:+d.credits||1,gradeLevel:d.gradeLevel.trim()||null,defaultSectionCapacity:subjectCapacity};
  if(!o.facultyId||!Q.faculty(o.facultyId))return err(A('missingUnit'));
  const needsLevel=!x||x.facultyId!==o.facultyId||!!x.gradeLevel;
  if(school&&((needsLevel&&!o.gradeLevel)||(o.gradeLevel||'').length>100))return err(A('levelMissing'));
  if(school&&x&&x.facultyId!==o.facultyId&&!d.confirmLevel)return err(A('levelChange'));
  if(!App.api||typeof App.api.post!=='function'||typeof App.api.put!=='function')return err(A('offline'));
  try{
   App.store.server.loading('subjects');
   const res=x?await App.api.put('/api/v1/academic/subjects/'+encodeURIComponent(x.id),o):await App.api.post('/api/v1/academic/subjects',o);
   if(!res?.success||!res.subject?.id)throw new Error(A('subjectFailed'));
   await App.loadAcademicData(true);UI.toast(A('subjectSaved'));
  }catch(error){
   App.store.server.error('subjects',error);
   return err(error.code==='ACADEMIC_DUPLICATE'?A('subjectExists'):error.message||A('subjectFailed'));
  }
 }})});

App.act('subDel',el=>{const x=Q.subject(el.dataset.id);if(S().sections.some(y=>y.subjectId===x.id))return UI.toast(A('hasSections'),'err');
 UI.confirm(`¿Eliminar <b>${e(x.name)}</b>?`,async ()=>{
  if(!App.api||typeof App.api.del!=='function')throw new Error('No hay conexión con el servicio académico.');
  try{App.store.server.loading(academicKey());await App.api.del('/api/v1/academic/subjects/'+encodeURIComponent(x.id));await App.loadAcademicData(true);UI.toast(A('subjectDeleted'));}
  catch(errApi){App.store.server.error(academicKey(),errApi);throw errApi}
 },{danger:true,ok:'Eliminar'})});

/* secciones */
App.act('secEdit',el=>{
 const x=el.dataset.id?Q.section(el.dataset.id):null,s=S(),cur=s.periods.find(p=>p.current);
 if(!x&&!cur)return UI.toast('Crea o marca vigente un período antes de agregar un grupo.','err');
 if(!s.subjects.length)return UI.toast(A('needSubject'),'err');
 const days=x?x.days.split('/'):[];
 UI.modal({title:A(x?'editSection':'createSection'),wide:true,submit:'Guardar',body:`<div class="grid g2">
  ${UI.field(A('subject'),UI.sel('subjectId',s.subjects.map(m=>[m.id,Q.catalogSubjectName(m)]),x?x.subjectId:s.subjects[0].id))}${UI.field('Grupo',UI.input('group',x?x.group:'',{req:1,ph:'A'}))}</div>
  <div class="field"><label>Días</label><div class="row">${DAYS.map(d=>`<label class="check"><input type="checkbox" name="d_${d}" ${days.includes(d)?'checked':''}> ${d}</label>`).join('')}</div></div>
  <div class="grid g3">${UI.field('Inicio',UI.input('start',x?x.start:'08:00',{type:'time'}))}${UI.field('Fin',UI.input('end',x?x.end:'10:00',{type:'time'}))}${UI.field('Aula',UI.input('room',x?x.room:'',{req:1}))}</div>
  <div class="grid g2">${UI.field('Docente responsable',UI.sel('teacherId',[['','Sin asignar'],...s.users.filter(u=>u.role==='docente').map(t=>[t.id,t.name])],x?x.teacherId||'':''),A('oneTeacher'))}${UI.field('Cupo del grupo',UI.input('capacity',x?x.capacity:'',{type:'number',min:1,max:1000}),x?'Cupo efectivo de este grupo.':A('subjectDefault'))}</div>`,
 onSubmit:async d=>{
  const ds=DAYS.filter(k=>d['d_'+k]);if(!d.group.trim())return err('El grupo es obligatorio');if(!ds.length)return err('Selecciona al menos un día');if(U.toMin(d.start)>=U.toMin(d.end))return err('La hora de fin debe ser posterior al inicio');
  if(s.sections.some(y=>y.subjectId===d.subjectId&&y.group.toLowerCase()===d.group.trim().toLowerCase()&&y.periodId===(x?x.periodId:cur.id)&&(!x||y.id!==x.id)))return err(A('duplicateGroup'));
  if(x&&+d.capacity<Q.secStudents(x.id).length)return err('El cupo no puede ser menor al número de estudiantes ('+Q.secStudents(x.id).length+')');
  const capacity=d.capacity===''?undefined:Number(d.capacity);if(capacity!==undefined&&(!Number.isInteger(capacity)||capacity<1||capacity>1000))return err('El cupo debe ser un entero entre 1 y 1000.');
  const o={subjectId:d.subjectId,group:d.group.trim().toUpperCase(),days:ds.join('/'),start:d.start,end:d.end,room:d.room.trim(),teacherId:d.teacherId||null,capacity,periodId:x?x.periodId:cur.id};
  const c=conflictMsg(o,x&&x.id);if(c)return err(c);
  if(!App.api||typeof App.api.post!=='function'||typeof App.api.put!=='function')return err('No hay conexión con el servicio académico.');
  try{
   if(App.store&&App.store.server)App.store.server.loading('sections');
   const apiPayload={subjectId:o.subjectId,groupName:o.group,periodId:o.periodId,teacherId:o.teacherId,...(o.capacity===undefined?{}:{capacity:o.capacity}),
    schedule:{days:ds,startTime:o.start,endTime:o.end,room:o.room}};
   const res=x?await App.api.put('/api/v1/academic/sections/'+encodeURIComponent(x.id),apiPayload):await App.api.post('/api/v1/academic/sections',apiPayload);
   if(!res?.success||!res.section?.id)throw new Error('El servidor no confirmó la sección.');
   await App.loadAcademicData(true);UI.toast(x?A('sectionUpdated'):A('sectionSaved'));
  }catch(errApi){
   if(App.store&&App.store.server)App.store.server.error('sections',errApi);
   UI.toast(errApi.message||'Error al guardar sección en el servidor','err');
  }
 }})});

App.act('secDel',el=>{const x=Q.section(el.dataset.id);if(Q.secStudents(x.id).length)return UI.toast('No se puede eliminar: tiene estudiantes. Reasígnalos primero.','err');
 UI.confirm(`${A('removeSection')} <b>${e(Q.secName(x))}</b>?`,async ()=>{
  if(!App.api||typeof App.api.del!=='function')throw new Error('No hay conexión con el servicio académico.');
  try{App.store.server.loading(academicKey());await App.api.del('/api/v1/academic/sections/'+encodeURIComponent(x.id));await App.loadAcademicData(true);UI.toast(A('sectionDeleted'));}
  catch(errApi){App.store.server.error(academicKey(),errApi);throw errApi}
 },{danger:true,ok:'Eliminar'})});

App.act('secAssign',async el=>{
 const x=Q.section(el.dataset.id),tid=el.value||null,test=Object.assign({},x,{teacherId:tid}),c=tid?conflictMsg(test,x.id):null;
 if(c){UI.toast(c,'err');return App.refresh()}
 if(!App.api||typeof App.api.put!=='function'){UI.toast('No hay conexión con el servicio académico.','err');return App.refresh()}
 try{
  App.store.server.loading(academicKey());
  const res=await App.api.put('/api/v1/academic/sections/'+encodeURIComponent(x.id)+'/teacher',{teacherId:tid});
  if(!res?.success||!res.section?.id)throw new Error('El servidor no confirmó la asignación.');
  await App.loadAcademicData(true);UI.toast(tid?'Docente asignado':'Docente removido');
 }catch(errApi){App.store.server.error(academicKey(),errApi);UI.toast(errApi.message||'Error al asignar docente en el servidor','err');await App.loadAcademicData(true)}
});

/* inscripciones */
App.act('enrAssign',async el=>{
 const x=S().enrollments.find(y=>y.id===el.dataset.id),sid=el.value||null;
 if(sid){const sec=Q.section(sid);if(Q.secStudents(sid).length>=sec.capacity&&x.sectionId!==sid){UI.toast('El grupo está lleno','err');return App.refresh()}}
 if(!App.api||typeof App.api.put!=='function'){UI.toast('No hay conexión con el servicio académico.','err');return App.refresh()}
 try{
  App.store.server.loading(academicKey());
  const res=await App.api.put('/api/v1/academic/enrollments/'+encodeURIComponent(x.id)+'/section',{sectionId:sid});
  if(!res?.success||!res.enrollment?.id)throw new Error('El servidor no confirmó la asignación del grupo.');
  await App.loadAcademicData(true);UI.toast(sid?'Grupo asignado':'Grupo removido');
 }catch(errApi){App.store.server.error(academicKey(),errApi);UI.toast(errApi.message||'Error al asignar grupo en el servidor','err');await App.loadAcademicData(true)}
});

App.act('enrAdd',()=>{const s=S();UI.modal({title:'Inscribir estudiante',submit:'Inscribir',body:`${UI.field('Estudiante',UI.sel('studentId',s.users.filter(u=>u.role==='estudiante').map(u=>[u.id,u.name]),''))}${UI.field(A('subject'),UI.sel('subjectId',s.subjects.map(m=>[m.id,Q.catalogSubjectName(m)]),''))}${UI.callout('Luego de inscribirlo podrás asignarlo a un grupo.')}`,onSubmit:async d=>{if(s.enrollments.some(x=>x.studentId===d.studentId&&x.subjectId===d.subjectId))return err(A('enrolled'));
 if(!App.api||typeof App.api.post!=='function')return err('No hay conexión con el servicio académico.');
 try{
  App.store.server.loading(academicKey());
  const res=await App.api.post('/api/v1/academic/enrollments',{studentId:d.studentId,subjectId:d.subjectId});
  if(!res?.success||!res.enrollment?.id)throw new Error('El servidor no confirmó la inscripción.');
  await App.loadAcademicData(true);UI.toast('Inscripción creada');
 }catch(errApi){App.store.server.error(academicKey(),errApi);UI.toast(errApi.message||'Error al inscribir estudiante en el servidor','err');return false}
}})});

App.act('enrImport',()=>App.rosterImportWizard?.open({source:'academic',defaultRole:'estudiante',subjectId:App.ui.f.ens||''})??App.acts.enrImportLegacy?.());
App.act('enrImportLegacy',()=>{const s=S();UI.modal({title:'Importar estudiantes (CSV)',wide:true,submit:'Importar',body:`${UI.field(A('subject'),UI.sel('subjectId',s.subjects.map(m=>[m.id,Q.catalogSubjectName(m)]),''))}${UI.field('Una línea por estudiante: nombre, correo',UI.area('csv','Paula Navarro, paula.navarro@est.andina.edu\nDiego Salazar, diego.salazar@est.andina.edu\nCorreo inválido, sin-arroba',{rows:6}),'Se importan en el servidor; las filas inválidas se informan.')}`,
 onSubmit:async d=>{
  if(!d.subjectId)return err(A('pickSubject'));
  const subject=Q.subject(d.subjectId),rows=d.csv.split(/\r?\n/).map(line=>line.trim()).filter(Boolean),valid=[],invalid=[];
  for(const line of rows){const comma=line.indexOf(',');const name=(comma<0?'':line.slice(0,comma)).trim(),email=(comma<0?'':line.slice(comma+1)).trim();
   if(name.length<2||!/^\S+@\S+\.\S+$/.test(email)){invalid.push(line);continue}valid.push({name,email});}
  if(!valid.length)return err('No hay filas válidas para importar.');
  const csvCell=value=>'"'+String(value).replace(/"/g,'""')+'"';
  const csvContent=['email,name,role,subjectCode',...valid.map(row=>[row.email,row.name,'estudiante',subject.code].map(csvCell).join(','))].join('\n');
  if(!App.api||typeof App.api.post!=='function')return err('No hay conexión con el servicio académico.');
  try{
   App.store.server.loading(academicKey());
   const res=await App.api.post('/api/v1/academic/roster/import',{csvContent,dryRun:false,defaultRole:'estudiante'});
   if(!res?.success||typeof res.successfulRows!=='number')throw new Error('El servidor no confirmó la importación.');
   await App.loadAcademicData(true);
   const issueCount=invalid.length+res.failedRows;
   const note=issueCount?` · ${invalid.length} línea(s) con formato inválido y ${res.failedRows} fila(s) rechazadas por el servidor`:'';
   UI.toast(`${res.successfulRows} fila(s) procesadas${note}`,issueCount&&!res.successfulRows?'err':'ok');
  }catch(errApi){App.store.server.error(academicKey(),errApi);UI.toast(errApi.message||'Error al importar estudiantes','err');return false}
 }})});
})();
