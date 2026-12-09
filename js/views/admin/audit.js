/* Auditoría persistida; sin referencias a usuarios de semilla. */
(()=>{
const e=U.esc,S=()=>App.S(),key=()=>`admin_audit_${S().session?.tenantId}`;
const actionLabel=action=>({COHORT_CALIBRATION_APPLIED:'Ajuste de cohorte aplicado',COHORT_CALIBRATION_REVERTED:'Ajuste de cohorte revertido',COHORT_POLICY_UPDATED:'Política de cohorte actualizada'})[action]||action;
async function load(force=false){const k=key(),owner=S(),state=App.store.server.get(k);
 if(state.status==='loading'||(!force&&state.status!=='idle'))return;
 App.store.server.loading(k);
 try{const res=await App.api.get('/api/v1/analytics/audit-events');if(S()!==owner)return;App.store.server.set(k,res.events||[])}
 catch(err){if(S()===owner)App.store.server.error(k,err)}if(S()===owner&&App.parse().role==='admin'&&(['audit','home'].includes(App.parse().key)))App.refresh();
}
App.reg('admin','audit',{label:'nav.audit',icon:'shield',nav:1,order:7,mount(){load()},render(){
 const state=App.store.server.get(key()),q=(App.ui.f.aq||'').toLowerCase(),role=App.ui.f.ar||'';
 const rows=(state.data||[]).filter(a=>(!role||a.actorRole===role)&&(!q||[a.action,a.entity,a.actorId].join(' ').toLowerCase().includes(q)));
 return UI.page('Auditoría y acceso','Eventos registrados por el servidor para la institución de esta sesión.',
 UI.callout('La API valida los permisos y el acceso a cada recurso. Consulta la matriz de roles en Usuarios y roles. Este registro es de solo lectura.')+
 `<div class="card"><div class="chead"><h3>Registro de auditoría</h3><span class="sp"></span>${UI.btn('Actualizar','auditReload',{kind:'sec'})}</div>
 ${state.status==='error'?UI.callout(e(state.error?.message),'err'):state.status==='loading'?UI.loading('Consultando auditoría…'):''}
 <div class="row"><input aria-label="Buscar" data-in="auditFilter" value="${e(App.ui.f.aq||'')}" placeholder="Buscar acción, entidad o usuario…">${UI.sel('role',[['','Todos los roles'],['admin','Administrador'],['docente','Docente'],['estudiante','Estudiante']],role,{chg:'auditRole'})}</div>
 <div class="tbl"><table><thead><tr><th>Fecha</th><th>Usuario</th><th>Acción</th><th>Entidad</th><th>Correlación</th></tr></thead><tbody>${rows.map(a=>`<tr><td>${U.dt(a.timestamp)}</td><td>${e(a.actorId)}<br>${e(a.actorRole)}</td><td>${e(actionLabel(a.action))}</td><td>${e(a.entity)} ${e(a.entityId||'')}</td><td><code>${e(a.correlationId||'—')}</code></td></tr>`).join('')||'<tr><td colspan="5">Sin registros para estos filtros.</td></tr>'}</tbody></table></div></div>`);
}});
App.loadAdminAudit=load;
App.act('auditReload',()=>load(true));
App.act('auditFilter',el=>{App.ui.f.aq=el.value;App.refresh()});
App.act('auditRole',el=>{App.ui.f.ar=el.value;App.refresh()});
})();
