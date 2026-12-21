const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, '../js/views/estudiante/tutor.js'), 'utf8');

function fixture() {
  const rows = new Map(), state = {}, scope = { id:'physics', name:'Física', offeringId:'of1', enrollmentId:'en1', canInteract:true };
  const server = {
    get:key=>rows.get(key)||{status:'idle'},
    set:(key,data)=>rows.set(key,{status:'success',data}),
    loading:key=>rows.set(key,{...server.get(key),status:'loading'}),
    error:(_,err)=>{ throw err; }
  };
  let offering = 'of1';
  server.set('student-tutor-subjects',{subjects:[scope,{...scope,offeringId:'of2',enrollmentId:'en2',canInteract:false,conversationId:'old',tutorId:'t'}]});
  const messages = [
    {role:'student',content:'¿Qué hago?',referencedSources:['Ignoring student attribution']},
    {role:'assistant',content:'Primera respuesta',referencedSources:['Libro A',null,'','Libro B']},
    {role:'assistant',content:'Sin metadatos'},
    {role:'assistant',content:'Dato inválido',referencedSources:'Libro C'}
  ];
  const App = {
    store:{server,save(){},scopedKey:(name,o)=>o?name+':'+o.offeringId:name},
    S:()=>state,me:()=>({id:'s',name:'Alba'}),parse:()=>({subparam:offering}),
    reg:(_,__,v)=>{App.view=v;},act(){},refresh(){},
    api:{get:async url=>{
      if(url.includes('/tutors?'))return {tutors:[{id:'t',isDefault:true}]};
      if(url.includes('/turns?'))return {turns:[]};
      assert.ok(url.includes('offeringId='+offering));
      return {subject:scope,tutor:{id:'t'},conversationId:offering==='of1'?'now':'old',
        sources:[{title:'Material no citado'}],messages:offering==='of1'?messages:[{role:'assistant',content:'Histórico'}]};
    }}
  };
  vm.runInNewContext(source,{App,U:{esc:String,uid:()=>1},URLSearchParams,document:{addEventListener(){}}});
  return async id=>{
    offering=id;
    App.view.mount('physics');
    await new Promise(resolve=>setImmediate(resolve));
    return JSON.parse(JSON.stringify(state.subjectTutoringSessions.find(s=>s.offeringId===id).log));
  };
}

test('history shows only cited titles attached to the individual assistant message',async ()=>{
  const open=fixture();
  const current=await open('of1');
  assert.deepEqual(current.map(m=>m.sources),[[],['Libro A','Libro B'],[],[]]);
  assert.equal(current[2].t,'Sin metadatos');
  const previous=await open('of2');
  assert.deepEqual(previous.map(m=>m.sources),[[]]);
  assert.deepEqual(await open('of1'),current);
});
