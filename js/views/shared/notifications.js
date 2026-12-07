/* Centro de notificaciones: sólo avisos y confirmaciones persistidos. */
(()=>{
const e=U.esc,S=()=>App.S();
const ICON={publicado:'book',vence:'clock',incompleto:'alert',retro:'chat',revision:'eye',brecha:'chart',intervencion:'flag',horario:'clock',invitacion:'mail',info:'bell'};
const owner=()=>JSON.stringify([S().session?.tenantId,App.me().id]);
const mine=role=>(S().notifs||[]).filter(n=>n.to===App.me(role).id&&n.serverOwner===owner());
const refresh=()=>{if(typeof App.refresh==='function')App.refresh()};
let notifLoading=false,notifError=null,actionError=null,syncedOwner=null,loadingOwner=null,screenOwner=null;
const reading=new Set();

App.loadNotifications=async function(force=false){
 const currentOwner=owner(),userId=App.me().id;
 if(!App.api?.get){notifError='No se pueden consultar las notificaciones en este momento.';refresh();return}
 if((notifLoading&&loadingOwner===currentOwner)||(syncedOwner===currentOwner&&!force))return;
 notifLoading=true;loadingOwner=currentOwner;notifError=null;actionError=null;
 refresh();
 try{
  const res=await App.api.get('/api/v1/notifications');
  if(!res?.success||!Array.isArray(res.notifications))throw new Error('Respuesta de notificaciones inválida.');
  if(owner()!==currentOwner)return;
  App.mutate(s=>{
   // The endpoint is recipient-scoped; its DTO has read/title/body rather
   // than userId/readAt/payload or an email delivery status.
   s.notifs=res.notifications.map(n=>({id:n.id,to:userId,type:n.type||'info',
    title:n.title,text:n.body,at:Number(n.createdAt),read:n.read===true,link:n.link,
    metadata:n.metadata,serverOwner:currentOwner}));
   s.notifsSynced=true;
  },true);
  syncedOwner=currentOwner;
 }catch(_error){
  if(owner()===currentOwner)notifError='No fue posible cargar tus notificaciones. Intenta de nuevo.';
 }finally{
  if(loadingOwner===currentOwner){notifLoading=false;loadingOwner=null;refresh()}
 }
};

App.emailHtml=(subject,body,cta,brand)=>{const b=brand||S().brand;return `<div class="pv email" style="--brand:${b.color}"><div class="eh"><div class="logo" style="background:#ffffff33">${b.logo?`<img src="${b.logo}" alt="">`:e(b.name[0])}</div>${e(b.name)}</div><div class="eb"><h3>${e(subject)}</h3><p>${body}</p>${cta?`<p><span class="btn">${e(cta)}</span></p>`:''}</div><div class="ef">${e(b.emailFooter)}<br>${e(b.legal)}</div></div>`};

['admin','docente','estudiante'].forEach(role=>{
 App.reg(role,'notifs',{label:'nav.notifs',icon:'bell',nav:1,order:98,render(){
  if(screenOwner!==owner()){screenOwner=owner();notifError=null;actionError=null;reading.clear();if(loadingOwner!==owner())notifLoading=false}
  if(syncedOwner!==owner()&&!notifLoading&&!notifError)setTimeout(()=>App.loadNotifications(),0);
  const list=mine(role),f=UI.tabOf('nf','all'),shown=f==='unread'?list.filter(n=>!n.read):list;
  let content;
  if(notifLoading&&loadingOwner===owner()){
   content='<div class="card" role="status" style="padding:24px;text-align:center">Cargando notificaciones…</div>';
  }else if(notifError){
   content=`<div class="card" role="alert" data-notification-error style="padding:24px">${e(notifError)} ${UI.btn('Reintentar','notifRetry',{size:'sm',kind:'sec'})}</div>`;
  }else{
   content=`${actionError?`<div class="callout err" role="alert" data-notification-error>${e(actionError)}</div>`:''}<div class="card">${shown.length?`<div class="list">${shown.map(n=>`<div class="li" data-notification-id="${e(n.id)}" data-read="${n.read?'true':'false'}"><span class="avatar" style="${n.read?'':'background:var(--brand);color:#fff'}">${UI.i(ICON[n.type]||'bell',16)}</span><div class="grow"><div class="t" style="${n.read?'font-weight:500':''}">${e(n.title||'Notificación')}</div><div>${e(n.text||'')}</div><div class="s">${Number.isFinite(n.at)?U.ago(n.at):''}${n.read?'':' · <b style="color:var(--brand)">nuevo</b>'}</div></div>
    ${UI.btn('Ver aviso','notifMail',{kind:'ghost',size:'sm',data:{id:n.id}})}${n.link?UI.btn('Abrir','notifOpen',{size:'sm',disabled:reading.has(n.id),data:{id:n.id}}):''}${n.read?'':UI.btn('','notifRead',{kind:'ghost',size:'sm',icon:'check',title:'Marcar leída',disabled:reading.has(n.id),data:{id:n.id}})}</div>`).join('')}</div>`:UI.empty('No hay notificaciones','bell')}
   ${list.some(n=>!n.read)?`<div style="margin-top:10px">${UI.btn('Marcar todo como leído','notifAll',{kind:'sec',size:'sm',disabled:reading.size>0,data:{role}})}</div>`:''}</div>`;
  }
  return UI.page('Centro de notificaciones','Avisos de tu institución y seguimiento de tus actividades.',
   `<div class="split"><div>${UI.tabs('nf',[{k:'all',l:'Todas',n:list.length},{k:'unread',l:'Sin leer',n:list.filter(n=>!n.read).length}],'all')}${content}</div>
   ${UI.card('Preferencias','<div class="stack"><p>Los avisos disponibles se muestran en este centro.</p><p class="mut">El cambio de preferencias de correo y recordatorios aún no está disponible en esta vista.</p></div>')}</div>`);
 }});
});

async function markRead(id){
 const currentOwner=owner(),item=mine(S().session.role).find(n=>n.id===id);
 if(!item)throw new Error('Aviso no disponible.');
 if(item.read)return;
 if(!App.api?.patch)throw new Error('No se pudo confirmar la lectura.');
 reading.add(id);
 try{
  const result=await App.api.patch('/api/v1/notifications/'+encodeURIComponent(id)+'/read',{});
  if(result?.success!==true||result.id!==id||result.read!==true)throw new Error('Lectura no confirmada.');
  if(owner()!==currentOwner)throw new Error('La sesión cambió.');
  App.mutate(s=>{const row=s.notifs.find(n=>n.id===id&&n.serverOwner===currentOwner);if(row)row.read=true},true);
 }finally{reading.delete(id)}
}
App.act('notifRetry',()=>App.loadNotifications(true));
App.act('notifRead',async el=>{
 actionError=null;
 const pending=markRead(el.dataset.id);refresh();
 try{await pending}catch(_error){actionError='No se pudo marcar el aviso como leído. Puedes intentarlo de nuevo.'}
 refresh();
});
App.act('notifAll',async el=>{
 actionError=null;
 const requests=mine(el.dataset.role).filter(n=>!n.read).map(n=>markRead(n.id));refresh();
 const results=await Promise.allSettled(requests),failed=results.filter(result=>result.status==='rejected').length;
 if(failed)actionError=`No se confirmó la lectura de ${failed} aviso${failed===1?'':'s'}.${failed<results.length?' Los demás cambios se guardaron.':''}`;
 refresh();
});
App.act('notifOpen',async el=>{
 const n=mine(S().session.role).find(x=>x.id===el.dataset.id);
 if(!n?.link)return;
 const [role,key,param]=String(n.link).replace(/^#?\//,'').split('/');
 if(!App.routes[role]?.[key]){actionError='El enlace de este aviso no está disponible.';refresh();return}
 try{await markRead(n.id);App.go(role,key,param)}catch(_error){actionError='No se pudo confirmar la lectura del aviso. Intenta de nuevo.';refresh()}
});
App.act('notifMail',el=>{const n=mine(S().session.role).find(x=>x.id===el.dataset.id);if(n)UI.modal({title:n.title||'Detalle del aviso',cancel:false,body:`<p>${e(n.text||'')}</p>`})});
})();
