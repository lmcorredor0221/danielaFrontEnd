/* Teacher-only projection. A workshop focus is never a default assignment. */
(()=>{
 const e=U.esc, creator=()=>App.S().creator;
 const families=[
  ['competencyIds','competencies','Competencias','Competencia'],
  ['conceptIds','concepts','Conceptos','Concepto'],
  ['learningObjectiveIds','objectives','Objetivos','Objetivo'],
  ['curriculumCriterionIds','criteria','Criterios de logro','Criterio de logro']
 ];
 const ids=a=>[...new Set(Array.isArray(a)?a.filter(Boolean):[])];
 const byFamily=get=>Object.fromEntries(families.map(([k,group])=>[k,get(k,group)]));
 const focus=cfg=>byFamily(k=>ids(cfg.curriculumFocus?.[k]??(k==='competencyIds'?cfg.compIds??cfg.competencyIds:[])));
 const keysOf=links=>families.flatMap(([k])=>ids(links?.[k]).map(id=>k+':'+id));
 const same=(a,b)=>JSON.stringify(keysOf(a).sort())===JSON.stringify(keysOf(b).sort());
 const title=row=>row?.text||row?.name||row?.label||'';
 const stem=it=>String(it.question||it.q||it.prompt||'').trim();
 const all=cfg=>(cfg.phases||[]).flatMap((phase,pi)=>(phase.items||[]).map((item,ii)=>({item,pi,ii})));
 const mismatch=item=>Boolean(item.activityPlan?.curriculum&&!same(item.activityPlan.curriculum,item.curriculum));
 const invalid=item=>!stem(item)||Boolean(item.curriculumReview)||mismatch(item);
 function mark(item,reason='Enunciado modificado'){
  delete item.proposedCurriculum;
  if(keysOf(item.curriculum).length)item.curriculumReview=reason;
 }
 function project(cfg,context){
  const index=new Map(),selected=new Set(keysOf(focus(cfg))),questions=all(cfg);
  for(const [key,group,label,singular] of families){
   for(const row of context?.[group]||[])index.set(key+':'+row.id,{key,id:row.id,label,singular,name:title(row)});
  }
  const rows=new Map();
  const include=ref=>{
   if(index.has(ref)&&!rows.has(ref))rows.set(ref,{...index.get(ref),ref,outside:!selected.has(ref),count:0});
  };
  selected.forEach(include);
  questions.forEach((q,i)=>{
   q.number=i+1;
   q.links=new Set(keysOf(q.item.curriculum));
   q.proposals=new Set(keysOf(q.item.proposedCurriculum).filter(ref=>index.has(ref)&&!q.links.has(ref)));
   q.links.forEach(include);
   q.pending=invalid(q.item);
   q.unknown=[...q.links].some(ref=>!index.has(ref));
   q.outside=[...q.links].some(ref=>!selected.has(ref));
   if(!q.pending)q.links.forEach(ref=>{if(rows.has(ref)&&selected.has(ref))rows.get(ref).count++});
  });
  const list=[...index.keys()].filter(key=>rows.has(key)).map(key=>rows.get(key)),active=list.filter(r=>!r.outside);
  return {index,selected,questions,rows:list,active,unknown:[...selected].some(k=>!index.has(k))||questions.some(q=>q.unknown),
   gaps:active.filter(r=>!r.count).length,repeated:active.filter(r=>r.count>=2).length};
 }
 function summary(model,pi,ii){
  const q=model.questions.find(x=>x.pi===pi&&x.ii===ii);
  const refs=[...q.links].map(k=>model.index.get(k)).filter(Boolean);
  const best=refs.find(r=>r.key==='learningObjectiveIds')||refs[0];
  const state=q.unknown?'Sin verificar':q.proposals.size||q.pending&&q.links.size||q.outside||mismatch(q.item)?'Por revisar':best?'Vinculada':'Sin asignar';
  const label=best?best.name+(refs.length>1?' · +'+(refs.length-1):''):model.active.length?'Elige qué se observa en esta pregunta':'Define los aprendizajes del taller cuando quieras';
  return `<div class="d7-align" data-testid="curriculum-summary-${pi}-${ii}"><div><small>${best?.singular||'Programa'} · ${state}</small><div>${e(label)}</div></div>
   <button class="btn btn-sm btn-sec" data-act="crAlign" data-pi="${pi}" data-ii="${ii}">Revisar vínculos</button></div>`;
 }
 const getModel=()=>project(creator().cfg,App.authoringCurriculumCatalog());
 function matrix(m=getModel()){
  const filter=App.ui.f.crCoverageFilter??(m.active.some(r=>r.key==='conceptIds')?'conceptIds':'all');
  const options=[['all','Todos'],...families.map(([k,,l])=>[k,l]),['gap','Sin cubrir · '+m.gaps],['repeat','Reiterados · '+m.repeated]];
  const rows=m.rows.filter(r=>filter==='all'||filter===r.key||!r.outside&&(filter==='gap'&&!r.count||filter==='repeat'&&r.count>=2));
  const attrs=q=>`data-act="crAlign" data-pi="${q.pi}" data-ii="${q.ii}"`;
  return `<section class="d7-matrix" data-testid="coverage-matrix" aria-labelledby="coverage-title">
   <div class="d7-row"><div class="grow"><small>Revisión del programa</small><h2 id="coverage-title" tabindex="-1">Cobertura pedagógica</h2></div>
   <button class="btn btn-sec" data-act="crProgram">Ajustar programa</button></div>
   <p>${m.active.length-m.gaps} de ${m.active.length} aprendizajes con evidencia vinculada · ${m.questions.length} preguntas. La cobertura orienta la revisión y no modifica la nota.</p>
   ${m.unknown?'<p role="status" class="callout warn">Hay vínculos sin verificar. Comprueba los permisos y el programa de esta sección.</p>':''}
   <div class="d7-filters" role="group" aria-label="Filtrar aprendizajes">${options.map(([key,label])=>`<button data-act="crFilterCoverage" data-filter="${key}" aria-pressed="${filter===key}">${label}</button>`).join('')}</div>
   ${rows.length?`<div class="d7-scroll" role="region" tabindex="0" aria-label="Matriz de cobertura pedagógica por pregunta"><table><thead><tr><th scope="col">Aprendizaje</th>${m.questions.map(q=>`<th scope="col"><button ${attrs(q)} title="${e(stem(q.item))}" aria-label="Revisar P${q.number}">P${q.number}</button></th>`).join('')}<th scope="col">Total</th></tr></thead>
   <tbody>${rows.map(r=>`<tr><th scope="row"><small>${r.singular}${r.outside?' · Fuera del foco':''}</small>${e(r.name)}</th>${m.questions.map(q=>{
    const code=q.proposals.has(r.ref)?'?':!q.links.has(r.ref)?'—':q.pending||r.outside?'?':'✓';
    const meaning=code==='—'?'sin vínculo':code==='?'?'por revisar':'vigente';
    return `<td><button ${attrs(q)} data-ref="${e(r.ref)}" data-state="${meaning}" aria-label="P${q.number} · ${e(r.name)} · ${meaning}">${code}</button></td>`;
   }).join('')}<td><strong>${r.outside?'—':r.count}</strong></td></tr>`).join('')}</tbody></table></div>`:
   `<p class="d7-empty" role="status">${!m.active.length?'Selecciona aprendizajes en Programa para empezar.':'No hay aprendizajes en este filtro.'}</p>`}
   <p class="mut">✓ Vigente &nbsp; · &nbsp; — Sin vínculo &nbsp; · &nbsp; ? Por revisar. Pulsa una celda o el número de pregunta para corregir. Practicar más de una vez puede ser intencional.</p>
   </section>`;
 }
 App.act('crFilterCoverage',el=>{
  App.ui.f.crCoverageFilter=el.dataset.filter;
  el.closest('.d7-matrix').outerHTML=matrix();
  document.querySelector('.d7-filters [aria-pressed="true"]')?.focus({preventScroll:true});
 });
 function restore(el){
  const attrs=['act','pi','ii','ref'].map(k=>el.dataset[k]===undefined?'':`[data-${k}="${CSS.escape(el.dataset[k])}"]`).join('');
  const scroll=el.closest('.d7-scroll'),x=scroll?.scrollLeft,y=scroll?.scrollTop,top=window.scrollY,viewY=document.getElementById('view')?.scrollTop;
  return ()=>requestAnimationFrame(()=>{
   const box=document.querySelector('.d7-scroll');
   if(scroll&&box){box.scrollLeft=x;box.scrollTop=y}
   const target=el.isConnected?el:document.querySelector(attrs)||document.querySelector('.d7-filters [aria-pressed=true]');
   if(target){target.focus({preventScroll:true});window.scrollTo(0,top);const view=document.getElementById('view');if(view&&viewY!=null)view.scrollTop=viewY;if(!el.isConnected&&scroll&&!box?.contains(target))target.scrollIntoView({block:'nearest'})}
  });
 }
 function commit(c,change){
  App.mutate(()=>{
   change();
   c.previewSession=null;c.sandbox=null;
   App.ui.f.crDirty=true;
  });
 }
 function setQuestion(item,next,sync){
  const previous=item.curriculum||{};
  const rubricChanged=JSON.stringify(ids(previous.criterionIds).sort())!==JSON.stringify(ids(next.criterionIds).sort());
  const changed=!same(previous,next)||rubricChanged;
  if(changed)item.curriculum={...previous,...next};
  if(sync&&item.activityPlan){
   item.activityPlan.curriculum={...item.activityPlan.curriculum,...byFamily(k=>[...next[k]])};
   if(rubricChanged)item.activityPlan.criterionIds=[...next.criterionIds];
  }
  if((changed||sync)&&item.assessmentSpec){
   item.assessmentSpecNeedsReview={spec:structuredClone(item.assessmentSpec),reason:'Cambió la alineación. Revisa la evaluación anterior.'};
   delete item.assessmentSpec;
  }
  delete item.curriculumReview;
  delete item.proposedCurriculum;
 }
 const choices=(form,k)=>[...form.querySelectorAll('input[name="'+k+'"]:checked')].map(node=>node.value);
 function wirePicker(form,m,selected,item){
  const fields=[...form.querySelectorAll('[data-choice]')];
  const refresh=()=>{
   const term=form.querySelector('[data-search]').value.trim().toLowerCase();
   const more=form.querySelector('[data-expand]');
   fields.forEach(node=>{node.hidden=!node.textContent.toLowerCase().includes(term)||!!more&&!more.checked&&!node.querySelector('input').checked&&!node.hasAttribute('data-proposed')&&!node.hasAttribute('data-current')&&!term});
   form.querySelector('[data-selected]').textContent=fields.filter(node=>node.querySelector('input').checked).length+' seleccionados';
   if(!item){
    const next=new Set(keysOf(byFamily(k=>choices(form,k))));
    const affected=m.questions.filter(q=>[...q.links].some(ref=>m.selected.has(ref)&&!next.has(ref)));
    form.querySelector('[data-impact]').textContent=affected.length?'Quedarán fuera del foco vínculos de '+affected.map(q=>'P'+q.number).join(', ')+'. Se conservan para revisión.':'Los vínculos de cada pregunta se conservan por separado.';
   }
  };
  form.addEventListener('input',refresh);
  form.addEventListener('click',ev=>{
   const action=ev.target.closest('[data-picker]')?.dataset.picker;if(!action)return;
   const text=stem(item||{}).toLowerCase();
   fields.forEach(node=>{
    const input=node.querySelector('input'),ref=input.name+':'+input.value;
    if(action==='suggest'){
     const label=m.index.get(ref)?.name.toLowerCase();
     if(label&&label.length>=4&&text.includes(label)&&m.selected.has(ref))node.dataset.suggested='true';
    }else if(action==='copy')input.checked=m.selected.has(ref);
    else if(action==='clear')input.checked=false;
    else if(action==='take'&&node.dataset.suggested)input.checked=true;
   });
   if(action==='suggest'){
    const hits=fields.filter(n=>n.dataset.suggested);
    form.querySelector('[data-proposal]').textContent=hits.length?'Coincidencias de texto por revisar · '+hits.map(n=>n.textContent.trim()).join(' · '):'Sin coincidencias exactas. Puedes elegir los vínculos manualmente.';
    form.querySelector('[data-picker="take"]').hidden=!hits.length;
   }
   refresh();
  });
  refresh();
  const target=form.querySelector('[data-current] input');
  if(target){target.focus();target.scrollIntoView({block:'nearest'})}
 }

 // Reuse the same dialog and transaction from the question, grading and matrix.
 async function edit(el,workshop=false,force=false){
  const parent=el.dataset.act==='crAssessmentLinks'?App.ui.modal:null;
  if(App.ui.f.crSending||App.ui.modal&&!parent)return;
  if(parent?.dirty||parent?.pendingAssessment){UI.toast('Aplica o cancela los cambios de evaluación antes de revisar los vínculos.','warn');return;}
  const c=creator(),cfg=c.cfg,owner=App.creatorContext.capture(),revision=c.revision;
  const current=()=>App.creatorContext.isCurrent(owner)&&creator().cfg===cfg&&creator().revision===revision&&!App.ui.f.crSending;
  const pi=Number(el.dataset.pi),ii=Number(el.dataset.ii),item=workshop?null:cfg.phases?.[pi]?.items?.[ii];
  if(!workshop&&!item)return;
  const stamp=JSON.stringify([item,focus(cfg)]),returnTo=restore(el);
  try{
   const context=await App.loadTeacherCurriculumContext(force,c.sectionId);
   if(!current()||(App.ui.modal||null)!==parent)return;
   if(!context)throw Object.assign(new Error(),{status:409});
   const m=project(cfg,context),q=m.questions.find(q=>q.item===item);
   const selected=workshop?m.selected:q.links;
   const grading=el.dataset.act==='grCurriculum',limited=!workshop&&!grading&&selected.size>0;
   const options=families.map(([k,group,name])=>{
    const rows=(context[group]||[]).filter(row=>workshop||grading||m.selected.has(k+':'+row.id)||selected.has(k+':'+row.id)||q.proposals.has(k+':'+row.id));
    if(grading)return multiSelect(k,name,rows,item.curriculum?.[k]);
    if(!rows.length)return '';
    return `<fieldset><legend>${name}</legend>${rows.map(row=>{
     const ref=k+':'+row.id;
     return `<label data-choice ${q?.proposals.has(ref)?'data-proposed':''} ${ref===el.dataset.ref?'data-current':''}><input type="checkbox" name="${k}" value="${e(row.id)}" ${selected.has(ref)?'checked':''}><span>${e(title(row))}${q?.proposals.has(ref)?' · Sugerencia del archivo':''}${!workshop&&!m.selected.has(ref)?' · Fuera del foco':''}</span></label>`;
    }).join('')}</fieldset>`;
   }).join('');
   const body=`<div class="d7-picker">
    ${workshop?'<p>Elige los aprendizajes del taller. Después podrás precisar qué evidencia aporta cada pregunta.</p><p role="status" data-impact></p>':`<small>Fase ${pi+1} · P${q.number}</small><p>${e(stem(item)||'Pregunta sin enunciado')}</p>
    ${q.proposals.size?'<p class="callout info">El archivo sugiere vínculos. Marca los que quieras confirmar. Al guardar se descartan las sugerencias sin marcar.</p>':''}
    ${item.curriculumReview?'<p class="callout warn">Revisa el enunciado antes de confirmar estos vínculos.</p>':''}
    ${!m.active.length&&!grading?'<p>Abre Programa para elegir los aprendizajes de este taller.</p>':''}`}
    ${grading?'':`<div class="d7-row"><input type="search" placeholder="Buscar en el programa" aria-label="Buscar en el programa" data-search><b data-selected></b></div>
    ${limited?'<label><input type="checkbox" data-expand> Ver todos los vínculos del taller</label>':''}
    <div class="d7-row">${workshop?'':'<button type="button" class="btn btn-sm btn-sec" data-picker="copy">Usar selección del taller</button><button type="button" class="btn btn-sm btn-sec" data-picker="suggest">Sugerir por texto</button>'}
    <button type="button" class="btn btn-sm btn-sec" data-picker="clear">Quitar selección</button></div>
    <div role="status" data-proposal></div><button type="button" class="btn btn-sm btn-sec" data-picker="take" hidden>Incluir sugerencias</button>`}
    ${options||'<p>Sin aprendizajes disponibles en esta selección.</p>'}
    ${item?.activityPlan?`<div class="callout info">${mismatch(item)?'La ficha difiere de los vínculos actuales. ':''}Ficha de actividad · ${keysOf(item.activityPlan.curriculum).map(k=>e(m.index.get(k)?.name||'Sin verificar')).join(' · ')||'Sin vínculos'}
      <label><input type="checkbox" name="syncPlan"> Actualizar también los vínculos de la ficha de actividad</label></div>`:''}
    ${item?`<p>La rúbrica se revisa por separado. Si cambias vínculos, revisa la evaluación antes de publicar.</p>${grading?multiSelect('criterionIds','Criterios de la rúbrica del taller',cfg.rubricCriteria||[],item.curriculum?.criterionIds):''}`:''}
    </div>`;
   UI.modal({className:'d7-dialog d7-catalog',stack:!!parent,title:workshop?'Programa y aprendizajes':'Vínculo curricular de la pregunta',wide:true,body,onClosed:returnTo,
    submit:workshop?'Aplicar al taller':'Guardar vínculo',
    onSubmit:(data,form)=>{
     const error=msg=>{UI.toast(msg,'err');return false};
     if(!current()||!App.authoringCurriculumCatalog()||(!workshop&&cfg.phases?.[pi]?.items?.[ii]!==item)||stamp!==JSON.stringify([item,focus(cfg)]))
      return error('El borrador o la sección cambió. Vuelve a abrir el programa.');
     const next=byFamily(k=>grading?ids(data[k]):choices(form,k));
     if(Object.values(next).some(v=>v.length>24))return error('Selecciona como máximo 24 elementos por categoría.');
     const live=project(cfg,App.authoringCurriculumCatalog());
     if([...keysOf(next),...selected].some(ref=>!live.index.has(ref)))return error('El catálogo cambió. Actualiza la sección antes de guardar.');
     if(workshop){
      if(!same(focus(cfg),next))commit(c,()=>{
       cfg.curriculumFocus=next;cfg.compIds=[...next.competencyIds];cfg.competencyIds=[...next.competencyIds];
       const prep=App.ui.f.aiPreparation;
       App.ui.f.crSelectedCompIds=null;
       if(prep?.values)prep.values.curriculumFocus=U.clone(next);
       if(prep?.general)prep.general.curriculumFocus=U.clone(next);
       delete App.ui.f.crCoverageFilter;
      });
     }else{
      next.criterionIds=grading?ids(data.criterionIds):ids(item.curriculum?.criterionIds);
      const sync=!!data.syncPlan&&!!item.activityPlan&&(!same(item.activityPlan.curriculum,next)||grading&&JSON.stringify(ids(item.curriculum?.criterionIds).sort())!==JSON.stringify([...next.criterionIds].sort()));
      const updated=U.clone(item);setQuestion(updated,next,sync);
      if(JSON.stringify(updated)!==JSON.stringify(item)){
       if(parent){delete App.ui.modal.returnModal;App.ui.modal.onClosed=()=>document.querySelector('[data-act="crItemAssessment"][data-pi="'+pi+'"][data-ii="'+ii+'"]')?.click()}
       commit(c,()=>setQuestion(item,next,sync));
      }
     }
     return true;
    }});
   if(!grading)wirePicker(document.querySelector('#overlay form.mod'),m,selected,item);
  }catch(error){
   if(!current()||(App.ui.modal||null)!==parent)return;
   if(App.parse().key!=='create'){UI.toast('No fue posible abrir el programa de esta sección. Vuelve a intentarlo.','err');return}
   const reason=error?.status===403?'No tienes permiso para consultar este programa.':
    error?.status===409?'La oferta académica cambió. Comprueba la clase seleccionada.':'No fue posible abrir el programa de esta sección.';
   UI.modal({title:'Programa y aprendizajes',className:'d7-dialog d7-denied',stack:!!parent,
    body:`<p role="alert" class="callout warn">${reason} Se conserva tu borrador.</p>
      <p>Puedes seguir editando y volver al programa cuando recuperes el acceso.</p>`,
    cancelLabel:'Definir después',submit:'Reintentar',onClosed:returnTo,onSubmit:()=>{
     UI.close(true);
     if(current()&&(App.ui.modal||null)===parent)edit(el,workshop,true);
     return false;
    }});
  }
 }
 function multiSelect(name,label,rows,selected=[]){
  const checked=new Set(selected||[]);
  return UI.field(label,`<select multiple name="${name}">${rows.map(row=>`<option value="${e(row.id)}" ${checked.has(row.id)?'selected':''}>${e(title(row)||row.id)}</option>`).join('')}</select>`);
 }
 App.act('crProgram',el=>edit(el,true));
 App.act('crAlign',el=>edit(el));
 App.act('crAssessmentLinks',el=>edit(el));
 App.act('grCurriculum',el=>edit(el));
 App.authoringCoverage={project,focus,mark,summary,matrix,getModel,same,keysOf};
})();
