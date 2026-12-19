const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const settings={h1:85,h2:70,h3:50,target:75,urgent:40,minimum:3,freq:2,window:5,autonomy:50,
 early:'tutor',basic:'tutor',priority:'both',verify:'workshop',closure:1,group:2,prevalence:20};
const row={axis:'criteria',id:'r',name:'Criterio <1>',studentId:'a',n:3,total:3,attempts:2,counts:[1,1,1,0,0],
 points:255,ok:3,errors:0,assisted:2,state:'Verificar autonomía',action:'workshop',retired:0,
 evidence:[0,1,2].map((category,i)=>({category,assignmentId:i===2?'w2':'w1',itemId:String(i),criterion:'r'}))};
function fixture(changes={},policy={}){
 const r={...row,...changes};
 const data={mastery:{settings:{...settings,...policy},rows:[r]},students:[{id:'a',name:'Ana <b>'}],focuses:[],
  cuts:[{id:'c1',name:'Corte 1'}],periodQuestions:[{assignmentId:'w2',itemId:'2',title:'Origen',cutId:'c1',number:2}],
  learningMap:{questions:[{assignmentId:'w1',itemId:'0',title:'Título <q>',number:1}]}};
 const handlers={},target={hidden:true,cells:[{}]};
 const App={act:(key,fn)=>handlers[key]=fn,reg(){},groupDiagnosis:{current:()=>({data})}};
 const ctx=vm.createContext({App,U:{esc:s=>String(s).replaceAll('<','&lt;')},document:{addEventListener(){},getElementById:()=>target}});
 for(const path of ['shared/mastery','docente/mastery-explanation'])
  vm.runInContext(fs.readFileSync(require.resolve('../js/views/'+path+'.js'),'utf8'),ctx);
 const guide=App.masteryExplanation.guide(data,[r]);
 const button={dataset:{row:'0'},getAttribute:()=>'mx-row-0',setAttribute(k,v){this[k]=v}};
 handlers.mxToggle(button);
 assert.equal(button['aria-expanded'],'true');
 assert.equal(target.hidden,false);
 const detail=target.cells[0].innerHTML;
 assert.ok(guide.includes(detail));
 handlers.mxToggle(button);
 assert.equal(button['aria-expanded'],'false');
 assert.equal(target.hidden,true);
 return {guide,detail};
}
test('El ejemplo del mapa y la fila distinguen aciertos, autonomía y dominio, sin exponer HTML',()=>{
 const {guide,detail}=fixture();
 assert.match(detail,/1 × 100 \+ 1 × 85 \+ 1 × 70\) ÷ 3 = 255 ÷ 3/);
 assert.match(detail,/85 %/);
 assert.match(detail,/3 de 3 · 100 %/);
 assert.match(detail,/1 de 3 · 33,3 %/);
 assert.match(detail,/Taller de refuerzo/);
 assert.match(detail,/Título &lt;q> · P1/);
 assert.match(detail,/Corte 1 · Origen · P2/);
 assert.match(detail,/Taller del periodo/);
 assert.match(guide,/Ana &lt;b>/);
 assert.doesNotMatch(guide,/Criterio <1>|Título <q>|Ana <b>/);
});
test('Respeta pesos, umbrales y acciones de la política efectiva, incluida la revisión docente',()=>{
 const {guide,detail}=fixture({points:243,action:'review'},{h1:80,h2:63,h3:30,window:7,target:81,urgent:37,
  autonomy:55,basic:'workshop',priority:'tutor',verify:'review',closure:2});
 for(const expected of ['7 últimas preguntas','81 %','37 %','55 %','30 pts','2 preguntas de verificación',
  'Brecha focal</strong> · Taller de refuerzo','Brecha prioritaria</strong> · Tutor de refuerzo',
  'Verificar autonomía</strong> · Revisión docente'])assert.ok(guide.includes(expected),expected);
 assert.match(detail,/1 × 80 \+ 1 × 63/);
 assert.doesNotMatch(detail,/mx-action|85 %/);
});
test('Distingue prioridad por verificación fallida de la prioridad por dominio bajo',()=>{
 const errors={counts:[2,0,0,0,2],n:4,total:4,ok:2,points:200,errors:2,assisted:0,
  state:'Brecha prioritaria',action:'both',evidence:[0,0,4,4].map((category,i)=>({category,criterion:'r',failed:i===2}))};
 const failed=fixture(errors).detail;
 assert.match(failed,/falló la verificación/);
 assert.match(failed,/Tutor y después taller/);
 assert.match(failed,/2 × 0\) ÷ 4/);
 const low=fixture({...errors,n:3,total:3,ok:1,points:100,counts:[1,0,0,0,2],
  evidence:errors.evidence.slice(1).map(x=>({...x,failed:false}))}).detail;
 assert.match(low,/33,3 %/);
 assert.match(low,/por debajo del 40 %/);
 assert.doesNotMatch(low,/falló la verificación/);
});
test('Sin evidencia o con brecha cerrada no muestra un dominio de cero ni propone otro apoyo',()=>{
 for(const state of ['Sin evidencia','Superada']){
  const {detail}=fixture({state,n:0,points:0,counts:[0,0,0,0,0],ok:0,attempts:0,action:'review',evidence:[],retired:state==='Superada'?3:0});
  assert.doesNotMatch(detail,/mx-equation|mx-action|NaN|0 %/);
  assert.match(detail,state==='Superada'?/retiradas por cierre de brechas · 3/:/no hay respuestas válidas/);
 }
});
test('La evidencia escasa y el seguimiento se explican sin abrir otra brecha',()=>{
 const limited={counts:[0,0,0,0,2],points:0,n:2,ok:0,errors:2,evidence:[{category:4},{category:4}]};
 const early=fixture({...limited,state:'Apoyo preventivo',action:'tutor'}).detail;
 assert.match(early,/Se necesitan al menos 3 preguntas/);
 assert.match(early,/Sin aciertos/);
 assert.match(early,/Tutor de refuerzo/);
 const tracking=fixture({...limited,state:'En seguimiento',action:'review'}).detail;
 assert.match(tracking,/refuerzo en curso/);
 assert.doesNotMatch(tracking,/mx-action/);
});
