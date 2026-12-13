/* Administrador · Inicio: estado de configuración calculado desde los datos. */
(()=>{
const e=U.esc,S=()=>App.S();
const summaryKey=()=>`admin_dashboard_${S().session?.tenantId||''}`;
async function loadSummary(force=false){
 const key=summaryKey(),state=App.store.server.get(key);if(!force&&['loading','success'].includes(state.status))return;
 App.store.server.loading(key);try{const response=await App.api.get('/api/v1/academic/dashboard-summary');if(!response?.success||!response.summary)throw new Error('No se confirmó el resumen institucional.');App.store.server.set(key,response.summary)}catch(error){App.store.server.error(key,error)}
 if(App.parse().role==='admin'&&App.parse().key==='home')App.refresh();
}
App.act('dashboardSummaryRetry',()=>loadSummary(true));
App.reg('admin','home',{label:'nav.home',icon:'home',nav:1,order:1,mountOnChange:true,mount(){loadSummary();App.loadAuthProviders?.();App.loadAdminAiConfig?.();App.loadAdminAudit?.()},render(){
 const s=S(),summaryState=App.store.server.get(summaryKey()),summary=summaryState.data||{},langs=Array.isArray(s.brand?.langs)?s.brand.langs:[];
 const unassignedSections=Number(summary.unassignedSections)||0,unassignedEnrollments=Number(summary.unassignedEnrollments)||0;
 const ai=App.store.server.get(`admin_ai_${s.session?.tenantId}`).data;
 const events=App.store.server.get(`admin_audit_${s.session?.tenantId}`).data||[];
 const checks=[
  ['Marca configurada y aplicada',s.brand.saved&&JSON.stringify(s.brandDraft||s.brand)===JSON.stringify(s.brand),'brand'],
  ['Idiomas español e inglés habilitados',langs.includes('es')&&langs.includes('en'),'brand'],
  ['Acceso institucional configurado',App.config?.authMode==='local'||s.authProviders.some(p=>p.enabled&&p.clientId),'auth'],
  ['Proveedor de IA configurado',!!ai?.hasKey?.[ai?.activeProvider],'auth'],
  ['Estructura académica creada',Number(summary.subjects)>0&&Number(summary.sections)>0,'academic'],
  ['Docente asignado a todas las secciones',summaryState.status==='success'&&!unassignedSections,'academic'],
  ['Estudiantes asignados a un grupo',summaryState.status==='success'&&!unassignedEnrollments,'academic']];
 const ok=checks.filter(c=>c[1]).length;
 const periodLabel=summary.currentPeriodName?'Período '+e(summary.currentPeriodName):'Sin período vigente';
 return UI.page('Panel de la institución',e(s.brand.name)+' · '+periodLabel,
 `${summaryState.status==='error'?`${UI.callout('No fue posible consultar los conteos institucionales. '+e(summaryState.error?.message||''),'err','alert')}${UI.btn('Reintentar','dashboardSummaryRetry',{kind:'sec',size:'sm'})}`:''}
 ${unassignedSections?UI.callout(`<b>${unassignedSections} sección(es) sin docente.</b> <a data-go="admin/academic">Asignar ahora</a>`,'warn','alert'):''}
 ${unassignedEnrollments?UI.callout(`<b>${unassignedEnrollments} inscripción(es)</b> aún sin grupo. <a data-go="admin/academic">Asignar grupo</a>`,'warn','alert'):''}
 <div class="grid g4">${UI.kpi(academicText('units'),summary.faculties??'—')}${UI.kpi(academicText('active'),summary.subjects??'—')}${UI.kpi(academicText('sections'),summary.sections??'—',{foot:summaryState.status==='success'?`${summary.sections-unassignedSections} con docente`:''})}${UI.kpi('Estudiantes',summary.students??'—',{foot:summaryState.status==='success'?`${summary.enrollments} inscripciones`:''})}</div>
 <div class="split" style="margin-top:16px">
  ${UI.card('Lista de puesta en marcha',`<div class="row" style="margin-bottom:8px"><b>${ok} de ${checks.length}</b><span class="sp"></span>${UI.bar(ok/checks.length*100,ok===checks.length?'ok':'')}</div><div class="list">${checks.map(c=>`<div class="li"><span class="avatar sm" style="${c[1]?'background:var(--ok-bg);color:var(--ok)':'background:var(--warn-bg);color:var(--warn)'}">${UI.i(c[1]?'check':'alert',14)}</span><span class="grow">${c[0]}</span>${c[1]?'':`<a data-go="admin/${c[2]}">Resolver</a>`}</div>`).join('')}</div>`)}
  ${UI.card('Actividad reciente',`<div class="list">${events.slice(0,6).map(a=>`<div class="li">${UI.avatar(a.actorId,true)}<div class="grow"><div class="t">${e(a.action)}</div><div class="s">${e(a.entity)} · ${e(a.actorId)}</div></div><small>${U.ago(a.timestamp)}</small></div>`).join('')}</div><div style="margin-top:8px"><a data-go="admin/audit">Ver auditoría completa →</a></div>`)}
 </div>`);
}});
})();
