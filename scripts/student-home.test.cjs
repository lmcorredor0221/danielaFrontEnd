const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'../js/views/estudiante/home.js'),'utf8');
function fixture(get){
  const actions={},session={tenantId:'a',userId:'u'},db=new Map();
  const server={
    get:key=>db.get(key)||{status:'idle'},
    set:(key,data)=>db.set(key,{status:'success',data}),
    loading:key=>db.set(key,{...server.get(key),status:'loading'}),
    error:(key,error)=>db.set(key,{...server.get(key),status:'error',error})
  };
  const App={S:()=>({session}),api:{get},store:{server},refresh(){},reg:(role,key,view)=>{App.view=view},act:(key,fn)=>{actions[key]=fn}};
  vm.runInNewContext(src,{App,U:{esc:String},URLSearchParams});
  assert.equal(App.view.mountOnChange,true);
  return {session,state:()=>server.get('student_assignments_'+session.tenantId+'_'+session.userId),
          enter:async()=>{App.view.mount();await new Promise(resolve=>setImmediate(resolve))},
          more:cursor=>actions.studentAssignmentsMore({dataset:{cursor}}),retry:actions.studentAssignmentsRetry};
}
const response=(rows,next)=>({assignments:rows,page:{hasMore:!!next,nextCursor:next}});
test('re-entering refreshes all loaded pages with new cursors and deduplicates assignments',async()=>{
  let phase=0;
  const calls=[];
  const f=fixture(async url=>{
    const c=new URL(url,'http://localhost').searchParams.get('cursor');
    calls.push(c);
    if(c)return response([{assignment_id:19},{assignment_id:20,session_status:phase?'COMPLETED':'ACTIVE'}]);
    return response(Array.from({length:20},(_,i)=>({assignment_id:i})),phase?'new':'old');
  });
  await f.enter();await f.more('old');phase=1;await f.enter();
  assert.deepEqual(calls,[null,'old',null,'new']);
  assert.equal(f.state().data.assignments.length,21);
  assert.equal(f.state().data.assignments[20].session_status,'COMPLETED');
});
test('late responses cannot replace a newer status or cross identities',async()=>{
  let old;let n=0;
  const f=fixture(()=>++n===1?new Promise(r=>{old=r}):response([{assignment_id:1,session_status:'PAUSED'}]));
  await f.enter();await f.enter();old(response([]));await new Promise(r=>setImmediate(r));
  assert.equal(f.state().data.assignments[0].session_status,'PAUSED');
  n=0;await f.enter();f.session.userId='next';old(response([{assignment_id:7}]));
  await new Promise(r=>setImmediate(r));assert.equal(f.state().status,'idle');
  f.session.userId='u';assert.equal(f.state().data.assignments[0].session_status,'PAUSED');
});
test('invalid list is not empty success and can be retried',async()=>{
  let failed=false;
  const f=fixture(()=>failed?response([]):{});
  await f.enter();assert.equal(f.state().status,'error');
  failed=true;await f.retry();assert.equal(f.state().status,'success');
});
