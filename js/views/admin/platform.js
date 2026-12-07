/* Administrador · Infraestructura multi-institución (Fase 1), configuración regional, almacenamiento seguro, ambientes (Dev/Test/Prod) e integraciones LMS / alcance V1 (Entrega 10). */
(()=>{
const e=U.esc,S=()=>App.S();
const institutionKey=()=>`institution_branding_${S().session?.tenantId||'unknown'}`;
const visible=tab=>App.parse().role==='admin'&&App.parse().key==='platform'&&UI.tabOf('plat','inst')===tab;
const ltiKey=()=>`admin_lti_${S().session?.tenantId||'unknown'}`;
function loadLti(force=false){
 if(!App.api?.get)return;
 const key=ltiKey(),owner=S(),state=App.store.server.get(key);
 if(state.status==='loading'||(!force&&['success','error'].includes(state.status)))return;
 App.store.server.loading(key);
 return Promise.all([App.api.get('/api/v1/settings/lti'),App.api.get('/api/v1/integrations/lti/sync-deliveries')])
  .then(([config,deliveries])=>{if(S()!==owner)return;App.store.server.set(key,{config:config.config||{},deliveries:deliveries.deliveries||[]});if(visible('lms'))App.refresh()})
  .catch(error=>{if(S()!==owner)return;App.store.server.error(key,error);if(visible('lms'))App.refresh()});
}
const filesKey=()=>`admin_files_${S().session?.tenantId}`;
async function loadFiles(force=false){
 const key=filesKey(),owner=S(),state=App.store.server.get(key);
 if(state.status==='loading'||(!force&&state.status!=='idle'))return;
 App.store.server.loading(key);
 try{const res=await App.api.get('/api/v1/files/admin');if(S()!==owner)return;App.store.server.set(key,res)}
 catch(err){if(S()===owner)App.store.server.error(key,err)}if(S()===owner&&visible('files'))App.refresh();
}
const aiKey=()=>`admin_ai_${S().session?.tenantId}`;
async function loadAi(force=false){
 const key=aiKey(),owner=S(),state=App.store.server.get(key);
 if(state.status==='loading'||(!force&&state.status!=='idle'))return;
 App.store.server.loading(key);
 try{const res=await App.api.get('/api/v1/ai/config');if(S()!==owner)return;
  if(!res.config)throw Error('Respuesta de configuración inválida.');App.store.server.set(key,res.config);owner.aiConfig=res.config;
 }catch(err){if(S()===owner)App.store.server.error(key,err)}
 if(S()===owner&&(visible('llm')||App.parse().key==='home'))App.refresh();
}
const deliveryLabel=status=>({NOT_CONFIGURED:'No configurado',PENDING:'Pendiente',SENT:'Enviado al LMS',ACKNOWLEDGED:'Confirmado por LMS',FAILED:'Fallido'})[status]||'Estado desconocido';

App.reg('admin','platform',{label:'nav.platform',icon:'layers',nav:1,order:9,mount(){
 if(App.store.server.get(institutionKey()).status==='idle'&&App.loadInstitutionBranding)
  App.loadInstitutionBranding().then(()=>App.refresh());
},render(){
 const s=S(),tab=UI.tabOf('plat','inst');
 if(tab==='lms')loadLti();
 const institutionState=App.store.server.get(institutionKey()),settings=institutionState.data;
 const curInst=institutionState.status==='success'&&settings?.name?{
  id:s.session.tenantId,name:settings.name,domain:settings.domain||'Sin configurar',
  color:settings.branding?.color||s.brand.color,tagline:settings.branding?.tagline||'',
  tz:settings.regional?.timezone||'Sin configurar',locale:settings.regional?.locale||'Sin configurar'
 }:null;
 const institutions=curInst?[curInst]:[];

 if(tab==='llm')loadAi();
 if(tab==='files')loadFiles();
 const instView=`
  ${UI.callout('Cada <b>Institución</b> posee aislamiento lógico completo (`tenantId`), marca propia, proveedores de identidad e integraciones independientes (Fase 1 · §4).')}
  <div class="card">
   <div class="chead"><h3>Institución de la sesión</h3><span class="sub">Institución activa: <b>${e(curInst?.name||'Pendiente de consulta')}</b></span></div>
   ${institutionState.status==='error'?UI.callout(e(institutionState.error?.message||'No fue posible cargar la institución.'),'err')+UI.btn('Reintentar','platformInstitutionReload',{kind:'sec'}):!curInst?UI.loading('Consultando institución…'):''}
   <div class="tbl"><table><thead><tr><th>Institución</th><th>Dominio</th><th class="hide-sm">Zona horaria / Idioma</th><th>Estado</th><th>Contexto</th><th></th></tr></thead><tbody>
   ${institutions.map(i=>`<tr>
    <td><span class="swatch" style="background:${e(i.color)};display:inline-block;width:12px;height:12px;border-radius:3px;vertical-align:middle;margin-right:6px"></span><b>${e(i.name)}</b><br><small class="mut">${e(i.tagline)}</small></td>
    <td><code>${e(i.domain)}</code></td>
    <td class="hide-sm">${e(i.tz)} · <code>${e(i.locale)}</code></td>
    <td>${UI.tag('Sesión autenticada','ok')}</td>
    <td>${i.id===s.tenantId?UI.tag('Institución actual','ok'):UI.tag('Aislado por tenant','gr')}</td>
    <td>${UI.btn('Editar marca','platformBrand',{size:'sm',kind:'ghost',icon:'edit'})}</td>
   </tr>`).join('')}</tbody></table></div>
  </div>`;

 const envView=`
  <div class="split">
   ${UI.card('Ambiente actual',UI.callout('Esta sesión utiliza '+e(location.origin)+'. El ambiente se define al iniciar el servidor.'))}
   ${UI.card('Configuración regional de la institución',`
    <form data-submit="regionSave">
     <div class="grid g2">
      ${UI.field('Zona horaria oficial',UI.sel('timezone',['America/Bogota','America/Mexico_City','America/Lima','America/Santiago','Europe/Madrid'].map(zone=>[zone,zone]),String(s.region.timezone||'America/Bogota').split(' ')[0]))}
      ${UI.field('Configuración regional (Locale)',UI.sel('locale',[['es-CO','es-CO (Colombia)'],['es-MX','es-MX (México)'],['es-CL','es-CL (Chile)'],['es-ES','es-ES (España)'],['en-US','en-US (Estados Unidos)']],s.region.locale))}
      ${UI.field('Formato de fecha',UI.sel('dateFormat',[['DD/MM/AAAA','DD/MM/AAAA'],['AAAA-MM-DD','AAAA-MM-DD'],['MM/DD/AAAA','MM/DD/AAAA']],s.region.dateFormat))}
      ${UI.field('Formato de hora',UI.sel('timeFormat',[['24 horas','24 horas (14:30)'],['12 horas','12 horas (2:30 PM)']],s.region.timeFormat))}
      ${UI.field('Separador decimal',UI.sel('decimalSep',[[',','Coma (3,14)'],['.','Punto (3.14)']],s.region.decimalSep))}
      ${UI.field('Moneda de referencia',UI.sel('currency',[['COP','COP ($)'],['USD','USD (US$)'],['MXN','MXN ($)'],['EUR','EUR (€)']],s.region.currency))}
     </div>
     <div class="row" style="margin-top:12px"><span class="sp"></span>${UI.btn('Guardar configuración regional','',{type:'submit',icon:'check'})}</div>
    </form>`,{sub:'Fechas de entrega, horarios y reportes'})}
  </div>`;

 const fileState=App.store.server.get(filesKey()),files=fileState.data?.files||[];
 const filesView=UI.callout('Los archivos se cifran en el servidor. La descarga verifica su integridad. Esta pantalla conserva documentos; no ofrece eliminación de fuentes académicas.')+
 `<div class="card"><div class="chead"><h3>Almacenamiento seguro de archivos</h3><span class="sp"></span>${UI.btn('Actualizar','filesReload',{kind:'sec'})}${UI.btn('Subir archivo seguro','fileUpload',{icon:'upload'})}${UI.btn('Procesamiento de documentos','documentPolicyOpen',{kind:'sec'})}${UI.btn('Búsqueda del repositorio','retrievalPolicyOpen',{kind:'sec'})}</div>
 ${fileState.status==='error'?UI.callout(e(fileState.error?.message),'err'):fileState.status==='loading'?UI.loading('Consultando archivos…'):''}
 <p class="mut">Últimos 500 archivos de la institución.</p><div class="tbl"><table><thead><tr><th>Archivo</th><th>Tipo</th><th>Tamaño</th><th>Fecha</th><th></th></tr></thead><tbody>${files.map(f=>`<tr><td>${e(f.filename)}</td><td>${e(f.mimeType)}</td><td>${f.sizeBytes} bytes</td><td>${U.dt(f.createdAt)}</td><td>${UI.btn('Descargar','fileDownload',{kind:'sec',data:{id:f.id}})}</td></tr>`).join('')||'<tr><td colspan="5">No hay archivos cargados.</td></tr>'}</tbody></table></div></div>`;

 const outOfScope=[
  ['Gemelos digitales y simulación avanzada','Descartado en V1 para priorizar tutoría conversacional estructurada y trazable.'],
  ['Entornos 3D o metaverso educativo','Fuera de alcance inicial; la V1 prioriza accesibilidad web en escritorio, tableta y móvil.'],
  ['Aplicación móvil nativa (iOS / Android)','Cubierto en V1 mediante diseño web responsive completo con soporte para baja velocidad.'],
  ['Estándares complejos SCORM / xAPI','Pospuesto; la Entrega 10 cubre sincronización práctica con LMS (LTI 1.3 / API REST).'],
  ['SAML 2.0 y aprovisionamiento SCIM','En V1 se soporta OAuth 2.0, OIDC, Microsoft, Google, GitHub y API propia + importación CSV.'],
  ['Analítica predictiva de deserción','En V1 las alertas son basadas en reglas explícitas y evidencias verificables por el docente.'],
  ['Decisiones académicas automáticas sin humano','Prohibido por principio rector (§2): el docente siempre tiene la última palabra.']];

 const ltiState=App.store.server.get(ltiKey()),ltiData=ltiState.data||{},ltiConfig=ltiData.config||{},deliveries=ltiData.deliveries||[];
 const lmsView=`
  ${ltiState.status==='error'?UI.callout('No fue posible consultar la configuración y las entregas LTI. '+e(ltiState.error?.message||''),'err','alert'):''}
  ${ltiState.status==='loading'||ltiState.status==='idle'?UI.loading('Consultando la integración LTI del tenant…'):''}
  ${ltiState.status==='success'&&!ltiConfig.accessTokenConfigured?'<div class="callout warn" data-testid="lti-not-configured">LMS no configurado: la publicación y la nota local continúan disponibles; no se ha confirmado una entrega externa.</div>':''}
  <div class="split">
   ${UI.card('Conexión LMS LTI 1.3',`<form data-submit="ltiConfigSave" data-testid="lti-config-form"><fieldset style="border:0;padding:0;margin:0" ${ltiState.status!=='success'?'disabled':''}>
    ${UI.field('URL line item predeterminada',UI.input('lineItemUrl',ltiConfig.lineItemUrl||'',{ph:'https://campus.example.edu/lineitems/123'}),'Usa HTTPS. Puedes definir excepciones por asignación.')}
    ${UI.field('Line items por ID de asignación (JSON)',UI.area('assignmentLineItems',JSON.stringify(ltiConfig.assignmentLineItems||{},null,2),{rows:3,ph:'{"assignment_id":"https://campus.example.edu/lineitems/123"}'}))}
    ${UI.field('Mapeo de estudiante a LMS (JSON)',UI.area('studentMap',JSON.stringify(ltiConfig.studentMap||{},null,2),{rows:3,ph:'{"student_id":"lms_user_id"}'}))}
    ${UI.field('Token de acceso LMS',UI.input('accessToken','',{type:'password',ph:ltiConfig.accessTokenConfigured?'Configurado · vacío conserva el actual':'Pega el token de acceso institucional'}),'El token se cifra en el servidor y nunca se vuelve a mostrar.')}
    <label class="row" style="margin:8px 0"><input type="checkbox" name="clearAccessToken"> Eliminar el token guardado</label>
    <div class="row"><span class="sp"></span>${UI.btn('Guardar conexión','',{type:'submit',kind:'pri',data:{testid:'lti-config-save'}})}</div>
   </fieldset></form>`,{sub:ltiConfig.accessTokenConfigured?'Token configurado; los acuses muestran la entrega real.':'Sin credenciales configuradas.'})}
   ${UI.card('Entregas de calificaciones',`<div class="row" style="margin-bottom:10px"><span class="mut">El estado de entrega es independiente de la publicación local.</span><span class="sp"></span>${UI.btn('Actualizar','ltiReload',{kind:'sec',size:'sm',data:{testid:'lti-refresh'}})}</div>
    ${deliveries.length?`<div class="tbl"><table data-testid="lti-deliveries"><thead><tr><th>Estudiante</th><th>Asignación</th><th>Revisión</th><th>Estado LMS</th><th>Resultado</th><th></th></tr></thead><tbody>${deliveries.map(row=>`<tr data-delivery-id="${e(row.id)}" data-delivery-status="${e(row.status)}"><td>${e(row.studentId)}</td><td>${e(row.assignmentId)}</td><td>${e(String(row.gradeRevision))}</td><td>${UI.tag(deliveryLabel(row.status),row.status==='ACKNOWLEDGED'?'ok':row.status==='FAILED'?'err':row.status==='NOT_CONFIGURED'?'warn':'info')}</td><td>${row.httpStatus!=null?'HTTP '+e(String(row.httpStatus)):e(row.errorCode||'—')}</td><td>${row.status==='FAILED'?UI.btn('Reintentar','ltiRetry',{kind:'sec',size:'sm',data:{id:row.id,testid:'lti-retry'}}):''}</td></tr>`).join('')}</tbody></table></div>`:UI.empty(ltiState.status==='success'?'Aún no hay entregas de notas a LMS.':'Consultando entregas…')}`,{sub:'Estados confirmados por el conector y el acuse remoto'})}
   ${UI.card('Límites de la integración',UI.callout('La nota publicada permanece disponible aunque el LMS no esté configurado o no responda. “Confirmado por LMS” sólo aparece después de recibir un acuse. Esta pantalla no acredita conectividad remota.','info','link'))}
   ${UI.card('Límites explícitos de alcance V1 (§1 del plan)',`
    <p class="mut" style="margin-bottom:10px">El documento de implementación excluye expresamente estos componentes en la V1 para garantizar foco pedagógico y viabilidad en el piloto:</p>
    <div class="list">${outOfScope.map(x=>`<div class="li"><span class="tag gr">Fuera de V1</span><div class="grow"><div class="t">${e(x[0])}</div><div class="s">${e(x[1])}</div></div></div>`).join('')}</div>`)}
  </div>`;

 const aiState=App.store.server.get(aiKey()),cfg=aiState.data||{};
 const llmView=aiState.status==='error'?UI.callout(e(aiState.error?.message),'err')+UI.btn('Reintentar','aiReload'):aiState.status!=='success'?UI.loading('Consultando configuración de IA…'):
 `<div class="card"><div class="chead"><h3>Proveedores de IA</h3><span class="sp"></span>${UI.btn('Actualizar','aiReload',{kind:'sec'})}</div>
 ${UI.callout('La edición de proveedores, claves, modelos y cuotas se realiza desde la consola global de plataforma. Esta vista institucional es solo de consulta.','info')}
 <p><b>Proveedor activo:</b> ${e(cfg.activeProvider||'Sin configurar')} · <b>Modelo:</b> ${e(cfg[cfg.activeProvider+'Model']||'No disponible')}</p>
 <div class="list">${['deepseek','openai','gemini'].map(provider=>`<div class="li"><span class="tag">${e(provider)}</span><div class="grow"><div class="t">${e(cfg[provider+'Model']||'Modelo sin configurar')}</div><div class="s">Credencial ${cfg.hasKey?.[provider]?'configurada':'no configurada'} · valor secreto no visible</div></div></div>`).join('')}</div>
 <div class="detail-list"><div class="detail-line"><strong>Cuota mensual</strong><span>${e(cfg.monthlyTokenLimit||'—')} tokens · USD ${e(cfg.monthlyBudgetUsd||'—')}</span></div><div class="detail-line"><strong>Tope diario por estudiante</strong><span>${e(cfg.dailyTokensPerUser||'—')} tokens</span></div><div class="detail-line"><strong>Tope por minuto</strong><span>${e(cfg.tokensPerMinute||'—')} tokens</span></div></div></div>`;

 return UI.page('Infraestructura, Multi-institución y LMS','Base técnica multi-tenant (Fase 1 · §4) e integraciones académicas (Entrega 10 · §16).',
  `${UI.tabs('plat',[
   {k:'inst',l:'Instituciones (Multi-tenant)',n:institutions.length},
   {k:'llm',l:'Proveedores de IA y LLMs',ic:'spark'},
   {k:'env',l:'Ambientes y Región'},
   {k:'files',l:'Almacenamiento seguro',n:files.length},
   {k:'lms',l:'Integraciones LMS y Alcance V1',n:deliveries.length}],'inst')}
  ${tab==='inst'?instView:tab==='llm'?llmView:tab==='env'?envView:tab==='files'?filesView:lmsView}`);
}});

App.act('retrievalPolicyOpen',async()=>{
 try{const snapshot=await App.api.get('/api/v1/settings/retrieval'),p=snapshot.policy;
 UI.modal({title:'Búsqueda institucional del repositorio',submit:'Guardar política',body:`<p>Los cursos heredan esta política hasta que el docente configure una propia. Solo se aplica a sesiones nuevas. El modelo semántico funciona localmente.</p>${UI.field('Estrategia',UI.sel('strategy',[['LEXICAL_V1','Búsqueda textual'],['HYBRID_V1','Textual y por significado']],p.strategy))}${UI.field('Preparar fuentes confirmadas nuevas',UI.sel('autoIndex',[['false','Preparación manual'],['true','Preparación automática en segundo plano']],String(p.autoIndex)))}`,onSubmit:async data=>{
  await App.api.put('/api/v1/settings/retrieval',{revision:snapshot.revision,policy:{...p,strategy:data.strategy,autoIndex:data.autoIndex==='true'}});UI.toast('Política institucional guardada.');
 }});
 }catch(err){UI.toast(err.message,'err');}
});

App.act('documentPolicyOpen',async()=>{
 try{const snapshot=await App.api.get('/api/v1/settings/documents');
 const fields=[['maxPdfPages','Máximo de páginas PDF',1,1000],['maxExtractedCharacters','Máximo de caracteres extraídos',200000,10000000],['maxUnitCharacters','Máximo de caracteres por página',16000,500000],['maxChunks','Máximo de fragmentos',1000,20000],['pageTimeoutMs','Tiempo sin progreso por página (ms)',45000,120000],['jobTimeoutMs','Presupuesto por ejecución (ms)',60000,1200000]];
 UI.modal({title:'Procesamiento de documentos',wide:true,submit:'Guardar política',body:`<p>Se aplica a nuevas incorporaciones y reintentos explícitos. Las fuentes, talleres y notas existentes no cambian. La extracción no utiliza el LLM.</p><p>PDF/DOCX: 10 MB. TXT/Markdown: 2 MB. Un documento a la vez; las siguientes incorporaciones esperan en cola.</p><div class="grid g2">${fields.map(([key,label,min,max])=>UI.field(label,UI.input(key,snapshot.policy[key],{type:'number',min,max,req:true}))).join('')}</div>`,onSubmit:d=>{
 const policy=Object.fromEntries(fields.map(([key])=>[key,Number(d[key])]));
 App.api.put('/api/v1/settings/documents',{expectedRevision:snapshot.revision,policy}).then(()=>{UI.close();UI.toast('Política documental guardada.');}).catch(err=>UI.toast(err.message,'err'));return false;
 }});
 }catch(err){UI.toast(err.message,'err');}
});

App.act('instSwitch',el=>{
 // T078: El aislamiento por tenant impide cambiar de institución arbitrariamente en el cliente.
 // El tenant se vincula estrictamente a la sesión autenticada del servidor.
 UI.toast('El cambio de institución requiere autenticación con credenciales del tenant respectivo','warn');
});

App.act('platformBrand',()=>App.go('admin','brand'));
App.act('platformInstitutionReload',async()=>{await App.loadInstitutionBranding(true);App.refresh()});


App.act('regionSave',async(d,form)=>{
 if(form?.dataset.saving==='true')return;
 const owner=S(),key=institutionKey(),button=form?.querySelector('[type="submit"]');
 if(form)form.dataset.saving='true';if(button)button.disabled=true;
 try{
  const current=await App.api.get('/api/v1/settings/branding');
  if(!current?.settings)throw new Error('No fue posible consultar la configuración regional vigente.');
  const regional={...(current.settings.regional||{}),...d};
  const response=await App.api.put('/api/v1/settings/branding',{expectedVersion:current.settings.controlVersion,regional});
  if(!response?.success)throw new Error('El servidor no confirmó el guardado.');
  if(S()!==owner)return;
  App.store.server.set(key,{...current.settings,regional,controlVersion:response.controlVersion});
  App.mutate(s=>{s.region={...s.region,...regional};App.log('Actualizó configuración regional',d.timezone+' · '+d.locale)});
  UI.toast('Configuración regional guardada');
 }catch(error){if(S()===owner)UI.toast('Error al guardar configuración regional: '+error.message,'err')}
 finally{if(form)delete form.dataset.saving;if(button)button.disabled=false}
});

App.act('filesReload',()=>loadFiles(true));
App.act('fileUpload',()=>UI.modal({title:'Subir archivo al almacenamiento seguro',submit:'Subir archivo',body:UI.field('Archivo','<input name="file" type="file" required accept=".pdf,.docx,.txt,.md,.png,.jpg,.jpeg,.webp">'),onSubmit:async(d,form)=>{
 const file=form.elements.file.files[0];if(!file){UI.toast('Selecciona un archivo','err');return false}
 try{const payload=new FormData();payload.append('file',file);await App.api.post('/api/v1/files/upload',payload);await loadFiles(true);UI.toast('Archivo guardado en el servidor')}
 catch(err){UI.toast(err.message,'err');return false}
}}));
App.act('fileDownload',async el=>{el.disabled=true;try{
 const res=await App.api.get('/api/v1/files/meta/'+encodeURIComponent(el.dataset.id));
 const response=await fetch(res.file.downloadUrl,{credentials:'include'});if(!response.ok)throw Error('No fue posible descargar o verificar el archivo.');
 const url=URL.createObjectURL(await response.blob()),a=document.createElement('a');a.href=url;a.download=res.file.filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
 UI.toast('Archivo descargado con integridad verificada');
 }catch(err){UI.toast(err.message,'err')}finally{el.disabled=false}
});

App.act('ltiReload',()=>loadLti(true));
App.act('ltiRetry',async el=>{
 try{await App.api.post('/api/v1/integrations/lti/sync-deliveries/'+encodeURIComponent(el.dataset.id)+'/retry',{});await loadLti(true);UI.toast('Reintento enviado; consulta el estado confirmado.','info')}
 catch(error){UI.toast(error.message||'No se pudo reintentar la entrega.','err')}
});
App.act('ltiConfigSave',async(data,form)=>{
 if(form.dataset.saving)return;form.dataset.saving='true';const button=form.querySelector('[type=submit]');button.disabled=true;
 const parseMap=(value,label)=>{if(!value.trim())return{};let result;try{result=JSON.parse(value)}catch{throw new Error(label+' debe ser JSON válido.')}if(!result||Array.isArray(result)||typeof result!=='object'||Object.values(result).some(v=>typeof v!=='string'||!v.trim()))throw new Error(label+' debe ser un objeto de texto.');return result};
 try{
  const payload={lineItemUrl:data.lineItemUrl.trim()||null,assignmentLineItems:parseMap(data.assignmentLineItems,'Line items'),studentMap:parseMap(data.studentMap,'Mapeo de estudiante'),clearAccessToken:Boolean(data.clearAccessToken)};
  if(data.accessToken.trim())payload.accessToken=data.accessToken.trim();
  await App.api.put('/api/v1/settings/lti',payload);await loadLti(true);UI.toast('Configuración LTI guardada.','ok');
 }catch(error){UI.toast(error.message||'No se pudo guardar la configuración LTI.','err')}
 finally{delete form.dataset.saving;button.disabled=false}
});

App.loadAdminAiConfig=loadAi;
App.act('aiReload',()=>loadAi(true));
})();
