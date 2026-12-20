/* Mapa de aprendizaje. Los filtros nominales solo se aplican al diagnóstico. */
(()=>{
const e=U.esc;
const axes={competencies:'Competencias',concepts:'Conceptos',objectives:'Objetivos de aprendizaje',criteria:'Criterios de logro'};
const titles={competencies:'Competencia',concepts:'Concepto',objectives:'Objetivo',criteria:'Criterio'};
const native=['Nivel 3','Nivel 2','Nivel 1','Nivel 0','Sin nivel'];
const observed=['Logro autónomo','Logro con ayuda','Aún sin lograr','Sin cierre'];
const active=f=>['understanding','autonomy'].includes(f.state);
const learners=fs=>new Set(fs.flatMap(f=>f.refs.map(r=>r.studentId))).size;
const related=(f,axis,id)=>f.links[axis].some(l=>l.id===id);
const byPriority=(a,b)=>Number(b.common)-Number(a.common)||b.count-a.count;
const outcome=f=>f.state==='understanding'?'Reforzar comprensión':'Comprobar autonomía';
// The existing progress summary has one reference per workshop, not per question.
const matches=(f,row,questions)=>f.state==='progress'?
 row.questions.some(n=>f.sources.some(q=>q.assignmentId===questions[n].assignmentId)):related(f,row.axis,row.id);
function model(data,p){
 const map=data.learningMap;
 if(!map?.rows?.length)return null;
 const axis=p.dimension,levels=axis==='competencies';
 const labels=levels?native:observed;
 const criteria=new Map((data.mastery?.rows||[]).filter(r=>r.axis==='criteria').map(r=>[JSON.stringify([r.id,r.studentId]),r]));
 const assessment=f=>[...new Set(f.refs.map(x=>x.studentId))].map(id=>criteria.get(JSON.stringify([f.links.criteria[0]?.id,id]))).filter(Boolean);
 const rank=f=>Math.max(0,...assessment(f).map(r=>r.state==='Brecha prioritaria'?4:r.state==='Brecha focal'?3:r.action!=='review'?2:r.state==='En seguimiento'?0:1));
 const priority=data.focuses.filter(active).sort((a,b)=>rank(b)-rank(a)||byPriority(a,b))[0];
 const signals=priority?assessment(priority):[];
 const provisional=signals.length>0&&signals.every(r=>r.state==='Provisional');
 const rows=[];
 map.rows.forEach((row,index)=>{
  if(row.axis!==axis)return;
  const focuses=data.focuses.filter(f=>active(f)&&related(f,axis,row.id)).sort(byPriority);
  const dist=row.distribution,base=data.students.length-dist[dist.length-1];
  const rate=base?dist[0]/base:null;
  const groups=focuses.filter(f=>f.common);
  const resolved=data.focuses.filter(f=>f.state==='history'&&related(f,axis,row.id))
    .flatMap(f=>f.refs).filter(ref=>ref.followUp?.outcome==='INDEPENDENT').length;
  const review=data.focuses.some(f=>f.state==='review'&&related(f,axis,row.id));
  rows.push({...row,index,base,rate,focuses,resolved,common:groups.length>0,review,count:learners(focuses),
   groupCount:groups.length,grouped:learners(groups),single:focuses.some(f=>!f.common),complete:row.expected>0&&row.closed===row.expected&&base===data.students.length});
 });
 const order=p.order||'priority';
 rows.sort((a,b)=>(order==='priority'?byPriority(a,b):0)
  ||Number(a.rate==null)-Number(b.rate==null)
  ||(order==='high'?-1:1)*(a.rate-b.rate)||b.base-a.base||a.name.localeCompare(b.name,'es'));
 const strong=rows.filter(r=>!r.count&&!r.review&&r.rate>0&&r.closed>0)
  .sort((a,b)=>Number(b.complete)-Number(a.complete)||b.rate-a.rate||b.base-a.base)[0];
 const first=priority?rows.find(r=>related(priority,axis,r.id)):undefined;
 if(p.mapId!==null&&!rows.some(r=>r.id===p.mapId)){
  p.mapId=first?.id??null;
  if(first&&!p.selected)p.selected=priority.id;
 }
 const selected=rows.find(r=>r.id===p.mapId);
 const ongoing=selected?data.focuses.filter(f=>f.state==='progress'&&matches(f,selected,map.questions)):[];
 const pending=new Set(ongoing.flatMap(f=>f.refs.map(r=>r.studentId)));
 const waiting=data.students.filter(s=>pending.has(s.id)).map(s=>s.name);
 return {axis,levels,labels,rows,data,signals,provisional,first,interventions:data.interventions||[],focusIndex:data.focuses.indexOf(priority),priority,strong,selected,waiting,questions:map.questions};
}
function chip(r){
 if(r.common)return `<span class="lm-chip lm-group">${r.groupCount>1?r.groupCount+' focos grupales':'Grupal · '+r.grouped}</span>${r.single?'<small>+ individual</small>':''}`;
 if(r.count)return `<span class="lm-chip lm-one">Individual · ${r.count}</span>`;
 if(r.review)return '<span class="lm-chip">Por revisar</span>';
 if(!r.expected)return '<span class="lm-chip">Sin evaluar</span>';
 if(!r.complete)return '<span class="lm-chip">Por completar</span>';
 if(r.resolved)return '<span class="lm-chip lm-ok">Sin foco activo</span>';
 return '<span class="lm-chip lm-ok">Sin señal nueva</span>';
}
function drawRow(r,m){
 const top=m.levels?'Nivel 3':'Autónomo';
 const pct=r.rate===null?'—':(r.rate*100).toLocaleString('es-CO',{maximumFractionDigits:1})+' %';
 const text=m.labels.map((l,i)=>l+' · '+r.distribution[i]).join(', ');
 const dist=r.distribution.map((n,i)=>n?`<span class="lm-bin-${i}" style="flex-grow:${n}">${n}</span>`:'').join('');
 const language=m.questions[r.questions[0]]?.language;
 return `<button type="button" class="lm-row" id="lm-row-${r.index}" data-act="dgMapPick" data-index="${r.index}" aria-pressed="${m.selected===r}" aria-controls="dg-individual dg-matrix">
   <span><span lang="${e(language||'es')}">${e(r.name)}</span><small>${r.expected?r.closed+'/'+r.expected+' evidencias':'Sin actividad en esta selección'}${r.focuses.length>1?' · '+r.focuses.length+' focos':''}</small></span>
   <span class="lm-bar" role="img" aria-label="${e(text)}" title="${e(text)}">${dist}</span>
   <span class="lm-rate"><span>${top} </span>${pct}<small>${r.base?r.distribution[0]+' de '+r.base:'Sin evidencia'}</small></span>
   <span>${chip(r)}${r.resolved?`<small class="lm-resolved">${r.resolved} ${r.resolved===1?'brecha cerrada':'brechas cerradas'}</small>`:''}</span></button>`;
}
function supportSummary(m){
 if(m.provisional)return 'Falta evidencia para confirmar una brecha. Comprueba el criterio en otro taller.';
 const counts=new Map();
 for(const r of m.signals){
  const label=r.state==='En seguimiento'?'En seguimiento':App.masteryAction(r.action);
  counts.set(label,(counts.get(label)||0)+1);
 }
 return [...counts].map(([label,n])=>e(label)+' ('+n+')').join(' · ');
}
function draw(m,p){
 const {axis,levels,labels,rows,priority,first,strong}=m;
 const metric=levels?'en nivel 3':'sin ayuda';
 const options=[['priority','Prioridad de refuerzo'],['high',levels?'Más en nivel 3':'Mayor autonomía'],['low',levels?'Menos en nivel 3':'Menor autonomía']];
 const headline=priority?`<div class="lm-lead dg-flex">
  <div><span>${m.provisional?'Contraste en clase':priority.common?'Refuerzo grupal':'Seguimiento individual'} · ${priority.count} de ${priority.denominator} evaluados</span>
   <h3>${m.provisional?'Señal provisional':outcome(priority)} · ${e(priority.links.concepts[0].name)}</h3>
   <p lang="${e(priority.sources[0].language)}">${e(priority.links.criteria[0].name)}</p>
   ${m.signals.length?`<small>${supportSummary(m)}</small>`:''}</div>
  <div class="rg-actions">${(priority.common||priority.count===1)?`<button type="button" data-act="rgOpen" data-index="${m.focusIndex}">${m.interventions.some(i=>i.focusId===priority.id)?'Ver refuerzo →':m.provisional?'Revisar apoyo preventivo →':'Crear y asignar refuerzo →'}</button>`:''}
  ${first?`<button type="button" data-act="dgMapPick" data-index="${first.index}" data-priority="1">Ver prioridad ↓</button>`:''}</div></div>`:'';
 return `<section id="dg-map" class="card lm ${levels?'lm-levels':'lm-observed'}" aria-label="Mapa de aprendizaje">
  <div class="dg-flex"><h3>Mapa de aprendizaje</h3><div class="lm-actions">
   ${m.interventions.length?`<button class="dg-link" data-act="rgHistory">Refuerzos (${m.interventions.length})</button>`:''}
   <label>Ordenar por ${UI.sel('order',options,p.order||'priority',{id:'lm-order',chg:'dgOrder'})}</label></div></div>
  ${headline}
  ${help(m,p)}
  <div class="lm-tabs" role="group" aria-label="Nivel del catálogo">${Object.entries(axes).map(([key,label])=>
    `<button type="button" id="dg-${key}" data-act="dgDimension" data-key="${key}" aria-pressed="${axis===key}">${label}</button>`).join('')}</div>
  <div class="lm-key">${labels.map((l,i)=>`<span class="lm-bin-${i}">${l}</span>`).join('')}</div>
  <div class="lm-row lm-head" aria-hidden="true"><span>${titles[axis]}</span><span>Distribución de estudiantes</span><span>${levels?'Nivel 3':'Autónomo'}</span><span>Intervención</span></div>
  ${rows.map(r=>drawRow(r,m)).join('')||'<p class="mut">No hay elementos asociados a esta dimensión.</p>'}
  ${strong?`<button class="lm-strength" data-act="dgMapPick" data-index="${strong.index}"><b>${strong.complete?'Fortaleza observada':'Fortaleza por confirmar'}</b> · ${e(strong.name)} · <b>${strong.distribution[0]} de ${strong.base} ${metric}</b>${strong.complete?'':' · Cobertura parcial'} →</button>`:''}
  <div class="lm-foot dg-flex"><small>Selecciona una fila para ver a quién acompañar. Cada barra cuenta estudiantes distintos.</small>
  <button type="button" data-act="dgMapAll" class="dg-link">Ver todos los focos</button></div>
 </section>`;
}
function summary(m,p){
 const row=m.selected;
 const observed=row?m.labels.map((l,i)=>row.distribution[i]?l+' · '+row.distribution[i]:'').filter(Boolean).join('　 '):'';
 return `<div class="lm-context">
  <div class="dg-flex"><h3>Diagnóstico individual</h3><button class="dg-link" data-act="dgMapBack">Volver al mapa ↑</button></div>
  <div role="status">${row?`<strong>${e(row.name)}</strong> · ${row.count} ${row.count===1?'estudiante':'estudiantes'} con necesidad de apoyo <small>${e(observed)}</small>`:'Todos los focos del grupo'}</div>
  ${m.waiting.length?`<small>Con talleres en curso · ${e(m.waiting.join(' · '))}. Se excluyen del cálculo las entregas abiertas.</small>`:''}
  ${p.saved?'<button class="dg-link" data-act="dgRestore">Restaurar filtros de diagnóstico anteriores</button>':''}
 </div>`;
}
function questionLinks(m){
 const row=m.selected;
 if(!row?.questions.length)return '';
 return `<details class="lm-sources"><summary>Preguntas y evidencia del elemento (${row.questions.length})</summary>
  ${row.questions.map(index=>{
    const q=m.questions[index];
    return `<button class="dg-link" data-act="dgMapProof" data-question="${index}">${e(q.title)} · P${q.number}</button>`;
  }).join('')}</details>`;
}
function empty(row){
 const title=row.review?'Hay evidencia por revisar.':!row.expected?'Sin actividad asociada.':!row.base?'Todavía no hay evidencia suficiente.':'Sin brechas registradas para esta selección.';
 const action=row.review?'Revisa la atribución de la pregunta antes de intervenir.':!row.expected?'Comprueba este aprendizaje en el próximo taller.':!row.complete?'Hay evidencia pendiente. Espera el cierre antes de extender la conclusión al grupo.':'Propón un caso nuevo para comprobar que pueden aplicar lo aprendido.';
 return `<div class="card lm-empty"><h4>${title}</h4><p>${action}</p></div>`;
}
function help(m,p){
 const {data,signals,levels,selected:r}=m;
 const metric=levels?'en nivel 3':'con logro autónomo';
 const v=data.mastery?.settings;
 const title=v?'Cómo se calcula el dominio, por qué hay brechas y qué refuerzo se recomienda':'Cómo interpretar el mapa';
 return `<details class="mx-help"><summary>${title}</summary>
  <div class="mx-group"><b>Porcentaje del grupo · ${levels?'Nivel 3':'Autónomo'} · ${e(data.cuts.find(c=>c.id===p.cut)?.name||'Todos los cortes')}</b>
   ${r?.base?`<p>${e(r.name)} · <strong>${r.distribution[0]} de ${r.base} ${metric} = ${(100*r.rate).toLocaleString('es-CO',{maximumFractionDigits:1})} %</strong></p>`:''}
   <p>${levels?'Se divide la cantidad de estudiantes en nivel 3 entre quienes tienen nivel confirmado, incluido el nivel 0. Se usa el perfil vigente o el último nivel del corte elegido.':'Se divide la cantidad de estudiantes que lograron sin ayuda todos los criterios observados entre quienes tienen resultados válidos. Cuenta el último resultado válido de cada criterio en la selección.'}
   Quienes aún no tienen resultado quedan fuera del porcentaje.</p>
   <details><summary>Cobertura y refuerzo grupal</summary>
    <p>La cifra bajo cada elemento compara evidencias cerradas y atribuibles con las previstas. Si un criterio sigue sin lograrse, prevalece ese estado sobre el logro con ayuda.</p>
    <p>El refuerzo grupal reúne a quienes comparten criterio y dificultad según la política de la materia. ${data.mastery?.revision?`Se requieren al menos ${v.group} estudiantes y el ${v.prevalence} % de los evaluados. `:''}Un estudiante puede tener varios focos y cuenta una vez en el total. El docente revisa cada propuesta individual.</p>
   </details></div>
  ${v?App.masteryExplanation.guide(data,signals):'<p>La verificación autónoma publicada cierra la brecha. El refuerzo permanece en el historial del corte de origen.</p>'}
 </details>`;
}
App.learningMap={model,draw,summary,questionLinks,empty,matches,related};
})();
