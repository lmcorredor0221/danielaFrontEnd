/* Diagnóstico de la sección. Solo lectura, dentro del shell docente. */
(()=>{
const e=U.esc,Q=App.q;
const labels={understanding:'Reforzar comprensión',autonomy:'Comprobar autonomía',review:'Por revisar',progress:'En curso',history:'Historial'};
const dimensions={competencies:'Competencia',concepts:'Concepto',objectives:'Objetivo',criteria:'Criterio'};
const active=f=>f.state==='understanding'||f.state==='autonomy';
const scope=sec=>App.store.scopedKey('diagnosis',{sectionId:sec.id,periodId:sec.periodId,subjectId:sec.subjectId,offeringId:sec.offeringId});
const settings=sec=>{
 const key=scope(sec);
 if(App.ui.f.diagnosis?.key!==key)App.ui.f.diagnosis={key,dimension:'competencies',cut:'',filter:'',search:'',selected:null};
 return App.ui.f.diagnosis;
};
const endpoint=(sec,p,query={})=>{
 const params=new URLSearchParams(query);
 if(p.cut)params.set('cutId',p.cut);
 return '/api/v1/evaluator/sections/'+encodeURIComponent(sec.id)+'/learning-gaps'+(params.size?'?'+params:'');
};
const cacheKey=p=>p.key+'|'+encodeURIComponent(p.cut);
const unique=items=>[...new Set(items)];
const linkNames=links=>links.map(l=>l.name).join(' · ')||'Sin asociación suficiente';
const lang=(s,code)=>`<span lang="${e(code||'es')}">${e(s)}</span>`;
const tag=f=>`<span class="dg-state dg-${e(f.state)}">${e(labels[f.state])}</span>`;
const cutName=(data,id)=>data.cuts.find(x=>x.id===id)?.name||'Sin corte';
const levelText=l=>l?.level==null?'Sin evidencia':l.level+'/3';
const levelOf=(s,links)=>links.competencies.length===1?s.levels.find(l=>l.id===links.competencies[0].id):null;
const names=(refs,people)=>unique(refs.map(r=>r.studentId)).map(id=>people.get(id)?.name).filter(Boolean);
const compact=names=>names.slice(0,3).join(' · ')+(names.length>3?' y '+(names.length-3)+' más':'');
const normalize=s=>s.toLocaleLowerCase('es').normalize('NFD').replace(/[\u0300-\u036f]/g,'');
const teacherLink=(student)=>`<button class="dg-link" data-act="openStudent" data-id="${e(student.id)}">${e(student.name)}</button>`;
let sequence=0;
async function load(sec,force=false){
 const p=settings(sec),key=cacheKey(p),cache=App.store.server;
 const status=cache.get(key).status;
 if(!force&&status!=='idle')return;
 const ticket=++sequence;
 cache.loading(key);
 const current=()=>ticket===sequence&&App.ui.f.diagnosis===p&&cacheKey(p)===key;
 try{
  let data;
  try{
   data=await App.api.get(endpoint(sec,p,{map:'1'}),{routeScoped:true});
  }catch(error){
   // An older API may reject the optional projection during a rolling update.
   if(!current()||![400,422,500].includes(error.status))throw error;
   data=await App.api.get(endpoint(sec,p),{routeScoped:true});
  }
  if(!current())return;
  if(data.sectionId!==sec.id||(!data.isSuppressed&&(!Array.isArray(data.focuses)||!Array.isArray(data.students)||!data.counts)))throw new Error('No se recibió el diagnóstico de esta sección.');
  // La matriz abarca el periodo. Reutilizar solo los títulos y referencias de preguntas
  // del mismo grupo, sin mezclar sus resultados con los del corte elegido.
  if(p.cut&&data.mastery&&!data.isSuppressed){
   const period=cache.get(cacheKey({...p,cut:''}));
   if(period.status==='success'&&period.data.sectionId===sec.id&&!period.data.isSuppressed)
    data={...data,periodQuestions:period.data.learningMap?.questions};
  }
  cache.set(key,data);
 }catch(error){
  if(!current())return;
  if(error.code==='ROUTE_CONTEXT_CHANGED'){cache.invalidate(key);return}
  cache.error(key,error);
 }
 if(current()&&App.parse().key==='group'){
  App.refresh();
  if(p.returnTo){
   const point=p.returnTo;
   delete p.returnTo;
   const target=document.getElementById('dg-detail');
   if(target){
    target.focus({preventScroll:true});
    document.getElementById('view').scrollTop=point.top;
   }
  }
 }
}
function tools(data,p){
 return `<div class="dg-tools">
  <label>Corte ${UI.sel('cut',[['','Todos los cortes'],...data.cuts.map(c=>[c.id,c.name])],p.cut,{id:'dg-cut',chg:'dgFilter'})}</label>
  <label>Seguimiento ${UI.sel('filter',[['','Todos los estados'],...Object.entries(labels)],p.filter,{id:'dg-filter',chg:'dgFilter'})}</label>
  <label>Estudiante <input id="dg-search" type="search" data-in="dgSearch" placeholder="Buscar por nombre" value="${e(p.search)}"></label>
  <button class="dg-link" data-act="dgMatrix">Ver niveles del grupo ↓</button>
 </div>`;
}
function list(p,rows,people,map){
 const clusters=new Map();
 for(const f of rows){
  const key=f.state==='progress'?'Talleres en curso':f.state==='history'?'Refuerzos cerrados':f.state==='review'?'Pendientes de revisión':linkNames(f.links[p.dimension]);
  if(!clusters.has(key))clusters.set(key,[]);
  clusters.get(key).push(f);
 }
 const segments=map?'':Object.entries(dimensions).map(([k,v])=>`<button type="button" id="dg-${k}" data-act="dgDimension" data-key="${k}" aria-pressed="${p.dimension===k}">${v}</button>`).join('');
 const cards=[...clusters].map(([title,group])=>`<section><h4>${e(title)}</h4>${group.map(f=>{
  const caption=f.state==='progress'||p.dimension==='concepts'?f.item.title:f.links.concepts.length?linkNames(f.links.concepts):f.item.title;
  return `<button type="button" class="dg-pick" id="dg-row-${f.index}" data-act="dgPick" data-index="${f.index}" aria-controls="dg-detail" aria-pressed="${p.selected===f.id}">
   <span class="dg-flex">${tag(f)}<small>${active(f)&&f.denominator?f.count+' de '+f.denominator:f.count+' '+(f.count===1?'estudiante':'estudiantes')}</small></span>
   <strong>${lang(caption,f.item.language)}</strong>
   ${f.state!=='progress'?`<span class="dg-criterion">${lang(f.links.criteria.length?linkNames(f.links.criteria):f.item.question,f.item.language)}</span>`:''}
   <span class="dg-names">${e(map?.selected?names(f.refs,people).join(' · '):compact(names(f.refs,people)))}</span></button>`;
 }).join('')}</section>`).join('');
 return `<aside class="card dg-list"><h3>¿Qué reforzar?</h3>${segments?`<div class="dg-segments" role="group" aria-label="Agrupar por">${segments}</div>`:''}
  ${cards||'<p class="mut">Sin coincidencias para estos filtros.</p>'}</aside>`;
}
function nextAction(f,ref){
 if(f.state==='progress')return 'Consultar avance';
 if(f.state==='history')return 'Ver evaluación';
 if(f.state==='review'||ref.planStatus==='WAITING_REVIEW')return 'Revisar evidencia';
 if(ref.hasTutor)return 'Consultar refuerzo';
 if(ref.hasDraft&&ref.planStatus==='AWAITING_APPROVAL')return 'Revisar borrador';
 return ref.planStatus==='ACTIVE'?'Revisar y preparar refuerzo':'Ver evaluación';
}
function personRow(f,r,student,cut){
 const level=f.state==='progress'?null:levelOf(student,f.links);
 const outcome=r.followUp?.classroom?'Logro verificado en clase':r.followUp?.outcome==='INDEPENDENT'?'Brecha cerrada · logro autónomo':r.partial?'Logro parcial':f.state==='understanding'?'Criterio aún no logrado':'Logro con apoyo';
 const evidence=active(f)||r.followUp?`<span class="dg-observed">${outcome} · ${r.helps} ${r.helps===1?'ayuda':'ayudas'}${r.level!=null?' · '+r.level+'/3 en '+(r.followUp?'el refuerzo':'este taller'):''}</span>`:'';
 const summary=level?`<span><b>${levelText(level)}</b> en la competencia · ${cut?'último nivel del corte':'perfil actual'}</span><small>${level.independent} independientes · ${level.assisted} asistidas</small>`:'';
 const target=r.followUp||r;
 const btn=target.evaluationId?UI.btn(r.followUp?.classroom?'Ver evaluación original':r.followUp?'Ver evaluación del refuerzo':nextAction(f,r),'dgReview',{kind:'sec',size:'sm',data:{id:target.evaluationId,assignment:target.assignmentId,student:r.studentId}}):'';
 return `<div class="dg-person"><div>${teacherLink(student)}${evidence}${summary}</div>${btn}</div>`;
}
function teaching(f){
 const hint=f.item.hint?`<p class="dg-prompt">${lang(f.item.hint,f.item.language)}</p>`:'';
 const criterion=f.links.criteria.length===1?lang(f.links.criteria[0].name,f.item.language):'';
 switch(f.state){
 case 'understanding':return `<h4>Intervención sugerida</h4><p>${f.refs.some(r=>r.partial)?'Retoma la parte lograda y pide completar la justificación.':'Contrasta dos respuestas y pide explicar qué evidencia respalda cada idea.'} ${hint?'Empieza con esta pregunta del taller.':''}</p>${hint}<p><b>Cómo comprobarlo</b> · Propón un caso nuevo sin pistas y verifica este criterio.</p><p>${criterion}</p>`;
 case 'autonomy':return `<h4>Intervención sugerida</h4><p>La respuesta se logró con apoyo. Cambia el contexto y pide un primer intento independiente. Ofrece una pista si hace falta.</p>${hint}<p><b>Cómo comprobarlo</b> · Busca una explicación autónoma que cumpla este criterio.</p><p>${criterion}</p>`;
 case 'progress':return '<h4>Esperar el cierre del taller</h4><p>Estas sesiones siguen abiertas. Revisa qué preguntas quedaron pendientes y reserva tiempo para terminar. Sus respuestas parciales no cuentan como brechas.</p>';
 case 'history':return '<h4>Seguimiento</h4><p>Esta brecha se cerró. Comprueba la transferencia con otro ejemplo del mismo criterio.</p>';
 default:return '<h4>Revisar antes de intervenir</h4><p>Verifica la evaluación, su vigencia y las asociaciones de la pregunta. Este caso queda fuera del recuento de brechas confirmadas.</p>';
 }
}
function detail(f,data,p,people){
 const {item,links}=f,progress=f.state==='progress';
 const sources=f.sources.filter(i=>f.refs.some(r=>r.itemId===i.itemId&&r.assignmentId===i.assignmentId));
 const selector=sources.length>1?'<label>Evidencia del criterio'+UI.sel('source',sources.map(i=>[f.sources.indexOf(i),i.title+' · Pregunta '+i.number]),f.sources.indexOf(item),{id:'dg-source',chg:'dgSource'})+'</label>':'';
 const records=f.refs.filter(r=>progress||r.assignmentId===item.assignmentId&&r.itemId===item.itemId).map(r=>personRow(f,r,people.get(r.studentId),p.cut)).join('');
 const meta=[['Competencia',links.competencies],['Concepto',links.concepts],['Objetivo',links.objectives]];
 const pending=f.refs.some(r=>r.hasDraft&&r.planStatus==='AWAITING_APPROVAL');
 const brief=active(f)?(pending?'Ya hay un borrador por aprobar.':f.refs.some(r=>r.hasTutor)?'Hay seguimiento con tutor.':'Plan de refuerzo abierto.'):'';
 return `<article id="dg-detail" class="card" tabindex="-1" aria-live="polite">
   <div class="dg-flex">${tag(f)}<small>${e(cutName(data,item.cutId))} · v${item.version}${progress?'':' · Pregunta '+item.number}</small></div>
   <h3>${lang(item.title,item.language)}</h3>${selector}${f.common?'<p class="dg-common">Señal compartida. Comprueba si se repite antes de atribuir una dificultad al grupo.</p>':''}
   ${active(f)||f.state==='history'?`<div class="dg-target"><b>Criterio de logro</b> · ${lang(linkNames(links.criteria),item.language)}</div>`:''}
   <div class="dg-people">${records}</div>
   ${progress?'':`<dl>${meta.map(([label,values])=>`<dt>${label}</dt><dd>${lang(linkNames(values),item.language)}</dd>`).join('')}</dl>
   <h4>${f.refs.some(r=>r.followUp)?'Pregunta de origen':'Pregunta del taller'}</h4><p>${lang(item.question,item.language)}</p>`}
   <div class="dg-advice">${teaching(f)}${f.common?UI.btn(data.interventions?.some(i=>i.focusId===f.id)?'Ver refuerzo':'Crear y asignar refuerzo','rgOpen',{kind:'pri',size:'sm',data:{index:f.index}}):''} ${active(f)?UI.btn(f.common?'Ver guía de aula':'Preparar refuerzo individual','dgPlan',{kind:'sec',size:'sm',data:{index:f.index,source:f.sources.indexOf(item)}}):''}</div>
   <div class="dg-flex"><span class="mut">${brief}${f.repeated?' Hay evidencia en varios ítems.':''}</span>
    ${!progress?UI.btn('Ver criterio y evidencia','dgProof',{kind:'pri',size:'sm',data:{index:f.index,source:f.sources.indexOf(item)}}):''}</div>
 </article>`;
}
function matrix(data,p,students,map){
 const row=map?.selected;
 const linked=row?data.focuses.filter(f=>App.learningMap.matches(f,row,map.questions)):data.focuses;
 const columns=new Map();
 for(const s of data.students)for(const l of s.levels)columns.set(l.id,l.name);
 const rows=students.map(s=>{
  const needs=linked.filter(f=>f.refs.some(r=>r.studentId===s.id));
  return `<tr><th scope="row">${teacherLink(s)}</th>${[...columns.keys()].map(id=>{
   const l=s.levels.find(x=>x.id===id);
   return `<td><b>${levelText(l)}</b>${l?`<small>${l.independent} indep. · ${l.assisted} asist.</small>`:''}</td>`;
  }).join('')}<td>${unique(needs.map(f=>labels[f.state])).map(e).join('<br>')||(row?'Sin foco asociado':s.levels.some(l=>l.level!=null)?'Sin brecha registrada':'Sin evidencia')}</td></tr>`;
 }).join('');
 return `<section id="dg-matrix" class="card" tabindex="-1"><div class="dg-flex"><h3>Niveles por competencia</h3><button class="dg-link" data-act="dgBack">Volver a los focos ↑</button></div>
  <p class="mut">${p.cut?'Último nivel confirmado en el corte seleccionado.':'Nivel vigente en el perfil.'} Elige un nombre para abrir sus resultados.</p>
  <div class="tbl" tabindex="0" role="region" aria-label="Niveles por competencia"><table><thead><tr><th>Estudiante</th>${[...columns.values()].map(c=>`<th>${e(c)}</th>`).join('')}<th>Seguimiento${row?' del elemento':''}</th></tr></thead><tbody>${rows}</tbody></table></div>
  <small>Las evidencias independientes y asistidas se cuentan por separado. Un nivel 0/3 requiere evidencia. Una ayuda por sí sola no implica una brecha.</small>
 </section>`;
}
function content(data,p){
 const map=App.learningMap?.model(data,p),selection=map?.selected;
 const visible=data.students.filter(s=>normalize(s.name).includes(normalize(p.search.trim())));
 const people=new Map(data.students.map(s=>[s.id,s])),ids=new Set(visible.map(s=>s.id));
 const rows=data.focuses.map((f,index)=>{
  const refs=f.refs.filter(r=>ids.has(r.studentId));
  const matches=i=>i&&refs.some(r=>r.itemId===i.itemId&&r.assignmentId===i.assignmentId);
  const sources=f.sources;
  const preferred=f.id===p.selected?sources[p.source]:null;
  const item=matches(preferred)?preferred:sources.find(matches);
  return {...f,index,refs,item,sources};
 })
  .filter(f=>f.refs.length&&(!p.filter||f.state===p.filter)&&(!selection||
    App.learningMap.related(f,p.dimension,selection.id)&&(active(f)||f.state==='review'||f.state==='history')));
 if(selection)rows.sort((a,b)=>Number(active(b))-Number(active(a))||Number(b.common)-Number(a.common)||b.count-a.count);
 const f=rows.find(row=>row.id===p.selected)||rows[0];
 p.selected=f?.id??null;
 const empty=()=>selection&&!p.search&&!p.filter?App.learningMap.empty(selection):UI.empty(p.search||p.filter?'Prueba otro nombre o estado.':'Consulta los niveles del grupo o selecciona otro corte.');
 const count=data.counts,open=data.focuses.filter(active);
 const summary=open.length?`<b>${open.length} ${open.length===1?'foco de intervención':'focos de intervención'}</b> en ${count.affected} ${count.affected===1?'estudiante':'estudiantes'}`:
  count.evaluated?'Sin focos activos en las evidencias disponibles.':'Aún no hay evidencia publicada por pregunta.';
 return `<div class="dg" data-testid="group-diagnosis">
  ${tools(data,p)}
  <div class="dg-summary dg-flex"><span>Grupo · ${summary} · ${count.evaluated} de ${data.students.length} con evidencia</span>
   <small>${count.ongoing} sesiones en curso · Actualizado ${e(new Date(data.asOf).toLocaleTimeString('es-CO',{hour:'2-digit',minute:'2-digit'}))}</small></div>
  ${map?App.learningMap.draw(map,p):''}
  ${App.closurePanel?.render(data,p,visible)||''}
  <section id="dg-individual" tabindex="-1" aria-label="Diagnóstico individual">
   ${map?App.learningMap.summary(map,p):''}
   ${App.masteryPanel?.(data,p,selection,f,visible)||''}
   ${f?`<div class="dg-grid">${list(p,rows,people,map)}${detail(f,data,p,people)}</div>`:empty()}
   ${selection?App.learningMap.questionLinks(map):''}
  </section>
  ${matrix(data,p,visible,map)}
 </div>`;
}
function render(sec){
 const p=settings(sec);
 const state=App.store.server.get(cacheKey(p));

 if(state.status==='error')return UI.callout(e(state.error?.message||'No se pudo consultar el diagnóstico.'),'err','alert')+UI.btn('Reintentar','dgReload',{kind:'sec'});
 if(state.status!=='success')return UI.loading('Consultando el currículo y la evidencia del grupo…');
 if(state.data.isSuppressed)return UI.callout('La sección no alcanza el umbral institucional para mostrar el diagnóstico grupal. Puedes revisar las evaluaciones individuales autorizadas en Resultados.','info');
 return content(state.data,p);
}
function jump(id){
 const node=document.getElementById(id);
 if(!node)return;
 node.focus({preventScroll:true});
 node.scrollIntoView({block:'start'});
}
function current(){
 const sec=Q.sectionOfTeacher(),p=settings(sec);
 return {sec,p,data:App.store.server.get(cacheKey(p)).data};
}
function clearLocal(p){
 p.closureCase=null;
 if(p.search||p.filter)p.saved={search:p.search,filter:p.filter};
 p.search='';p.filter='';p.selected=null;p.source=0;
}
App.act('dgDimension',el=>{
 const {p,data}=current(),axis=el.dataset.key;
 if(data.learningMap&&axis!==p.dimension){
  const old=data.learningMap.rows.find(row=>row.axis===p.dimension&&row.id===p.mapId);
  const focus=data.focuses.find(f=>p.selected===f.id);
  const related=data.learningMap.rows.filter(r=>r.axis===axis&&old?.questions.some(n=>r.questions.includes(n)));
  p.mapId=focus?.links[axis].length===1?focus.links[axis][0].id:related[0]?.id??(old?null:undefined);
  clearLocal(p);
  p.selected=focus?.id;
 }
 p.dimension=axis;App.refresh();
});
App.act('dgOrder',el=>{current().p.order=el.value;App.refresh()});
App.act('dgMapPick',el=>{
 const {p,data}=current(),row=data.learningMap.rows[Number(el.dataset.index)];
 if(!row||row.axis!==p.dimension)return;
 clearLocal(p);
 p.mapId=row.id;
 if(el.dataset.priority)p.selected=App.learningMap.model(data,p).priority?.id;
 App.refresh();
 const panel=document.getElementById('dg-individual');
 if(panel){
  const view=document.getElementById('view').getBoundingClientRect(),box=panel.getBoundingClientRect();
  if(box.top>view.top+view.height*.47||box.top<view.top)jump('dg-individual');
 }
});
App.act('dgMapAll',()=>{
 const {p}=current();clearLocal(p);p.mapId=null;App.refresh();jump('dg-individual');
});
App.act('dgRestore',()=>{
 const {p}=current();Object.assign(p,p.saved,{mapId:null,selected:null,source:0,saved:null});
 App.refresh();jump('dg-cut');
});
App.act('dgMapBack',()=>{
 const {p,data}=current(),index=data.learningMap.rows.findIndex(r=>r.axis===p.dimension&&r.id===p.mapId);
 jump('dg-'+p.dimension);
 if(index>=0)document.getElementById('lm-row-'+index)?.focus();
});
App.act('dgSearch',el=>{const {p}=current();p.search=el.value;p.mapId=null;p.saved=null;App.refresh()});
App.act('dgSource',el=>{current().p.source=Number(el.value);App.refresh()});
App.act('dgPick',el=>{
 const {data,p}=current();p.selected=data.focuses[+el.dataset.index].id;p.source=0;
 App.refresh();
 if(document.querySelector('.dg-grid')?.clientWidth<755)jump('dg-detail');
});
App.act('dgMatrix',()=>jump('dg-matrix'));
App.act('dgBack',()=>jump('dg-cut'));
App.act('dgFilter',el=>{
 const {sec,p}=current();
 p[el.name]=el.value;
 p.selected=null;
 p.saved=null;p.mapId=null;p.source=0;p.closureCase=null;
 if(el.name==='cut'){p.mapId=undefined;p.search='';p.filter='';load(sec,true)}
 App.refresh();
});
App.act('dgReload',()=>{load(Q.sectionOfTeacher(),true);App.refresh()});
App.act('dgReview',el=>{
 const {id,assignment,student}=el.dataset;
 if(!id||!assignment)return;
 if(App.ui.modal)UI.close();
 App.invalidateDiagnosisReview?.(id,student);
 current().p.returnTo={top:document.getElementById('view').scrollTop};
 App.ui.f.diagnosisReview={section:Q.sectionOfTeacher().id,id,student};
 App.ui.f.rv=id;
 App.go('docente','review',id,assignment);
});
App.act('dgPlan',el=>{
 const {sec,data}=current(),f=data.focuses[Number(el.dataset.index)];
 if(!f||!active(f))return;
 const item=f.sources[Number(el.dataset.source)];
 const members=names(f.refs,new Map(data.students.map(s=>[s.id,s])));
 const group=f.common;
 const task=f.state==='understanding'?
   (group?'Comparen dos respuestas y señalen qué evidencia permite elegir una. Pide a cada estudiante que explique su decisión.':'Pide que explique su respuesta, identifique la evidencia y revise el paso donde apareció la dificultad.'):
   (group?'En parejas, expliquen el procedimiento utilizado. Cambia un dato y retira las pistas para que cada estudiante vuelva a intentarlo.':'Propón un ejemplo semejante con un dato distinto. Retira los apoyos y pide que explique cómo resolvió el caso.');
 UI.modal({title:'Preparar refuerzo '+(group?'grupal':'individual'),wide:true,cancelLabel:'Cerrar',body:`<div class="dg-proof lm-plan">
  <h3>${lang(linkNames(f.links.concepts),item.language)} · 12 min</h3>
  <p>${e(Q.secName(sec))} · ${e(cutName(data,item.cutId))}</p>
  <p><b>Participantes del foco</b> · ${e(members.join(', '))}</p>
  <h4>Meta de aprendizaje</h4><p>${lang(linkNames(f.links.objectives),item.language)}</p>
  <h4>2 min · Recuperar el razonamiento</h4><p>Retoma ${e(item.title)}, pregunta ${item.number}. Escucha la justificación antes de intervenir.</p>
  <blockquote>${lang(item.question,item.language)}</blockquote>
  <h4>6 min · ${e(labels[f.state])}</h4><p>${task}</p>
  ${item.hint?`<p>Apoyo opcional · ${lang(item.hint,item.language)}</p>`:''}
  <h4>4 min · Salida individual sin pistas</h4><p>Usa un caso nuevo. Comprueba el criterio y anota quién lo logra de forma independiente, con ayuda o todavía necesita acompañamiento.</p>
  <blockquote>${lang(linkNames(f.links.criteria),item.language)}</blockquote>
  <p class="mut">Guía para el aula. No modifica evaluaciones ni crea asignaciones.</p>
  ${UI.btn('Imprimir guía docente','dgPrint',{kind:'pri'})}</div>`});
});
App.act('dgPrint',()=>window.print());
function evidenceBody(d,f,people){
 const rows=d.evidence.map(o=>{
  const s=people.get(o.studentId),ref=f.refs.find(r=>r.studentId===o.studentId&&r.assignmentId===d.item.assignmentId&&r.itemId===d.item.itemId);
  if(!s)return '';
  const result=!o.published?(['ACTIVE','PAUSED'].includes(o.sessionStatus)?'En curso':'Por revisar'):
   o.status==='CORRECT'?'Correcta':o.status==='INCORRECT_EXHAUSTED'?'Sin resolver':o.status==='CLOSED_ASSESSED'?'Evaluada por componentes':'Por revisar';
  return `<tr><th scope="row">${e(s.name)}</th><td>${result}${o.published?' · '+o.helps+(o.helps===1?' ayuda':' ayudas'):''}</td>
   <td>${o.level==null?'—':o.level+'/3'}</td>
   <td>${ref&&o.evaluationId?UI.btn('Abrir revisión','dgReview',{size:'sm',kind:'sec',data:{id:o.evaluationId,assignment:d.item.assignmentId,student:o.studentId}}):''}</td></tr>`;
 }).join('');
 const answers=d.evidence.filter(o=>o.answer&&f.refs.some(r=>r.studentId===o.studentId&&r.assignmentId===d.item.assignmentId&&r.itemId===d.item.itemId));
 const item=d.item;
 return `<div class="dg-proof"><p class="mut">${e(item.title)} · v${item.version} · Pregunta ${item.number}</p>
  <h4>Criterio de logro</h4><p>${lang(linkNames(f.links.criteria),item.language)}</p>
  <blockquote>${d.scenario?lang(d.scenario,item.language)+'<br>':''}<b>${lang(item.question,item.language)}</b></blockquote>
  ${answers.map(o=>`<h4>Respuesta final de ${e(people.get(o.studentId)?.name)}</h4><p>${lang(o.answer,item.language)}</p>`).join('')}
  <div class="tbl" role="region" tabindex="0" aria-label="Evidencia de la pregunta"><table><thead><tr><th>Estudiante</th><th>Resultado</th><th>Nivel en el taller</th><th>Acción</th></tr></thead><tbody>${rows}</tbody></table></div>
  <small>El nivel corresponde a la competencia de esta evaluación. Puede diferir del perfil vigente. El guion indica que no hay un nivel confirmado para esta pregunta.</small></div>`;
}
async function proof(el){
 const {sec,p,data}=current(),f=data.focuses[+el.dataset.index];
 const question=data.learningMap?.questions[Number(el.dataset.question)];
 const {assignmentId,itemId}=question||f.sources[Number(el.dataset.source||0)];
 const modal={title:'Criterio y evidencia',wide:true,cancelLabel:'Cerrar',body:UI.loading('Consultando la pregunta publicada…')};
 UI.modal(modal);
 try{
  const d=await App.api.get(endpoint(sec,p,{assignmentId,itemId}),{routeScoped:true});
  if(App.ui.modal!==modal)return;
  if(!Array.isArray(d.evidence)||d.isSuppressed||d.sectionId!==sec.id||d.item?.assignmentId!==assignmentId||d.item?.itemId!==itemId)throw new Error('Evidencia no disponible en esta sección.');
  modal.body=evidenceBody(d,f||{links:d.item.links,refs:d.evidence.filter(o=>o.published).map(o=>({studentId:o.studentId,assignmentId,itemId}))},new Map(data.students.map(s=>[s.id,s])));
 }catch(error){
  if(App.ui.modal!==modal)return;
  modal.body=question&&error.status===404?UI.callout('Todavía no hay respuestas disponibles para esta pregunta.','info'):
   UI.callout(e(error.message||'No se pudo consultar la evidencia.'),'err','alert')+UI.btn('Reintentar','dgProof',{kind:'sec',data:el.dataset});
 }
 UI.renderOverlay();
}
App.act('dgProof',proof);
App.act('dgMapProof',proof);
App.groupDiagnosis={render,load,current};
})();
