/* The API owns the math. Only finite numeric coordinates are drawn, never model markup. */
(()=>{
 const esc=U.esc;
 const names={es:['Gráfica','Descripción','Las flechas indican que la curva continúa.'],en:['Graph','Description','Arrows indicate continuation.'],fr:['Graphique','Description','Les flèches indiquent que la courbe continue.'],pt:['Gráfico','Descrição','As setas indicam que a curva continua.']};
 const number=n=>Number(n.toPrecision(6));
 const axisOK=r=>r&&[r.min,r.max,r.step].every(Number.isFinite)&&r.step>=0.001&&r.min>=-1000&&r.max<=1000&&r.min<=0&&r.max>=0&&r.min<r.max&&(r.max-r.min)/r.step<=24.001;
 const valid=scene=>scene?.version===1&&Array.isArray(scene.panels)&&[1,2].includes(scene.panels.length)&&scene.panels.every((p,i)=>
  p?.id===(i?'B':'A')&&axisOK(p.x)&&axisOK(p.y)&&Array.isArray(p.points)&&p.points.length>=3&&p.points.length<=768&&p.points.every(pt=>Array.isArray(pt)&&pt.length===2&&pt.every(Number.isFinite)));
 function draw(p,labels){
  const {x,y,points}=p,W=320,H=288,left=39,top=17;
  const X=v=>number(left+W*(v-x.min)/(x.max-x.min)),Y=v=>number(top+H*(y.max-v)/(y.max-y.min));
  const line=(a,b,c,d,color='#dbe4f1')=>`<line x1="${a}" y1="${b}" x2="${c}" y2="${d}" stroke="${color}"/>`;
  let grid='';
  for(const [r,horizontal] of [[x,true],[y,false]]){
   const every=Math.ceil((r.max-r.min)/r.step/6);
   for(let i=Math.ceil(r.min/r.step);i<=Math.floor(r.max/r.step);i++){
    const v=number(i*r.step);
    grid+=horizontal?line(X(v),top,X(v),top+H):line(left,Y(v),left+W,Y(v));
    if(i%every===0)grid+=horizontal?`<text x="${X(v)}" y="324" text-anchor="middle">${v}</text>`:`<text x="34" y="${Y(v)+4}" text-anchor="end">${v}</text>`;
   }
  }
  const curve=points.map(([u,v])=>[X(u),Y(v)]);
  function arrow(i,d){
   const [a,b]=curve[i],[c,f]=curve[i+d];
   const end=p.ends?.[i?1:0];
   if(end==='open'||end==='closed')return `<circle cx="${a}" cy="${b}" r="4" stroke="#164fb0" stroke-width="2" fill="${end==='closed'?'#164fb0':'white'}"/>`;
   return `<path transform="translate(${a} ${b}) rotate(${Math.atan2(b-f,a-c)*180/Math.PI})" d="M4 0L-7 -5L-5 0L-7 5Z" fill="#164fb0"/>`;
  }
  return `<figure class="function-panel" data-panel="${p.id}"><figcaption>${labels[0]} ${esc(p.id)}${p.unit?` · ${esc(p.unit)}`:""}</figcaption>
   <svg viewBox="0 0 382 337" role="img" aria-label="${esc(labels[0]+' '+p.id+'. '+p.altText)}" fill="#334155" font-size="16">
    ${grid}${line(left,Y(0),left+W,Y(0),'#334155')}${line(X(0),top,X(0),top+H,'#334155')}
    <text x="366" y="${Y(0)+4}">${esc(p.variable||'x')}</text><text x="${X(0)-3}" y="11">y</text>
    <polyline fill="none" stroke="#164fb0" stroke-width="2.8" stroke-linejoin="round" points="${curve.join(' ')}"/>
    ${arrow(0,1)}${arrow(curve.length-1,-1)}
   </svg>${p.ends?.some(v=>v!=='arrow')?`<small>${p.ends.map((v,i)=>v==='arrow'?'':(i?'→ ':'← ')+(v==='open'?'○':'●')).join(' ')}</small>`:''}<details><summary>${labels[1]}</summary>${esc(p.altText)} <br>${esc(p.variable||"x")} ${esc(p.unit||"")} ↔ [${x.min}, ${x.max}] · Δx = ${x.step}<br>y ↕ [${y.min}, ${y.max}] · Δy = ${y.step}</details></figure>`;
 }
 function render(plan,lang='es'){
  const t=names[lang]||names.es;
  if(!valid(plan?.scene))return '<p role="alert">La gráfica no está disponible. Vuelve a abrir la pregunta o avisa al docente.</p>';
  const open=plan.usage==='REQUIRED_INPUT'||plan.trigger==='INITIAL';
  const required=plan.usage==='REQUIRED_INPUT';
  return `<${required?'section':'details'} class="function-material" data-testid="question-material" lang="${esc(lang)}" ${open?'open':''}><${required?"strong":"summary"}>${esc(plan.title||t[0])}</${required?"strong":"summary"}>
   ${plan.content?`<p>${esc(plan.content)}</p>`:''}<div class="function-panels">${plan.scene.panels.map(p=>draw(p,t)).join('')}</div><small>${t[2]}</small></${required?"section":"details"}>`;
 }
 const defaults={
  EXPONENTIAL:{parameters:{a:1,base:2,h:0,k:0},x:{min:-5,max:2,step:1},y:{min:0,max:14,step:2}},
  QUADRATIC:{parameters:{a:1,h:0,k:0},x:{min:-4,max:4,step:1},y:{min:-2,max:6,step:1}},
  LOG:{parameters:{base:2},x:{min:-2,max:6,step:1},y:{min:-5,max:5,step:1}},
  SINE:{parameters:{a:1,omega:1,phi:0,k:0},x:{min:-7,max:7,step:1},y:{min:-3,max:3,step:1}}
 };
 const formulas={'':'Selecciona la función',EXPONENTIAL:'Exponencial · y = a·base^(x − h) + k',QUADRATIC:'Parábola · y = a(x − h)² + k',LOG:'Logarítmica · y = logᵦ(x)',SINE:'Senoidal · y = a sen(ωx + φ) + k'};
 const symbol={omega:'ω',phi:'φ',min:'Mín.',max:'Máx.',step:'Paso'};
 function controls(id,family,p=defaults[family]){
  if(!p)return '';
  const inputs=(group,fields)=>`<div class="graph-numbers">${Object.entries(fields).map(([key,v])=>`<label>${group==='p'?'':group+' · '}${symbol[key]||key}<input type="number" step="any" name="graph${id}_${group}_${key}" value="${esc(String(v))}"></label>`).join('')}</div>`;
  return inputs('p',p.parameters)+inputs('x',p.x)+inputs('y',p.y)+`<details class="graph-domain" ${p.domain||p.variable&&p.variable!=='x'||p.unit?'open':''}><summary>Variable, unidad e intervalo</summary>
  <div class="graph-numbers"><label>Variable<input name="var${id}" maxlength="1" value="${esc(p.variable||'x')}"></label><label>Unidad<input name="unit${id}" maxlength="16" value="${esc(p.unit||'')}"></label></div>
  ${['min','max'].map(key=>`<div class="graph-numbers"><label>${key==='min'?'Desde':'Hasta'}<input name="${key}${id}" type="number" step="any" placeholder="Sin límite" value="${esc(String(p.domain?.[key]??''))}"></label>
  <label>Extremo ${UI.sel(key+'Open'+id,[['closed','Incluido'],['open','Excluido']],p.domain?.[key==='min'?'openMin':'openMax']?'open':'closed')}</label></div>`).join('')}</details>`;
 }
 function fields(graph){
  const count=graph?.panels?.length||1;
  return `<label>Presentación ${UI.sel('graphCount',[[1,'Leer una gráfica'],[2,'Comparar dos gráficas A y B']],count)}</label>
  <div class="graph-edit-panels">${['A','B'].map((id,i)=>{
    const p=graph?.panels?.[i],family=defaults[p?.family]?p.family:'';
    return `<fieldset class="graph-card" data-key="${id}" ${i>=count?'hidden':''}><legend>Gráfica ${id}</legend>
     <label>Función ${UI.sel('graph'+id,Object.entries(formulas),family)}</label>
     <div class="graph-formula" aria-live="polite"></div>
     <div class="graph-values">${controls(id,family,p?.parameters&&p.x&&p.y?p:undefined)}</div>
     <label>Descripción accesible<textarea name="graphAlt${id}" rows="2" maxlength="300" placeholder="Describe la forma y la escala sin dar la solución.">${esc(p?.altText||'')}</textarea></label></fieldset>`;
   }).join('')}</div>
   <small>Usa radianes para el seno. Muestra el origen, entre 2 y 24 divisiones y los rasgos que debe leer el estudiante. Las flechas indican continuidad.</small>
   <div class="graph-part" ${count===2?'':'hidden'}>${UI.field('Al proponer con IA',UI.sel('graphTarget',[['','Ambas gráficas'],['A','Solo A · conservar B'],['B','Solo B · conservar A']],' '))}</div>`;
 }
 function read(d){
  const panels=['A','B'].slice(0,Number(d.graphCount)).map(id=>{
   const family=d['graph'+id],base=defaults[family];
   if(!base)return {id,family:'',altText:''};
   const group=k=>Object.fromEntries(Object.keys(base[k]).map(key=>{
    const v=d[`graph${id}_${k==='parameters'?'p':k}_${key}`];
    return [key,v==null||v===''?NaN:Number(v)];
   }));
   const domain={};
   for(const k of ['min','max'])if(d[k+id]!==''&&d[k+id]!=null){
     domain[k]=Number(d[k+id]);domain[k==='min'?'openMin':'openMax']=d[k+'Open'+id]==='open';
   }
   return {id,family,variable:d['var'+id]||'x',...(d['unit'+id]?{unit:d['unit'+id]}:{}),...(Object.keys(domain).length?{domain}:{}),parameters:group('parameters'),x:group('x'),y:group('y'),altText:(d['graphAlt'+id]||'').trim()};
  });
  return {version:2,panels};
 }
 // A teacher-facing readout of the inputs. Preview and validation remain authoritative on the API.
 function describe(form){
  if(form.elements.supportType?.value!=='FUNCTION_GRAPH')return;
  const plus=n=>n<0?' − '+Math.abs(n):n?' + '+n:'';
  for(const p of read(UI.formData(form)).panels){
   const node=form.querySelector('[data-key="'+p.id+'"] .graph-formula');
   if(!node)continue;
   const {family,parameters={},domain={},variable:v}=p,{a,h,k,base,omega,phi}=parameters;
   const validBase=base>0&&base!==1;
   const includesZero=!(domain.min>0||domain.min===0&&domain.openMin||domain.max<0||domain.max===0&&domain.openMax);
   let formula='',feature='';
   if(Object.values(parameters).every(Number.isFinite)){
    if(family==='EXPONENTIAL'&&validBase&&a!==0){
     formula=`${a} · ${base}^(${v}${plus(-h)})${plus(k)}`;
     const value=a*Math.pow(base,-h)+k;
     const intercept=includesZero&&Number.isFinite(value)?'f(0) '+(value===number(value)?'= ':'≈ ')+number(value):'';
     feature=[intercept,domain.min==null&&domain.max==null?'Asíntota y = '+k:''].filter(Boolean).join(' · ');
    }
    if(family==='QUADRATIC'&&a!==0){
     formula=`${a}(${v}${plus(-h)})²${plus(k)}`;
     if(domain.min==null&&domain.max==null)feature=`Vértice (${h}, ${k})`;
    }
    if(family==='LOG'&&validBase){formula=`log base ${base} de ${v}`;feature=v+' > 0'}
    if(family==='SINE'&&a!==0&&omega!==0){formula=`${a} sen(${omega}${v}${plus(phi)})${plus(k)}`;feature='Radianes'}
   }
   const interval=domain.min!=null||domain.max!=null?` · ${domain.min==null||domain.openMin?'(':'['}${domain.min??'−∞'}, ${domain.max??'+∞'}${domain.max==null||domain.openMax?')':']'}`:'';
   node.textContent=formula?`f(${v}) = ${formula}${feature?' · '+feature:''}${interval}${p.unit?' · '+p.unit:''}`:'Elige la función y completa sus parámetros.';
  }
 }
 function update(form,target){
  const box=form.querySelector('.graph-builder');
  if(!box)return;
  const active=form.elements.supportType?.value==='FUNCTION_GRAPH';
  box.hidden=!active;
  for(const n of ['supportRows','supportColumns','supportValues','supportAltText']){
   const field=form.elements[n]?.closest('.field');
   if(field)field.hidden=active||(['supportColumns','supportValues'].includes(n)&&form.elements.supportType.value!=='TABLE');
  }
  const button=form.querySelector('[data-act="crSupportGenerate"]');
  if(button&&!form.supportAiBusy)button.textContent=active?'Proponer gráfica con IA':'Proponer con IA';
  const template=form.querySelector('[data-act="crSupportTemplate"]');
  if(template)template.hidden=active;
  if(active){
   if(target?.name==='supportType'&&form.supportTarget?.item){
    const read=App.graphCount(form.supportTarget.item);
    form.elements.supportUsage.value=read?'REQUIRED_INPUT':'SCAFFOLD';
    form.elements.supportTrigger.value=read?'INITIAL':'ON_REQUEST';
    suggest(form,form.supportTarget.item);
   }
   if(target?.name==='supportUsage'&&form.elements.supportUsage.value==='SCAFFOLD')form.elements.supportTrigger.value='ON_REQUEST';
   if(form.elements.supportUsage.value==='REQUIRED_INPUT')form.elements.supportTrigger.value='INITIAL';
   const second=form.elements.graphCount.value==='2';
   box.querySelector('[data-key="B"]').hidden=!second;
   box.querySelector('.graph-part').hidden=!second;
   if(target&&/^graph[AB]$/.test(target.name))target.closest('fieldset').querySelector('.graph-values').innerHTML=controls(target.name.slice(-1),target.value);
   describe(form);
  }
 }
 async function preview(form,plan,language){
  const {phase,item,draft}=form.supportTarget||{};
  const checked=[...form.querySelectorAll('input[name=questionIds]:checked')].map(el=>el.value);
  const items=(item?[item]:phase?.items?.filter(i=>checked.includes(i.id))||[]).map(context);
  if(!items.length)throw new Error('Marca las preguntas que usarán esta gráfica.');
  const body={graph:plan.graph,items,usage:plan.usage||form.elements.supportUsage.value,title:plan.title,content:plan.content,...draft};
  const key=JSON.stringify(body);
  if(form.graphPreview?.key!==key){
   const promise=App.api.post('/api/v1/authoring/visual-preview',body,{timeout:10000});
   form.graphPreview={key,promise};
  }
  try{
   const {scene,issues}=await form.graphPreview.promise;
   if(issues?.length)throw new Error(issues.map(r=>r.reason).join(' '));
   if(!valid(scene))throw new Error('Revisa la gráfica.');
   return render({...plan,scene,trigger:'INITIAL'},language);
  }catch(error){
   if(form.graphPreview?.key===key)form.graphPreview=null;
   const detail=error.raw?.issues?.[0]?.message||error.errors?.[0]?.message;
   throw new Error(detail||error.message||'Revisa los ejes y parámetros.');
  }
 }
 function context(i){return {id:i.id,question:i.question||i.q||i.prompt||'',scenario:i.scenario||'',expectedSolution:i.expectedSolution||i.sampleAnswer||''}}
 function panel(model,old){
  if(!defaults[model.family])return null;
  const p=structuredClone(old?.family===model.family?old:defaults[model.family]);
  if(model.parameters)p.parameters=model.parameters;
  return {...p,id:'A',variable:model.variable||'x',domain:model.domain,family:model.family,altText:p.altText||''};
 }
 async function sync(item,plan){
  const {suggestion}=await App.api.post('/api/v1/authoring/visual-preview',{items:[context(item)]});
  if(plan?.graph?.panels?.length!==1||!suggestion?.parameters)return null;
  return {...plan,reviewed:false,graph:{version:2,panels:[panel(suggestion,plan.graph.panels[0])]}};
 }
 async function suggest(form,item){
  const box=form.querySelector('.graph-builder');
  if(!box||form.elements.graphA?.value||form.elements.graphCount.value==='2')return;
  const before=JSON.stringify(UI.formData(form));
  try{
   const {suggestion}=await App.api.post('/api/v1/authoring/visual-preview',{items:[context(item)]});
   if(!form.isConnected||before!==JSON.stringify(UI.formData(form)))return;
   const p=panel(suggestion);
   if(p)box.innerHTML=fields({panels:[p]});
   describe(form);
   const note=document.createElement('p');note.className='callout info';
   note.textContent=suggestion.blocked||(suggestion.parameters?'Parámetros obtenidos del enunciado. Si cambias la fórmula, revisa el caso y la referencia.':p?'Familia reconocida. Confirma los parámetros de la curva.':'Elige una familia o solicita una propuesta.');box.prepend(note);
  }catch{UI.toast('No se pudo identificar la función. Selecciónala manualmente.','warn')}
 }
 // The element stores no private fields in attributes and drops responses after navigation.
 const models=new Map();let serial=0;
 function inline(item,plan,lang){
  if(plan?.type!=='FUNCTION_GRAPH')return '';
  const key=String(++serial);
  models.set(key,{item:context(item),plan,lang});
  if(models.size>400)models.delete(models.keys().next().value);
  return `<daniela-graph data-model="${key}" aria-live="polite">Comprobando la gráfica…</daniela-graph>`;
 }
 const previews=new Map();
 class GraphPreview extends HTMLElement{
  async connectedCallback(){
   const model=models.get(this.dataset.model);if(!model)return;
   const {plan,item,lang}=model;
   const body={items:[item],graph:plan.graph,usage:plan.usage,title:plan.title,content:plan.content};
   const key=JSON.stringify([App.S().session?.tenantId,App.S().session?.userId,body]);
   try{
    if(!previews.has(key)){
     if(previews.size>=40)previews.delete(previews.keys().next().value);
     previews.set(key,App.api.post('/api/v1/authoring/visual-preview',body,{timeout:10000}));
    }
    const {scene,issues}=await previews.get(key);
    if(!this.isConnected)return;
    if(issues?.length)throw new Error(issues.map(i=>i.reason).join(' '));
    this.innerHTML=`<small>${plan.usage==='REQUIRED_INPUT'?'Dato de la pregunta':plan.trigger==='WHEN_STUCK'?'Ayuda ante dificultad':plan.trigger==='ON_REQUEST'?'Ayuda bajo solicitud':'Ayuda inicial'}</small>`+render({...plan,scene,trigger:'INITIAL'},lang);
    const zoom=document.createElement('button');zoom.className='btn sec sm';zoom.type='button';zoom.textContent='Ampliar gráfica';
    zoom.onclick=()=>UI.modal({xwide:true,title:'Vista de la gráfica',submit:null,cancelLabel:'Cerrar visor',body:'<p>'+esc(item.question)+'</p>'+render({...plan,scene,trigger:'INITIAL'},lang)});
    this.append(zoom);
   }catch(err){previews.delete(key);this.setAttribute('role','alert');this.textContent='Revisar gráfica · '+err.message}
  }
 }
 if(globalThis.customElements&&!customElements.get('daniela-graph'))customElements.define('daniela-graph',GraphPreview);
 UI.graph={valid,render,fields,read,describe,update,preview,inline,suggest,sync};
})();
