/* Question points and help discounts belong to the saved workshop version. */
(()=>{
 const e=U.esc,creator=()=>App.S().creator,items=cfg=>(cfg.phases||[]).flatMap((phase,pi)=>(phase.items||[]).map((item,ii)=>({item,pi,ii})));
 const validPoints=value=>Number.isFinite(value)&&value>0&&value<=1000000&&Math.abs(value*10000-Math.round(value*10000))<0.000001;
 const invalidate=()=>{App.ui.f.crDirty=true;creator().previewSession=null;creator().sandbox=null;App.store.save();App.refresh()};
 const pointsTotal=points=>Math.round(points.reduce((sum,v)=>sum+(validPoints(v)?v:0),0)*10000)/10000;
 const share=(points,total,multiplier,places,suffix='')=>total&&validPoints(points)?(multiplier*points/total).toFixed(places)+suffix:'Pendiente';
 App.renderWorkshopGrading=cfg=>{
  const rows=items(cfg),total=pointsTotal(rows.map(row=>Number(row.item.maxPoints))),override=cfg.assessmentPolicyOverride;
  return `<div data-testid="workshop-grading">
  <div class="d7-row"><h3>Puntajes y ayudas</h3>
   <span class="tag info">${cfg.scoringPolicy==='QUESTION_HELP_V1'?'Por pregunta · Activo':'Por rúbrica'}</span>
  </div><p>Cada pregunta aporta su proporción de puntos a la nota sobre 5. La rúbrica guía la valoración y sus porcentajes se aplican una sola vez.</p>
   ${cfg.scoringPolicy==='QUESTION_HELP_V1'?'':'<p>Completa los puntos y vínculos curriculares para activar la evaluación por preguntas.</p>'}
   <div class="row">${cfg.scoringPolicy==='QUESTION_HELP_V1'?'':UI.btn('Activar evaluación por preguntas','grEnable',{kind:'sec'})}${UI.btn('Asignar puntos a todas','grBulkPoints',{kind:'sec'})}${UI.btn('Configurar descuentos por ayudas','grHelp',{kind:'sec'})}</div>
   <div class="tbl"><table><thead><tr><th>Pregunta</th><th>Puntos</th><th>Peso</th><th>Sobre 5</th><th>Currículo</th></tr></thead><tbody>
    ${rows.map(({item,pi,ii})=>`<tr><td>${pi+1}.${ii+1} ${e(item.question||item.q||'Pregunta')}</td><td data-caption="Puntos máximos"><input type="number" min="0.0001" max="1000000" step="0.0001" required data-gr-points data-pi="${pi}" data-ii="${ii}" aria-label="Puntos pregunta ${pi+1}.${ii+1}" value="${e(item.maxPoints??'')}"></td><td data-caption="Peso en el taller">${share(Number(item.maxPoints),total,100,2,' %')}</td><td data-caption="Sobre 5">${share(Number(item.maxPoints),total,5,4)}</td><td data-caption="Vínculo curricular">${UI.btn(item.curriculum?'Revisar vínculo':'Elegir vínculo','grCurriculum',{kind:'sec',size:'sm',data:{pi,ii}})}</td></tr>`).join('')}
   </tbody></table></div><p>Total: <output data-gr-total>${total}</output> puntos. La ponderación se calcula entre todas las fases.</p>
   <p class="d7-points-note">${override?.helpFactorsBps?'Descuentos del taller: '+override.helpFactorsBps.slice(1).map(v=>((10000-v)/100)+' %').join(' / '):'Descuentos: heredar política institucional.'} ${override?.helpPenaltyBasis==='DELIVERED_COUNT'?'Según cantidad de ayudas recibidas.':override?.helpPenaltyBasis==='HIGHEST_LEVEL'?'Según nivel máximo.':''}</p>
   <p>La publicación guarda una versión de los puntos y descuentos. Para cambiar un taller publicado, crea y publica una nueva versión.</p></div>`;
 };
 // Project the editable values without replacing the focused input or writing to the server.
 document.addEventListener('input',event=>{
  if(!event.target.matches?.('[data-gr-points]'))return;
  const panel=event.target.closest('[data-testid=workshop-grading]');
  if(!panel)return;
  const fields=Array.from(panel.querySelectorAll('[data-gr-points]'));
  const values=fields.map(input=>Number(input.value)),total=pointsTotal(values);
  fields.forEach((input,i)=>{
   const row=input.closest('tr');
   row.querySelector('[data-caption="Peso en el taller"]').textContent=share(values[i],total,100,2,' %');
   row.querySelector('[data-caption="Sobre 5"]').textContent=share(values[i],total,5,4);
   input.setAttribute('aria-invalid',String(!validPoints(values[i])));
  });
  panel.querySelector('[data-gr-total]').textContent=String(total);
 });
 document.addEventListener('change',event=>{const target=event.target;if(!target.matches?.('[data-gr-points]'))return;
  const value=Number(target.value);if(!validPoints(value)){creator().cfg.phases[Number(target.dataset.pi)].items[Number(target.dataset.ii)].maxPoints=null;invalidate();UI.toast('Usa un puntaje positivo con hasta cuatro decimales.','err');return}
  creator().cfg.phases[Number(target.dataset.pi)].items[Number(target.dataset.ii)].maxPoints=value;invalidate();});
 App.act('grBulkPoints',()=>UI.modal({title:'Puntos máximos por pregunta',submit:'Aplicar a todas',body:UI.field('Puntos',UI.input('points','',{type:'number',min:0.0001,max:1000000,step:0.0001,req:1})),onSubmit:data=>{
  const value=Number(data.points);if(!validPoints(value)){UI.toast('Introduce puntos positivos con hasta cuatro decimales.','err');return false}
  items(creator().cfg).forEach(({item})=>item.maxPoints=value);invalidate();
 }}));
 App.act('grEnable',async()=>{
  const cfg=creator().cfg,section=App.q.section(creator().sectionId)||App.q.sectionOfTeacher(),subject=App.q.subject(section?.subjectId),rows=items(cfg);
  if(!subject?.gradeLevel){UI.toast('Configura el grado o nivel de la asignatura en Estructura académica.','err');return}
  if(!rows.length||rows.some(({item})=>!validPoints(item.maxPoints))){UI.toast('Configura los puntos máximos de todas las preguntas.','err');return}
  if(rows.some(({item})=>['competencyIds','conceptIds','learningObjectiveIds','criterionIds'].some(key=>!item.curriculum?.[key]?.length))){UI.toast('Elige el vínculo curricular de cada pregunta.','err');return}
  if(cfg.responsePolicy?.version!==2){try{const defaults=await App.api.get('/api/v1/academic/response-policy-defaults'),attempts=Number(defaults.defaultMaxAttemptsPerItem);
   if(!Number.isInteger(attempts)||attempts<2||attempts>20)throw new Error('La institución no devolvió un límite válido.');
   cfg.responsePolicy={version:2,maxAttemptsPerItem:attempts,recommendHelpAfterAttempts:2,maxHelpDeliveries:3,afterHelpLimit:'REVIEW_AND_CONTINUE',evidenceMode:'CUMULATIVE'};
  }catch(error){UI.toast(error.message||'No se pudo consultar el predeterminado institucional.','err');return}}
  cfg.schemaVersion=2;cfg.scoringPolicy='QUESTION_HELP_V1';cfg.academicContext={subjectId:subject.id,gradeLevel:subject.gradeLevel};cfg.maxHints=3;
  rows.forEach(({item,pi,ii})=>{if(!item.id)item.id='question_'+Date.now()+'_'+pi+'_'+ii});invalidate();UI.toast('Evaluación por preguntas activada en el borrador.');
 });
 App.act('grHelp',async()=>{
  try{
   const response=await App.api.get('/api/v1/settings/assessment-policy'),policy=response.snapshot?.policy;
   if(!policy){UI.toast('La administración debe guardar primero la política institucional.','err');return}
   const cfg=creator().cfg,override=cfg.assessmentPolicyOverride||{},factors=override.helpFactorsBps||policy.helpFactorsBps;
   const minimumDiscount=(10000-policy.delegation.maxFactorBps)/100,maximumDiscount=(10000-policy.delegation.minFactorBps)/100;
   const fields=[1,2,3].map(n=>UI.field('Descuento ayuda '+n+' (%)',UI.input('penalty'+n,(10000-factors[n])/100,{type:'number',min:minimumDiscount,max:maximumDiscount,step:0.01,req:1}))).join('');
   UI.modal({title:'Descuentos por ayudas del taller',submit:'Aplicar al borrador',trackDirty:true,body:`<p>Versión institucional ${response.snapshot.revision}. El descuento se aplica una vez sobre los puntos de la pregunta. Sin ayuda: 0 % de descuento. Incorrecta al agotar ayudas: 0 puntos.</p>`+UI.field('Descuentos',UI.sel('mode',[['inherit','Heredar institución'],['custom','Personalizar este taller']],override.helpFactorsBps?'custom':'inherit',{dis:!policy.delegation.helpFactors}))+fields+UI.field('Regla de descuento',UI.sel('basis',[['inherit','Heredar institución'],['DELIVERED_COUNT','Cantidad de ayudas recibidas'],['HIGHEST_LEVEL','Nivel máximo de ayuda']],override.helpPenaltyBasis||'inherit',{dis:!policy.delegation.helpPenaltyBasis}))+`<div class="callout ${minimumDiscount>maximumDiscount?'err':'warn'}"><span>Si personalizas, el descuento permitido es ${minimumDiscount.toFixed(2)} %–${maximumDiscount.toFixed(2)} %. Equivale a conservar entre ${policy.delegation.minFactorBps/100} % y ${policy.delegation.maxFactorBps/100} % del puntaje. Con la política actual, los descuentos institucionales heredados pueden quedar fuera de ese rango; heredarlos sigue permitido.</span></div><p>Simulación en una pregunta de 10 puntos:</p><ul><li>30 % de descuento → conserva 7 puntos.</li><li>50 % de descuento → conserva 5 puntos.</li><li>75 % de descuento → conserva 2,5 puntos.</li></ul><p class="mut">La regla de descuento depende de la delegación institucional. Solicita al administrador un cambio de política si necesitas otra ponderación.</p>`,onSubmit:(data,form)=>{
    const next={...override};delete next.helpFactorsBps;delete next.helpPenaltyBasis;
    if(data.mode==='custom'&&policy.delegation.helpFactors){const discounts=[1,2,3].map(n=>Number(data['penalty'+n]));const values=discounts.map(v=>10000-Math.round(v*100));let invalid=false;
     discounts.forEach((value,index)=>{const input=form.elements['penalty'+(index+1)],field=input.closest('.field');field.querySelector('.modal-error')?.remove();const outOfRange=!Number.isFinite(value)||value<minimumDiscount||value>maximumDiscount,orderWrong=index>0&&Number.isFinite(value)&&Number.isFinite(discounts[index-1])&&value<discounts[index-1];if(outOfRange||orderWrong){invalid=true;input.setAttribute('aria-invalid','true');const error=document.createElement('small');error.className='modal-error';error.setAttribute('role','alert');error.textContent=outOfRange?`Fuera del rango permitido (${minimumDiscount.toFixed(2)}–${maximumDiscount.toFixed(2)} %).`:'El descuento debe ser igual o mayor que el nivel anterior.';field.appendChild(error)}else input.removeAttribute('aria-invalid')});
     if(invalid||values.some(v=>v<policy.delegation.minFactorBps||v>policy.delegation.maxFactorBps)){UI.toast('Corrige los campos señalados. Los descuentos aumentan con cada nivel de ayuda.','err');return false}
     next.helpFactorsBps=[10000,...values];}
    if(policy.delegation.helpPenaltyBasis&&data.basis!=='inherit')next.helpPenaltyBasis=data.basis;
    App.ui.modal.dirty=false;cfg.assessmentPolicyOverride=next;invalidate();
   }});
  }catch(error){UI.toast(error.message,'err')}
 });
})();
