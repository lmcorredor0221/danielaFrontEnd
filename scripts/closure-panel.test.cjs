const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const App={act(){}};
vm.runInNewContext(fs.readFileSync(require.resolve('../js/views/docente/closure-panel.js'),'utf8'),{
 App,U:{esc:value=>String(value).replaceAll('<','&lt;').replaceAll('"','&quot;')}
});
const group=[{id:'s',name:'Ana <b>'}];
const source={student:'s',session:'ss',seq:1,item:'q',criterion:'k',number:1,canValidate:true,originalStatus:'ACTIVE',
 name:'Interpreta las fuentes',title:'Historia <8>',score:3.5};
function render(row){
 return App.closurePanel.render({recoveries:[row,{...source,student:'hidden',title:'Oculto'}]}, {},group);
}
test('Solo ofrece validación para el criterio visible y conserva el régimen del histórico',()=>{
 const view=render(source);
 assert.match(view,/data-operation="verify"/);
 assert.match(view,/política original/);
 assert.doesNotMatch(view,/name="ratio"|Oculto|<8>|<b> ·/);
 assert.equal(App.closurePanel.render({}, {},group),'');
 assert.equal(App.closurePanel.button({recoveries:[source]},'s','criteria','otro'),'');
 assert.match(App.closurePanel.button({recoveries:[source]},'s','criteria','k'),/Validar en clase/);
 const closed={...source,originalStatus:'COMPLETED',at:30};
 const old={...source,at:10};
 assert.match(App.closurePanel.button({recoveries:[old,closed]},'s','criteria','k'),/data-index="1">Ver cierre/);
 assert.match(App.closurePanel.button({recoveries:[closed,{...source,at:40}]},'s','criteria','k'),/Validar en clase/);
});
test('Distingue la práctica asistida de la validación, aprobación y reversión',()=>{
 const row={...source,practice:{correct:true,helps:3},record:{mode:'teacher',before:3.5,base:3.5,target:3.75,minimum:1,
  state:'proposed',steps:[{item:'q',closed:true,eligible:true,verified:1,evidence:[{origin:'class',outcome:'verified',task:'<script>',key:'x',at:1,ratio:9000}]}]}};
 const pending=render(row);
 assert.match(pending,/Acierto con 3 pistas/);
 row.practice.helps=1;
 assert.match(render(row),/Acierto con 1 pista\./);
 const noGaps=render({...row,record:{...row.record,state:'check',steps:[]}});
 assert.doesNotMatch(noGaps,/0 de 0 brechas/);
 assert.match(noGaps,/Sin brechas atribuidas/);
 assert.match(pending,/data-operation="approve"/);
 assert.match(pending,/data-operation="withdraw"/);
 assert.doesNotMatch(pending,/<script>|data-operation="reverse"/);
 row.record.state='applied';
 const applied=render(row);
 assert.match(applied,/data-operation="reverse"/);
 assert.doesNotMatch(applied,/data-operation="withdraw"|data-operation="approve"/);
});
