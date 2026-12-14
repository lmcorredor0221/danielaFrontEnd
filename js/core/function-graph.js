/* The API owns the math. Only finite numeric coordinates are drawn, never model markup. */
(()=>{
 const esc=U.esc;
 const names={es:['Gráfica','Descripción','Las flechas indican que la curva continúa.'],en:['Graph','Description','Arrows indicate continuation.'],fr:['Graphique','Description','Les flèches indiquent que la courbe continue.'],pt:['Gráfico','Descrição','As setas indicam que a curva continua.']};
 const number=n=>Number(n.toPrecision(6));
 const axisOK=r=>r&&[r.min,r.max,r.step].every(Number.isFinite)&&r.step>=0.001&&r.min>=-1000&&r.max<=1000&&r.min<=0&&r.max>=0&&r.min<r.max&&(r.max-r.min)/r.step<=24.001;
 const valid=scene=>scene?.version===1&&Array.isArray(scene.panels)&&[1,2].includes(scene.panels.length)&&scene.panels.every((p,i)=>
  p?.id===(i?'B':'A')&&axisOK(p.x)&&axisOK(p.y)&&Array.isArray(p.points)&&p.points.length>=3&&p.points.length<=300&&p.points.every(pt=>Array.isArray(pt)&&pt.length===2&&pt.every(Number.isFinite)));
 function draw(p,labels){
  const {x,y,points}=p,W=320,H=288,left=39,top=17;
  const X=v=>number(left+W*(v-x.min)/(x.max-x.min)),Y=v=>number(top+H*(y.max-v)/(y.max-y.min));
  const line=(a,b,c,d,color='#dbe4f1')=>`<line x1="${a}" y1="${b}" x2="${c}" y2="${d}" stroke="${color}"/>`;
  let grid='';
  for(const [r,horizontal] of [[x,true],[y,false]]){
   const every=Math.ceil((r.max-r.min)/r.step/10);
   for(let i=Math.ceil(r.min/r.step);i<=Math.floor(r.max/r.step);i++){
    const v=number(i*r.step);
    grid+=horizontal?line(X(v),top,X(v),top+H):line(left,Y(v),left+W,Y(v));
    if(i%every===0)grid+=horizontal?`<text x="${X(v)}" y="324" text-anchor="middle">${v}</text>`:`<text x="34" y="${Y(v)+4}" text-anchor="end">${v}</text>`;
   }
  }
  const curve=points.map(([u,v])=>[X(u),Y(v)]);
  function arrow(i,d){
   const [a,b]=curve[i],[c,f]=curve[i+d];
   return `<path transform="translate(${a} ${b}) rotate(${Math.atan2(b-f,a-c)*180/Math.PI})" d="M4 0L-7 -5L-5 0L-7 5Z" fill="#164fb0"/>`;
  }
  return `<figure class="function-panel" data-panel="${p.id}"><figcaption>${labels[0]} ${p.id}</figcaption>
   <svg viewBox="0 0 382 337" role="img" aria-label="${esc(labels[0]+' '+p.id+'. '+p.altText)}" fill="#334155" font-size="12">
    ${grid}${line(left,Y(0),left+W,Y(0),'#334155')}${line(X(0),top,X(0),top+H,'#334155')}
    <text x="366" y="${Y(0)+4}">x</text><text x="${X(0)-3}" y="11">y</text>
    <polyline fill="none" stroke="#164fb0" stroke-width="2.8" stroke-linejoin="round" points="${curve.join(' ')}"/>
    ${arrow(0,1)}${arrow(curve.length-1,-1)}
   </svg><details><summary>${labels[1]}</summary>${esc(p.altText)} <br>x ↔ [${x.min}, ${x.max}] · Δx = ${x.step}<br>y ↕ [${y.min}, ${y.max}] · Δy = ${y.step}</details></figure>`;
 }
 function render(plan,lang='es'){
  const t=names[lang]||names.es;
  if(!valid(plan?.scene))return '<p role="alert">La gráfica no está disponible. Vuelve a abrir la pregunta o avisa al docente.</p>';
  const open=plan.usage==='REQUIRED_INPUT'||plan.trigger==='INITIAL';
  return `<details class="function-material" data-testid="question-material" lang="${esc(lang)}" ${open?'open':''}><summary>${esc(plan.title||t[0])}</summary>
   ${plan.content?`<p>${esc(plan.content)}</p>`:''}<div class="function-panels">${plan.scene.panels.map(p=>draw(p,t)).join('')}</div><small>${t[2]}</small></details>`;
 }
 const defaults={
  QUADRATIC:{parameters:{a:1,h:0,k:0},x:{min:-4,max:4,step:1},y:{min:-2,max:6,step:1}},
  LOG:{parameters:{base:2},x:{min:-2,max:6,step:1},y:{min:-5,max:5,step:1}},
  SINE:{parameters:{a:1,omega:1,phi:0,k:0},x:{min:-7,max:7,step:1},y:{min:-3,max:3,step:1}}
 };
 const formulas={QUADRATIC:'Parábola · y = a(x − h)² + k',LOG:'Logarítmica · y = logᵦ(x)',SINE:'Senoidal · y = a sen(ωx + φ) + k'};
 const symbol={omega:'ω',phi:'φ',min:'Mín.',max:'Máx.',step:'Paso'};
 function controls(id,family,p=defaults[family]){
  const inputs=(group,fields)=>`<div class="graph-numbers">${Object.entries(fields).map(([key,v])=>`<label>${group==='p'?'':group+' · '}${symbol[key]||key}<input type="number" step="any" name="graph${id}_${group}_${key}" value="${esc(String(v))}"></label>`).join('')}</div>`;
  return inputs('p',p.parameters)+inputs('x',p.x)+inputs('y',p.y);
 }
 function fields(graph){
  const count=graph?.panels?.length||1;
  return `<label>Presentación ${UI.sel('graphCount',[[1,'Leer una gráfica'],[2,'Comparar dos gráficas A y B']],count)}</label>
  <div class="graph-edit-panels">${['A','B'].map((id,i)=>{
    const p=graph?.panels?.[i],family=defaults[p?.family]?p.family:i?'SINE':'QUADRATIC';
    return `<fieldset class="graph-card" data-key="${id}" ${i>=count?'hidden':''}><legend>Gráfica ${id}</legend>
     <label>Función ${UI.sel('graph'+id,Object.entries(formulas),family)}</label>
     <div class="graph-values">${controls(id,family,p?.parameters&&p.x&&p.y?p:undefined)}</div>
     <label>Descripción accesible<textarea name="graphAlt${id}" rows="2" maxlength="300" placeholder="Describe la forma y la escala sin dar la solución.">${esc(p?.altText||'')}</textarea></label></fieldset>`;
   }).join('')}</div>
   <small>Usa radianes para el seno. Muestra el origen, entre 2 y 24 divisiones y los rasgos que debe leer el estudiante. Las flechas indican continuidad.</small>
   <div class="graph-part" ${count===2?'':'hidden'}>${UI.field('Al proponer con IA',UI.sel('graphTarget',[['','Ambas gráficas'],['A','Solo A · conservar B'],['B','Solo B · conservar A']],' '))}</div>`;
 }
 function read(d){
  const panels=['A','B'].slice(0,Number(d.graphCount)).map(id=>{
   const family=d['graph'+id],base=defaults[family];
   const group=k=>Object.fromEntries(Object.keys(base[k]).map(key=>{
    const v=d[`graph${id}_${k==='parameters'?'p':k}_${key}`];
    return [key,v==null||v===''?NaN:Number(v)];
   }));
   return {id,family,parameters:group('parameters'),x:group('x'),y:group('y'),altText:(d['graphAlt'+id]||'').trim()};
  });
  return {version:1,panels};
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
   if(target?.name==='supportType')form.elements.supportUsage.value='REQUIRED_INPUT';
   if(form.elements.supportUsage.value==='REQUIRED_INPUT')form.elements.supportTrigger.value='INITIAL';
   const second=form.elements.graphCount.value==='2';
   box.querySelector('[data-key="B"]').hidden=!second;
   box.querySelector('.graph-part').hidden=!second;
   if(target&&/^graph[AB]$/.test(target.name))target.closest('fieldset').querySelector('.graph-values').innerHTML=controls(target.name.slice(-1),target.value);
  }
 }
 async function preview(form,plan,language){
  const key=JSON.stringify(plan.graph);
  if(form.graphPreview?.key!==key){
   const promise=App.api.post('/api/v1/authoring/visual-preview',{graph:plan.graph},{timeout:10000});
   form.graphPreview={key,promise};
  }
  try{
   const {scene}=await form.graphPreview.promise;
   if(!valid(scene))throw new Error('Revisa la gráfica.');
   return render({...plan,scene,trigger:'INITIAL'},language);
  }catch(error){
   if(form.graphPreview?.key===key)form.graphPreview=null;
   const detail=error.raw?.issues?.[0]?.message||error.errors?.[0]?.message;
   throw new Error(detail||error.message||'Revisa los ejes y parámetros.');
  }
 }
 UI.graph={valid,render,fields,read,update,preview};
})();
