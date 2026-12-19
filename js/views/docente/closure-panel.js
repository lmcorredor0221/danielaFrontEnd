/* Evidencia del aula y nota del taller de origen, dentro del diagnóstico. */
(()=>{
 const e=U.esc, fmt=n=>n==null?'Pendiente':Number(n).toLocaleString('es-CO',{maximumFractionDigits:4});
 const outcomes={verified:'Logro verificado',assisted:'Logro con apoyo',unmet:'Aún no logrado',review:'Requiere revisión'};
 const actions={tutor:'Tutor',workshop:'Taller',both:'Tutor y taller',review:'Revisión docente'};
 const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Bogota'}).format(new Date());
 const key=c=>[c.session,c.item].join('|');
 function withdrawal(c,h){
  if(h.origin!=='class'||!c.canValidate||c.record.state==='applied')return '';
  return `<details class="cp-entry" data-case="${e(key(c))}" data-schema="${c.seq}" data-operation="withdraw" data-key="${e(h.key)}">
    <summary>Retirar esta evidencia de aula</summary>
    <label>Motivo de la rectificación<textarea name="reason" minlength="10" maxlength="1000" required rows="2"></textarea></label>
    <label class="cp-confirm"><input type="checkbox" required>Confirmo que se debe volver a evaluar el criterio.</label>
    <button type="button" class="btn sec" data-act="cpSave">Retirar evidencia</button><span role="alert"></span></details>`;
 }
 function detail(c){
  const r=c.record,step=r?.steps.find(s=>s.item===c.item),suggestion=r?.recommendation?.find(s=>s.item===c.item);
  const mode=r?.mode||'legacy',count=r?.steps.filter(s=>s.closed).length||0;
  const op=r?.state==='applied'?'reverse':r?.state==='proposed'?'approve':'verify';
  const financial=['teacher','auto','observe'].includes(mode)&&r.before<r.target;
  const history=step?.evidence||[];
  const verified=history.findLast(h=>h.origin==='class'&&h.outcome==='verified'&&h.ratio===null);
  const open=c.canValidate&&r?.state!=='reversed'&&(!step?.closed||financial&&!step.eligible||r?.state==='insufficient'||op!=='verify');
  const message=r?.message||'Este taller conserva su política original. La verificación en clase sirve para documentar el aprendizaje.';
  return `<div class="cp-info"><div><b>${e(c.name)}</b><p>Pregunta ${e(c.number)} · ${step?.closed?'Criterio verificado':c.originalStatus==='COMPLETED'?'Cierre previo':step?.evidence.length?e(outcomes[history.at(-1).outcome]):'Por verificar'}</p>
   ${r?.steps.length?`<p>Comprobaciones del criterio · ${step?.verified||0} de ${r.minimum}<br>Brechas cerradas del taller · ${count} de ${r.steps.length}</p>`:r?'<p>Sin brechas atribuidas al taller.</p>':''}
   ${c.practice?`<p>Práctica guiada · ${c.practice.correct?'Acierto':'Intento'} ${c.practice.helps?'con '+e(c.practice.helps)+(c.practice.helps===1?' pista':' pistas'):'sin pistas'}. No descuenta puntos.</p>`:''}
   ${suggestion&&!step?.closed?`<p>${e(actions[suggestion.action])} · ${e(suggestion.reason)}</p>`:''}</div>
   <div><b>Nota vigente ${fmt(c.score)} / 5</b>${financial?`<p>Original ${fmt(r.base)} · Mínimo ${fmt(r.target)} · Contraste ${fmt(r.trial)}</p>`:''}
   <p>${e(message)}</p>${financial?'<small>El contraste conserva los demás puntos del taller y aplica la equivalencia a cada pregunta verificada.</small>':''}</div></div>
   ${history.length?`<details class="cp-history"><summary>Evidencias del criterio (${history.length})</summary>
    ${history.map(h=>`<p><b>${e(outcomes[h.outcome])}</b> · ${e(new Date(h.at).toISOString().slice(0,10))} · ${e(h.task||'Comprobación digital')}${h.ratio==null?'':' · '+fmt(h.ratio/100)+' %'}<br>${e(h.reason||'')}</p>${withdrawal(c,h)}`).join('')}</details>`:''}
   ${open&&op==='reverse'?'<details><summary>Corregir una recuperación</summary>':''}
   ${!open?'':`<div class="cp-entry" data-case="${e(key(c))}" data-schema="${c.seq}" data-operation="${op}">
     <strong>${op==='verify'?'Validar en clase':op==='approve'?'Aprobar recuperación':'Revertir recuperación'}</strong>
     ${op==='verify'?`<p>Registra una tarea distinta y equivalente. Las pistas de práctica no descuentan puntos. Verifica qué hizo el estudiante por sí mismo.</p>
     <div class="cp-fields"><label>Fecha de la evidencia<input name="date" type="date" required max="${today()}" value="${e(verified?new Date(verified.at).toISOString().slice(0,10):today())}"></label>
     <label>Desempeño observado<select name="support" required data-chg="cpSupport">
      <option value="">Selecciona una opción</option><option value="own">Resolvió de forma autónoma</option>
      <option value="access">Usó un apoyo de acceso permitido</option><option value="substantive">Recibió ayuda en el paso clave</option>
      <option value="uncertain">Falta aclarar el aporte individual</option><option value="unmet">Aún no lo logra</option></select></label>
     <label>Actividad equivalente<input name="task" required minlength="8" maxlength="500" value="${e(verified?.task||'')}" placeholder="Ej. Interpretó una gráfica nueva"></label>
     ${financial?`<label>Equivalencia en la rúbrica original (%)<input name="ratio" type="number" step="0.01" min="${e((r.passBps??0)/100)}" max="100" disabled placeholder="Opcional · solo si se verificó"></label>`:''}</div>
     ${financial?`<p>Sin porcentaje solo se registra el aprendizaje. ${mode==='auto'?'Al publicar una equivalencia, la nota subirá al mínimo si cumple todas las condiciones.':mode==='teacher'?'La recuperación requiere aprobación docente.':'Observación sin cambio de nota.'}</p>`:''}`:
      `<p>${op==='approve'?'Publicar la nota mínima de '+fmt(r.target):'Volver a la nota de '+fmt(r.before)+' y conservar el historial de aprendizaje'}.</p>`}
    <label>Justificación<textarea name="reason" required minlength="10" maxlength="1000" rows="2" placeholder="Describe el desempeño y su relación con el criterio"></textarea></label>
    <label class="cp-confirm"><input name="confirmed" type="checkbox" required>Confirmo la evidencia y autorizo esta decisión.</label>
    <button type="button" class="btn ${op==='reverse'?'sec':'pri'}" data-act="cpSave">${op==='verify'?'Guardar validación':op==='approve'?'Publicar recuperación':'Confirmar reversión'}</button>
    <span role="alert"></span></div>`}${open&&op==='reverse'?'</details>':''}`;
 }
 function render(data,p,visible){
  const list=(data.recoveries||[]).filter(c=>visible.some(s=>s.id===c.student));
  if(!list.length)return '';
  list.sort((a,b)=>Number(b.canValidate)-Number(a.canValidate)||b.at-a.at);
  const selected=list.find(c=>key(c)===p.closureCase)||list.find(c=>c.criterion===p.mapId)||list[0];
  return `<details id="cp-panel" ${p.closureCase===key(selected)?'open':''}><summary>Cierre y recuperación <small>Ver evidencia y validar en clase</small></summary>
   <label>Estudiante, taller de origen y pregunta<select id="cp-case" data-chg="cpPick">
    ${list.map(c=>`<option value="${data.recoveries.indexOf(c)}" ${c===selected?'selected':''}>${e(visible.find(s=>s.id===c.student).name)} · ${e(c.title)} · ${e(c.number)}</option>`).join('')}
   </select></label><div id="cp-detail" tabindex="-1">${detail(selected)}</div></details>`;
 }
 function pick(idx){
  const {p,data}=App.groupDiagnosis.current(),c=data.recoveries[idx];
  const panel=document.getElementById('cp-panel');
  if(!c||!panel)return;
  p.closureCase=key(c);
  if(c.criterion&&(p.dimension!=='criteria'||p.mapId!==c.criterion)&&data.learningMap?.rows.some(r=>r.axis==='criteria'&&r.id===c.criterion)){
   p.dimension='criteria';p.mapId=c.criterion;p.selected=null;p.source=0;
   App.refresh();document.getElementById('cp-panel')?.scrollIntoView({block:'start'});return;
  }
  panel.open=true;panel.querySelector('select').value=idx;
  panel.querySelector('#cp-detail').innerHTML=detail(c);
 }
 App.act('cpOpen',el=>{
  pick(el.dataset.index);
  const panel=document.getElementById('cp-panel');
  panel.querySelector('#cp-detail').focus({preventScroll:true});panel.scrollIntoView({block:'start'});
 });
 App.act('cpPick',el=>pick(el.value));
 App.act('cpSupport',el=>{
  const input=el.closest('.cp-entry').querySelector('[name=ratio]');
  if(input){input.disabled=!['own','access'].includes(el.value);if(input.disabled)input.value=''}
 });
 App.act('cpSave',async el=>{
  const form=el.closest('.cp-entry'),alert=form.querySelector('[role=alert]');
  if(el.disabled||!Array.from(form.querySelectorAll('input,textarea,select')).every(n=>n.reportValidity()))return;
  const {data,p,sec}=App.groupDiagnosis.current(),c=data.recoveries.find(x=>key(x)===form.dataset.case);
  if(!c||Number(c.seq)!==Number(form.dataset.schema))return;
  const val=name=>form.querySelector('[name='+name+']')?.value.trim();
  const cmd={session:c.session,version:Number(c.version),seq:Number(c.seq),request:crypto.randomUUID(),action:form.dataset.operation,reason:val('reason')};
  if(cmd.action==='withdraw')cmd.key=form.dataset.key;
  if(cmd.action==='verify')Object.assign(cmd,{item:c.item,criterion:c.criterion,task:val('task'),date:val('date'),
   support:val('support'),ratio:val('ratio')?Math.round(Number(val('ratio'))*100):null,confirmed:true});
  el.disabled=true;alert.textContent='Guardando…';
  try{
   await App.api.post('/api/v1/evaluator/sections/'+encodeURIComponent(sec.id)+'/classroom-review',cmd);
   if(!form.isConnected)return;
   p.closureCase=key(c);await App.groupDiagnosis.load(sec,true);
   const detail=document.getElementById('cp-detail');
   if(detail){detail.focus({preventScroll:true});detail.scrollIntoView({block:'center'})}
  }catch(error){alert.textContent=error.message||'Revisa la evidencia y actualiza el diagnóstico.';el.disabled=false}
 });
 App.closurePanel={render,button(data,person,axis,id){
  if(axis!=='criteria')return '';
  const list=data.recoveries||[],match=c=>c.student===person&&c.criterion===id&&c.canValidate;
  const i=list.reduce((best,c,index)=>match(c)&&(best<0||Number(c.at)>Number(list[best].at))?index:best,-1);
  return i>=0?`<button class="dg-link" type="button" data-act="cpOpen" data-index="${i}">${data.recoveries[i].originalStatus==='COMPLETED'?'Ver cierre':'Validar en clase'}</button> `:'';
 }};
})();
