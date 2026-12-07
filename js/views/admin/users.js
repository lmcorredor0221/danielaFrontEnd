/* Administrador · Usuarios, membresías, roles y matriz de permisos.
   Conectado a la API REST (T073) con estados de servidor loading/success/error. */
(()=>{
const e=U.esc,S=()=>App.S(),Q=App.q;
const PERMS=[
 ['Configurar marca, idiomas y autenticación',1,0,0],['Gestionar estructura académica e inscripciones',1,0,0],['Ver analítica institucional agregada',1,0,0],['Ver auditoría',1,0,0],
 ['Crear y editar talleres',0,1,0],['Definir pesos y publicar',0,1,0],['Ver evidencias de sus secciones',0,1,0],['Corregir interpretaciones de la IA',0,1,0],
 ['Realizar talleres y tutorías',0,0,1],['Ver su propio perfil de aprendizaje',0,0,1],['Recibir notificaciones',1,1,1]];

App.loadUsersData = async (force=false) => {
 if (!App.api || typeof App.api.get !== 'function') return;
 const current=App.store.server.get('users');
 if(current.status==='loading'||(!force&&['success','empty','error'].includes(current.status)))return;
 const owner=S();
 if (App.store && App.store.server) App.store.server.loading('users');
 try {
  const res = await App.api.get('/api/v1/academic/users');
  if(S()!==owner)return;
  if (res && Array.isArray(res.users)) {
   const s = S();
   s.users = res.users.map(u => ({
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role,
    provider: u.provider || 'institutional',
    active: u.status === 'ACTIVE',
    status: u.status === 'ACTIVE' ? 'Activo' : (u.status || 'Activo'),
    accessState: u.accessState || 'ACCESS_PENDING',
    accessInvitations: Array.isArray(u.accessInvitations) ? u.accessInvitations.map(invitation => ({
     invitationId: invitation.invitationId, purpose: invitation.purpose, expiresAt: invitation.expiresAt
    })) : []
   }));
   if (App.store && App.store.server) App.store.server.set('users', s.users);
   if (typeof App.refresh === 'function') App.refresh();
  } else throw new Error('El servidor devolvió una lista de usuarios inválida.');
 } catch (err) {
  if (App.store && App.store.server) App.store.server.error('users', err);
  if(S()===owner)App.refresh();
 }
};

App.reg('admin','users',{
 label:'nav.users',
 icon:'users',
 nav:1,
 order:5,
 mount(){
  App.loadUsersData();
 },
 render(){
  const state=App.store.server.get('users');
  if(state.status==='error')return UI.page('Usuarios y roles','',UI.callout(e(state.error?.message||'No fue posible cargar los usuarios.'),'err')+UI.btn('Reintentar','usersReload'));
  const s=S(),tab=UI.tabOf('ut','users'),q=(App.ui.f.uq||'').toLowerCase(),rf=App.ui.f.ur||'';
  const rows=s.users.filter(u=>(!rf||u.role===rf)&&(!q||u.name.toLowerCase().includes(q)||u.email.includes(q)));
  const users=`<div class="card"><div class="chead"><h3>Membresías de ${e(s.brand.name)}</h3><span class="sp"></span>${UI.btn('Importar usuarios','rosterImportOpenUsers',{kind:'sec',icon:'upload',size:'sm',data:{testid:'roster-import-open-users'}})}${UI.btn('Crear usuario','userInvite',{icon:'plus',size:'sm'})}</div>
  <div class="row" style="margin-bottom:10px"><input id="f-uq" data-in="userFilter" data-key="uq" placeholder="Buscar por nombre o correo…" value="${e(App.ui.f.uq||'')}" style="flex:1;min-width:180px" aria-label="Buscar">${UI.sel('r',[['','Todos los roles'],['admin','Administrador'],['docente','Docente'],['estudiante','Estudiante']],rf,{chg:'userRoleFilter',id:'f-ur'})}</div>
  <div class="tbl"><table><thead><tr><th>Usuario</th><th class="hide-sm">Proveedor</th><th>Rol</th><th>Estado</th><th>Acceso institucional</th><th>Acceso PoC</th></tr></thead><tbody>${rows.map(u=>`<tr><td>${UI.avatar(u.name,true)} <b>${e(u.name)}</b><br><small>${e(u.email)}</small></td><td class="hide-sm">${e(u.provider)}</td><td>${UI.sel('r',[['admin','Administrador'],['docente','Docente'],['estudiante','Estudiante']],u.role,{chg:'userRole',data:{id:u.id},id:'ur-'+u.id})}</td><td>${UI.tag(u.status,u.status==='Activo'?'ok':'warn')}</td><td><div>${UI.tag(accessStateLabel(userAccessState(u)),userAccessState(u)==='LOCAL_READY'||userAccessState(u)==='SSO_LINKED'?'ok':'warn')}</div>${UI.btn('Gestionar acceso','userAccessManage',{size:'sm',data:{id:u.id},dis:!u.active})}</td><td>${UI.btn('Gestionar','pilotGrantManage',{size:'sm',data:{id:u.id},dis:!u.active||!['docente','estudiante'].includes(u.role)})}</td></tr>`).join('')||`<tr><td colspan="6">${UI.empty('Sin resultados')}</td></tr>`}</tbody></table></div></div>`;
  const perms=`${UI.callout('Cada registro relevante pertenece a una institución. La API valida siempre <b>Usuario → Institución → Recurso</b>; nunca se confía solo en el identificador enviado por el frontend. Simúlalo en <a data-go="admin/audit">Auditoría y acceso</a>.')}
  <div class="card"><div class="tbl"><table><thead><tr><th>Permiso</th><th>Admin</th><th>Docente</th><th>Estudiante</th></tr></thead><tbody>${PERMS.map(p=>`<tr><td>${p[0]}</td>${[1,2,3].map(i=>`<td>${p[i]?`<span class="tag ok">${UI.i('check',12)}</span>`:'<span class="mut">—</span>'}</td>`).join('')}</tr>`).join('')}</tbody></table></div></div>`;
  return UI.page('Usuarios y roles','Identidad externa, permisos internos.',`${UI.tabs('ut',[{k:'users',l:'Usuarios',n:s.users.length},{k:'perms',l:'Matriz de permisos'}],'users')}${tab==='users'?users:perms}`);
 }
});

App.act('userFilter',el=>{App.ui.f.uq=el.value;App.refresh()});
App.act('usersReload',()=>App.loadUsersData(true));
App.act('userRoleFilter',el=>{App.ui.f.ur=el.value;App.refresh()});

const pilotGrantPath=id=>`/api/v1/academic/users/${encodeURIComponent(id)}/pilot-access-grants`;
const grantStatusLabel=status=>({PENDING:'Pendiente',REVOKED:'Revocada',EXPIRED:'Vencida',CONSUMED:'Utilizada'})[status]||'Sin concesión';
const grantDate=value=>Number.isFinite(Number(value))?new Date(Number(value)).toLocaleString('es-CO',{timeZone:'America/Bogota'}):'No disponible';
const accessStateLabel=state=>({INVITATION_PENDING:'Invitación pendiente',LOCAL_READY:'Contraseña activa',SSO_LINKED:'Proveedor vinculado',ACCESS_PENDING:'Sin acceso configurado'})[state]||'Estado no disponible';
const userAccessState=user=>user.accessInvitations?.length?'INVITATION_PENDING':user.accessState;
const accessInvitationPurposeLabel=purpose=>purpose==='LOCAL_SETUP'?'Configurar contraseña':'Vincular proveedor institucional';
const accessInvitationPath=(userId,id)=>`/api/v1/academic/users/${encodeURIComponent(userId)}/access-invitations/${encodeURIComponent(id)}/revoke`;
App.act('userAccessManage',el=>{
 const user=Q.user(el.dataset.id);if(!user||!user.active)return;
 const invitations=Array.isArray(user.accessInvitations)?user.accessInvitations:[];
 const invitationMarkup=invitations.length?`<h4>Invitaciones vigentes</h4>${invitations.map(invitation=>`<div class="card" data-testid="access-invitation-${e(invitation.purpose)}"><b>${e(accessInvitationPurposeLabel(invitation.purpose))}</b><br><small>Vence: ${e(grantDate(invitation.expiresAt))}</small><div style="margin-top:8px">${UI.btn('Revocar','userAccessRevoke',{kind:'sec',size:'sm',data:{id:user.id,'invitation-id':invitation.invitationId,purpose:invitation.purpose}})}</div></div>`).join('')}`:'<p>No hay invitaciones pendientes. El token de una invitación anterior no se puede recuperar.</p>';
 UI.modal({title:'Acceso institucional',submit:'Emitir invitación',confirmation:true,body:`<div data-testid="institutional-access-state"><p>Usuario: <b>${e(user.name)}</b> · ${e(user.email)}</p><p>Estado: ${UI.tag(accessStateLabel(userAccessState(user)),userAccessState(user)==='LOCAL_READY'||userAccessState(user)==='SSO_LINKED'?'ok':'warn')}</p>${invitationMarkup}<hr><p>Elige el mecanismo habilitado por la institución. El código secreto se muestra una sola vez; comparte enlace y código por un canal seguro. No se envía correo.</p><label class="field" for="institutional-access-purpose"><span>Mecanismo de acceso</span>${UI.sel('purpose',[['LOCAL_SETUP','Configurar contraseña'],['OIDC_LINK','Vincular proveedor institucional']],'LOCAL_SETUP',{id:'institutional-access-purpose'})}</label></div>`,onSubmit:async data=>{
  const purpose=String(data.purpose||'');if(!['LOCAL_SETUP','OIDC_LINK'].includes(purpose))throw new Error('Selecciona un mecanismo de acceso válido.');
  const issued=await App.api.post(`/api/v1/academic/users/${encodeURIComponent(user.id)}/access-invitations`,{purpose});
  if(!issued?.success||!issued?.invitation?.invitationId||typeof issued.token!=='string')throw new Error('El servidor no confirmó la emisión de la invitación.');
  await App.loadUsersData(true);
  UI.modal({title:'Invitación emitida · código de un solo uso',submit:'Cerrar',cancel:false,confirmation:true,body:`<div data-testid="institutional-access-one-time"><p>Comparte ambos valores manualmente con <b>${e(user.name)}</b>. El código no se envía por correo y dejará de mostrarse al cerrar esta ventana.</p><label class="field"><span>Enlace seguro</span><textarea readonly rows="2" aria-label="Enlace de invitación">${e(issued.invitation.accessUrl)}</textarea></label><button type="button" class="btn sec sm" data-act="copyInstitutionalInviteLink">Copiar enlace</button><label class="field"><span>Código de un solo uso</span><textarea readonly rows="2" aria-label="Código de invitación">${e(issued.token)}</textarea></label><button type="button" class="btn sec sm" data-act="copyInstitutionalInviteToken">Copiar código</button><p>Tipo: ${e(accessInvitationPurposeLabel(issued.invitation.purpose))}<br>Vigente hasta: ${e(grantDate(issued.invitation.expiresAt))}</p><p class="footer-note">El servidor conserva únicamente el hash. Después de cerrar, puedes consultar estado y revocar; no se puede volver a revelar el código.</p></div>`});
  return false;
 }});
});
App.act('copyInstitutionalInviteLink',async()=>{try{await navigator.clipboard.writeText(document.querySelector('[data-testid="institutional-access-one-time"] textarea[aria-label="Enlace de invitación"]')?.value||'');UI.toast('Enlace copiado. Compártelo por un canal seguro.')}catch{UI.toast('El navegador no permitió copiar el enlace.','err')}});
App.act('copyInstitutionalInviteToken',async()=>{try{await navigator.clipboard.writeText(document.querySelector('[data-testid="institutional-access-one-time"] textarea[aria-label="Código de invitación"]')?.value||'');UI.toast('Código copiado. Compártelo por un canal seguro.')}catch{UI.toast('El navegador no permitió copiar el código.','err')}});
App.act('userAccessRevoke',el=>{
 const userId=String(el.dataset.id||''),invitationId=String(el.dataset.invitationId||''),purpose=String(el.dataset.purpose||'');
 UI.confirm(`Se revocará la invitación ${accessInvitationPurposeLabel(purpose)} de ${Q.user(userId)?.name||'este usuario'}. ¿Continuar?`,async()=>{
  await App.api.post(accessInvitationPath(userId,invitationId),{});
  await App.loadUsersData(true);UI.toast('Invitación revocada.');UI.close(true);UI.close(true);
 },{title:'Revocar invitación',ok:'Revocar',danger:true});
});
App.act('pilotGrantManage',async el=>{
 const owner=S(),user=Q.user(el.dataset.id);
 if(!user||!['docente','estudiante'].includes(user.role)||user.status!=='Activo')return UI.toast('Solo docentes y estudiantes activos pueden recibir acceso PoC.','err');
 try{
  const state=await App.api.get(pilotGrantPath(user.id));
  if(S()!==owner)return;
  const grant=state?.grant||null,pending=grant?.status==='PENDING';
  const body=`<div data-testid="pilot-grant-state"><p>Usuario: <strong>${e(user.name)}</strong></p><p>Estado: ${UI.tag(grantStatusLabel(grant?.status),pending?'warn':grant?.status==='CONSUMED'?'ok':'')}</p>${grant?`<p>Emitida: ${e(grantDate(grant.createdAt))}<br>Vigente hasta: ${e(grantDate(grant.expiresAt))}</p>`:'<p>Este usuario aún no tiene una concesión de acceso PoC.</p>'}<p class="footer-note">${pending?'El código secreto se mostró una sola vez al emitirlo y no se puede recuperar tras cerrar o recargar. Puedes revocar esta concesión y emitir una nueva.':'La emisión entrega un código de un solo uso para compartir manualmente; no envía correo ni confirma la identidad del buzón.'}</p></div>`;
  UI.modal({title:'Acceso temporal al piloto',submit:pending?'Revocar concesión':'Emitir código de acceso',confirmation:true,body,
   onSubmit:async()=>{
    if(pending){
     await App.api.delete(`${pilotGrantPath(user.id)}/${encodeURIComponent(grant.invitationId)}`);
     if(S()===owner){await App.loadUsersData(true);UI.toast('Concesión PoC revocada.');}
     return true;
    }
    const issued=await App.api.post(pilotGrantPath(user.id));
    if(!issued?.success||!issued?.grant?.invitationId||typeof issued.token!=='string')throw new Error('El servidor no confirmó la emisión del código.');
    if(S()!==owner)return true;
    await App.loadUsersData(true);
    if(S()!==owner)return true;
    UI.modal({title:'Código de acceso emitido',cancelLabel:'Cerrar',submit:'Listo, copié el acceso',confirmation:true,
      body:`<div data-testid="pilot-grant-one-time"><p>Comparte manualmente el enlace y este código con <strong>${e(user.name)}</strong>. El código no se enviará por correo y dejará de mostrarse al cerrar esta ventana.</p><div class="field"><label>Enlace de acceso</label><textarea readonly rows="2" aria-label="Enlace de acceso PoC">${e(issued.grant.accessUrl)}</textarea></div><div class="field"><label>Código de un solo uso</label><textarea readonly rows="2" aria-label="Código de acceso PoC">${e(issued.token)}</textarea></div><p>Vigente hasta: ${e(grantDate(issued.grant.expiresAt))}</p><p class="footer-note">El servidor conserva solo el hash. Después de cerrar, puedes consultar estado y vigencia o revocar; no puede volver a revelar este código.</p></div>`});
    return false;
   }});
 }catch(error){if(S()===owner)UI.toast(error.message||'No se pudo consultar el estado de acceso PoC.','err')}
});

App.act('userRole',async el=>{const u=Q.user(el.dataset.id),s=S();
 if(el.value==='estudiante'&&s.sections.some(x=>x.teacherId===u.id)){UI.toast('Tiene secciones asignadas como docente. Reasígnalas primero.','err');return App.refresh()}
 const newRole=el.value;
 if(App.api&&typeof App.api.put==='function'){
  try{
   const res=await App.api.put('/api/v1/academic/users/'+encodeURIComponent(u.id)+'/role',{role:newRole});
   if(!res?.success||!res.user?.id)throw new Error('El servidor no confirmó el cambio de rol.');
   await App.loadUsersData(true);
   UI.toast('Rol actualizado');
  }catch(errApi){
   if(errApi?.status===409){
    await App.loadUsersData(true);
    UI.toast(errApi.message||'La institución debe conservar al menos un administrador activo.','err');
   }else{
    if(App.store&&App.store.server)App.store.server.error('users',errApi);
    UI.toast(errApi.message||'Error al cambiar rol en el servidor','err');
    App.refresh();
   }
  }
 }else{UI.toast('No hay conexión con el servicio de usuarios.','err');App.refresh()}
});

App.act('userInvite',()=>UI.modal({title:'Crear usuario institucional',submit:'Crear usuario',body:`${UI.field('Nombre',UI.input('name','',{req:1}))}${UI.field('Correo institucional',UI.input('email','',{type:'email',req:1,ph:'persona@andina.edu'}))}${UI.field('Rol',UI.sel('role',[['docente','Docente'],['estudiante','Estudiante'],['admin','Administrador']],'docente'))}`,
 onSubmit:async d=>{if(!d.name.trim())return UI.toast('El nombre es obligatorio','err')||false;if(!/^\S+@\S+\.\S+$/.test(d.email))return UI.toast('Correo inválido','err')||false;
  const dom=(S().authProviders.find(p=>p.enabled&&p.domain)||{}).domain;if(dom&&!d.email.endsWith('@'+dom)&&!d.email.endsWith('.'+dom))return UI.toast('El correo debe pertenecer a @'+dom+' (restricción de dominio)','err')||false;
  if(S().users.some(u=>u.email===d.email))return UI.toast('Ese correo ya existe','err')||false;

  if(!App.api||typeof App.api.post!=='function')return UI.toast('No hay conexión con el servicio de usuarios.','err')||false;
  try{
   const res=await App.api.post('/api/v1/academic/users',{name:d.name.trim(),email:d.email.trim().toLowerCase(),role:d.role,provider:'institutional'});
   if(!res?.success||!res.user?.id)throw new Error('El servidor no confirmó la creación del usuario.');
   await App.loadUsersData(true);UI.toast('Usuario institucional creado. El acceso se valida al iniciar sesión.');
  }catch(errApi){
   if(App.store&&App.store.server)App.store.server.error('users',errApi);
   UI.toast(errApi.message||'Error al crear usuario en el servidor','err');return false;
  }
}}));
})();
