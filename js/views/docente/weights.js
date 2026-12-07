/* Independent cut structure and workshop distribution, persisted by the server. */
(()=>{
const e=U.esc,S=()=>App.S(),Q=App.q;
const key=()=> 'section_weights_'+S().session.tenantId+'_'+(Q.sectionOfTeacher()?.id||'none');
const drafts=new Map();
const draftKey=()=>key()+'_'+(App.me(S().session.role)?.id||'');
const draft=()=>{const id=draftKey();if(!drafts.has(id))drafts.set(id,{cuts:null,weights:null,busy:false});return drafts.get(id)};
const data=()=>App.store.server.get(key()).data||{};
let weightsLoading=false;
const percent=value=>value===''?NaN:Number(value);
function readCuts(form){return [...form.querySelectorAll('[data-cut-id]')].map(row=>({
 id:row.dataset.cutId,name:row.querySelector('[data-cut-name]').value.trim(),
 _weight:row.querySelector('[data-cut-weight]').value,_share:row.querySelector('[data-cut-share]').value
}))}
function normalizedCuts(rows){return rows.map(row=>({id:row.id,name:row.name,
 weightBps:row._weight===undefined?row.weightBps:percent(row._weight)*100,
 workshopShareBps:row._share===undefined?row.workshopShareBps:percent(row._share)*100}))}
const cutSignature=cuts=>JSON.stringify(normalizedCuts(cuts).map(c=>[c.id,c.name,c.weightBps,c.workshopShareBps]));
const dirtyCuts=()=>draft().cuts!==null&&cutSignature(draft().cuts)!==cutSignature(data().gradingScheme?.cuts||[]);
function cutsError(cuts){
 if(!cuts.length)return 'Añade al menos un corte para guardar la estructura.';
 if(cuts.length>30)return 'Puedes configurar hasta 30 cortes.';
 if(cuts.some(c=>!c.name||c.name.length>100))return 'Completa el nombre de cada corte (hasta 100 caracteres).';
 const exact=value=>Number.isFinite(value)&&Math.abs(value-Math.round(value))<0.000001;
 if(cuts.some(c=>!exact(c.weightBps)||c.weightBps<1||c.weightBps>10000||!exact(c.workshopShareBps)||c.workshopShareBps<0||c.workshopShareBps>10000))
  return 'Completa los porcentajes: cortes mayores de 0 hasta 100 %, talleres de 0 a 100 %, con hasta dos decimales.';
 if(cuts.reduce((sum,c)=>sum+Math.round(c.weightBps),0)!==10000)return 'Los pesos de los cortes deben sumar exactamente 100 %.';
 return '';
}
function cutRow(cut){return '<tr data-cut-id="'+e(cut.id)+'"><td><input data-cut-name required maxlength="100" value="'+e(cut.name)+'" aria-label="Nombre del corte"></td><td><input data-cut-weight type="number" min="0.01" max="100" step="0.01" required value="'+e(cut._weight??cut.weightBps/100)+'" aria-label="Peso del corte en el período"></td><td><input data-cut-share type="number" min="0" max="100" step="0.01" required value="'+e(cut._share??cut.workshopShareBps/100)+'" aria-label="Porcentaje de talleres en el corte"></td><td>'+UI.btn('Quitar','wgRemoveCut',{kind:'sec',data:{cut:cut.id}})+'</td></tr>'}
function readWeights(form){return [...form.querySelectorAll('[data-assignment-id]')].map(row=>({
 assignmentId:row.dataset.assignmentId,weight:row.querySelector('[data-weight]').value,
 isGraded:row.querySelector('[data-graded]').checked,cutId:row.querySelector('[data-assignment-cut]').value
}))}
function refreshFormState(){
 const cutsForm=document.getElementById('grading-cuts-form'),weightsForm=document.getElementById('workshop-weights-form');
 if(!cutsForm)return;
 const current=normalizedCuts(readCuts(cutsForm)),problem=cutsError(current),busy=draft().busy;
 cutsForm.querySelector('[data-cut-summary]').textContent=problem||'Suma de cortes: 100 %. Puedes guardar la estructura aunque aún no haya talleres.';
 cutsForm.querySelector('[type=submit]').disabled=busy||!!problem;
 if(!weightsForm)return;
 weightsForm.querySelector('[type=submit]').disabled=busy||!data().assignments?.length||dirtyCuts();
 weightsForm.querySelector('[data-weights-hint]').textContent=dirtyCuts()?'Guarda primero los cambios de cortes para distribuir los talleres.':
  !data().assignments?.length?'Puedes guardar los cortes ahora y asignar talleres después.':'Los talleres de cada corte poblado deben sumar 100 %. Los cortes futuros pueden quedar sin talleres.';
 const savedCuts=data().gradingScheme?.cuts||[];
 weightsForm.querySelectorAll('[data-assignment-id]').forEach(row=>{
  const cut=savedCuts.find(c=>c.id===row.querySelector('[data-assignment-cut]').value),weight=percent(row.querySelector('[data-weight]').value);
  const effective=!row.querySelector('[data-graded]').checked?0:savedCuts.length?(cut?weight*cut.weightBps*cut.workshopShareBps/100000000:NaN):weight;
  row.querySelector('[data-effective-weight]').textContent=Number.isFinite(effective)?effective.toLocaleString('es',{maximumFractionDigits:6})+' %':'Pendiente';
 });
}
async function load(force=false){
 if(weightsLoading||(!force&&['loading','success','error'].includes(App.store.server.get(key()).status)))return;
 weightsLoading=true;App.store.server.loading(key());App.refresh();
 try{
  await App.loadTeacherTutorContext(force);const sec=Q.sectionOfTeacher(),resourceKey=key();
  if(!sec){App.store.server.set(resourceKey,{assignments:[]});return}
  App.store.server.set(resourceKey,await App.api.get('/api/v1/academic/sections/'+encodeURIComponent(sec.id)+'/workshop-weights'));
 }catch(error){App.store.server.error(key(),error)}finally{weightsLoading=false;App.refresh()}
}
App.reg('docente','weights',{label:'nav.weights',icon:'scale',nav:1,order:6,mount(){load()},render(){
 const sec=Q.sectionOfTeacher(),state=App.store.server.get(key());
 if(state.status==='error')return UI.page('Pesos de talleres','',UI.callout(e(state.error?.message||'No se pudo cargar la configuración.'),'err'),UI.btn('Reintentar','wgRefresh'));
 if(!sec)return UI.page('Pesos de talleres','',state.status==='success'?UI.empty('No tienes sección asignada.'):UI.loading('Cargando tus secciones…'));
 if(state.status!=='success')return UI.page('Pesos de talleres','',UI.loading('Cargando configuración de la sección…'));
 const resource=state.data||{},rows=resource.assignments||[],scheme=resource.gradingScheme,savedCuts=scheme?.cuts||[],edit=draft(),cuts=edit.cuts??savedCuts;
 const problem=cutsError(normalizedCuts(cuts)),currentPolicy=resource.institutionalPolicySnapshot,sectionPolicy=resource.policySnapshot;
 const policyText=(currentPolicy?'<p>Política institucional vigente: versión '+currentPolicy.revision+'.</p>':'<p>Aún no hay política institucional. Puedes guardar los cortes; la evaluación por preguntas requiere configurarla antes de publicar talleres.</p>')+
  (sectionPolicy?.policy?'<p class="mut">Política fijada para la sección: versión '+sectionPolicy.revision+' · Escala 0 a 5 · Decimales '+sectionPolicy.policy.decimals+'.</p>':sectionPolicy?.kind==='RUBRIC_LEGACY'?'<p class="mut">La sección conserva su política de evaluación anterior.</p>':'<p class="mut">Aún no se ha fijado una política de evaluación en esta sección.</p>');
 const pending=resource.configurationStatus?.pendingCutIds||[],pendingNames=savedCuts.filter(c=>pending.includes(c.id)).map(c=>c.name);
 const cutForm='<form id="grading-cuts-form" data-testid="grading-cuts-form" data-submit="wgSaveCuts"><fieldset style="border:0;padding:0;margin:0" data-grading-fields '+(edit.busy?'disabled':'')+'><h3>Cortes del período</h3><p>Cada corte tiene su peso en el período y su propio porcentaje de talleres. Puedes guardar esta estructura antes de publicar talleres.</p><p data-cuts-revision>'+ (scheme?'Cortes guardados · revisión '+resource.gradingSchemeRevision:'Todavía no hay cortes guardados.')+'</p><div class="tbl"><table><thead><tr><th>Corte</th><th>Peso en el período (%)</th><th>Talleres en este corte (%)</th><th></th></tr></thead><tbody data-cuts>'+cuts.map(cutRow).join('')+'</tbody></table></div>'+UI.btn('Añadir corte','wgAddCut',{kind:'sec'})+'<p data-cut-summary aria-live="polite">'+e(problem||'Suma de cortes: 100 %. Puedes guardar la estructura aunque aún no haya talleres.')+'</p><p data-save-error role="alert"></p>'+UI.btn('Guardar cortes','',{type:'submit',data:{testid:'grading-cuts-save'},disabled:edit.busy||!!problem})+'</fieldset></form>';
 const weightRows=rows.map(row=>{
  const local=edit.weights?.find(w=>w.assignmentId===row.assignmentId),value=local||{...row,cutId:scheme?.assignmentCuts?.[row.assignmentId]||''};
  const cut=savedCuts.find(c=>c.id===value.cutId),effective=!value.isGraded?0:savedCuts.length?(cut?Number(value.weight)*cut.weightBps*cut.workshopShareBps/100000000:null):Number(value.weight);
  return '<tr data-assignment-id="'+e(row.assignmentId)+'"><td>'+e(row.title)+'</td><td><input type="checkbox" data-graded '+(value.isGraded?'checked':'')+' aria-label="Calificable"></td><td><select data-assignment-cut aria-label="Corte de '+e(row.title)+'" '+(!savedCuts.length?'disabled':'')+'><option value="">Seleccionar corte</option>'+savedCuts.map(c=>'<option value="'+e(c.id)+'" '+(value.cutId===c.id?'selected':'')+'>'+e(c.name)+'</option>').join('')+'</select></td><td><input type="number" required data-weight min="0" max="100" step="0.0001" value="'+e(value.weight)+'" aria-label="Peso de '+e(row.title)+'"></td><td data-effective-weight>'+(effective==null?'Pendiente':effective.toLocaleString('es',{maximumFractionDigits:6})+' %')+'</td></tr>';
 }).join('');
 const weightForm='<form id="workshop-weights-form" data-testid="workshop-weights-form" data-submit="wgSave"><fieldset style="border:0;padding:0;margin:0" data-grading-fields '+(edit.busy?'disabled':'')+'><h3>Pesos de talleres</h3><div class="tbl"><table><thead><tr><th>Taller</th><th>Calificable</th><th>Corte</th><th>Peso dentro de talleres (%)</th><th>Peso sobre el período</th></tr></thead><tbody>'+weightRows+'</tbody></table></div><p data-weights-hint>'+(!rows.length?'Puedes guardar los cortes ahora y asignar talleres después.':dirtyCuts()?'Guarda primero los cambios de cortes para distribuir los talleres.':'Los talleres de cada corte poblado deben sumar 100 %. Los cortes futuros pueden quedar sin talleres.')+'</p>'+
  (pendingNames.length?'<p data-pending-cuts>Pendientes de talleres: '+e(pendingNames.join(', '))+'. La nota del período permanecerá pendiente.</p>':'')+
  '<p>Un taller formativo pesa 0. Ejemplo: corte 40 % × talleres 50 % × taller 35 % = 7 % del período.</p><p data-save-error role="alert"></p>'+UI.btn('Guardar pesos de talleres','',{type:'submit',data:{testid:'workshop-weights-save'},disabled:edit.busy||!rows.length||dirtyCuts()})+'</fieldset></form>';
 return UI.page('Pesos de talleres',Q.secName(sec),UI.card('Ponderación de la sección',cutForm+'<hr>'+weightForm+policyText),App.secSelector()+UI.btn('Actualizar','wgRefresh',{kind:'sec',disabled:edit.busy}));
}});
App.act('wgRefresh',()=>load(true));
App.act('wgAddCut',()=>{
 const form=document.getElementById('grading-cuts-form');if(draft().busy)return;
 form.querySelector('[data-cuts]').insertAdjacentHTML('beforeend',cutRow({id:'cut_'+crypto.randomUUID(),name:'Corte '+(readCuts(form).length+1),weightBps:10000,workshopShareBps:10000}));
 draft().cuts=readCuts(form);refreshFormState();
});
App.act('wgRemoveCut',el=>{
 const form=el.closest('form');if(draft().busy)return;
 [...form.querySelectorAll('[data-cut-id]')].find(row=>row.dataset.cutId===el.dataset.cut)?.remove();
 draft().cuts=readCuts(form);refreshFormState();
});
function capture(event){
 const form=event.target.closest?.('#grading-cuts-form,#workshop-weights-form');if(!form||draft().busy)return;
 if(form.id==='grading-cuts-form')draft().cuts=readCuts(form);else draft().weights=readWeights(form);
 refreshFormState();
}
document.addEventListener('input',capture);
document.addEventListener('change',capture);
async function saveForm(form,path,payload,kind){
 const sec=Q.sectionOfTeacher(),resourceKey=key(),edit=draft();if(!sec||edit.busy)return;
 edit.busy=true;form.querySelector('[data-save-error]').textContent='';
 document.querySelectorAll('[data-grading-fields]').forEach(fieldset=>fieldset.disabled=true);
 try{
  const result=await App.api.put('/api/v1/academic/sections/'+encodeURIComponent(sec.id)+path,payload);
  if(!result?.success||!Number.isInteger(result.gradingSchemeRevision))throw new Error('El servidor no confirmó el guardado.');
  App.store.server.set(resourceKey,result);edit[kind]=null;
  UI.toast(kind==='cuts'?'Cortes guardados.':'Pesos de talleres guardados.');
  edit.busy=false;App.refresh();
 }catch(error){
  form.querySelector('[data-save-error]').textContent=error.message||'No se pudo guardar. Tus cambios siguen en el formulario.';
  UI.toast(error.message||'No se pudo guardar.','err');
 }finally{
  edit.busy=false;document.querySelectorAll('[data-grading-fields]').forEach(fieldset=>fieldset.disabled=false);refreshFormState();
 }
}
App.act('wgSaveCuts',async(_data,form)=>{
 const cuts=normalizedCuts(readCuts(form)),problem=cutsError(cuts);
 if(problem){form.querySelector('[data-save-error]').textContent=problem;return}
 await saveForm(form,'/grading-scheme',{expectedRevision:data().gradingSchemeRevision??0,cuts:cuts.map(c=>({...c,weightBps:Math.round(c.weightBps),workshopShareBps:Math.round(c.workshopShareBps)}))},'cuts');
});
App.act('wgSave',async(_data,form)=>{
 if(dirtyCuts()){UI.toast('Guarda primero los cambios de cortes.','err');return}
 const rows=readWeights(form);
 if(rows.some(row=>row.weight===''||!Number.isFinite(Number(row.weight)))){UI.toast('Completa todos los pesos.','err');return}
 const assignments=rows.map(({assignmentId,weight,isGraded})=>({assignmentId,weight:Number(weight),isGraded}));
 const scheme=data().gradingScheme,assignmentCuts={};
 for(const row of rows)if(row.isGraded&&scheme)assignmentCuts[row.assignmentId]=row.cutId;
 await saveForm(form,'/workshop-weights',{assignments,gradingScheme:scheme?{...scheme,assignmentCuts}:null,expectedRevision:data().gradingSchemeRevision??0},'weights');
});
})();
