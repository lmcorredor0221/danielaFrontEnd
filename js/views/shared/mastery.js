/* Parámetros de evaluación y diagnóstico. La simulación usa el mismo evaluador del servidor. */
(()=>{
 const e=U.esc;
 const labels={review:'Revisión docente',tutor:'Tutor de refuerzo',workshop:'Taller de refuerzo',both:'Tutor y después taller'};
 const axes={competencies:'Competencia',concepts:'Concepto',objectives:'Objetivo',criteria:'Criterio'};
 const levels=['Institución','Periodo académico','Materia','Sección'];
 const action=a=>labels[a]||labels.review;
 App.masteryAction=action;
 Object.assign(labels,{legacy:'Créditos por puntos',off:'Sin recuperación',observe:'Solo observar',teacher:'Aprobación docente',auto:'Automática al mínimo'});
 const display=(key,val)=>key==='passBps'?val/100+' %':labels[val]||val;
 const fields={
  h1:['Acierto con una ayuda','Crédito por resolver después de una intervención.',1,100,'%'],
  h2:['Acierto con dos ayudas','Distingue el apoyo recibido del error final.',1,100,'%'],
  h3:['Acierto con tres ayudas','Una respuesta asistida conserva crédito.',1,100,'%'],
  target:['Umbral de seguimiento','Un resultado inferior invita a revisar las evidencias.',1,100,'%'],
  urgent:['Prioridad alta','Aplica a brechas confirmadas por debajo de este valor.',1,99,'%'],
  minimum:['Evidencia mínima','Preguntas válidas en al menos dos talleres distintos.',2,8,'preguntas'],
  freq:['Errores para confirmar','En talleres distintos sobre el mismo criterio. El último resultado debe ser incorrecto.',2,5,'talleres'],
  window:['Ventana del periodo','Últimas preguntas ordinarias válidas del episodio.',3,10,'preguntas'],
  autonomy:['Autonomía por comprobar','Mínimo de aciertos sin ayuda entre los aciertos. Requiere apoyo en dos talleres y ningún error abierto.',0,100,'%'],
  early:['Dificultad inicial','Errores recurrentes con evidencia todavía insuficiente.',['review','tutor']],
  basic:['Brecha focal','Hay evidencia suficiente, errores repetidos y puntaje bajo el umbral.',Object.keys(labels)],
  priority:['Brecha prioritaria','Puntaje crítico o verificación fallida y errores recurrentes.',Object.keys(labels)],
  verify:['Autonomía por comprobar','Comprobar con una tarea nueva y sin pistas.',['review','workshop']],
  closure:['Cierre operativo','Demostraciones diferentes del mismo criterio en el aula o en Daniela. La práctica guiada se registra por separado.',1,3,'comprobaciones'],
  group:['Grupo mínimo','Estudiantes con la misma señal para preparar un refuerzo grupal.',2,50,'estudiantes'],
  prevalence:['Proporción mínima','Sobre estudiantes evaluados en el criterio. Se aplican ambos mínimos.',5,100,'%'],
  recoveryMode:['Modalidad de recuperación','Los créditos históricos se conservan. Al observar se mantiene la modalidad previa y se compara la propuesta.',['legacy','off','observe','teacher','auto']],
  passBps:['Mínimo de aprobación del taller','La nota recuperada llega al mínimo si todos los criterios están acreditados y la rúbrica lo permite.',1,10000,'%'],
  recoveryDays:['Plazo desde la publicación de la nota','Con 0 se permite recuperar durante el periodo activo.',0,365,'días']
 };
 const score=r=>r.n?(r.points/r.n).toLocaleString('es-CO',{maximumFractionDigits:1}):'—';
 App.masteryScore=score;
 const pct=(n,d)=>d?Math.round(n*100/d)+' %':'—';
 const rev=n=>n?'Versión '+n:'Referencia inicial';
 const btn=(caption,act,params='',prim=false)=>`<button type="button" class="btn ${prim?'pri':'sec'} sm" data-act="${act}" ${params}>${e(caption)}</button>`;
 const options=(arr,current)=>arr.map(([k,v])=>`<option value="${e(String(k))}" ${String(k)===String(current)?'selected':''}>${e(v)}</option>`).join('');
 const empty=()=>({period:'',subject:'',section:''});
 const api=(op,data)=>App.api.post('/api/v1/academic/mastery/'+op,data);
 const level=s=>s.section?3:s.subject?2:s.period?1:0;
 const owner=()=>[App.S().session.tenantId,App.S().session.userId,App.parse().role].join('/');
 let state;
 const current=st=>state===st&&st.owner===owner()&&App.parse().key==='mastery';
 async function load(scope=empty(),note=''){
  const st=state={owner:owner(),scope,tab:'matrix',note};
  try{
   const data=await api('read',{scope});
   if(!current(st))return;
   Object.assign(st,{data,v:{...data.current.settings},grants:structuredClone(data.delegates||[])});
  }catch(err){st.error=err.message}
  if(current(st))App.refresh();
 }
 function mount(){
  const sec=App.parse().role==='docente'&&App.q.sectionOfTeacher();
  load(sec?{period:sec.periodId,subject:sec.subjectId,section:sec.id}:empty());
 }
 function scopeSelect(s,attr,allowAll=true){
  const catalog=state.data.catalog;
  return ['period','subject','section'].map((field,i)=>{
   if(!allowAll&&i===2)return '';
   const available=catalog.filter(r=>!i||r.period===s.period&&(i===1||r.subject===s.subject));
   const names=new Map(available.filter(r=>r[field]).map(r=>[r[field],r[['year','title','label'][i]]]));
   return `<label>${levels[i+1]}<select ${attr} data-field="${field}" ${names.size?'':'disabled'}>${options([['',['Plantilla institucional','Todas las materias','Todas las secciones'][i]],...names],s[field])}</select></label>`;
  }).join('');
 }
 const pending=()=>JSON.stringify(state.v)!==JSON.stringify(state.data.current.settings)||JSON.stringify(state.grants)!==JSON.stringify(state.data.delegates||[]);
 function errors(){
  const v=state.v;
  if(Object.keys(fields).some(k=>typeof v[k]==='number'&&(!Number.isInteger(v[k])||v[k]<range(k)[0]||v[k]>range(k)[1])&&state.data.allowed.includes(k)))return 'Revisa los intervalos permitidos.';
  if(v.h1<v.h2||v.h2<v.h3)return 'Una ayuda adicional no puede aumentar el crédito.';
  if(v.urgent>=v.target)return 'La prioridad alta debe quedar por debajo del seguimiento.';
  if(v.minimum>v.window||v.freq>v.window)return 'La ventana debe cubrir los mínimos de preguntas y errores.';
  if(state.grants.some(g=>!g.user||!g.fields.length||g.kind==='teacher'&&!g.subject||g.fields.some(k=>g.min[k]>g.max[k])))return 'Completa las delegaciones y sus intervalos.';
  return '';
 }
 const range=k=>[Math.max(fields[k][2],state.data.ranges?.min[k]??0),Math.min(fields[k][3],state.data.ranges?.max[k]??fields[k][3])];
 function field(k){
  const f=fields[k],v=state.v[k],data=state.data,edit=data.allowed.includes(k);
  const attr=`id="md-${k}" data-md="${k}" ${edit?'':'disabled'}`;
  const [lo,hi]=range(k),choice=Array.isArray(f[2]);
  return `<div class="md-field"><label for="md-${k}"><b>${f[0]}</b><small>${f[1]}</small></label>
   <div>${choice?`<select ${attr}>${options(f[2].map(a=>[a,action(a)]),v)}</select>`:
    k==='passBps'?`<input ${attr} type="number" min="${lo/100}" max="${hi/100}" step="0.01" required value="${v/100}"> %<small>Rango ${lo/100} – ${hi/100}</small>`:
    `<input ${attr} type="number" min="${lo}" max="${hi}" required value="${v}"> ${f[4]}<small>Rango ${lo} – ${hi}</small>`}</div>
   <small>${edit?'Editable en este ámbito':'Solo lectura'}<br>Vigente · ${display(k,data.current.settings[k])}</small></div>`;
 }
 const describe=(a,b)=>Object.keys(fields).filter(k=>a[k]!==b[k]).map(k=>`<li>${fields[k][0]} · ${display(k,a[k])} → <b>${display(k,b[k])}</b></li>`).join('');
 function grants(){
  const users=state.data.trustees;
  return `<h3>Permisos por persona</h3><p>La coordinación puede editar el ámbito indicado. Un docente solo puede editar sus propias secciones de la materia seleccionada. Revoca el permiso retirando la delegación y publicando.</p>
   ${state.grants.map((g,i)=>`<section class="md-grant"><div class="md-flex">
    <label>Responsable<select data-chg="mdGrant" data-key="user" data-i="${i}">${options([['','Seleccionar'],...users.map(u=>[u.id,u.name])],g.user)}</select></label>
    <label>Función<select data-chg="mdGrant" data-key="kind" data-i="${i}">${options([['coordinator','Coordinación'],['teacher','Docente']],g.kind)}</select></label>
    ${scopeSelect(g,'data-chg="mdGrant" data-i="'+i+'"',false)}
    ${btn('Retirar','mdRemove','data-i="'+i+'"')}</div>
    <div class="md-grants">${Object.entries(fields).map(([k,f])=>`<div><label><input type="checkbox" data-i="${i}" data-key="${k}" data-chg="mdAllow" ${g.fields.includes(k)?'checked':''}> ${f[0]}</label>
    ${g.fields.includes(k)&&typeof f[2]==='number'?['min','max'].map((m,j)=>`<label>${j?'Máx.':'Mín.'}<input type="number" data-i="${i}" data-key="${k}" data-bound="${m}" data-chg="mdLimit" value="${g[m][k]??f[2+j]}" min="${f[2]}" max="${f[3]}"></label>`).join(''):''}</div>`).join('')}</div></section>`).join('')}
   ${btn('Añadir delegación','mdAdd')}`;
 }
 function history(){
  return state.data.history.map((r,i)=>`<div class="md-grant"><b>${rev(r.revision)} · ${r.published?'Publicada':'Borrador'}</b> · ${e(r.author)} · ${new Date(r.at).toLocaleString('es-CO')}
   <p>${e(r.reason||'Sin motivo registrado')}</p><details><summary>Valores y diferencias con la versión vigente</summary>
   <ul>${Object.keys(fields).map(k=>`<li>${fields[k][0]} · ${display(k,r.settings[k])}</li>`).join('')}</ul>
   <ul>${describe(state.data.current.settings,r.settings)}</ul></details>
   ${state.data.allowed.length?btn('Usar como borrador','mdRestore','data-i="'+i+'"'):''}</div>`).join('')||'<p>Aún no hay revisiones propias de este ámbito.</p>';
 }
 function render(){
  const st=state;
  if(!st||!current(st)||!st.data)return UI.page('Parámetros de evaluación','',st?.error?e(st.error)+btn('Reintentar','mdRetry'):UI.loading('Cargando la matriz…'));
  const d=st.data,t=st.tab,scope=st.scope,depth=level(scope),edit=d.allowed.length>0;
  const tabs={matrix:'Matriz de dominio',support:'Refuerzo',...(d.current.settings.recoveryMode?{recovery:'Recuperación de talleres'}:{}),...(d.admin&&!depth?{grants:'Permisos'}:{}),history:'Historial de versiones'};
  const title=['Política institucional','Política del periodo','Política de la materia','Política de la sección'][depth];
  const info=!depth?'Cada periodo adopta la plantilla de forma explícita.':depth===1?'Adopta la plantilla institucional o ajusta los valores del periodo.':'Una publicación propia fija los valores en este ámbito. Puedes recuperar los valores superiores.';
  return UI.page('Parámetros de evaluación','Configura el dominio y la intervención por patrón de aprendizaje.',`<div class="md">
   <section class="card"><div class="md-flex"><h3>${title}</h3><span class="md-chip">${rev(d.current.revision)} · ${d.current.revision?levels[d.current.level]:'Daniela'}</span>
    ${App.parse().role==='docente'?btn('Volver al grupo','mdBack'):''}</div>
    <div class="md-flex md-scopes">${scopeSelect(scope,'data-chg="mdScope"')}</div>
    <small>${d.closed?'Periodo cerrado. Consulta histórica.':edit?info:'Consulta de la política vigente. Solo se modifican parámetros delegados.'}</small>
    ${st.note?`<p role="status">${e(st.note)}</p>`:''}</section>
    <section class="card"><div class="md-tabs">${Object.entries(tabs).map(([k,name])=>`<button data-act="mdTab" data-tab="${k}" aria-pressed="${t===k}">${name}</button>`).join('')}</div>
    ${t==='grants'?grants():t==='history'?history():t==='recovery'?`<h3>Recuperación por aprendizaje demostrado</h3>
    <p>Solo los nuevos talleres calificables adoptan esta versión. El mínimo académico es independiente del dominio. La práctica admite pistas sin descuento y la evidencia válida puede provenir del aula.</p>
    ${['recoveryMode','passBps','recoveryDays'].map(field).join('')}
    <div class="md-result" id="md-floor"></div>`:`<div class="md-flex"><h3>${t==='matrix'?'Pesos y suficiencia de la evidencia':'Activación y cierre de refuerzos'}</h3>${btn('Probar reglas','mdTry')}</div>
    <p>${t==='matrix'?'Cada acierto autónomo vale 100 y cada error final vale 0. El puntaje diagnóstico no cambia la nota ni la aprobación.':'El sistema recomienda un recurso. El docente revisa los destinatarios, aprueba el material y confirma la entrega privada.'}</p>
    <div class="md-field md-col"><b>Parámetro</b><b>Valor aplicable</b><b>Acceso y referencia</b></div>
    ${Object.keys(fields).slice(...(t==='matrix'?[0,9]:[9,16])).map(field).join('')}`}</section>
   <div class="md-footer card md-flex"><strong role="status" id="md-status"></strong>
    ${edit?btn(depth?'Adoptar valores superiores':'Valores iniciales','mdParent')+btn('Guardar borrador','mdDraft')+btn('Revisar cambios','mdReview','',true):''}</div>
   </div>`);
 }

 function sync(){
  const status=document.getElementById('md-status');
  if(!status||!state?.data)return;
  const warning=errors();
  const floor=document.getElementById('md-floor');
  if(floor)floor.textContent=warning||display('recoveryMode',state.v.recoveryMode)+' · En escala de 0 a 5 con dos decimales, el mínimo es '+(Math.ceil(state.v.passBps/20)/100).toFixed(2).replace('.',',')+'. Se conserva la nota original y cada revisión.';
  status.textContent=warning||(pending()?'Cambios sin publicar':rev(state.data.current.revision)+' · Sin cambios');
  status.classList.toggle('md-alert',!!warning);
  for(const key of ['mdDraft','mdReview','mdTry']){
   const b=document.querySelector('[data-act="'+key+'"]');
   if(b)b.disabled=!!warning||state.busy;
  }
 }
 document.addEventListener('input',ev=>{
  const key=ev.target.dataset.md;
  if(!key||!state?.data||!current(state)||!state.data.allowed.includes(key))return;
  state.v[key]=key==='passBps'?Math.round(ev.target.valueAsNumber*100):ev.target.type==='number'?ev.target.valueAsNumber:ev.target.value;
  sync();
 });
 const refresh=()=>{App.refresh();sync()};
 const changeScope=(s,k,val)=>({...s,[k]:val,...(k==='period'?{subject:''}:{}),...(k!=='section'?{section:''}:{})});
 App.act('mdScope',el=>{
  if(pending()&&!window.confirm('¿Cambiar de ámbito y descartar los cambios sin guardar?'))return refresh();
  const next=changeScope(state.scope,el.dataset.field,el.value);
  load(next);App.refresh();
 });
 App.act('mdRetry',mount);
 App.act('mdBack',()=>App.go('docente','group'));
 App.act('mdTab',el=>{state.tab=el.dataset.tab;refresh()});
 App.act('mdAdd',()=>{state.grants.push({kind:'coordinator',user:'',period:'',subject:'',fields:[],min:{},max:{}});refresh()});
 App.act('mdRemove',el=>{state.grants.splice(+el.dataset.i,1);refresh()});
 App.act('mdGrant',el=>{
  const {i,key,field}=el.dataset,g=state.grants[i];
  if(key)g[key]=el.value;else Object.assign(g,changeScope({...g,section:''},field,el.value));
  delete g.section;refresh();
 });
 App.act('mdAllow',el=>{
  const {i,key}=el.dataset,g=state.grants[i];
  g.fields=el.checked?[...g.fields,key]:g.fields.filter(k=>k!==key);
  refresh();
 });
 App.act('mdLimit',el=>{
  const {i,key,bound}=el.dataset;
  if(el.value==='')delete state.grants[i][bound][key];
  else state.grants[i][bound][key]=el.valueAsNumber;
  sync();
 });
 function copyFrom(settings){
  for(const k of state.data.allowed)state.v[k]=settings[k];
  state.tab='matrix';refresh();
 }
 App.act('mdParent',()=>copyFrom(state.data.parent.settings));
 App.act('mdRestore',el=>{
  const row=state.data.history[+el.dataset.i];
  if(row.delegates)state.grants=structuredClone(row.delegates);
  copyFrom(row.settings);
 });
 async function save(st,publish,reason){
  if(st.busy||!current(st)||errors())return false;
  st.busy=true;sync();
  try{
   const result=await api('save',{scope:st.scope,version:st.data.version,settings:st.v,publish,reason,
    ...(st.data.admin&&!st.scope.period?{delegates:st.grants}:{})});
   if(current(st)){
    if(publish&&App.parse().role==='docente'&&App.q.sectionOfTeacher())App.groupDiagnosis?.load(App.q.sectionOfTeacher(),true);
    await load(st.scope,rev(result.revision)+(publish?' publicada.':' guardada como borrador. Recupérala en el historial.'));
   }
   return true;
  }catch(err){UI.toast(err.message||'No se pudo guardar.','err');return false}
  finally{st.busy=false;sync()}
 }
 App.act('mdDraft',()=>save(state,false,''));
 App.act('mdReview',()=>{
  const st=state;
  if(errors())return sync();
  const diff=describe(st.data.current.settings,st.v);
  UI.modal({title:'Revisar cambios',submit:'Publicar versión',body:`<div class="md"><b>${levels[level(st.scope)]} · ${rev(st.data.current.revision)}</b>
   <ul>${diff||'<li>Conservar los valores actuales en esta nueva versión.</li>'}</ul>
   ${JSON.stringify(st.grants)!==JSON.stringify(st.data.delegates||[])?'<p>Se actualizarán los permisos delegados.</p>':''}
   <p>${st.scope.period?'Se aplicará a las recomendaciones de los ámbitos que hereden esta versión. Las entregas anteriores se conservan.':'Los periodos deben adoptar la plantilla para aplicarla.'}</p>
   <label>Motivo de publicación<textarea name="reason" required minlength="5" maxlength="500" rows="3"></textarea></label></div>`,
   onSubmit:data=>save(st,true,data.reason)});
 });
 const examples=[
  ['Aciertos con tres ayudas',[3,3,3,3]],['Errores recientes',[0,0,4,4]],['Evidencia insuficiente',[4]],
  ['Dificultad reiterada',[0,4,4]],['Resolución autónoma',[0,0,0]],['Errores iniciales',[4,4]]
 ];
 const tools=['Autónomo','1 ayuda','2 ayudas','3 ayudas','Error'];
 let attempt=0;
 async function simulate(impact){
  const id=++attempt,st=state,root=document.getElementById('md-test');
  if(!root)return;
  const output=root.querySelector('#md-result'),box=root.querySelector('#md-impact');
  const evidence=[...root.querySelectorAll('[data-trial]')].map((el,i)=>({category:+el.value,assignmentId:String(i)}));
  output.textContent='Calculando…';
  try{
   const r=await api('preview',{scope:st.scope,settings:st.v,evidence,impact});
   if(!current(st)||!root.isConnected)return;
   if(impact)box.innerHTML=`<h4>Comparación de ${r.included} secciones · ${st.scope.period?'periodo seleccionado':'periodo vigente'}</h4>
    <div class="md-scroll"><table><thead><tr><th>Eje</th><th>Con datos</th><th>Con mínimo</th><th>Bajo umbral</th></tr></thead>
    <tbody>${Object.entries(r.impact).map(([k,a])=>`<tr><th>${axes[k]}</th><td>${a.valid}/${a.total}</td><td>${a.enough}</td><td>${a.before} → ${a.after}</td></tr>`).join('')}</tbody></table></div>
    <small>Pares estudiante–elemento antes de cierres. Compara la política vigente con los valores en pantalla. Un puntaje bajo no confirma una brecha.</small>`;
   if(attempt!==id)return;
   const z=r.example;
   output.innerHTML=`<strong>${score(z)} / 100 · ${e(z.state)}</strong><h3>${action(z.action)}</h3>${e(z.reason)}<br>${z.points} puntos entre ${z.n} preguntas · Autonomía ${pct(z.counts[0],z.ok)}`;
  }catch(err){if(attempt===id)output.textContent=err.message}
 }
 function preset(i,impact){
  document.getElementById('md-trials').innerHTML=examples[i][1].map((v,j)=>`<label>Taller ${j+1}<select data-trial data-chg="mdSim">${options(tools.map((l,k)=>[k,l]),v)}</select></label>`).join('');
  simulate(impact);
 }
 App.act('mdTry',()=>{
  UI.modal({title:'Probar reglas',wide:true,cancelLabel:'Cerrar',body:`<div class="md" id="md-test">
   <label>Caso de prueba · mismo criterio en talleres distintos<select data-chg="mdExample">${options(examples.map(([n],i)=>[i,n]),0)}</select></label>
   <div class="md-flex" id="md-trials"></div><div class="md-result" role="status" id="md-result"></div>
   <div id="md-impact">Comparando las evidencias disponibles…</div></div>`});
  preset(0,true);
 });
 App.act('mdExample',el=>preset(+el.value,false));
 App.act('mdSim',()=>simulate(false));
 for(const role of ['admin','docente'])App.reg(role,'mastery',{label:'Parámetros de evaluación',icon:'grid',nav:1,order:8,
  mountOnChange:true,mount,mountContextKey:()=>role==='docente'?App.q.sectionOfTeacher()?.id:'',render(){queueMicrotask(sync);return render()}});
 App.act('mdSettings',()=>App.go('docente','mastery'));

 App.masteryPanel=(data,p,selection,f,visible)=>{
  const m=data.mastery;
  if(!m)return '';
  const axis=selection?p.dimension:'criteria',target=selection||f?.links.criteria[0];
  const rows=m.rows.filter(r=>r.axis===axis&&r.id===target?.id);
  const v=m.settings;
  const cell=(person,index)=>{
   const r=rows.find(x=>x.studentId===person.id);
   if(!r)return `<tr><th scope="row">${e(person.name)}</th><td colspan="8">Sin evidencia atribuible en el periodo</td></tr>`;
   const focus=data.focuses.findIndex(g=>['understanding','autonomy'].includes(g.state)&&
    g.links.criteria.some(c=>c.id===r.id)&&g.refs.some(x=>x.studentId===person.id));
   const ref=axis==='criteria'&&focus>=0?data.focuses[focus]:null;
   return `<tr><th scope="row">${e(person.name)}<small>${r.n} de ${r.total} en el cálculo</small></th>
    ${r.counts.map((c,i)=>`<td data-label="${i===3?'3+ ayudas':tools[i]}">${c}</td>`).join('')}
    <td class="mx-score"><strong>${score(r)}${r.n?' %':''}</strong>${r.n?`<meter aria-label="Dominio" min="0" max="100" value="${r.points/r.n}"></meter>`:''}</td>
    <td>${e(r.state)}<br>${App.closurePanel?.button(data,person.id,axis,r.id)||''}<button type="button" class="dg-link" data-act="mxToggle" data-row="${m.rows.indexOf(r)}"
     aria-controls="mx-row-${index}" aria-expanded="false" aria-label="Por qué · ${e(person.name)}">¿Por qué?</button></td>
    <td>${r.action!=='review'?`<b>${action(r.action)}</b>`:''}
     ${ref&&r.n?btn(r.state==='En seguimiento'?'Ver apoyo':'Revisar apoyo','rgOpen','data-index="'+focus+'" data-student="'+e(person.id)+'"'):r.action==='review'?e(r.reason):''}</td></tr>
     <tr class="mx-row" id="mx-row-${index}" hidden><td colspan="9"></td></tr>`;
  };
  const count=rows.filter(r=>r.action!=='review').length;
  const tracking=rows.filter(r=>r.state==='En seguimiento').length;
  const contrast=rows.filter(r=>r.state==='Provisional'&&r.counts[4]).length;
  const source=f?.links.criteria[0];
  const detail=axis!=='criteria'&&source&&f.links[axis].some(x=>x.id===target?.id)?
   btn('Ver criterio del foco','dgDimension','data-key="criteria"'):'';
  return `<section class="card md md-panel" aria-label="Matriz de dominio"><div class="md-flex">
    <h3>Matriz de dominio</h3><span class="md-chip">Periodo completo · ${rev(m.revision)}</span>${btn('Parámetros','mdSettings')}</div>
   ${target?`<p><b>${axes[axis]}</b> · ${e(target.name)}<br>${count} de ${rows.length} con propuesta de refuerzo · ${rows.filter(r=>r.state==='Provisional').length} con evidencia provisional · ${tracking} en seguimiento.</p>
    ${contrast?`<p class="md-result">${contrast} ${contrast===1?'estudiante necesita':'estudiantes necesitan'} una pregunta de contraste. Comprueba si se repite el error antes de confirmar una brecha.</p>`:''}
    ${detail}
    <div class="md-scroll" tabindex="0" role="region" aria-label="Resultados por estudiante"><table>
    <thead><tr><th>Estudiante</th><th>Sin ayuda</th><th>1 ayuda</th><th>2 ayudas</th><th>3+ ayudas</th><th>Errores</th><th>Dominio</th><th>Diagnóstico</th><th>Siguiente paso</th></tr></thead>
    <tbody>${visible.map(cell).join('')}</tbody></table></div>`:'<p>Selecciona un elemento del mapa para consultar su evidencia.</p>'}
   <details><summary>Reglas de dominio y refuerzo del periodo</summary>
    <div class="mx-guide"><div>${App.masteryExplanation.formula(v)}</div>${App.masteryExplanation.rules(m)}</div></details></section>`;
 };
})();
