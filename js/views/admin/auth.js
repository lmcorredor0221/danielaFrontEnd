/* La administración institucional consulta estado; los cambios técnicos se gestionan en la consola global. */
(()=>{
const e=U.esc,S=()=>App.S(),key=()=>`admin_auth_${S().session?.tenantId}`;
async function load(force=false){
 const k=key(),owner=S(),state=App.store.server.get(k);
 if(state.status==='loading'||(!force&&state.status!=='idle'))return;
 App.store.server.loading(k);
 try{const res=await App.api.get('/api/v1/settings/auth-providers');if(S()!==owner)return;
  if(!Array.isArray(res.providers))throw Error('Respuesta de proveedores inválida.');
  owner.authProviders=res.providers.map(p=>({...p,domain:p.domain_restriction,secretConfigured:p.secret_configured}));
  App.store.server.set(k,{providers:owner.authProviders});
 }catch(err){if(S()===owner)App.store.server.error(k,err)}
 if(S()===owner&&App.parse().role==='admin'&&(['auth','home'].includes(App.parse().key)))App.refresh();
}
function validationStatus(provider){
 const value=provider.validation_status||provider.validationStatus||'NOT_VALIDATED';
 return value==='VALID'?'Metadata validada':value==='INVALID'?'Metadata no válida':value==='UNKNOWN'?'No se pudo confirmar':'Pendiente de validación';
}
App.reg('admin','auth',{label:'nav.auth',icon:'key',nav:1,order:3,mount(){load()},render(){
 const state=App.store.server.get(key()),tab=UI.tabOf('at','prov');
 const providers=state.status==='error'?UI.callout(e(state.error?.message),'err')+UI.btn('Reintentar','authReload'):state.status!=='success'?UI.loading('Consultando proveedores…'):
  UI.callout('La configuración de identidad (proveedor, credenciales y política de acceso) la administra el superusuario desde la consola de plataforma. Aquí puedes consultar su estado; no se muestran secretos ni controles de edición.','info')+
  `<div class="card"><div class="chead"><h3>Proveedores de identidad</h3><span class="sp"></span>${UI.btn('Actualizar','authReload',{kind:'sec'})}</div><div class="tbl"><table><thead><tr><th>Proveedor</th><th>Emisor</th><th>Estado</th><th>Credencial</th></tr></thead><tbody>${(S().authProviders||[]).map(p=>`<tr><td><b>${e(p.name)}</b><br><small>${e(p.domain||'Sin restricción de dominio')}</small></td><td>${e(p.issuer_url||p.issuer||'—')}</td><td>${e(validationStatus(p))}${p.enabled?' · habilitado':' · deshabilitado'}</td><td>${p.secretConfigured?'Configurada':'No configurada'}</td></tr>`).join('')||'<tr><td colspan="4">No hay proveedores configurados.</td></tr>'}</tbody></table></div></div>`;
 const body=tab==='prov'?providers:UI.card('Proveedores de IA',UI.callout('Los modelos, credenciales y cuotas de IA se administran desde la consola global de plataforma. Esta sección no ofrece edición institucional.','info'));
 return UI.page('Acceso e IA','Estado de identidad y configuración institucional.',UI.tabs('at',[{k:'prov',l:'Proveedores de identidad'},{k:'ai',l:'Proveedores de IA'}],'prov')+body);
}});
App.loadAuthProviders=load;
App.act('authReload',()=>load(true));
})();
