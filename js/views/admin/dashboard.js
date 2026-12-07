/* Administrador · Inicio: estado de configuración calculado desde los datos. */
(()=>{
const e=U.esc,S=()=>App.S();
App.reg('admin','home',{label:'nav.home',icon:'home',nav:1,order:1,mount(){App.loadAcademicData?.();App.loadAuthProviders?.();App.loadAdminAiConfig?.();App.loadAdminAudit?.()},render(){
 const s=S(),Q=App.q,un=s.sections.filter(x=>!x.teacherId),pend=s.enrollments.filter(x=>!x.sectionId),langs=Array.isArray(s.brand?.langs)?s.brand.langs:[],currentPeriod=Array.isArray(s.periods)?s.periods.find(p=>p&&p.current):null;
 const ai=App.store.server.get(`admin_ai_${s.session?.tenantId}`).data;
 const events=App.store.server.get(`admin_audit_${s.session?.tenantId}`).data||[];
 const checks=[
  ['Marca configurada y aplicada',s.brand.saved&&JSON.stringify(s.brandDraft||s.brand)===JSON.stringify(s.brand),'brand'],
  ['Idiomas español e inglés habilitados',langs.includes('es')&&langs.includes('en'),'brand'],
  ['Acceso institucional configurado',App.config?.authMode==='local'||s.authProviders.some(p=>p.enabled&&p.clientId),'auth'],
  ['Proveedor de IA configurado',!!ai?.hasKey?.[ai?.activeProvider],'auth'],
  ['Estructura académica creada',s.subjects.length>0&&s.sections.length>0,'academic'],
  ['Docente asignado a todas las secciones',!un.length,'academic'],
  ['Estudiantes asignados a un grupo',!pend.length,'academic']];
 const ok=checks.filter(c=>c[1]).length;
 const periodLabel=currentPeriod?.name?'Período '+e(currentPeriod.name):'Sin período vigente';
 return UI.page('Panel de la institución',e(s.brand.name)+' · '+periodLabel,
 `${un.length?UI.callout(`<b>${un.length} sección sin docente:</b> ${un.map(x=>e(Q.secName(x))).join(', ')}. <a data-go="admin/academic">Asignar ahora</a>`,'warn','alert'):''}
 ${pend.length?UI.callout(`<b>${pend.length} estudiantes inscritos</b> aún sin grupo. <a data-go="admin/academic">Asignar grupo</a>`,'warn','alert'):''}
 <div class="grid g4">${UI.kpi('Facultades',s.faculties.length)}${UI.kpi('Materias activas',s.subjects.length)}${UI.kpi('Secciones',s.sections.length,{foot:`${s.sections.length-un.length} con docente`})}${UI.kpi('Estudiantes',s.users.filter(u=>u.role==='estudiante').length,{foot:`${s.enrollments.length} inscripciones`})}</div>
 <div class="split" style="margin-top:16px">
  ${UI.card('Lista de puesta en marcha',`<div class="row" style="margin-bottom:8px"><b>${ok} de ${checks.length}</b><span class="sp"></span>${UI.bar(ok/checks.length*100,ok===checks.length?'ok':'')}</div><div class="list">${checks.map(c=>`<div class="li"><span class="avatar sm" style="${c[1]?'background:var(--ok-bg);color:var(--ok)':'background:var(--warn-bg);color:var(--warn)'}">${UI.i(c[1]?'check':'alert',14)}</span><span class="grow">${c[0]}</span>${c[1]?'':`<a data-go="admin/${c[2]}">Resolver</a>`}</div>`).join('')}</div>`)}
  ${UI.card('Actividad reciente',`<div class="list">${events.slice(0,6).map(a=>`<div class="li">${UI.avatar(a.actorId,true)}<div class="grow"><div class="t">${e(a.action)}</div><div class="s">${e(a.entity)} · ${e(a.actorId)}</div></div><small>${U.ago(a.timestamp)}</small></div>`).join('')}</div><div style="margin-top:8px"><a data-go="admin/audit">Ver auditoría completa →</a></div>`)}
 </div>`);
}});
})();
