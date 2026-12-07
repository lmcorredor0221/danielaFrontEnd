/* Registro de rutas por rol. Formato de URL: #/{rol}/{ruta}/{param} */
App.reg=(role,key,def)=>{App.routes[role][key]=def};
App.parse=()=>{const p=location.hash.replace(/^#\/?/,'').split('/');return {role:p[0],key:p[1],param:p[2],subparam:p[3]}};
App.go=(path,key,param,subparam)=>{
  const h='#/'+(key?[path,key,param,subparam].filter(Boolean).join('/'):path);
  if(location.hash===h)App.refresh();else location.hash=h;
};
App.navItems=role=>Object.entries(App.routes[role]).filter(([k,d])=>d.nav).sort((a,b)=>a[1].order-b[1].order);
App.START={admin:'home',docente:'sections',estudiante:'subjects'};
