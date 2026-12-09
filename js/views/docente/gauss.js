/* Analítica de cohorte · lectura de notas oficiales y visualización accesible. */
(()=>{
const e=U.esc,S=()=>App.S(),Q=App.q;
const requestVersions=new Map();
const actor=()=>App.me('docente')?.id||'';
const tenant=()=>S().session?.tenantId||'';
const scopeOf=sec=>({tenantId:tenant(),userId:actor(),periodId:sec?.periodId||'',offeringId:sec?.offeringId||'',sectionId:sec?.id||''});
const scopeKey=sec=>App.store.scopedKey('cohort-gauss-selection',scopeOf(sec));
const assignmentsKey=sec=>App.store.scopedKey('cohort-gauss-assignments',scopeOf(sec));
const analyticsKey=(sec,assignmentId)=>App.store.scopedKey('cohort-gauss-analytics',{...scopeOf(sec),assignmentId});
const periodKey=()=>App.store.scopedKey('cohort-gauss-periods',{tenantId:tenant(),userId:actor()});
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
async function loadCurrent(force=false){
 if(!App.api?.get||!actor())return;
 try{await App.loadTeacherTutorContext(force)}catch{return}
 if(!routeIsCurrent())return;
 const sec=currentSection();
 if(!sec)return;
 await Promise.all([loadPeriods(force),loadAssignments(sec,force)]);
 if(!sectionIsCurrent(sec))return;
 const assignments=assignmentsFor(sec),assignmentId=selectedAssignment(sec,assignments);
 if(assignmentId)await loadAnalytics(sec,assignmentId,force);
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
 else if(state.status==='success')body=analysisBody(state.data,sec,assignment);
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
 selectionMap()[scopeKey(sec)]=el.value;void loadAnalytics(sec,el.value);App.refresh();
});
App.act('gaussRetry',el=>{const sec=currentSection();if(sec)void loadAnalytics(sec,el.dataset.assignment,true)});
App.act('gaussReload',()=>{void loadCurrent(true)});
})();
