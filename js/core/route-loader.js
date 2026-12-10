/* Carga sólo los módulos de vista del rol autenticado y conserva caché por contenido. */
(()=>{
const loadedScripts=new Set(),roleLoads=new Map();
App.routeViewsLoaded=new Set();
App.routeViewsLoadError=null;

async function readManifest(){
 const response=await fetch(new URL('js/role-manifest.json',document.baseURI),{cache:'no-cache',credentials:'same-origin'});
 if(!response.ok)throw new Error('No se pudo consultar el manifiesto de navegación.');
 const manifest=await response.json();
 if(!manifest||typeof manifest!=='object'||!manifest.roles)throw new Error('El manifiesto de navegación no tiene un formato válido.');
 return manifest;
}

function loadScript(entry){
 const item=typeof entry==='string'?{path:entry}:entry;
 if(!item||typeof item.path!=='string'||!/^js\/views\/[A-Za-z0-9_./-]+\.js$/.test(item.path))return Promise.reject(new Error('El manifiesto contiene una vista inválida.'));
 const key=`${item.path}:${item.hash||''}`;
 if(loadedScripts.has(key))return Promise.resolve();
 const existing=roleLoads.get(key);if(existing)return existing;
 const pending=new Promise((resolve,reject)=>{
  const script=document.createElement('script');script.async=false;script.dataset.routeModule=item.path;
  const source=new URL(item.path,document.baseURI);if(typeof item.hash==='string'&&/^[a-f0-9]{16}$/i.test(item.hash))source.searchParams.set('v',item.hash);
  const timeout=setTimeout(()=>{script.remove();reject(new Error(`La vista ${item.path} tardó demasiado en cargar.`))},15000);
  script.onload=()=>{clearTimeout(timeout);loadedScripts.add(key);resolve()};
  script.onerror=()=>{clearTimeout(timeout);script.remove();reject(new Error(`No se pudo cargar la vista ${item.path}.`))};
  script.src=source.href;document.head.append(script);
 }).finally(()=>roleLoads.delete(key));
 roleLoads.set(key,pending);return pending;
}

App.loadRoleViews=async role=>{
 if(App.routeViewsLoaded.has(role))return true;
 if(roleLoads.has(`role:${role}`))return roleLoads.get(`role:${role}`);
 const pending=(async()=>{
  const manifest=await readManifest(),roleScripts=manifest.roles?.[role];
  if(!Array.isArray(roleScripts))throw new Error(`No hay vistas registradas para el rol ${role}.`);
  for(const entry of [...(manifest.shared||[]),...roleScripts])await loadScript(entry);
  App.routeViewsLoaded.add(role);App.routeViewsLoadError=null;return true;
 })().catch(error=>{App.routeViewsLoadError=error;throw error}).finally(()=>roleLoads.delete(`role:${role}`));
 roleLoads.set(`role:${role}`,pending);return pending;
};
})();
