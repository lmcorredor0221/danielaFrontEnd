const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync(require.resolve('../js/views/docente/group-diagnosis.js'),'utf8');
const mapSource=fs.readFileSync(require.resolve('../js/views/docente/learning-map.js'),'utf8');
const sec={id:'s',subjectId:'c',periodId:'year'};
const skill={id:'comp',name:'Explaining mechanisms'};
const links={competencies:[skill],criteria:[{id:'r',name:'Justify a prediction'}],
 concepts:[{id:'c',name:'Food webs'}],objectives:[{id:'o',name:'Predict population changes'}]};
const people=[
 {id:'s1',name:'Tomás',levels:[{...skill,level:0,independent:0,assisted:2}]},
 {id:'s2',name:'Lucía',levels:[{...skill,level:null,independent:0,assisted:0}]}
];
const sources=['a','b'].map((assignmentId,i)=>({assignmentId,title:'Taller '+i,itemId:'q2',number:2,version:1,language:'en',question:'Explain '+i}));
const focus={state:'autonomy',id:'f',count:1,denominator:2,links,sources,repeated:true,refs:sources.map(i=>({
 studentId:'s1',helps:2,level:1,evaluationId:'e-'+i.assignmentId,assignmentId:i.assignmentId,itemId:'q2'
}))};
const data={sectionId:'s',asOf:1,students:people,cuts:[],counts:{evaluated:1,affected:1,ongoing:0},focuses:[focus]};
function fixture(response=data){
 const acts={},resources=new Map();
 const App={ui:{f:{}},act:(name,fn)=>acts[name]=fn,q:{sectionOfTeacher:()=>sec},refresh(){},
  api:{get:async()=>response},parse:()=>({key:'group'}),
  store:{scopedKey:()=>sec.id,server:{get:k=>resources.get(k)||{status:'idle'},loading(){},
   set:(k,d)=>resources.set(k,{status:'success',data:d}),error:(k,err)=>resources.set(k,{status:'error',error:err})}}};
 const UI={btn:label=>label,sel:()=>'',callout:msg=>msg,empty:msg=>msg,loading:()=>''};
 vm.runInNewContext(mapSource+'\n'+source,{App,UI,U:{esc:s=>String(s).replaceAll('<','&lt;')},URLSearchParams,document:{getElementById:()=>null}});
 return {load:()=>App.groupDiagnosis.load(sec),render:()=>App.groupDiagnosis.render(sec),acts};
}
test('El perfil vigente, el nivel de la evaluación y la falta de evidencia conservan su significado',async()=>{
 const {load,render,acts}=fixture();await load();const first=render();
 assert.match(first,/1 foco de intervención/);
 assert.match(first,/1\/3 en este taller/);
 assert.match(first,/0\/3<\/b> en la competencia/);
 assert.match(first,/Sin evidencia/);
 assert.match(first,/Explain 0/);
 acts.dgSource({value:'1'});
 assert.match(render(),/Explain 1/);
 acts.dgDimension({dataset:{key:'objectives'}});
 assert.match(render(),/<h4>Predict population changes/);
 acts.dgSearch({value:'lucia'});
 const filtered=render();
 assert.ok(filtered.includes('Lucía')&&!filtered.includes('Tomás'));
});
test('El umbral y los fallos de carga nunca se presentan como ausencia de brechas',async()=>{
 for(const response of [{sectionId:'s',isSuppressed:true},{sectionId:'otra',...{students:[],focuses:[]}}]){
  const {load,render}=fixture(response);await load();const result=render();
  assert.doesNotMatch(result,/Sin brechas|Tomás/);
  assert.match(result,/umbral institucional|Reintentar/);
 }
});

function withMap(){
 const rows=Object.entries(links).map(([axis,[entry]])=>({...entry,axis,questions:[0,1],expected:4,closed:4,
  distribution:axis==='competencies'?[0,0,0,1,1]:[1,1,0,0]}));
 rows.push({...rows.find(r=>r.axis==='criteria'),id:'another',distribution:[2,0,0,0]});
 return {...data,learningMap:{rows,questions:sources}};
}
test('El mapa correlaciona por ID aunque los textos coincidan. Seleccionar limpia filtros y no arrastra nombres de otra fila.',async()=>{
 const {load,render,acts}=fixture(withMap());
 await load();
 assert.match(render(),/Mapa de aprendizaje/);
 acts.dgSearch({value:'Lucia'});
 acts.dgDimension({dataset:{key:'criteria'}});
 acts.dgMapPick({dataset:{index:'1'}});
 const detail=()=>render().split('id="dg-individual"')[1].split('id="dg-matrix"')[0];
 assert.match(detail(),/Tomás/);
 assert.match(detail(),/Restaurar filtros/);
 acts.dgMapPick({dataset:{index:'4'}});
 assert.doesNotMatch(detail(),/Tomás/);
 assert.match(detail(),/Sin brechas registradas/);
 acts.dgOrder({value:'high'});
 assert.match(detail(),/Sin brechas registradas/);
 acts.dgRestore();
 assert.doesNotMatch(render(),/Tomás/);
});

test('Una competencia con focos solapados conserva el total único y las dos intervenciones',async()=>{
 const input=withMap();
 input.focuses=[focus,{...focus,id:'g',state:'understanding',common:true,count:2,
  refs:[focus.refs[0],{...focus.refs[0],studentId:'s2'}]}];
 const {load,render,acts}=fixture(input);await load();
 const html=render();
 assert.match(html,/2 estudiantes con necesidad de apoyo/);
 assert.match(html,/2 focos/);
 assert.match(html,/Grupal · 2/);
 assert.match(html,/\+ individual/);
 acts.dgMapAll();
 assert.match(render(),/Todos los focos del grupo/);
});
