/* Estudiante · Materias y talleres publicados desde el contexto autorizado del servidor. */
(()=>{
const e=U.esc,S=()=>App.S();
const loadingPages=new Set(),pageErrors=new Map();

function assignmentsKey(){
 const session=S().session||{};
 return 'student_assignments_'+(session.tenantId||'')+'_'+(session.userId||'');
}

function loadAssignments(force=false,cursor=null){
 const key=assignmentsKey(),cache=App.store.server.get(key);
 const requestKey=key+':'+(cursor||'first');
 if(loadingPages.has(requestKey))return;
 if(!cursor&&!force&&['loading','success','empty','error'].includes(cache.status))return;
 if(!App.api||typeof App.api.get!=='function'){
  App.store.server.error(key,new Error('El servicio de talleres no está disponible.'));
  App.refresh();
  return;
 }
 if(!cursor)App.store.server.loading(key);
 loadingPages.add(requestKey);pageErrors.delete(key);App.refresh();
 const query=new URLSearchParams({limit:'20'});if(cursor)query.set('cursor',cursor);
 App.api.get('/api/v1/student/assignments?'+query,{routeScoped:true}).then(response=>{
  if(!response||!Array.isArray(response.assignments))throw new Error('El servicio devolvió una lista de talleres inválida.');
  const current=App.store.server.get(key).data||{},prior=cursor?(current.assignments||[]):[];
  App.store.server.set(key,{...response,assignments:[...prior,...response.assignments]});
 }).catch(error=>{
  if(cursor)pageErrors.set(key,error.message||'No se pudo cargar la página siguiente.');
  else App.store.server.error(key,error);
 }).finally(()=>{loadingPages.delete(requestKey);App.refresh()});
}

function statusLabel(row){
 const status=String(row.session_status||'').toUpperCase();
 if(status==='COMPLETED')return 'Completado';
 if(status==='PAUSED')return 'Pausado';
 if(status==='ACTIVE')return 'En progreso';
 return 'Pendiente';
}

function dueLabel(value){
 if(value==null)return 'Sin fecha límite';
 const numeric=Number(value),timestamp=Number.isFinite(numeric)&&numeric>0?numeric:Date.parse(value);
 return Number.isFinite(timestamp)?'Vence '+U.d(timestamp):'Sin fecha límite';
}

App.reg('estudiante','subjects',{
 label:'nav.subjects',icon:'book',nav:1,order:1,
 mount(){loadAssignments()},
 render(){
  const cache=App.store.server.get(assignmentsKey());
  if(cache.status==='idle'||cache.status==='loading')return UI.page('Mis talleres','Actividades publicadas para tu cuenta.',UI.loading('Cargando tus talleres desde el servidor…'));
  if(cache.status==='error')return UI.page('Mis talleres','No se pudieron cargar tus actividades.',`${UI.callout(e(cache.error?.message||'Error al cargar los talleres.'),'err','alert')}<div style="margin-top:12px"><button type="button" class="btn sec" data-act="studentAssignmentsRetry">Reintentar</button></div>`);

  const rows=cache.data?.assignments||[];
  if(!rows.length)return UI.page('Mis talleres','Actividades publicadas para tu cuenta.',`<div data-testid="student-assignments-empty">${UI.empty('No tienes talleres publicados disponibles en este momento.','book')}</div>`);

  const cards=rows.map(row=>{
   const status=statusLabel(row),completed=status==='Completado';
   const statusKind=completed?'ok':status==='En progreso'?'info':status==='Pausado'?'warn':'gr';
   const weight=row.is_graded?`Peso ${Number(row.weight)||0} %`:'Formativo';
   return `<article class="card" data-testid="student-assignment" data-assignment-id="${e(row.assignment_id)}">
    <div class="row"><div class="grow"><h2 style="margin:0;font-size:17px">${e(row.title||'Taller')}</h2><div class="mut" style="margin-top:5px">${e(row.subject_name||'Asignatura')} · Grupo ${e(row.group_name||'—')}${row.period_name?` · ${e(row.period_name)}`:''}</div></div>${UI.tag(status,statusKind)}</div>
    <div class="row" style="margin-top:12px"><small class="mut">${e(dueLabel(row.due_date))} · ${e(weight)}</small><span class="sp"></span><button type="button" class="btn ${completed?'sec':'pri'} sm" data-act="estOpenWs" data-aid="${e(row.assignment_id)}">${completed?'Ver resultado':status==='En progreso'||status==='Pausado'?'Continuar':'Iniciar taller'}</button></div>
   </article>`;
  }).join('');
  const page=cache.data?.page,loadingNext=loadingPages.has(assignmentsKey()+':'+(page?.nextCursor||'')),pageError=pageErrors.get(assignmentsKey());
  const more=page?.hasMore?`<div class="row" style="margin-top:14px">${pageError?UI.callout(e(pageError),'warn','alert'):''}${UI.btn(loadingNext?'Cargando…':'Cargar más talleres','studentAssignmentsMore',{kind:'sec',size:'sm',disabled:loadingNext,data:{cursor:page.nextCursor}})}</div>`:'';
  return UI.page('Hola, '+e(App.me('estudiante').name.split(' ')[0])+' 👋','Tus talleres publicados y su estado actual.',`<section class="grid g2" data-testid="student-assignments">${cards}</section>${more}`);
 }
});

App.act('studentAssignmentsRetry',()=>loadAssignments(true));
App.act('studentAssignmentsMore',el=>loadAssignments(false,el.dataset.cursor));
App.act('estOpenWs',el=>App.go('estudiante','workshop',el.dataset.aid));
})();
