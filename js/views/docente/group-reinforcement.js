/* One teacher decision, individual resources. Keep the map mounted behind the dialog. */
(()=>{
const e=U.esc,root=()=>document.querySelector('#overlay .rg-dialog'),$=q=>root()?.querySelector(q);
const api=(method,input)=>App.api.post('/api/v1/remediation/groups/'+method,input,{timeoutProfile:'aiInteractive'});
const label={tutor:'Tutor de IA',workshop:'Taller'};
const btn=(text,step,secondary=false,extra='')=>`<button type="button" class="rg-button ${secondary?'rg-ghost':''}" data-act="rgAction" data-step="${step}" ${extra}>${e(text)}</button>`;
const field=(key,name,value,rows,max)=>`<label class="rg-field">${e(name)}<textarea name="${key}" required rows="${rows}" maxlength="${max}">${e(value)}</textarea></label>`;
const checkbox=(name,caption)=>`<label class="rg-check"><input type="checkbox" name="${name}" required>${e(caption)}</label>`;
const value=k=>$('[name="'+k+'"]').value.trim();
const checked=k=>!!$('[name="'+k+'"]')?.checked;
const list=k=>Array.from(root().querySelectorAll('[name="'+k+'"]:checked'),i=>i.value);
const needs=(b,r)=>b.resources.includes(r)&&b.people.some(p=>!p[r]);
const revising=b=>b.resources.includes('workshop')?b.people.filter(p=>p.draftId&&!p.workshop):[];
const isoDay=date=>[date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');
const time=t=>new Date(t).toLocaleDateString('es-CO',{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'});
let state;
function active(s){return s===state&&App.ui.modal===s.modal}
function start(s,step,body){
 if(!active(s))return;
 const t=step===1?s.preview.target:s.batch.proposal.target;
 s.step=step;
 s.modal.title=['','Preparar refuerzo','Revisar y aprobar','Seguimiento del refuerzo'][step];
 s.modal.body=`<div class="rg-steps">${['Evidencia','Revisión','Asignación'].map((n,i)=>`<span ${i+1===step?'aria-current="step"':''} class="${i+1<step?'past':''}">${i+1} · ${n}</span>`).join('')}</div>
  <div class="rg-meta">${e(App.q.secName(s.sec))} · ${e(s.cut)} · ${e(t.links.concepts[0].name)} · ${t.language==='en'?'Inglés':'Español'}</div>
  <div class="rg-focus"><strong>${t.state==='autonomy'?'Comprobar autonomía':'Reforzar comprensión'}</strong>
   <div lang="${t.language}">${e(t.links.criteria[0].name)}</div></div>
   ${body}`;
 UI.renderOverlay();
 const content=$('.mb');
 content.scrollTop=0;content.tabIndex=-1;content.focus({preventScroll:true});
 root().addEventListener('change',sync);
 root().addEventListener('input',sync);
 sync();
}
function selection(s){
 const {people,target:t,answers,sourceTitle,history}=s.preview;
 const a=s.selection;
 const rows=people.map(p=>`<div class="rg-row">
   <label><input name="person" type="checkbox" value="${e(p.id)}" ${a.studentIds.includes(p.id)?'checked':''} ${p.blocked?'disabled':''}>
    <strong>${e(p.name)}</strong></label>
   <span>${p.helps} ayudas${p.level==null?'':' · '+p.level+'/3 en el taller'}</span>
   <span class="rg-tag ${p.blocked||p.workshop==='REVIEW'||p.oldQuestion?'warn':''}">${e(p.blocked||[p.workshop==='PUBLISHED'?'Taller asignado':p.workshop?'Revisión individual':p.archived?'Borrador archivado':p.oldQuestion?'Revisar borrador':'',p.tutor?'Tutor vinculado':''].filter(Boolean).join(' · ')||'Plan activo')}</span>
   <div><strong>${e(p.decision?.row?.state||'Revisión docente')}</strong><br>${e(p.decision?.row?.reason||'Revisa la práctica')} · ${e(App.masteryAction?.(p.decision?.row?.action)||'Revisión docente')}</div>
   <details><summary>Ver respuesta</summary><div lang="${t.language}">${e(answers[p.id]||'Sin texto disponible')}</div></details></div>`).join('');
 const past=history.filter(h=>h.approved),drafts=history.filter(h=>!h.approved);
 const historyBtn=h=>btn((h.approved?'Ver entregas':'Retomar borrador')+' · '+time(h.createdAt),'resume',true,'data-id="'+e(h.id)+'"');
 const showHistory=past.length||drafts.length?`<div class="rg-history">${[past[0],drafts[0]].filter(Boolean).map(historyBtn).join('')}
  ${history.length>Number(!!past.length)+Number(!!drafts.length)?`<details><summary>Más propuestas</summary>${[...past.slice(1),...drafts.slice(1)].map(historyBtn).join('')}</details>`:''}</div>`:'';
 start(s,1,`${showHistory}<p class="rg-warning">${s.preview.common?'Confirma quién necesita apoyo.':'Selecciona a una sola persona.'} Si la evidencia es provisional, contrasta primero en clase. Puedes elegir un apoyo preventivo de forma explícita.</p><div class="rg-bar"><h4>¿Quiénes necesitan apoyo?</h4><b id="rg-count"></b></div>
  <details class="rg-source"><summary>${e(sourceTitle)} · Ver pregunta de origen</summary><p lang="${t.language}">${e(t.scenario)} ${e(t.source)}</p></details>
  ${rows}
  <h4>¿Qué quieres preparar?</h4><div class="rg-options">${Object.keys(label).map(k=>`<label><input type="checkbox" name="resource" value="${k}" ${a.resources.includes(k)?'checked':''}>${label[k]}</label>`).join('')}
  <label id="rg-date">Entrega <input type="date" name="due" min="${isoDay(new Date())}" value="${a.date}"></label></div>
  <div id="rg-note" class="rg-warning" hidden></div>
  ${field('strategy','Orientación docente para los recursos',a.strategy,3,600)}
  <div class="rg-bar"><label class="rg-check"><input type="checkbox" name="ai" ${a.mode==='ai'?'checked':''}>Generar una variante con IA</label><span class="rg-meta">Práctica privada · Sin peso en la nota</span></div>
  <div class="rg-footer"><span id="rg-summary" aria-live="polite"></span>${btn('Preparar borradores →','prepare')}</div>`);
}
function sync(){
 const s=state;
 if(!s||!active(s)||s.busy)return;
 if(s.step===1){
  const resources=list('resource'),students=list('person');
  const people=s.preview.people.filter(p=>students.includes(p.id));
  const counts={workshop:0,tutor:0};
  const unavailable=people.filter(p=>!resources.some(r=>!p[r]));
  for(const p of people)for(const r of resources)if(!p[r])counts[r]++;
  $('#rg-count').textContent=people.length+' de '+s.preview.people.length;
  $('#rg-date').hidden=!counts.workshop;
  const drafts=revising({resources,people}),note=$('#rg-note');
  note.hidden=!drafts.length;
  note.textContent=drafts.map(p=>p.name+' · '+(p.archived?'Se conservará el borrador archivado y se creará una nueva versión.':'Confirma la revisión del borrador antes de asignar.')).join(' ');
  const ready=(s.preview.common||people.length===1)&&people.length&&resources.length&&!unavailable.length&&value('strategy').length>=10&&(!counts.workshop||$('[name="due"]').checkValidity()&&value('due'));
  $('#rg-summary').textContent=!people.length?'Selecciona estudiantes.':!resources.length?'Elige al menos un recurso.':unavailable.length?'Desmarca a quienes ya tienen los recursos seleccionados.':
   !ready?'Revisa la fecha y la orientación docente.':counts.workshop+' talleres · '+counts.tutor+' tutorías privadas';
  $('[data-step="prepare"]').disabled=!ready;
 }else if(s.step===2){
  const extra=$('[data-guided-extra]');
  if(extra){
   extra.hidden=!checked('guidedFirst');
   extra.querySelectorAll('textarea').forEach(input=>{input.required=!extra.hidden;input.disabled=extra.hidden});
  }
  $('[data-step="confirm"]').disabled=!Array.from(root().querySelectorAll('[required]')).every(el=>el.checkValidity());
 }
}
function review(s){
 const b=s.batch.proposal,m=b.material,drafts=revising(b),w=needs(b,'workshop'),t=needs(b,'tutor');
 start(s,2,`<p><strong>${b.resources.map(r=>label[r]).join(' + ')}</strong> · ${e(b.people.map(p=>p.name).join(', '))}</p>
  ${b.people[0]?.decision?`<p>Política ${b.people[0].decision.revision||'inicial'} · ${b.people.map(x=>e(x.name)+' · '+e(x.decision?.row?.state||'Revisión docente')).join(' / ')}</p>`:''}
  <p><b>Orientación docente</b> · ${e(b.strategy)}</p>
  ${drafts.length?`<div class="rg-warning">${drafts.map(p=>`<strong>${e(p.name)} · Borrador v${p.draftVersion}${p.archived?' archivado':''}</strong>
  <p>${e(p.oldQuestion)} ${p.unlinked?'Falta vincular el criterio del catálogo.':''}</p>`).join('')}
  ${checkbox('revise','Apruebo la nueva versión corregida. Los borradores archivados se conservarán.')}</div>`:''}
  <h4>${w?'Taller · Caso de transferencia':'Tutor de IA · Práctica guiada'}</h4>
  <div class="rg-meta">${b.mode==='ai'?'Propuesta de IA':'Propuesta guiada'} · ${w?'Entrega el '+e(new Date(b.dueDate).toLocaleDateString('es-CO'))+' · Sin peso en la nota':'Diálogo privado'} · Puedes editar el contenido</div>
  <div lang="${b.target.language}">${field('scenario','Situación',m.scenario,3,1400)}
  ${field('question','Pregunta de transferencia',m.question,3,850)}
  ${field('expected','Evidencia esperada · Solo para revisión docente',m.expected,3,2200)}
  <details class="rg-source"><summary>Revisar las tres pistas graduales</summary>${m.hints.map((h,i)=>field('hint'+i,'Pista '+(i+1),h,2,400)).join('')}</details></div>
  ${w&&b.people[0]?.decision?.settings.recoveryMode?'<label class="rg-check"><input type="checkbox" name="guidedFirst">Usar el primer ejercicio como práctica guiada. Se añade un caso nuevo para comprobar el aprendizaje. Esta modalidad no acumula créditos parciales.</label>':''}
  ${w?Array.from({length:Math.max(...b.people.map(p=>p.decision?.settings.closure||1))},(_,i)=>{
    const c=m.checks?.[i]||{},k='check'+i;
    return `<details open ${i===Math.max(...b.people.map(p=>p.decision?.settings.closure||1))-1?'data-guided-extra hidden':''}><summary>Ejercicio ${i+2} · Redacta un caso nuevo en ${b.target.language==='en'?'inglés':'español'}</summary>
    ${field(k+'scenario','Situación',c.scenario||'',2,1400)}${field(k+'question','Pregunta',c.question||'',2,850)}
    ${field(k+'expected','Evidencia esperada',c.expected||'',2,2200)}
    ${[0,1,2].map(j=>field(k+'hint'+j,'Pista '+(j+1),c.hints?.[j]||'',2,400)).join('')}</details>`;
   }).join(''):''}
  ${w?checkbox('approvedWorkshop','Revisé el ejercicio, el idioma, las pistas y su alineación con el criterio.'):''}
  <h4>${t?'Tutor de IA · Diálogo individual':'Apertura del taller'}</h4>
  ${t?'<p>Una pregunta por turno. Adaptar las pistas al razonamiento de cada estudiante y cerrar con un intento independiente.</p>':''}
  ${field('opening',t?'Primera pregunta del tutor'+(w?' y bienvenida al taller':''):'Pregunta inicial',m.opening,2,320)}
  ${t?checkbox('approvedTutor','Revisé la orientación y el alcance privado del tutor.'):''}
  <div class="rg-footer">${btn('← Ajustar selección','back',true)}${btn('Aprobar y asignar a '+b.people.length,'confirm')}</div>`);
}
function delivered(s){
 const {proposal:b,deliveries:ds}=s.batch;
 const done=ds.filter(d=>d.status==='ASSIGNED').length;
 const progress={ACTIVE:'En curso',IN_PROGRESS:'En curso',PAUSED:'En pausa',COMPLETED:'Completado',SUBMITTED:'Entregado',REVOKED:'Revocado',SUPERSEDED:'Sustituido',ASSIGNED:'Asignado',EVALUATED:'Evaluado'};
 const cell=(p,r)=>{
  const d=ds.find(d=>d.studentId===p.id&&d.resource===r);
  if(!d)return p[r]?'Recurso previo':'—';
  if(d.status==='FAILED')return `<span class="rg-tag warn">Pendiente</span><p>${e(d.message)}</p>`;
  if(d.status!=='ASSIGNED')return 'En preparación';
  const outcome={INDEPENDENT:'Brecha cerrada',ASSISTED:'Comprobar autonomía',UNMET:'Reforzar comprensión'}[d.outcome];
  const status=outcome||(d.stage==='READY'&&d.progress==='IN_PROGRESS'?'Listo para validar':progress[d.progress]||'Asignado');
  return `<span class="rg-tag ${['PAUSED','REVOKED','SUPERSEDED'].includes(d.progress)||['ASSISTED','UNMET'].includes(d.outcome)?'warn':'done'}">${e(status)}</span>
   <div class="rg-meta">${e(time(d.lastAt))}</div>
   ${d.stage?`<p>${d.checks} comprobaciones autónomas · ${d.helps} con apoyo · ${d.mastery/100} % de comprensión</p>`:''}
   ${d.resource==='workshop'&&d.helps!=null?`<span>${d.helps} ${d.helps===1?'ayuda':'ayudas'}</span>`:''}`;
 };
 const evaluated=ds.filter(d=>d.outcome);
 const closed=evaluated.filter(d=>d.outcome==='INDEPENDENT').length;
 start(s,3,`<h4>${done} de ${ds.length} entregas confirmadas</h4>
  ${evaluated.length?`<p><b>${closed} de ${evaluated.length} brechas cerradas</b> con evidencia publicada · ${evaluated.length-closed} en seguimiento.</p>`:''}
  <p>${done!==ds.length?'Los recursos entregados se conservan. Reintenta solo las entregas pendientes.':evaluated.length?'El taller de refuerzo se registra en el corte de origen.':'Cada estudiante puede acceder a sus recursos desde su perfil.'}</p>
  <table><thead><tr><th>Estudiante</th>${b.resources.map(r=>`<th>${label[r]}</th>`).join('')}</tr></thead>
   <tbody>${b.people.map(p=>`<tr><th scope="row">${e(p.name)}</th>${b.resources.map(r=>`<td>${cell(p,r)}</td>`).join('')}</tr>`).join('')}</tbody></table>
  <details class="rg-source"><summary>Ver práctica y orientación aprobadas</summary>
   ${b.people[0]?.decision?`<p>Matriz · ${b.people[0].decision.revision?'Versión '+b.people[0].decision.revision:'Referencia inicial'} · Umbral ${b.people[0].decision.settings.target} %</p>
   ${b.people.map(x=>`<p>${e(x.name)} · ${e(x.decision?.row?.state||'Revisión docente')} · ${e(x.decision?.row?.reason||'Sin datos')}</p>`).join('')}`:''}
   <p>${e(b.strategy)}</p><p>${e(b.material.scenario)}</p><p>${e(b.material.question)}</p><p>${e(b.material.opening)}</p></details>
  <h4>¿Cómo comprobar el avance?</h4>
  <p>Revisa si cada estudiante puede justificar la respuesta en un caso nuevo sin pistas. La entrega del recurso por sí sola no demuestra dominio.</p>
  <div class="rg-footer">${btn('Actualizar estado','refresh',true)}${done<ds.length?btn('Reintentar pendientes','retry'):btn('Volver al mapa','close')}</div>`);
}
function error(s,err){
 if(!active(s))return;
 const alert=document.createElement('div');
 alert.className='rg-warning';alert.setAttribute('role','alert');alert.tabIndex=-1;
 alert.textContent=err.message||'No fue posible completar la acción. Vuelve a consultar el mapa.';
 ($('.rg-footer')||$('.mb')).prepend(alert);alert.focus();
}
async function run(s,work){
 if(s.busy||!active(s))return;
 const old=root();s.busy=true;
 old.querySelector('[role="alert"]')?.remove();
 old.setAttribute('aria-busy','true');
 const status=document.createElement('div');
 status.setAttribute('role','status');status.textContent=s.step===2?'Verificando entregas individuales…':'Consultando Daniela…';
 ($('.rg-footer')||$('.mb')).prepend(status);
 try{await work()}catch(err){error(s,err)}
 finally{s.busy=false;status.remove();old.removeAttribute('aria-busy');if(active(s))sync()}
}
App.act('rgHistory',()=>{
 const {sec,p,data}=App.groupDiagnosis.current();
 const modal={title:'Refuerzos del grupo',wide:true,cancel:false,className:'rg-dialog',
  body:`<p>${e(App.q.secName(sec))} · Selecciona una intervención para ver las entregas.</p>${data.interventions.map(i=>
    `<div class="rg-bar">${btn(i.concept+' · '+time(i.createdAt),'resume',true,'data-id="'+e(i.id)+'"')}<span>${i.assigned} de ${i.total} entregas</span></div>`).join('')}<br>`,
  onClosed:()=>{if(state?.modal===modal)state=null}};
 state={modal,sec,cut:data.cuts.find(c=>c.id===p.cut)?.name||'Todos los cortes'};
 UI.modal(modal);
});
App.act('rgOpen',el=>{
 const {sec,p,data}=App.groupDiagnosis.current(),f=data.focuses[Number(el.dataset.index)];
 if(!f||!['understanding','autonomy'].includes(f.state))return;
 const modal={title:'Preparar refuerzo',wide:true,cancel:false,className:'rg-dialog',body:'',onClosed:()=>{if(state?.modal===modal)state=null}};
 const scope={sectionId:sec.id,cutId:p.cut||'',focusId:f.id};
 const s=state={sec,modal,scope,cut:data.cuts.find(c=>c.id===p.cut)?.name||'Todos los cortes'};
 UI.modal(modal);
 run(s,async()=>{
  const pre=s.preview=await api('preview',scope);
  const t=pre.target;
  const eligible=pre.people.filter(x=>!x.blocked&&(!x.workshop||!x.tutor)&&(!el.dataset.student||el.dataset.student===x.id));
  const recommended=eligible.filter(x=>x.decision?.row&&x.decision.row.action!=='review');
  const subset=recommended.length?recommended:eligible;
  const selected=pre.common?subset:subset.slice(0,1);
  const actions=[...new Set(selected.map(x=>x.decision?.row?.action||'review'))];
  const action=actions.length===1?actions[0]:'review';
  const resources=action==='review'?[]:action==='both'?['tutor','workshop']:[action];
  s.selection={studentIds:selected.map(p=>p.id),resources,
   mode:'guided',date:isoDay(new Date(Date.now()+7*86400000)),
   strategy:t.state==='autonomy'?'Cambia el contexto y pide un primer intento independiente. Ofrece una sola pista si hace falta.':
    t.partial?'Retoma la parte lograda y pide completar la justificación. Comprueba la transferencia sin pistas.':
    'Contrasta dos explicaciones. Pide justificar cuál se sostiene con la evidencia y aplicar el mismo criterio en un caso nuevo sin pistas.'};
  const prior=pre.history.find(h=>h.approved);
  if(prior&&pre.history.filter(h=>h.approved).length===1&&pre.people.every(p=>p.blocked||p.workshop&&p.tutor)){
   s.batch=await api('summary',{batchId:prior.id});delivered(s);
  }else selection(s);
 });
});
App.act('rgAction',el=>{
 const s=state,step=el.dataset.step;
 if(!s||!active(s)||s.busy)return;
 if(step==='close')return $('header button')?.click();
 if(step==='back')return selection(s);
 run(s,async()=>{
  if(step==='prepare'){
   const a=s.selection={studentIds:list('person'),resources:list('resource'),strategy:value('strategy'),mode:checked('ai')?'ai':'guided',date:value('due')};
   const {date,...rest}=a;
   const dueDate=rest.resources.includes('workshop')?new Date(date+'T23:59:59').getTime():Date.now()+7*86400000;
   const params={...s.scope,...rest,dueDate,signature:s.preview.signature};
   const key=JSON.stringify(params);
   if(s.key!==key){s.key=key;s.requestId=U.uid('group_')+Date.now()}
   s.batch=await api('prepare',{...params,requestId:s.requestId});review(s);return;
  }
  if(step==='resume'||step==='refresh'){
   s.batch=await api('summary',{batchId:el.dataset.id||s.batch.batchId});
   if(s.batch.approved)delivered(s);else review(s);
   return;
  }
  if(step==='confirm'||step==='retry'){
   const request={batchId:s.batch.batchId};
   if(step==='confirm'){
    if(el.disabled||!root().reportValidity())return;
    request.material={scenario:value('scenario'),question:value('question'),expected:value('expected'),opening:value('opening'),hints:[0,1,2].map(i=>value('hint'+i))};
    if(checked('guidedFirst'))request.material.guidedFirst=true;
    const count=root().querySelectorAll('[name^=check][name$=scenario]:enabled').length;
    if(count)request.material.checks=Array.from({length:count},(_,i)=>{
     const k='check'+i;
     return {scenario:value(k+'scenario'),question:value(k+'question'),expected:value(k+'expected'),hints:[0,1,2].map(j=>value(k+'hint'+j))};
    });
    request.reviseDraft=checked('revise');request.teacherConfirmed=true;
   }
   s.batch=await api(step,request);delivered(s);
   if(App.q.sectionOfTeacher()?.id===s.sec.id)await App.groupDiagnosis.load(s.sec,true);
  }
 });
});
})();
