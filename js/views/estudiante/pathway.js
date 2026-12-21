/* Estudiante · Mi ruta de aprendizaje adaptativa (MEJ-03): grafo visual SVG interactivo y ramificación por nivel de dominio. Conectado a /api/v1/insight/pathway/:studentId (T077). */
(()=>{
const e=U.esc,S=()=>App.S(),Q=App.q;
const academic=App.studentAcademicContext;
const pendingLoads=new Map();
const pathwayKey=(enrollment=academic?.selected())=>App.store.scopedKey('student-pathway',enrollment?{periodId:enrollment.period_id,offeringId:enrollment.offering_id,subjectId:enrollment.subject_id,sectionId:enrollment.section_id,draftId:enrollment.enrollment_id}:{});

const STATUS_META={
 COMPLETED:{label:'Completado',color:'#15803d',bg:'#dcfce7',border:'#16a34a',tag:'ok',icon:'✓'},
 RECOMMENDED:{label:'Recomendado (Refuerzo)',color:'#b45309',bg:'#fef3c7',border:'#f59e0b',tag:'warn',icon:'★'},
 AVAILABLE:{label:'Disponible',color:'#1d4ed8',bg:'#dbeafe',border:'#3b82f6',tag:'info',icon:'▶'},
 LOCKED:{label:'Bloqueado',color:'#475569',bg:'#f1f5f9',border:'#94a3b8',tag:'gr',icon:'🔒'}
};

const TYPE_LABEL={CORE:'Ruta principal',REMEDIAL:'Nivelación',ADVANCED:'Reto avanzado'};

App.loadStudentPathway = async (force=false) => {
 if (!App.api || typeof App.api.get !== 'function') return;
 const me = App.me('estudiante');
 if (!me || !me.id) return;
 try{await academic.load(force)}catch{return}
 const enrollment=academic.selected();if(!enrollment)return;
 const key=pathwayKey(enrollment),cached=App.store.server.get(key);
 if(!force&&['loading','success','empty'].includes(cached.status))return;
 if(pendingLoads.has(key))return pendingLoads.get(key);
 App.store.server.loading(key);
 const request=(async()=>{
  try {
   const res = await App.api.get('/api/v1/insight/pathway/' + encodeURIComponent(me.id)+'?sectionId='+encodeURIComponent(enrollment.section_id));
   if(!res?.success)throw new Error('La ruta de aprendizaje no quedó confirmada.');
   App.store.server.set(key,{...res,nodes:Array.isArray(res.nodes)?res.nodes:Array.isArray(res.pathway)?res.pathway:[]});
  } catch (err) {
   App.store.server.error(key,err);
  }
  if(App.parse().key==='pathway'&&academic.selected()?.enrollment_id===enrollment.enrollment_id)App.refresh();
 })();
 pendingLoads.set(key,request);
 try{return await request}finally{if(pendingLoads.get(key)===request)pendingLoads.delete(key)}
};

function renderSvgMap(nodes,selId){
 if(!nodes.length)return UI.empty('No hay talleres publicados en esta materia todavía.');
 const colW=220,padX=20,nodeW=185,nodeH=84,y=36;
 const totalW=Math.max(460,padX*2+nodes.length*colW-35);
 const edges=nodes.slice(0,-1).map((n,i)=>{
  const x1=padX+i*colW+nodeW,x2=padX+(i+1)*colW,cy=y+nodeH/2;
  const st=STATUS_META[nodes[i+1].status]||STATUS_META.AVAILABLE;
  return `<line x1="${x1}" y1="${cy}" x2="${x2}" y2="${cy}" stroke="${st.border}" stroke-width="3" stroke-dasharray="${nodes[i+1].status==='LOCKED'?'5,5':''}"/>
   <polygon points="${x2-7},${cy-5} ${x2},${cy} ${x2-7},${cy+5}" fill="${st.border}"/>`;
 }).join('');

 const boxes=nodes.map((n,i)=>{
  const x=padX+i*colW,st=STATUS_META[n.status]||STATUS_META.AVAILABLE;
  const active=selId===n.assignmentId;
  const shortTitle=n.title.length>26?n.title.slice(0,24)+'…':n.title;
  return `<g data-act="pwSel" data-id="${e(n.assignmentId)}" style="cursor:pointer">
   <rect x="${x}" y="${y}" width="${nodeW}" height="${nodeH}" rx="10" fill="${st.bg}" stroke="${active?'#0f172a':st.border}" stroke-width="${active?3:2}"/>
   <text x="${x+12}" y="${y+22}" font-size="11" font-weight="700" fill="${st.color}">${st.icon} ${e(st.label)}</text>
   <text x="${x+12}" y="${y+44}" font-size="12" font-weight="700" fill="#0f172a">${e(shortTitle)}</text>
   <text x="${x+12}" y="${y+65}" font-size="10" fill="#475469">${e(TYPE_LABEL[n.type]||n.type)} · ${n.asgType==='Formativo'?'Formativo':(n.weight||0)+' %'}</text>
  </g>`;
 }).join('');

 return `<div style="overflow-x:auto;padding:4px 0">
  <svg width="${totalW}" height="155" viewBox="0 0 ${totalW} 155" role="img" aria-label="Mapa visual de ruta de aprendizaje adaptativa">
   ${edges}${boxes}
  </svg>
 </div>`;
}

App.reg('estudiante','pathway',{
 label:'nav.pathway',
 icon:'compass',
 nav:1,
 order:1.5,
 mountOnChange:true,
 mountContextKey:()=>academic.selected()?.enrollment_id||'sin-seleccion',
  mount(){
  App.loadStudentPathway();
 },
 render(){
  const me=App.me('estudiante'),enrollments=academic.rows(),selected=academic.selected(),cacheStatus=App.store.server.get(pathwayKey(selected));
  if(App.store.server.get(academic.key()).status==='loading')return UI.page('Mi ruta de aprendizaje adaptativa','Consulta tu progreso en una materia y período.',UI.loading('Cargando tus ediciones académicas…'));
  if(!selected){const enrollmentState=App.store.server.get(academic.key());const state=enrollmentState.status==='error'?`${UI.callout('No fue posible consultar tus matrículas; no se puede confirmar que estén vacías.','warn','alert')}${UI.btn('Reintentar','pathwayRetry',{kind:'sec',size:'sm'})}`:
    ['idle','loading'].includes(enrollmentState.status)?UI.loading('Consultando tus matrículas…'):
    UI.empty(enrollments.length?'Selecciona una materia y su período para consultar una ruta aislada.':'No hay matrículas disponibles para esta cuenta.','book');
   return UI.page('Mi ruta de aprendizaje adaptativa','Consulta tu progreso en una materia y período.',`${academic.selector()}${state}`)}
  if(cacheStatus.status==='loading')return UI.page('Mi ruta de aprendizaje adaptativa',academic.label(selected),`${academic.selector()}${UI.loading('Cargando la ruta de esta edición…')}`);
  if(cacheStatus.status==='error')return UI.page('Mi ruta de aprendizaje adaptativa',academic.label(selected),`${academic.selector()}${UI.callout('No fue posible cargar la ruta de esta edición: '+(cacheStatus.error?.message||'Error desconocido'),'err','alert')}${UI.btn('Reintentar','pathwayRetry',{kind:'sec',size:'sm'})}`);
  const nodes=cacheStatus.data?.nodes||[];
  if(!nodes.length)return UI.page('Mi ruta de aprendizaje adaptativa',academic.label(selected),
   `${academic.selector()}<section class="card" data-testid="pathway-empty"><h2>Aún no tienes una ruta para esta edición</h2>
    <p>Puede haber talleres disponibles aunque la ruta esté vacía. Consulta las actividades y sus fechas en Mis materias.</p>
    <a class="btn pri" href="#/estudiante/subjects" data-go="estudiante/subjects">Ver mis talleres</a>
    ${UI.btn('Actualizar ruta','pathwayRetry',{kind:'sec'})}</section>`);
  const selId=App.ui.f.pwNode||(nodes.find(n=>n.status==='RECOMMENDED')||nodes.find(n=>n.status==='AVAILABLE')||nodes[0]||{}).assignmentId;
  const sel=nodes.find(n=>n.assignmentId===selId)||nodes[0]||null;

  const counts={
   COMPLETED:nodes.filter(n=>n.status==='COMPLETED').length,
   RECOMMENDED:nodes.filter(n=>n.status==='RECOMMENDED').length,
   AVAILABLE:nodes.filter(n=>n.status==='AVAILABLE').length,
   LOCKED:nodes.filter(n=>n.status==='LOCKED').length
  };

  const kpis=`<div class="kpis" style="margin-bottom:14px">
   <div class="kpi"><small>Completados</small><b>${counts.COMPLETED}</b></div>
   <div class="kpi"><small>Refuerzos sugeridos</small><b style="color:#b45309">${counts.RECOMMENDED}</b></div>
   <div class="kpi"><small>Disponibles</small><b style="color:#1d4ed8">${counts.AVAILABLE}</b></div>
   <div class="kpi"><small>Bloqueados</small><b style="color:#64748b">${counts.LOCKED}</b></div>
  </div>`;

  const detailCard=sel?(()=>{
   const st=STATUS_META[sel.status]||STATUS_META.AVAILABLE;
   const comp=sel.competencyId?Q.comp(sel.competencyId):null;
   return UI.card('Detalle del nodo seleccionado',`
    <div class="row" style="margin-bottom:8px;flex-wrap:wrap;gap:6px">
     ${UI.tag(st.label,st.tag)}
     ${UI.tag(TYPE_LABEL[sel.type]||sel.type,'gr')}
     <span class="sp"></span>
     ${sel.status!=='LOCKED'?UI.btn(sel.status==='COMPLETED'?'Repasar taller':'Abrir taller','estOpenWs',{icon:'play',data:{aid:sel.assignmentId}}):UI.tag('Bloqueado por prerrequisito','gr')}
    </div>
    <h3 style="margin:4px 0 6px">${e(sel.title)}</h3>
    <p class="mut" style="margin:0 0 8px">${e(sel.unlockReason)}</p>
    <div class="row" style="gap:10px;flex-wrap:wrap">
     <small><b>Competencia:</b> ${e(comp?comp.name:'General')}</small>
     <small><b>Dominio actual:</b> ${sel.masteryLevelDemonstrated!=null?UI.LEVELS[sel.masteryLevelDemonstrated].n:'Sin evidencias aún'}</small>
    </div>
   `);
  })():'';

  const listCard=UI.card('Secuencia adaptativa completa',`<div class="list">${nodes.map(n=>{
   const st=STATUS_META[n.status]||STATUS_META.AVAILABLE;
   return `<div class="li">
    <span class="avatar sm" style="background:${st.bg};color:${st.color};border:1px solid ${st.border}">${st.icon}</span>
    <div class="grow">
     <div class="t">${e(n.title)} ${UI.tag(st.label,st.tag)}</div>
     <div class="s">${e(TYPE_LABEL[n.type]||n.type)} · ${e(n.unlockReason)}</div>
    </div>
    ${n.status!=='LOCKED'?UI.btn(n.status==='COMPLETED'?'Repasar':'Iniciar','estOpenWs',{size:'sm',kind:n.status==='RECOMMENDED'?'pri':'sec',data:{aid:n.assignmentId}}):''}
   </div>`;
  }).join('')||UI.empty('Sin actividades asignadas')}</div>`);

  return UI.page('Mi ruta de aprendizaje adaptativa',academic.label(selected),
   `<div class="row" style="margin-bottom:14px">
     ${academic.selector()}
     <span class="sp"></span>
     <span class="tag ok">✓ Completado</span>
     <span class="tag warn">★ Refuerzo</span>
     <span class="tag info">▶ Disponible</span>
     <span class="tag gr">🔒 Bloqueado</span>
    </div>
    ${kpis}
    ${UI.card('Mapa interactivo de progreso',renderSvgMap(nodes,selId))}
    <div class="split" style="margin-top:16px">${detailCard}${listCard}</div>`);
}});

App.act('pathwayRetry',()=>App.loadStudentPathway(true));
App.act('pwSel',el=>{App.ui.f.pwNode=el.dataset.id;App.refresh()});
})();
