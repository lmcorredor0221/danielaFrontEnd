/* Lecturas públicas y de solo presentación compartidas por las vistas de talleres. */
(function(root,factory){
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 if(root.App)root.App.workshopPresentation=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
 const own=(value,key)=>Object.prototype.hasOwnProperty.call(value||{},key);
 const idsOf=value=>Array.isArray(value)&&value.every(id=>typeof id==='string')
  ?[...new Set(value.map(id=>id.trim()).filter(Boolean))]:null;
 const sameIds=(left,right)=>left.length===right.length&&left.every(id=>right.includes(id));

 function competencySelection(config){
  const cfg=config&&typeof config==='object'?config:{};
  const hasCanonical=own(cfg,'competencyIds'),hasLegacy=own(cfg,'compIds');
  const canonical=idsOf(cfg.competencyIds),legacy=idsOf(cfg.compIds);
  const ids=hasCanonical?(canonical||[]):(legacy||[]);
  return {ids,source:hasCanonical?'competencyIds':hasLegacy?'compIds':'none',
   conflict:!!(hasCanonical&&hasLegacy&&canonical&&legacy&&!sameIds(canonical,legacy)),
   invalidCanonical:hasCanonical&&!canonical,invalidLegacy:hasLegacy&&!legacy};
 }

 // A published workshop may declare its curriculum only on individual questions.
 // Resolve those references against its own snapshot, never the active editor.
 function publishedCurriculum(config){
  const list=value=>Array.isArray(value)?value:[];
  const items=list(config?.phases).flatMap(phase=>list(phase?.items));
  const refs=key=>[...new Set(items.flatMap(item=>idsOf(item?.curriculum?.[key])||[]))];
  const catalog=config?.contextSnapshot?.curriculum;
  const labels=(collection,ids,field,separator,keepId=false)=>{
   const byId=new Map(list(catalog?.[collection]).map(row=>[row?.id,row?.[field]]));
   return ids.map(id=>byId.get(id)||(keepId?id:'')).filter(Boolean).join(separator);
  };
  const selection=competencySelection(config);
  if(selection.source==='none'){
   selection.ids=refs('competencyIds');
   if(selection.ids.length)selection.source='items';
  }
  return {selection,
   competencies:labels('competencies',selection.ids,'name',', ',true),
   objective:labels('learningObjectives',refs('learningObjectiveIds'),'text',' '),
   concepts:labels('concepts',refs('conceptIds'),'name',', '),
   achievement:labels('curriculumCriteria',refs('curriculumCriterionIds'),'text',' ')
  };
 }

 function contexts(entries,options={}){
  const rows=Array.isArray(entries)?entries:[];
  const complete=options.completed===true;
  const activeIndex=Number.isInteger(options.activeIndex)?options.activeIndex:-1;
  const visibleThrough=complete?rows.length-1:activeIndex;
  const groups=new Map();
  rows.forEach((row,index)=>{
   if(index>visibleThrough)return;
   const item=row?.item||{},text=typeof item.scenario==='string'?item.scenario.trim():'';
   if(!text)return;
   let group=groups.get(text);
   if(!group){
    const stableId=typeof item.id==='string'&&item.id.trim()?`item:${item.id}`:`position:${row.pi??0}:${row.ii??index}`;
    group={id:stableId,text,references:[],firstIndex:index,isCurrent:false};groups.set(text,group);
   }
   const itemId=typeof item.id==='string'&&item.id.trim()?item.id:null;
   const phase=String(row.phase||`Fase ${(row.pi??0)+1}`);
   const questionNumber=Number.isInteger(row.ii)?row.ii+1:index+1;
   group.references.push({itemId,index,phaseIndex:Number.isInteger(row.pi)?row.pi:null,itemIndex:Number.isInteger(row.ii)?row.ii:null,
    label:`${phase} · Pregunta ${questionNumber}`});
   if(!complete&&index===activeIndex)group.isCurrent=true;
  });
  const all=[...groups.values()];
  const active=complete?null:all.find(group=>group.isCurrent)||null;
  return {active,groups:all.filter(group=>group!==active),all,hasCases:all.length>0,completed:complete};
 }

 function contextForQuestion(entries,message,model){
  const rows=Array.isArray(entries)?entries:[],msg=message&&typeof message==='object'?message:{};
  let index=-1;
  if(typeof msg.itemId==='string'&&msg.itemId.trim())index=rows.findIndex(row=>row?.item?.id===msg.itemId);
  if(index<0&&Number.isInteger(msg.phaseIndex)&&Number.isInteger(msg.itemIndex))index=rows.findIndex(row=>row?.pi===msg.phaseIndex&&row?.ii===msg.itemIndex);
  if(index<0){
   const question=String(msg.t||'').trim();
   if(question){
    const matches=rows.map((row,rowIndex)=>({row,rowIndex})).filter(({row})=>String(row?.item?.q||row?.item?.question||row?.item?.prompt||'').trim()===question);
    if(matches.length===1)index=matches[0].rowIndex;
   }
  }
  if(index<0)return null;
  const row=rows[index],itemId=typeof row?.item?.id==='string'&&row.item.id.trim()?row.item.id:null;
  const group=(model?.all||[]).find(candidate=>candidate.references.some(ref=>itemId?ref.itemId===itemId:ref.index===index))||null;
  const reference=group?.references.find(ref=>itemId?ref.itemId===itemId:ref.index===index)||null;
  return {row,index,group,reference};
 }

 return {competencySelection,publishedCurriculum,contexts,contextForQuestion};
});
