/* Analítica de cohorte · lectura de notas oficiales y visualización accesible. */
(()=>{
const e=U.esc,S=()=>App.S(),Q=App.q;
const requestVersions=new Map();
const actor=()=>App.me('docente')?.id||'';
const tenant=()=>S().session?.tenantId||'';
const scopeOf=sec=>({tenantId:tenant(),userId:actor(),periodId:sec?.periodId||'',offeringId:sec?.offeringId||'',sectionId:sec?.id||''});
const scopeKey=sec=>App.store.scopedKey('cohort-gauss-selection',scopeOf(sec));
const assignmentsKey=sec=>App.store.scopedKey('cohort-gauss-assignments',scopeOf(sec));
// scopedKey agrupa la sección. Las notas, los recibos y las operaciones pertenecen a un taller concreto.
const assignmentKey=(namespace,sec,assignmentId)=>App.store.scopedKey(namespace,scopeOf(sec))+'|'+encodeURIComponent(assignmentId);
const analyticsKey=(sec,assignmentId)=>assignmentKey('cohort-gauss-analytics',sec,assignmentId);
const historyKey=(sec,assignmentId)=>assignmentKey('cohort-gauss-history',sec,assignmentId);
const periodKey=()=>App.store.scopedKey('cohort-gauss-periods',{tenantId:tenant(),userId:actor()});
const operationMap=()=>App.ui.f.cohortGaussOperations||(App.ui.f.cohortGaussOperations={});
const operationKey=(sec,assignmentId)=>assignmentKey('cohort-gauss-operation',sec,assignmentId);
const pendingStorageKey=(sec,assignmentId)=>'daniela.gauss.pending.'+operationKey(sec,assignmentId);
const memoryCommands=()=>App.ui.f.cohortGaussCommands||(App.ui.f.cohortGaussCommands={});
const operationFor=(sec,assignmentId)=>operationMap()[operationKey(sec,assignmentId)]||(operationMap()[operationKey(sec,assignmentId)]={mode:'POSITIVE_DELTA',value:'0.2'});
function readPending(sec,assignmentId){
 try{
  const key=pendingStorageKey(sec,assignmentId);
  const previous='daniela.gauss.pending.'+App.store.scopedKey('cohort-gauss-operation',scopeOf(sec));
  const current=sessionStorage.getItem(key);
  const value=JSON.parse(current||sessionStorage.getItem(previous)||'null');
  if(!value?.requestKey||value.assignmentId!==assignmentId||value.sectionId!==sec.id)return null;
  if(!current){sessionStorage.setItem(key,JSON.stringify(value));sessionStorage.removeItem(previous)}
  return value;
 }catch{return null}
}
function savePending(sec,assignmentId,descriptor,command){try{sessionStorage.setItem(pendingStorageKey(sec,assignmentId),JSON.stringify(descriptor))}catch{};operationFor(sec,assignmentId).pending=descriptor;if(command)memoryCommands()[operationKey(sec,assignmentId)]=command}
function clearPending(sec,assignmentId){try{sessionStorage.removeItem(pendingStorageKey(sec,assignmentId))}catch{};delete operationFor(sec,assignmentId).pending;delete memoryCommands()[operationKey(sec,assignmentId)]}
const currentSection=()=>Q.sectionOfTeacher();
const requestVersion=key=>{const next=(requestVersions.get(key)||0)+1;requestVersions.set(key,next);return next};
const routeIsCurrent=()=>App.parse().role==='docente'&&App.parse().key==='gauss';
const sectionIsCurrent=(sec)=>routeIsCurrent()&&currentSection()?.id===sec?.id&&tenant()===scopeOf(sec).tenantId&&actor()===scopeOf(sec).userId;
const selectionMap=()=>App.ui.f.cohortGaussSelections||(App.ui.f.cohortGaussSelections={});
const assignmentsFor=sec=>App.store.server.get(assignmentsKey(sec)).data?.assignments||[];
function selectedAssignment(sec,assignments){
 const options=assignments||assignmentsFor(sec),map=selectionMap(),key=scopeKey(sec),saved=map[key];
 if(saved&&options.some(item=>item.assignmentId===saved))return saved;
 return options[0]?.assignmentId||'';
}
async function loadPeriods(force=false){
 const key=periodKey(),cache=App.store.server.get(key);
 if(!force&&['loading','success','empty','error'].includes(cache.status))return;
 const version=requestVersion(key);App.store.server.loading(key);App.refresh();
 try{
  const result=await App.api.get('/api/v1/academic/periods');
  if(requestVersions.get(key)!==version)return;
  if(!routeIsCurrent()||tenant()!==S().session?.tenantId||actor()!==App.me('docente')?.id){App.store.server.invalidate(key);return}
  App.store.server.set(key,{periods:Array.isArray(result?.periods)?result.periods:[]});
 }catch(error){if(requestVersions.get(key)===version&&routeIsCurrent())App.store.server.error(key,error)}
 App.refresh();
}
async function loadAssignments(sec,force=false){
 if(!sec)return;
 const key=assignmentsKey(sec),cache=App.store.server.get(key);
 if(!force&&['loading','success','empty','error'].includes(cache.status))return;
 const version=requestVersion(key);App.store.server.loading(key);App.refresh();
 try{
  const result=await App.api.get('/api/v1/academic/sections/'+encodeURIComponent(sec.id)+'/workshop-weights');
  if(requestVersions.get(key)!==version)return;
  if(!sectionIsCurrent(sec)){App.store.server.invalidate(key);return}
  const assignments=(Array.isArray(result?.assignments)?result.assignments:[])
   .filter(row=>row?.isGraded===true&&row.assignmentId)
   .map(row=>({assignmentId:String(row.assignmentId),title:String(row.title||'Taller calificable')}));
  App.store.server.set(key,{assignments});
 }catch(error){if(requestVersions.get(key)===version&&sectionIsCurrent(sec))App.store.server.error(key,error)}
 App.refresh();
}
async function loadAnalytics(sec,assignmentId,force=false){
 if(!sec||!assignmentId)return;
 const key=analyticsKey(sec,assignmentId),cache=App.store.server.get(key);
 if(!force&&['loading','success','empty','error'].includes(cache.status))return;
 const version=requestVersion(key);App.store.server.loading(key);App.refresh();
 try{
  const query=new URLSearchParams({assignmentId});
  const result=await App.api.get('/api/v1/analytics/section/'+encodeURIComponent(sec.id)+'/gauss?'+query);
  if(requestVersions.get(key)!==version)return;
  if(!sectionIsCurrent(sec)||selectedAssignment(sec)!==assignmentId){App.store.server.invalidate(key);return}
  App.store.server.set(key,result);
 }catch(error){if(requestVersions.get(key)===version&&sectionIsCurrent(sec)&&selectedAssignment(sec)===assignmentId)App.store.server.error(key,error)}
 App.refresh();
}
async function loadHistory(sec,assignmentId,force=false){
 if(!sec||!assignmentId)return;
 const key=historyKey(sec,assignmentId),cache=App.store.server.get(key);
 if(!force&&['loading','success','empty','error'].includes(cache.status))return;
 const version=requestVersion(key);App.store.server.loading(key);App.refresh();
 try{
  const query=new URLSearchParams({assignmentId,limit:'50'});
  const result=await App.api.get('/api/v1/evaluator/sections/'+encodeURIComponent(sec.id)+'/calibrations?'+query);
  if(requestVersions.get(key)!==version)return;
  if(!sectionIsCurrent(sec)||selectedAssignment(sec)!==assignmentId){App.store.server.invalidate(key);return}
  App.store.server.set(key,{items:Array.isArray(result?.items)?result.items:[]});
 }catch(error){if(requestVersions.get(key)===version&&sectionIsCurrent(sec))App.store.server.error(key,error)}
 App.refresh();
}
async function loadCurrent(force=false){
 if(!App.api?.get||!actor())return;
 try{await App.loadTeacherTutorContext(force)}catch{return}
 if(!routeIsCurrent())return;
 const sec=currentSection();
 if(!sec)return;
 await Promise.all([loadPeriods(force),loadAssignments(sec,force)]);
 if(!sectionIsCurrent(sec))return;
 const assignments=assignmentsFor(sec),assignmentId=selectedAssignment(sec,assignments);
 if(assignmentId){
  await Promise.all([loadAnalytics(sec,assignmentId,force),loadHistory(sec,assignmentId,force)]);
  const pending=readPending(sec,assignmentId),op=operationFor(sec,assignmentId);
  if(pending&&!op.pending)op.pending=pending;
  if(pending&&!op.recoveryChecked){op.recoveryChecked=true;void recoverPending(sec,assignmentId,{silent:true}).finally(()=>{op.recoveryChecked=false})}
 }
}
function score(value,decimals=1){
 const number=Number(value);
 return Number.isFinite(number)?number.toLocaleString('es-CO',{minimumFractionDigits:decimals,maximumFractionDigits:decimals}):'—';
}
function periodLabel(sec){
 const period=(App.store.server.get(periodKey()).data?.periods||[]).find(item=>item.id===sec.periodId);
 const name=period?.name||period?.label||sec.periodId||'Período sin identificar';
 const state=String(period?.lifecycleStatus||period?.lifecycle_status||'').toUpperCase();
 return {name,state};
}
function chartMarkup(dto){
 const bins=Array.isArray(dto.histogram)?dto.histogram:[],curve=Array.isArray(dto.normalReference)?dto.normalReference:[];
 if(!bins.length||!curve.length)return UI.empty('No hay distribución suficiente para dibujar el gráfico.','chart');
 const left=66,right=700,top=24,bottom=254,width=right-left,height=bottom-top;
 const x=value=>left+Math.min(5,Math.max(0,Number(value)||0))/5*width;
 const maxDensity=Math.max(0.000001,...bins.map(item=>Number(item.density)||0),...curve.map(item=>Number(item.density)||0));
 const y=value=>bottom-Math.max(0,Number(value)||0)/maxDensity*height;
 const bars=bins.map((bin,index)=>{
  const x1=x(bin.start),x2=x(bin.end),barWidth=Math.max(1,x2-x1-2),barY=y(bin.density),barHeight=Math.max(0,bottom-barY);
  return `<rect class="cohort-gauss-bar" x="${x1.toFixed(2)}" y="${barY.toFixed(2)}" width="${barWidth.toFixed(2)}" height="${barHeight.toFixed(2)}" rx="3" data-bin="${index}"/>`;
 }).join('');
 const path=curve.map((point,index)=>`${index?'L':'M'}${x(point.x).toFixed(2)},${y(point.density).toFixed(2)}`).join(' ');
 const ticks=[0,1,2,3,4,5].map(value=>`<g><line class="cohort-gauss-gridline" x1="${x(value)}" y1="${top}" x2="${x(value)}" y2="${bottom}"/><text class="cohort-gauss-axis-label" x="${x(value)}" y="${bottom+22}" text-anchor="middle">${value}</text></g>`).join('');
 return `<div class="cohort-gauss-chart-scroll" tabindex="0" role="region" aria-label="Gráfico de distribución; desplázate horizontalmente si es necesario">
  <svg class="cohort-gauss-chart" viewBox="0 0 740 310" role="img" aria-labelledby="cohort-gauss-chart-title cohort-gauss-chart-desc" preserveAspectRatio="xMidYMid meet">
   <title id="cohort-gauss-chart-title">Distribución de notas y referencia normal</title>
   <desc id="cohort-gauss-chart-desc">Las barras representan la densidad observada por intervalo; la línea representa la referencia normal calculada por el servidor. La tabla siguiente expone los mismos intervalos y conteos.</desc>
   ${ticks}<line class="cohort-gauss-axis" x1="${left}" y1="${bottom}" x2="${right}" y2="${bottom}"/><line class="cohort-gauss-axis" x1="${left}" y1="${top}" x2="${left}" y2="${bottom}"/>
   ${bars}<path class="cohort-gauss-normal" d="${path}"/><text class="cohort-gauss-axis-title" x="${(left+right)/2}" y="${bottom+49}" text-anchor="middle">Nota oficial · escala 0 a 5</text>
   <text class="cohort-gauss-axis-title" transform="translate(18 ${(top+bottom)/2}) rotate(-90)" text-anchor="middle">Densidad</text>
   <g class="cohort-gauss-legend"><rect class="cohort-gauss-legend-box" x="455" y="8" width="15" height="11" rx="2"/><text x="476" y="18">Observada</text><line class="cohort-gauss-normal" x1="565" y1="14" x2="589" y2="14"/><text x="596" y="18">Referencia normal</text></g>
  </svg>
 </div>`;
}
function histogramTable(dto){
 const rows=(dto.histogram||[]).map(bin=>`<tr><th scope="row">${score(bin.start,dto.decimals)}–${score(bin.end,dto.decimals)}</th><td>${Number(bin.count)||0}</td><td>${score(bin.density,4)}</td></tr>`).join('');
 return `<div class="cohort-gauss-table-scroll" tabindex="0" role="region" aria-label="Tabla de distribución por intervalos"><table class="cohort-gauss-table"><caption>Distribución observada, equivalente a las barras del gráfico</caption><thead><tr><th scope="col">Intervalo de nota</th><th scope="col">Estudiantes</th><th scope="col">Densidad observada</th></tr></thead><tbody>${rows}</tbody></table></div>`;
}
function analysisBody(dto,sec,assignment){
 if(dto.suppression?.isSuppressed)return UI.callout(`La cohorte no alcanza el umbral de privacidad (${dto.suppression.minCohortSize} estudiantes). Para proteger al grupo, se ocultan las métricas, los conteos y el gráfico.`,'info','shield');
 if(!dto.statistics||!dto.histogram||!dto.normalReference)return UI.empty('No hay notas oficiales suficientes para mostrar una distribución.','chart');
 const stats=dto.statistics,decimals=dto.decimals??1,counts=dto.counts||{};
 const kpis=`<div class="grid g4 cohort-gauss-kpis">
  ${UI.kpi('Notas oficiales',counts.officialIncludedCount??stats.n,{foot:'incluidas en el cálculo'})}
  ${UI.kpi('Promedio · μ',score(stats.mean,decimals),{foot:'media de notas oficiales'})}
  ${UI.kpi('Mediana',score(stats.median,decimals),{foot:'punto medio de la distribución'})}
  ${UI.kpi('Desviación · σ',score(stats.standardDeviation,decimals),{foot:'dispersión de notas oficiales'})}
 </div>`;
 return `${kpis}
  <section class="card cohort-gauss-chart-card" aria-labelledby="cohort-gauss-distribution-title">
   <div class="chead"><div><h2 id="cohort-gauss-distribution-title">Distribución de notas oficiales</h2><p class="sub">Taller: ${e(assignment.title)} · período: ${e(periodLabel(sec).name)} · escala 0–${e(dto.scaleMax)}</p></div></div>
   ${chartMarkup(dto)}${histogramTable(dto)}
  </section>
  <p class="cohort-gauss-method">La línea normal es una referencia estadística del grupo; no sustituye el juicio pedagógico ni modifica calificaciones.</p>`;
}
function impactSummary(preview){
 const impacts=Array.isArray(preview?.impacts)?preview.impacts:[];
 const changed=impacts.filter(item=>Number(item.appliedDelta)!==0);
 return {total:changed.length,increased:changed.filter(item=>Number(item.appliedDelta)>0).length,decreased:changed.filter(item=>Number(item.appliedDelta)<0).length};
}
function previewDetails(preview){
 const impact=impactSummary(preview),decimals=preview.decimals??1,before=preview.before?.mean,after=preview.after?.mean;
 const warning=preview.status==='TARGET_UNREACHABLE'?'<p class="cohort-gauss-warning">El límite de escala y el redondeo impiden llegar exactamente a la media solicitada. Revisa la media alcanzable antes de decidir.</p>':'';
 return `<h4>${preview.status==='TARGET_UNREACHABLE'?'El objetivo no se alcanza exactamente':'Impacto estimado'}</h4><div class="cohort-gauss-impact-grid"><div><span>Notas que cambiarían</span><b>${impact.total}</b></div><div><span>Media actual</span><b>${score(before,decimals)}</b></div><div><span>Media después</span><b>${score(after,decimals)}</b></div><div><span>Suben / bajan</span><b>${impact.increased} / ${impact.decreased}</b></div></div>${warning}<p class="sub">La simulación no modifica notas. La aplicación requiere motivo y confirmación explícita.</p>`;
}
function parametersFromForm(data){
 const mode=data.mode==='TARGET_MEAN'?'TARGET_MEAN':'POSITIVE_DELTA',value=String(data.value||'').trim();
 if(!value||!Number.isFinite(Number(value)))throw new Error('Ingresa un valor numérico para simular.');
 if(mode==='POSITIVE_DELTA'&&Number(value)<=0)throw new Error('El incremento debe ser mayor que cero.');
 if(mode==='TARGET_MEAN'&&(Number(value)<0||Number(value)>5))throw new Error('La media objetivo debe estar entre 0 y 5.');
 return mode==='TARGET_MEAN'?{mode,targetMean:value}:{mode,delta:value};
}
function openSimulation(sec,assignment,initial={}){
 const op=operationFor(sec,assignment.assignmentId),allowed=op.allowedModes||['POSITIVE_DELTA','TARGET_MEAN'];
 const mode=allowed.includes(initial.mode||op.mode)?(initial.mode||op.mode):allowed[0]||'POSITIVE_DELTA';
 const value=initial.value||op.value||(mode==='TARGET_MEAN'?'3.5':'0.2');
 UI.modal({title:'Simular ajuste de cohorte',submit:'Calcular impacto',wide:true,body:`<p>Se usarán las notas oficiales publicadas. La simulación no guarda ni modifica calificaciones.</p><label class="field"><span>Método</span>${UI.sel('mode',allowed.map(item=>[item,item==='POSITIVE_DELTA'?'Aumento positivo':'Ajustar hacia una media objetivo']),mode)}</label><label class="field"><span>Incremento positivo o media objetivo, según el método</span><input name="value" type="number" min="0.0001" max="5" step="0.1" value="${e(value)}" required></label><p class="sub">La propuesta queda vinculada a ${e(Q.secName(sec))} y al taller ${e(assignment.title)}.</p>`,onSubmit:async data=>{
  const parameters=parametersFromForm(data);
  const result=await App.api.post('/api/v1/evaluator/sections/'+encodeURIComponent(sec.id)+'/calibrations/preview',{assignmentId:assignment.assignmentId,parameters});
  if(!sectionIsCurrent(sec)||selectedAssignment(sec)!==assignment.assignmentId){if(App.ui.modal)UI.close(true);return false}
  op.parameters=parameters;op.mode=parameters.mode;op.value=String(parameters.delta??parameters.targetMean);op.preview=result;op.previewScope=operationKey(sec,assignment.assignmentId);
  UI.modal({title:'Revisar simulación',wide:true,body:previewDetails(result),submit:result.status==='NO_CHANGES'?'Sin cambios posibles':'Continuar a confirmación',submitDisabled:result.status==='NO_CHANGES',onSubmit:async()=>{
   if(!sectionIsCurrent(sec)||selectedAssignment(sec)!==assignment.assignmentId)throw new Error('Cambió la sección o el taller. Selecciónalos nuevamente y vuelve a simular.');
   UI.modal(applyConfirmation(sec,assignment,op,result));return false;
  }});
  return true;
 }});
}
function applyConfirmation(sec,assignment,op,preview){
 return {title:'Confirmar ajuste de calificaciones',confirmation:true,submit:'Aplicar ajuste',body:`${previewDetails(preview)}<label class="field"><span>Motivo pedagógico (mínimo 5 caracteres)</span>${UI.area('reason','',{rows:3,ph:'Explica por qué aplicas este ajuste a la cohorte.'})}</label><p>Se crearán revisiones oficiales y un registro de auditoría. Cerrar este diálogo no aplica el cambio.</p><button type="button" class="btn sec" data-act="gaussResimulate" data-assignment="${e(assignment.assignmentId)}">Volver a simular</button> <button type="button" class="btn sec" data-act="gaussRecoverPending" data-assignment="${e(assignment.assignmentId)}">Recuperar una solicitud anterior</button>`,onSubmit:async data=>{
  const reason=String(data.reason||'').trim();if(reason.length<5)throw new Error('Escribe un motivo pedagógico de al menos 5 caracteres.');
  if(!sectionIsCurrent(sec)||selectedAssignment(sec)!==assignment.assignmentId||op.previewScope!==operationKey(sec,assignment.assignmentId))throw new Error('Cambió el contexto. Vuelve a simular con la sección y el taller actuales.');
  if(operationFor(sec,assignment.assignmentId).pending)throw new Error('Hay una solicitud sin verificar. Consulta el recibo antes de volver a aplicar cambios.');
  const requestKey=crypto.randomUUID(),payload={assignmentId:assignment.assignmentId,parameters:op.parameters,expectedSnapshotHash:preview.snapshotHash,policyRevision:preview.policyRevision,reason,requestKey};
  const descriptor={kind:'APPLY',requestKey,sectionId:sec.id,assignmentId:assignment.assignmentId,periodId:sec.periodId};
  const url='/api/v1/evaluator/sections/'+encodeURIComponent(sec.id)+'/calibrations';
  savePending(sec,assignment.assignmentId,descriptor,{kind:'APPLY',url,payload});
  try{const receipt=await App.api.post(url,payload);await operationFinished(sec,assignment,receipt);return true}
  catch(error){if(error?.code==='RECEIPT_UNVERIFIED')throw error;if(error?.status===0||error?.code==='NETWORK_ERROR')throw new Error('La respuesta no llegó; el servidor pudo aplicar el ajuste. Consulta el recibo antes de repetir.');if(error?.status===409)op.conflict=true;clearPending(sec,assignment.assignmentId);throw error}
 }};
}
function receiptSummary(response){
 const receipt=response?.receipt||response||{},header=receipt.calibration||receipt;
 return {id:header.id,kind:header.kind,affectedCount:Number(receipt.affectedCount)||0,
  recovered:!!(receipt.replayed||receipt.recovered),reason:header.reason,createdAt:header.createdAt,
  sectionId:header.sectionId,assignmentId:header.assignmentId,revertsId:header.revertsId,mode:header.mode,parameters:header.parameters};
}
function receiptDate(item){
 return Number(item.createdAt)>0?new Date(Number(item.createdAt)).toLocaleString('es-CO'):'Sin fecha';
}
function methodName(item){
 const params=item.parameters||{};
 if(item.mode==='TARGET_MEAN')return 'Media objetivo'+(params.targetMean!=null?' · '+params.targetMean:'');
 if(item.mode==='POSITIVE_DELTA')return 'Aumento positivo'+(params.delta!=null?' · +'+params.delta:'');
 return item.mode||'Sin detalle';
}
async function operationFinished(sec,assignment,receipt){
 const item=receiptSummary(receipt),op=operationFor(sec,assignment.assignmentId);
 if(!item.id||!['APPLY','REVERT'].includes(item.kind)||(op.pending&&op.pending.kind!==item.kind)||
    (item.assignmentId&&item.assignmentId!==assignment.assignmentId)||(item.sectionId&&item.sectionId!==sec.id)){
  throw Object.assign(new Error('Falta verificar el recibo de este taller. Recupera la solicitud anterior antes de repetir la operación.'),{code:'RECEIPT_UNVERIFIED'});
 }
 clearPending(sec,assignment.assignmentId);op.receipt=item;op.preview=null;op.conflict=false;
 const tenantId=tenant(),teacherId=actor();
 App.store.server.invalidate(`teacher_section_results_${tenantId}_${teacherId}_${sec.id}`);
 App.store.server.invalidate(`teacher_reviews_${tenantId}_${teacherId}_${sec.id}`);
 App.store.server.invalidate(`admin_analytics_${tenantId}`);
 App.invalidateStudentGradeProfile?.({tenantId,sectionId:sec.id});
 await Promise.all([loadHistory(sec,assignment.assignmentId,true),loadAnalytics(sec,assignment.assignmentId,true)]);
 if(sectionIsCurrent(sec)&&selectedAssignment(sec)===assignment.assignmentId){UI.toast('La operación quedó registrada. Consulta el recibo en el historial.');App.refresh()}
}
function showReceipt(sec,assignment,receipt){
 const item=receiptSummary(receipt),title=assignmentsFor(sec).find(a=>a.assignmentId===assignment.assignmentId)?.title;
 const original=item.revertsId?'<dt>Ajuste revertido</dt><dd>'+e(item.revertsId)+'</dd>':'';
 UI.modal({title:'Operación confirmada',body:`<p>El servidor confirmó la operación. El recibo quedó guardado en el historial.</p><dl class="cohort-gauss-receipt-list"><dt>Identificador</dt><dd>${e(item.id||'Disponible en el historial')}</dd><dt>Tipo</dt><dd>${item.kind==='REVERT'?'Reversión':'Ajuste'}</dd><dt>Taller</dt><dd>${e(title||'Taller seleccionado')}</dd><dt>Fecha</dt><dd>${e(receiptDate(item))}</dd>${original}<dt>Método</dt><dd>${e(methodName(item))}</dd><dt>Notas afectadas</dt><dd>${item.affectedCount}</dd><dt>Motivo</dt><dd>${e(item.reason||'Sin detalle')}</dd><dt>Recuperación</dt><dd>${item.recovered?'Recuperado desde el recibo':'Confirmado'}</dd></dl>`,cancelLabel:'Volver a la analítica'});
 App.refresh();
}
async function recoverPending(sec,assignmentId,{silent=false}={}){
 const pending=readPending(sec,assignmentId)||operationFor(sec,assignmentId).pending;
 if(!pending){if(!silent)UI.toast('No hay solicitudes pendientes de este taller. Consulta el historial de ajustes.','info');return}
 const query=new URLSearchParams({assignmentId,requestKey:pending.requestKey}),historyUrl='/api/v1/evaluator/sections/'+encodeURIComponent(sec.id)+'/calibrations?'+query;
 try{
  const result=await App.api.get(historyUrl);
  if(!sectionIsCurrent(sec)||selectedAssignment(sec)!==assignmentId)return;
  if(result?.receipt){await operationFinished(sec,{assignmentId},result.receipt);if(!silent)showReceipt(sec,{assignmentId},result.receipt);return}
 }catch(error){
  if(error?.status===404){
   const command=memoryCommands()[operationKey(sec,assignmentId)];
   if(silent||!sectionIsCurrent(sec)||selectedAssignment(sec)!==assignmentId)return;
   if(command){
    UI.confirm('No se encontró el recibo. ¿Quieres reenviar la misma solicitud con la clave original?',async()=>{
     if(!sectionIsCurrent(sec)||selectedAssignment(sec)!==assignmentId||operationFor(sec,assignmentId).pending?.requestKey!==pending.requestKey)
      throw new Error('Cambió la solicitud. Comprueba el historial antes de continuar.');
     const result=await App.api.post(command.url,command.payload);
     await operationFinished(sec,{assignmentId},result);
     if(sectionIsCurrent(sec)&&selectedAssignment(sec)===assignmentId)showReceipt(sec,{assignmentId},result);
    },{title:'Solicitud sin recibo',ok:'Reenviar solicitud'});
    return;
   }
   // Tras una recarga no hay comando en memoria. Solo una consulta explícita puede descartar la espera.
   clearPending(sec,assignmentId);App.refresh();
   UI.toast('No se encontró un recibo. Revisa el historial antes de volver a simular.','warn');return;
  }
  if(!silent)UI.toast(error?.message||'No se pudo consultar el recibo.','err');return;
 }
}
function revertConfirmation(sec,assignment,calibrationId,preview){
 return {title:'Confirmar reversión',confirmation:true,submit:'Confirmar reversión',body:`<p>Se revertirán ${Number(preview.affectedCount)||0} movimientos. La política autoriza la disminución de ${Number(preview.decreaseCount)||0} notas.</p><label class="field"><span>Motivo (mínimo 5 caracteres)</span>${UI.area('reason','',{rows:3,ph:'Explica por qué solicitas esta reversión.'})}</label><button type="button" class="btn sec" data-act="gaussRecoverPending" data-assignment="${e(assignment.assignmentId)}">Recuperar una solicitud anterior</button>`,onSubmit:async data=>{
  const reason=String(data.reason||'').trim();if(reason.length<5)throw new Error('Escribe un motivo de al menos 5 caracteres.');
  if(!sectionIsCurrent(sec)||selectedAssignment(sec)!==assignment.assignmentId)throw new Error('Cambió la sección o el taller. Selecciónalos nuevamente.');
  if(operationFor(sec,assignment.assignmentId).pending)throw new Error('Hay una solicitud sin verificar. Consulta el recibo antes de volver a aplicar cambios.');
  const requestKey=crypto.randomUUID(),payload={expectedSnapshotHash:preview.snapshotHash,policyRevision:preview.policyRevision,reason,requestKey};
  const descriptor={kind:'REVERT',requestKey,calibrationId,sectionId:sec.id,assignmentId:assignment.assignmentId,periodId:sec.periodId};
  const url='/api/v1/evaluator/calibrations/'+encodeURIComponent(calibrationId)+'/revert';
  savePending(sec,assignment.assignmentId,descriptor,{kind:'REVERT',url,payload});
  try{const receipt=await App.api.post(url,payload);await operationFinished(sec,assignment,receipt);return true}
  catch(error){if(error?.code==='RECEIPT_UNVERIFIED')throw error;if(error?.status===0||error?.code==='NETWORK_ERROR')throw new Error('La respuesta no llegó; consulta el recibo antes de repetir la reversión.');clearPending(sec,assignment.assignmentId);throw error}
 }};
}
function openRevertPreview(sec,assignment,calibrationId){
 void (async()=>{try{
  const result=await App.api.post('/api/v1/evaluator/calibrations/'+encodeURIComponent(calibrationId)+'/revert-preview',{});
  if(!sectionIsCurrent(sec)||selectedAssignment(sec)!==assignment.assignmentId)return;
  const blocked=result.status==='REVERSION_WOULD_DECREASE',affected=(result.impacts||[]).filter(item=>Number(item.appliedDelta)!==0).length;
  UI.modal({title:'Revisar reversión',wide:true,submit:blocked?'Reversión bloqueada por política':'Continuar a confirmación',submitDisabled:blocked,body:`<p>La reversión conserva el historial y crea movimientos compensatorios. Puede disminuir notas cuando la política lo autoriza.</p><div class="cohort-gauss-impact-grid"><div><span>Notas que cambiarían</span><b>${affected}</b></div><div><span>Notas que disminuirían</span><b>${Number(result.decreaseCount)||0}</b></div><div><span>Política vigente</span><b>${result.allowDecreaseOnRevert?'Permite disminución':'No permite disminución'}</b></div></div>${blocked?UI.callout('La institución no autoriza disminuir notas al revertir. No se ejecutó ningún cambio.','warn','shield'):''}<p>No se modifica nada hasta tu confirmación expresa.</p>`,onSubmit:async()=>{if(blocked)return false;UI.modal(revertConfirmation(sec,assignment,calibrationId,result));return false}});
 }catch(error){UI.toast(error?.message||'No se pudo simular la reversión.','err')}})();
}
function operationPanel(sec,assignment,dto){
 if(dto.suppression?.isSuppressed)return '';
 const op=operationFor(sec,assignment.assignmentId),policy=dto.policy?.policy||{},allowed=policy.allowedModes||[];
 const historyState=App.store.server.get(historyKey(sec,assignment.assignmentId));
 if(historyState.status==='idle')void loadHistory(sec,assignment.assignmentId);
 const pendingDescriptor=readPending(sec,assignment.assignmentId);if(pendingDescriptor&&!op.pending)op.pending=pendingDescriptor;
 const pending=op.pending?`<div class="callout warn cohort-gauss-pending" role="status"><b>Una operación espera confirmación.</b><p>Consulta su recibo antes de iniciar otra solicitud.</p>${UI.btn('Consultar resultado guardado','gaussRecoverPending',{kind:'sec',data:{assignment:assignment.assignmentId}})}</div>`:'';
 const receipt=op.receipt?`<div class="callout ok cohort-gauss-receipt" role="status"><b>${op.receipt.kind==='REVERT'?'Reversión confirmada':'Ajuste confirmado'}.</b> Recibo ${e(op.receipt.id)} · ${e(assignment.title)} · ${e(receiptDate(op.receipt))} · ${op.receipt.affectedCount} notas afectadas.${op.receipt.revertsId?' Ajuste revertido '+e(op.receipt.revertsId)+'.':''}</div>`:'';
 const policyNotice=!policy.calibrationEnabled?UI.callout('La institución no ha habilitado nuevos ajustes. Puedes consultar la distribución y el historial.','info','shield'):'';
 const mode=allowed.includes(op.mode)?op.mode:(allowed[0]||'POSITIVE_DELTA'),value=op.value||(mode==='TARGET_MEAN'?'3.5':'0.2');
 const controls=policy.calibrationEnabled&&allowed.length&&dto.statistics?`<div class="cohort-gauss-operation-controls"><div class="field"><label for="gauss-calibration-mode">Método</label>${UI.sel('mode',allowed.map(item=>[item,item==='POSITIVE_DELTA'?'Aumento positivo':'Media objetivo']),mode,{chg:'gaussOperationInput',data:{assignment:assignment.assignmentId,field:'mode'},id:'gauss-calibration-mode'})}</div><div class="field"><label for="gauss-calibration-value">${mode==='TARGET_MEAN'?'Media objetivo (0–5)':'Incremento (puntos)'}</label><input id="gauss-calibration-value" name="value" type="number" min="${mode==='TARGET_MEAN'?'0':'0.0001'}" max="5" step="0.1" value="${e(value)}" data-chg="gaussOperationInput" data-assignment="${e(assignment.assignmentId)}" data-field="value" required></div>${UI.btn('Simular impacto','gaussSimulate',{kind:'pri',data:{assignment:assignment.assignmentId}})}</div><p class="sub">La simulación no cambia notas. La aplicación requiere motivo y confirmación explícita.</p>`:'';
 const items=historyState.status==='success'?(historyState.data?.items||[]):[];
 const history=historyState.status==='loading'?UI.loading('Cargando historial de ajustes…'):historyState.status==='error'?`${UI.callout(e(historyState.error?.message||'No se pudo cargar el historial.'),'err','alert')}${UI.btn('Reintentar historial','gaussHistoryRetry',{kind:'sec',data:{assignment:assignment.assignmentId}})}`:items.length?`<ul class="cohort-gauss-history">${items.map(item=>{
  const type=item.kind==='REVERT'?'Reversión':'Ajuste',mode=methodName(item);
  const data={calibration:item.id,assignment:assignment.assignmentId};
  const details=item.id?UI.btn('Ver recibo','gaussHistoryReceipt',{kind:'sec',size:'sm',title:'Ver recibo de '+type.toLowerCase()+' '+item.id,data}):'';
  return `<li><div><b>${type} · ${e(mode)}</b><span>${e(receiptDate(item))} · ${Number(item.affectedCount)||0} notas · ${item.isReverted?'Revertido':'Vigente'}</span>
   ${item.id?`<span>Recibo ${e(item.id)}</span>`:''}</div>
   <div class="row">${details}${item.kind==='APPLY'&&!item.isReverted?UI.btn('Previsualizar reversión','gaussRevertPreview',{kind:'sec',data}):''}</div></li>`;
 }).join('')}</ul>`:'<p class="sub">Aún no hay ajustes confirmados en este taller.</p>';
 return `<section class="card cohort-gauss-operation" aria-labelledby="cohort-gauss-operation-title"><div class="chead"><div><h2 id="cohort-gauss-operation-title">Simulación y decisiones docentes</h2><p class="sub">Solo el docente autorizado puede aplicar o revertir. Cada cambio requiere motivo y confirmación.</p></div></div>${pending}${receipt}${policyNotice}${controls}<div class="cohort-gauss-history-wrap"><h3>Historial de ajustes</h3>${history}</div></section>`;
}
function render(){
 const context=App.store.server.get('teacher_tutor_context_'+tenant()+'_'+actor());
 if(context.status==='idle'||context.status==='loading')return UI.page('Analítica de cohorte','',UI.loading('Cargando tus secciones y períodos…'));
 if(context.status==='error')return UI.page('Analítica de cohorte','',UI.callout(e(context.error?.message||'No se pudieron cargar tus secciones.'),'err','alert'),UI.btn('Reintentar','gaussReload',{kind:'sec'}));
 const sec=currentSection();
 if(!sec)return UI.page('Analítica de cohorte','',UI.empty('No tienes secciones asignadas para consultar.','chart'));
 const sectionKey=assignmentsKey(sec),assignmentState=App.store.server.get(sectionKey);
 const contextSelectors=`<div class="cohort-gauss-controls">${App.secSelector()}<div class="field"><label for="gauss-assignment-selector">Taller calificable</label>`;
 if(assignmentState.status==='idle')loadAssignments(sec);
 if(assignmentState.status==='loading')return UI.page('Analítica de cohorte',e(Q.secName(sec)),contextSelectors+UI.loading('Cargando talleres publicados…')+'</div></div>');
 if(assignmentState.status==='error')return UI.page('Analítica de cohorte',e(Q.secName(sec)),contextSelectors+UI.callout(e(assignmentState.error?.message||'No se pudieron cargar los talleres.'),'err','alert')+'</div></div>',UI.btn('Reintentar','gaussReload',{kind:'sec'}));
 const assignments=assignmentsFor(sec);
 if(!assignments.length)return UI.page('Analítica de cohorte',e(Q.secName(sec)),contextSelectors+UI.empty('Esta sección no tiene talleres publicados y calificables para consultar.','chart')+'</div></div>',UI.btn('Actualizar','gaussReload',{kind:'sec'}));
 const assignmentId=selectedAssignment(sec,assignments),options=assignments.map(item=>[item.assignmentId,item.title]);
 const assignment=assignments.find(item=>item.assignmentId===assignmentId)||assignments[0];
 const selector=UI.sel('gaussAssignment',options,assignment.assignmentId,{chg:'gaussAssignmentSelect',id:'gauss-assignment-selector'});
 const period=periodLabel(sec),periodTag=period.state==='CLOSED'?UI.tag('Período cerrado · consulta histórica','warn'):'';
 const resourceKey=analyticsKey(sec,assignment.assignmentId),state=App.store.server.get(resourceKey);
 if(state.status==='idle')loadAnalytics(sec,assignment.assignmentId);
 let body=UI.loading('Cargando analítica oficial del taller…');
 if(state.status==='error')body=UI.callout(e(state.error?.message||'No se pudo cargar la analítica de esta sección.'),'err','alert')+UI.btn('Reintentar consulta','gaussRetry',{kind:'sec',data:{assignment:assignment.assignmentId}});
 else if(state.status==='success')body=analysisBody(state.data,sec,assignment)+operationPanel(sec,assignment,state.data);
 const periodHeading=periodTag?`<span class="cohort-gauss-period">${periodTag}</span>`:'';
 const controls=contextSelectors+selector+`<small class="cohort-gauss-help">Se consulta la distribución de las notas oficiales de la sección seleccionada.</small></div></div>`;
 const contextText=`${Q.subject(sec.subjectId)?.name||'Materia'} · ${Q.secName(sec)} · ${period.name} · escala 0–5`;
 const actions=`<a class="btn sec" href="#/docente/review" data-go="docente/review">Abrir revisión docente</a>${UI.btn('Actualizar','gaussReload',{kind:'sec'})}`;
 return UI.page('Analítica de cohorte',e(contextText),`${periodHeading}${controls}<div class="cohort-gauss-results" aria-live="polite" aria-busy="${state.status==='loading'?'true':'false'}">${body}</div>`,actions,{className:'cohort-gauss-page'});
}
App.reg('docente','gauss',{label:'nav.gauss',icon:'chart',nav:1,order:9,mount(){void loadCurrent()},render});
App.act('gaussAssignmentSelect',el=>{
 const sec=currentSection();if(!sec)return;
 const list=assignmentsFor(sec);if(!list.some(item=>item.assignmentId===el.value))return;
 selectionMap()[scopeKey(sec)]=el.value;void loadAnalytics(sec,el.value);void loadHistory(sec,el.value);App.refresh();
});
App.act('gaussRetry',el=>{const sec=currentSection();if(sec)void loadAnalytics(sec,el.dataset.assignment,true)});
App.act('gaussHistoryRetry',el=>{const sec=currentSection();if(sec)void loadHistory(sec,el.dataset.assignment,true)});
App.act('gaussOperationInput',el=>{const sec=currentSection(),assignmentId=el.dataset.assignment;if(!sec||!assignmentId)return;const op=operationFor(sec,assignmentId);if(el.dataset.field==='mode'){op.mode=el.value;op.value=el.value==='TARGET_MEAN'?'3.5':'0.2'}else op.value=el.value;op.preview=null;App.refresh()});
App.act('gaussSimulate',el=>{const sec=currentSection(),assignment=assignmentsFor(sec).find(item=>item.assignmentId===el.dataset.assignment);if(!sec||!assignment)return;const op=operationFor(sec,assignment.assignmentId),data=App.store.server.get(analyticsKey(sec,assignment.assignmentId)).data;op.allowedModes=data?.policy?.policy?.allowedModes||[];const input=document.getElementById('gauss-calibration-value'),mode=document.getElementById('gauss-calibration-mode');if(input)op.value=input.value;if(mode)op.mode=mode.value;openSimulation(sec,assignment)});
App.act('gaussResimulate',el=>{if(App.ui.modal?.submitting)return;const sec=currentSection(),assignment=assignmentsFor(sec).find(item=>item.assignmentId===el.dataset.assignment);if(!sec||!assignment)return;const op=operationFor(sec,assignment.assignmentId);UI.close(true);openSimulation(sec,assignment,{mode:op.mode,value:op.value})});
App.act('gaussHistoryReceipt',el=>{
 const sec=currentSection(),assignmentId=el.dataset.assignment;
 if(!sec||selectedAssignment(sec)!==assignmentId)return;
 const item=App.store.server.get(historyKey(sec,assignmentId)).data?.items?.find(row=>row.id===el.dataset.calibration);
 if(item)showReceipt(sec,{assignmentId},item);
});
App.act('gaussRevertPreview',el=>{const sec=currentSection(),assignment=assignmentsFor(sec).find(item=>item.assignmentId===el.dataset.assignment);if(sec&&assignment&&el.dataset.calibration)openRevertPreview(sec,assignment,el.dataset.calibration)});
App.act('gaussRecoverPending',el=>{if(App.ui.modal?.submitting)return;const sec=currentSection();if(sec)void recoverPending(sec,el.dataset.assignment||selectedAssignment(sec),{silent:false})});
App.act('gaussReload',()=>{void loadCurrent(true)});
})();
