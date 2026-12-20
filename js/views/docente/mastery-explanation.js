/* Lectura de la decisión ya tomada por la matriz del periodo. No se recalifica en el navegador. */
(()=>{
 const e=U.esc;
 const pct=(n,d)=>d?(100*n/d).toLocaleString('es-CO',{maximumFractionDigits:1})+' %':'—';
 const weights=v=>[100,v.h1,v.h2,v.h3,0];
 const categories=['Sin ayuda','1 ayuda','2 ayudas','3 o más ayudas','Error'];
 const tasks=n=>n===1?'1 taller':n+' talleres';
 const questions=n=>n===1?'1 pregunta':n+' preguntas';
 const purpose={
  tutor:'Guiar el razonamiento con preguntas y pistas.',
  workshop:'Comprobar con un ejercicio nuevo si ya puede resolverlo sin ayudas.',
  both:'Trabajar la dificultad con el tutor y comprobar después el aprendizaje en un taller.'
 };
 function explanation(r,v){
  const last=r.evidence.at(-1);
  const recurrence=`El último resultado fue incorrecto y hubo errores en ${tasks(r.errors)} del mismo criterio (mínimo ${v.freq}).`;
  const coverage=`Hay ${questions(r.n)} de ${tasks(r.attempts)}. Se necesitan al menos ${questions(v.minimum)} de 2 o más talleres.`;
  switch(r.state){
   case 'Brecha focal':
   case 'Brecha prioritaria':{
    const failed=r.evidence.some(x=>x.failed&&x.criterion===last?.criterion);
    const severity=r.state==='Brecha focal'?`El dominio está por debajo del ${v.target} % y se mantiene en el ${v.urgent} % o más.`:
     r.points<r.n*v.urgent?`El dominio está por debajo del ${v.urgent} %, el umbral de prioridad alta.`:
     failed?`El dominio está por debajo del ${v.target} % y falló la verificación del mismo criterio.`:r.reason;
    return `${recurrence} ${severity}`;
   }
   case 'Verificar autonomía':
    return `Acertó todas las preguntas. Usó ayudas en ${tasks(r.assisted)} del mismo criterio y su autonomía (${pct(r.counts[0],r.ok)}) está por debajo del ${v.autonomy} %. No hay una brecha de comprensión confirmada.`;
   case 'Provisional':return coverage+' Aún falta evidencia para confirmar una brecha.';
   case 'Apoyo preventivo':return recurrence+' '+coverage+' El apoyo es preventivo.';
   case 'En seguimiento':return 'Ya existe un refuerzo en curso. Revisa su avance antes de asignar otro.';
   case 'Superada':return 'Una verificación publicada confirmó el logro sin ayuda. Las respuestas anteriores se conservan en el historial y salen del cálculo.';
   case 'Sin evidencia':return 'Aún no hay respuestas válidas publicadas para calcular el dominio.';
   case 'Sin señal nueva':return `El dominio alcanza el ${v.target} % requerido y no hay errores en las preguntas consideradas. Continúa observando su progreso.`;
   case 'Por verificar':
    if(!last?.criterion&&r.counts[4])return 'Falta atribuir el último resultado a un criterio único. Revisa la pregunta antes de intervenir.';
    if(!r.counts[4])return 'El dominio está bajo el umbral por las ayudas recibidas. Revisa la dificultad de las preguntas.';
    if(last?.category!==4)return 'Hay errores anteriores, pero el último resultado fue correcto. Revisa la evolución antes de confirmar una brecha.';
    if(r.errors<v.freq)return `Hubo errores en ${tasks(r.errors)} del mismo criterio. Se necesitan al menos ${v.freq} talleres distintos con error.`;
    return `El dominio alcanza el umbral del ${v.target} %. Conviene revisar los errores recientes.`;
   default:return r.reason;
  }
 }
 function rules(m){
  const v=m.settings;
  const rule=(state,condition,action)=>`<div><strong>${state}</strong> · ${e(App.masteryAction(action))}<p>${condition}</p></div>`;
  return `<div class="mx-rules">
   <h4>¿Cuándo se confirma una brecha?</h4>
   <p>Una pista o un error aislado no bastan. Se deben cumplir estas cuatro condiciones.</p>
   <ul><li>Al menos <b>${v.minimum} preguntas</b> en 2 o más talleres.</li>
   <li>Errores en al menos <b>${v.freq} talleres distintos</b> sobre el criterio de la última pregunta.</li>
   <li>La última respuesta fue incorrecta.</li><li>Dominio <b>menor del ${v.target} %</b>.</li></ul>
   <h4>¿Qué apoyo se recomienda?</h4>
   ${rule('Brecha focal',`Brecha confirmada con dominio desde el ${v.urgent} % y por debajo del ${v.target} %, sin verificación fallida del mismo criterio.`,v.basic)}
   ${rule('Brecha prioritaria',`Brecha confirmada con dominio menor del ${v.urgent} % o una verificación fallida del mismo criterio.`,v.priority)}
   ${rule('Verificar autonomía',`Con evidencia suficiente y sin errores, hay aciertos con ayuda en al menos 2 talleres del mismo criterio y menos del ${v.autonomy} % de los aciertos son sin ayuda.`,v.verify)}
   ${rule('Apoyo preventivo',`El error se repite en al menos ${v.freq} talleres del mismo criterio y el último resultado es incorrecto, pero aún faltan preguntas para confirmar la brecha.`,v.early)}
   <p>La recomendación requiere tu aprobación. Revisa los estudiantes, elige los recursos y pulsa <b>Preparar borradores</b>. Tras revisarlos, pulsa <b>Aprobar y asignar</b>.</p>
  </div>`;
 }
 function formula(v){
  return `<h4>¿Cómo se calcula el dominio?</h4>
   <p>Sumamos los puntos de cada respuesta y dividimos por el número de preguntas válidas, incluidos los errores. Este porcentaje mide dominio y es independiente de la nota de aprobación.</p>
   <div class="mx-weights">${weights(v).map((w,i)=>`<div>${categories[i]}<b>${w} pts</b></div>`).join('')}</div>
   <p>Se usan hasta las <b>${v.window} últimas preguntas</b> del elemento en el <b>periodo completo</b>, aunque filtres el mapa por corte. Se excluyen prácticas, resultados parciales o sin publicar y brechas ya cerradas.</p>`;
 }
 function evidence(data,r){
  const w=weights(data.mastery.settings);
  return `<details class="mx-proof"><summary>Ver respuestas en orden (${r.n})</summary><ol>${r.evidence.map(x=>{
   const matches=q=>q.assignmentId===x.assignmentId&&q.itemId===x.itemId;
   const q=data.learningMap?.questions.find(matches)||data.periodQuestions?.find(matches)||data.focuses.flatMap(f=>f.sources).find(matches);
   const cut=q?.cutId&&data.cuts?.find(c=>c.id===q.cutId)?.name;
   const date=x.at?new Date(x.at).toLocaleDateString('es-CO')+' · ':'';
   return `<li>${date}${cut?e(cut)+' · ':''}${e(q?.title||'Taller del periodo')}${q?.number?' · P'+e(String(q.number)):''} · ${categories[x.category]} · ${w[x.category]} pts${x.failed?' · Verificación fallida':''}</li>`;
  }).join('')}</ol></details>`;
 }
 function detail(data,r){
  const v=data.mastery.settings;
  const w=weights(v);
  const terms=r.counts.flatMap((n,i)=>n?[n+' × '+w[i]]:[]).join(' + ');
  return `<div class="mx-detail">
   ${r.n?`<div class="mx-equation"><span>Dominio individual</span><strong>${App.masteryScore(r)} %</strong>
    <p>(${terms}) ÷ ${r.n} = ${r.points} ÷ ${r.n}</p></div>
    <div class="mx-stats"><span>Aciertos <b>${r.ok} de ${r.n} · ${pct(r.ok,r.n)}</b></span>
    <span>Sin ayuda entre aciertos <b>${r.ok?r.counts[0]+' de '+r.ok+' · '+pct(r.counts[0],r.ok):'Sin aciertos'}</b></span></div>`:''}
   <h4>${e(r.state)}</h4><p>${e(explanation(r,v))}</p>
   ${purpose[r.action]?`<p class="mx-action"><strong>${e(App.masteryAction(r.action))}</strong> · ${purpose[r.action]}</p>`:''}
   ${r.n?`<small>${questions(r.n)} de ${tasks(r.attempts)} · Mínimo de ${v.minimum} preguntas en 2 talleres</small>${evidence(data,r)}`:''}
   ${r.retired?`<small>Evidencias retiradas por cierre de brechas · ${r.retired}</small>`:''}
  </div>`;
 }
 function guide(data,signals){
  const m=data.mastery;
  const cases=signals.map(r=>({r,name:data.students.find(s=>s.id===r.studentId)?.name})).filter(x=>x.name)
   .sort((a,b)=>Number(a.r.action==='review')-Number(b.r.action==='review')||a.name.localeCompare(b.name,'es'));
  const example=cases.length?`<div class="mx-case">
   <h4>Ejemplo del foco prioritario</h4>
   <label>${e(cases[0].r.name)}<select data-chg="mxPerson" aria-label="Estudiante del foco prioritario" aria-controls="mx-current">
   ${cases.map(({r,name})=>`<option value="${m.rows.indexOf(r)}">${e(name)} · ${e(r.state)}</option>`).join('')}</select></label>
   <div id="mx-current" aria-live="polite">${detail(data,cases[0].r)}</div></div>`:'';
  const v=m.settings;
  return `<div class="mx-guide"><div>${formula(v)}${example}</div>${rules(m)}</div>
   <p class="mx-close"><b>¿Cómo se cierra?</b> La práctica admite las tres pistas. La referencia actual pide ${questions(v.closure)} de verificación por criterio. El estudiante demuestra el paso esencial en Daniela o en clase con los recursos autorizados. Si la pista resolvió ese paso, comprueba solo lo pendiente. La nota se rige por la política del taller original.</p>`;
 }
 App.act('mxPerson',el=>{
  const {data}=App.groupDiagnosis.current();
  const row=data.mastery.rows[Number(el.value)];
  if(row)document.getElementById('mx-current').innerHTML=detail(data,row);
 });
 App.act('mxToggle',el=>{
  const target=document.getElementById(el.getAttribute('aria-controls'));
  const opening=target.hidden;
  if(opening){
   const {data}=App.groupDiagnosis.current();
   const row=data.mastery.rows[Number(el.dataset.row)];
   if(!row)return;
   target.cells[0].innerHTML=detail(data,row);
  }
  target.hidden=!opening;
  el.setAttribute('aria-expanded',String(opening));
 });
 App.masteryExplanation={guide,formula,rules};
})();
