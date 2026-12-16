const test=require('node:test');
const assert=require('node:assert/strict');
const {publishedCurriculum}=require('../js/core/workshop-presentation.js');
const config={
 phases:[{items:[{curriculum:{competencyIds:['a',' b '],learningObjectiveIds:['o'],conceptIds:['x'],curriculumCriterionIds:['k']}}]},
  {items:[null,{curriculum:{competencyIds:['b'],criterionIds:['rubric']}}]}],
 contextSnapshot:{curriculum:{
  competencies:[{id:'a',name:'Skill A'},{id:'b',name:'Skill B'}],
  learningObjectives:[{id:'o',text:'Explain the cause.'},{id:'unused',text:'Unrelated'}],
  concepts:[{id:'x',name:'Osmosis'}],curriculumCriteria:[{id:'k',text:'Explain net flow.'},{id:'rubric',text:'Unrelated'}]
 }}
};
test('published view resolves only the question references in the frozen curriculum',()=>{
 const before=JSON.stringify(config),view=publishedCurriculum(config);
 assert.deepEqual(view.selection.ids,['a','b']);
 assert.equal(view.objective,'Explain the cause.');
 assert.equal(view.competencies,'Skill A, Skill B');
 assert.equal(view.concepts,'Osmosis');
 assert.equal(view.achievement,'Explain net flow.');
 assert.equal(JSON.stringify(config),before);
});
test('explicit selections and diagnostics win, including empty or invalid headers',()=>{
 assert.deepEqual(publishedCurriculum({...config,compIds:[]}).selection.ids,[]);
 const conflict=publishedCurriculum({...config,competencyIds:['a'],compIds:['b']}).selection;
 assert.deepEqual(conflict.ids,['a']);
 assert.equal(conflict.conflict,true);
 assert.equal(publishedCurriculum({...config,competencyIds:'bad'}).selection.invalidCanonical,true);
 assert.deepEqual(publishedCurriculum({phases:[{},null]}).selection.ids,[]);
});
