/* Asistente de importación durable de personas, matrículas y asignaciones. */
(()=>{
'use strict';
const e=U.esc,S=()=>App.S(),api=()=>App.api?.rosterImports;
const statusLabel={PREVIEW_READY:'Vista previa lista',QUEUED:'En cola',RUNNING:'Procesando',PARTIAL:'Parcial',COMPLETED:'Completada',CANCELLED:'Cancelada',FAILED:'Fallida',EXPIRED:'Vencida'};
const newKey=prefix=>`${prefix}_${globalThis.crypto?.randomUUID?.().replace(/-/g,'')||`${Date.now()}_${Math.random().toString(36).slice(2)}`}`;
const offeringLabel=(offering,subjects,periods)=>`${subjects.get(offering.subjectId)?.name||offering.subjectId} · ${periods.get(offering.periodId)?.name||offering.periodId} · ${offering.status==='ACTIVE'?'Activa':'En preparación'}`;
let current=null;

function context(){return {tenantId:S()?.session?.tenantId||null,epoch:App.api?.sessionEpoch??0}}
function contextStillMatches(snapshot,form,offeringId){
 if(context().tenantId!==snapshot.tenantId||context().epoch!==snapshot.epoch)throw Object.assign(new Error('Cambió la institución o la sesión; descarté esta respuesta para no mezclar datos.'),{code:'SESSION_CONTEXT_CHANGED'});
 if(form?.elements?.namedItem('offeringId')?.value!==offeringId)throw Object.assign(new Error('Cambió la materia o el período durante la solicitud; revisa el contexto y vuelve a intentar.'),{code:'ROSTER_CONTEXT_CHANGED'});
}
function actionButton(label,action,job,kind='sec'){
 return UI.btn(label,action,{kind,size:'sm',data:{testid:`roster-${action}`,'job-id':job.id}});
}
function rowMarkup(row){
 const actionText=(row.actions||[]).map(a=>a.type==='CREATE_USER'?'Crear usuario':a.type==='ENROLL_STUDENT'?'Inscribir':a.type==='ASSIGN_TEACHER'?'Asignar docente':'Sin cambios').join(' · ');
 const issue=(row.conflicts||[]).map(c=>`${c.code}: ${c.message}`).join(' · ');
 const state=row.outcome==='READY'?'Lista':row.outcome==='NOOP'?'Sin cambios':'Revisar';
 return `<tr><td>${row.rowNumber}</td><td>${e(row.email)}</td><td>${e(row.outcome==='CONFLICT'?'Conflicto':state)}</td><td>${e(actionText||issue||'—')}</td><td>${e(issue||'—')}</td></tr>`;
}
function statusDialog(job,rows,extra={}){
 const canApply=job.status==='PREVIEW_READY'&&current?.mode==='ACTIVE'&&current?.offering?.status==='ACTIVE';
 const canCancel=['PREVIEW_READY','QUEUED','RUNNING','PARTIAL','FAILED'].includes(job.status);
 const canRetry=job.status==='FAILED'||(job.status==='RUNNING'&&job.retryable===true);
 const c=job.counts||{};
 const summary=`<dl class="roster-summary"><div><dt>Filas</dt><dd>${Number(c.totalRows)||job.totalRows||0}</dd></div><div><dt>Listas</dt><dd>${Number(c.readyRows)||0}</dd></div><div><dt>Sin cambios</dt><dd>${Number(c.noOpRows)||0}</dd></div><div><dt>Con conflicto</dt><dd>${Number(c.conflictRows)||0}</dd></div></dl>`;
 const table=rows?.length?`<div class="tbl roster-table-wrap"><table><thead><tr><th>Fila</th><th>Correo</th><th>Resultado</th><th>Acción prevista</th><th>Detalle</th></tr></thead><tbody>${rows.map(rowMarkup).join('')}</tbody></table></div>`:UI.empty(job.rowsAvailable===false?'Los datos personales de esta vista previa ya vencieron.':'No hay filas para mostrar.');
 const prepareWarning=current?.mode==='PREPARING'?UI.callout('La edición está en preparación. Puedes revisar la vista previa; la aplicación se habilitará después del corte académico.','warn','alert'):'';
 const retryWarning=job.status==='FAILED'&&!job.retryable?UI.callout('El servidor puede rechazar el reintento si el fallo no es recuperable. El estado se conserva y el motivo se mostrará aquí.','warn','alert'):'';
 const controls=`<div class="row roster-job-actions">${actionButton('Actualizar estado','rosterImportRefresh',job)}${canCancel?actionButton('Cancelar importación','rosterImportCancel',job,'danger'):''}${canRetry?actionButton('Reintentar','rosterImportRetry',job,'sec'):''}</div>`;
 const detail=`<div data-testid="roster-import-job" data-job-id="${e(job.id)}"><p><b>Estado:</b> <span data-testid="roster-job-status">${e(statusLabel[job.status]||job.status)}</span></p>${summary}${extra.message?UI.callout(e(extra.message),extra.kind||'info'):''}${prepareWarning}${retryWarning}${table}${job.failureCode?`<p><b>Motivo:</b> ${e(job.failureCode)}</p>`:''}${controls}</div>`;
 UI.modal({title:job.status==='PREVIEW_READY'?'Revisar importación':'Estado de la importación',wide:true,submit:canApply?'Confirmar importación':'',cancelLabel:'Cerrar',body:detail,onSubmit:canApply?async()=>applyJob(job):undefined});
}
async function loadJob(jobId,mode=current?.mode,offering=null){
 const snapshot=context();
 const [detail,previewRows]=await Promise.all([api().get(jobId),api().rows(jobId,undefined,50)]);
 if(context().tenantId!==snapshot.tenantId||context().epoch!==snapshot.epoch)throw Object.assign(new Error('La sesión cambió mientras se recuperaba la importación.'),{code:'SESSION_CONTEXT_CHANGED'});
 const job=detail.job||previewRows.job;
 current={...(current||{}),tenantId:snapshot.tenantId,epoch:snapshot.epoch,mode,offering:offering||current?.offerings?.find(x=>x.id===job.offeringId)||null,job,rows:previewRows.rows||[],nextCursor:previewRows.nextCursor||null};
 statusDialog(job,current.rows);
}
async function applyJob(job){
 const snapshot=context();
 if(snapshot.tenantId!==current?.tenantId||snapshot.epoch!==current?.epoch)throw Object.assign(new Error('La sesión cambió. Vuelve a abrir la importación desde la institución correcta.'),{code:'SESSION_CONTEXT_CHANGED'});
 const result=await api().apply(job.id,{idempotencyKey:newKey('roster_apply'),expectedOfferingRevision:job.offeringRevision});
 const next=result.job;
 current.job=next;
 statusDialog(next,current.rows,{message:next.status==='QUEUED'?'La solicitud quedó registrada. El worker procesará las filas; puedes volver más tarde y recuperar este recibo.':'Se recibió el estado actualizado.'});
 return false;
}
async function operate(action,jobId){
 try{
  const before=current?.job;
  if(!before||before.id!==jobId)throw new Error('Vuelve a abrir el recibo antes de ejecutar esta acción.');
  const result=action==='cancel'
   ?await api().cancel(jobId,{idempotencyKey:newKey('roster_cancel'),expectedLeaseGeneration:before.leaseGeneration||0,reason:'USER_REQUESTED'})
   :await api().retry(jobId,{idempotencyKey:newKey('roster_retry'),expectedLeaseGeneration:before.leaseGeneration||0});
  const latest=await api().get(jobId);current.job=latest.job;
  statusDialog(latest.job,current.rows,{message:action==='cancel'?'La cancelación quedó registrada; se conservarán las filas ya confirmadas.':'El reintento quedó registrado y conserva el avance confirmado.'});
 }catch(error){UI.toast(error?.message||'No se pudo actualizar la importación.','err')}
}
App.act('rosterImportCancel',el=>operate('cancel',el.dataset.jobId));
App.act('rosterImportRetry',el=>operate('retry',el.dataset.jobId));
App.act('rosterImportRefresh',el=>loadJob(el.dataset.jobId).catch(error=>UI.toast(error?.message||'No se pudo recuperar el estado.','err')));
App.act('rosterImportRecover',el=>{
 const offering=current?.offerings?.find(item=>item.id===el.dataset.jobId);
 loadJob(el.dataset.jobId,current?.mode,offering||null).catch(error=>UI.toast(error?.message||'No se pudo recuperar esta importación.','err'));
});
App.act('rosterImportGoLegacy',()=>{
 UI.close(true);App.ui.tab.ac='enr';App.go('admin','academic');
});

function renderLegacy(source,defaultRole){
 const isAcademic=source==='academic';
 const body=UI.callout(isAcademic
  ?'Este tenant sigue en modo LEGACY. Se conserva el importador de estudiantes que ya usabas; el asistente durable se activa al completar el corte académico.'
  :'La importación durable se habilita tras preparar las ediciones académicas. Para estudiantes, abre Inscripciones y usa el importador legacy; para docentes, continúa con «Crear usuario».', 'warn','alert');
 UI.modal({title:'Importar usuarios',body:`<div data-testid="roster-import-legacy">${body}<p>Rol seleccionado: <b>${defaultRole==='docente'?'Docente':'Estudiante'}</b></p>${isAcademic?'':UI.btn('Ir a Inscripciones','rosterImportGoLegacy',{kind:'pri',data:{testid:'roster-legacy-academic'}})}</div>`,cancelLabel:'Cerrar'});
}

function initialDialog({source,defaultRole,mode,offerings,subjects,periods,jobs,subjectId=''}){
 const filtered=offerings.filter(o=>(mode==='ACTIVE'?o.status==='ACTIVE':o.status==='PREPARING')&&(source!=='academic'||!subjectId||o.subjectId===subjectId));
 const offerMap=new Map(offerings.map(o=>[o.id,o]));
 const subjectMap=new Map(subjects.map(x=>[x.id,x])),periodMap=new Map(periods.map(x=>[x.id,x]));
 const choices=filtered.map(o=>[o.id,offeringLabel(o,subjectMap,periodMap)]);
 const recent=jobs?.length?`<section class="roster-recovery" aria-labelledby="roster-recovery-title"><h4 id="roster-recovery-title">Importaciones recientes</h4><ul>${jobs.map(job=>`<li><span>${e(statusLabel[job.status]||job.status)} · ${new Date(job.createdAt).toLocaleString('es-CO')}</span>${UI.btn('Recuperar','rosterImportRecover',{kind:'sec',size:'sm',data:{'job-id':job.id,testid:'roster-import-recover-'+job.id}})}</li>`).join('')}</ul></section>`:UI.callout('No hay importaciones recientes para recuperar.','info','info');
 const noOffer=choices.length?`<label class="field" for="roster-offering"><span>Materia y período</span><select id="roster-offering" name="offeringId" required data-testid="roster-import-offering">${choices.map(([id,label])=>`<option value="${e(id)}">${e(label)}</option>`).join('')}</select><small>La lista se limita a las ediciones disponibles en esta institución.</small></label>`:UI.callout(mode==='PREPARING'?'No hay ediciones en preparación para previsualizar.':'No hay ediciones activas disponibles para importar.','warn','alert');
 const delimiter=`<label class="field" for="roster-delimiter"><span>Separador del archivo</span><select id="roster-delimiter" name="delimiter"><option value=",">Coma (,)</option><option value=";">Punto y coma (;)</option><option value="&#9;">Tabulación</option></select></label>`;
 const form=choices.length?`<div data-testid="roster-import-form"><label class="field" for="roster-role"><span>Tipo de usuarios</span><select id="roster-role" name="defaultRole" data-testid="roster-import-role"><option value="${defaultRole}">${defaultRole==='docente'?'Docentes':'Estudiantes'}</option><option value="${defaultRole==='docente'?'estudiante':'docente'}">${defaultRole==='docente'?'Estudiantes':'Docentes'}</option></select><small>Se usa como rol predeterminado cuando el CSV no incluye la columna role.</small></label>${noOffer}${delimiter}<label class="field" for="roster-csv"><span>Archivo CSV</span><input id="roster-csv" type="file" name="csvFile" accept=".csv,text/csv" required data-testid="roster-import-file"><small>Máximo 5 MiB. Encabezados: email,name; role,subjectCode y sectionId son opcionales. No se guardará una copia local del archivo.</small></label><p class="footer-note">El archivo primero se valida y previsualiza. Ningún usuario se crea ni matricula antes de confirmar.</p></div>`:'';
 const blocked=mode==='PREPARING'?UI.callout('Puedes revisar una vista previa, pero la aplicación quedará bloqueada hasta que la institución active las ediciones académicas.','warn','alert'):'';
 UI.modal({title:'Importar usuarios',wide:true,submit:choices.length?'Revisar archivo':'',cancelLabel:'Cerrar',body:`${mode==='PREPARING'?blocked:''}${form}${recent}`,onSubmit:choices.length?async(data,formEl)=>previewFile(data,formEl,{mode,source,offerMap,defaultRole}):undefined});
}
async function previewFile(data,form,{mode,offerMap,defaultRole}){
 const file=form.elements.namedItem('csvFile')?.files?.[0];
 if(!file)return UI.toast('Selecciona un archivo CSV.','err')||false;
 if(file.size>5*1024*1024)return UI.toast('El archivo supera el límite de 5 MiB.','err')||false;
 const offeringId=String(data.offeringId||'');const offering=offerMap.get(offeringId);
 if(!offering)return UI.toast('Selecciona una materia y un período disponibles.','err')||false;
 const snapshot=context(),requestId=current?.requestId||newKey('roster_preview');
 current={tenantId:snapshot.tenantId,epoch:snapshot.epoch,mode,offering,offerings:[...offerMap.values()],requestId};
 const submit=form.querySelector('[type="submit"]');if(submit)submit.textContent='Revisando archivo…';
 try{
  const csvContent=await file.text();
  if(new TextEncoder().encode(csvContent).byteLength>5*1024*1024)throw new Error('El archivo supera el límite de 5 MiB en UTF-8.');
  const role=data.defaultRole==='docente'?'docente':defaultRole;
  const result=await api().preview({requestId,offeringId,expectedOfferingRevision:offering.revision,csvContent,delimiter:data.delimiter||',',defaultRole:role,groupRoleMappings:{}});
  contextStillMatches(snapshot,form,offeringId);
  if(!result?.success||!result.job?.id)throw new Error('El servidor no devolvió un recibo de vista previa.');
  const previewRows=await api().rows(result.job.id,undefined,50);
  contextStillMatches(snapshot,form,offeringId);
  current={...current,requestId:null,job:previewRows.job||result.job,rows:previewRows.rows||[],nextCursor:previewRows.nextCursor||null};
  statusDialog(current.job,current.rows);
  return false;
 }catch(error){
  if(error?.code==='SESSION_CONTEXT_CHANGED'||error?.code==='ROSTER_CONTEXT_CHANGED')current=null;
  UI.toast(error?.message||'No se pudo crear la vista previa.','err');return false;
 }
}

async function open({source='users',defaultRole='estudiante',subjectId=''}={}){
 if(!api())return UI.toast('El asistente de importación no está disponible.','err');
 const snapshot=context();
 try{
  const [capability,offeringResult,subjectResult,periodResult,recentResult]=await Promise.all([
   api().capabilities(),api().offerings(),App.api.get('/api/v1/academic/subjects'),App.api.get('/api/v1/academic/periods'),api().list(10)
  ]);
  if(context().tenantId!==snapshot.tenantId||context().epoch!==snapshot.epoch)throw Object.assign(new Error('La institución o sesión cambió al cargar el asistente.'),{code:'SESSION_CONTEXT_CHANGED'});
  const mode=capability.offeringMode||'LEGACY';
  if(mode==='LEGACY'&&source==='academic'){
   if(App.acts.enrImportLegacy){App.acts.enrImportLegacy();return}
   renderLegacy(source,defaultRole);return;
  }
  if(mode==='LEGACY'){renderLegacy(source,defaultRole);return}
  const offerings=offeringResult.offerings||[],subjects=subjectResult.subjects||[],periods=periodResult.periods||[],jobs=recentResult.jobs||[];
  current={tenantId:snapshot.tenantId,epoch:snapshot.epoch,mode,offerings,source,subjectId};
  initialDialog({source,defaultRole,mode,offerings,subjects,periods,jobs,subjectId});
 }catch(error){UI.toast(error?.message||'No se pudo abrir el asistente de importación.','err')}
}
window.App.rosterImportWizard={open};
App.act('rosterImportOpenUsers',()=>open({source:'users',defaultRole:'estudiante'}));
})();
