/* Administrador · Marca blanca e idiomas, con borrador, validación de contraste y vistas previas. */
(()=>{
const e=U.esc,S=()=>App.S();
const PRESETS=['#1f6feb','#0e9384','#7a5af8','#e04f16','#c11574','#344054'];
const dirty=s=>JSON.stringify(s.brandDraft)!==JSON.stringify(s.brand);
const brandKey=()=>`institution_branding_${S().session?.tenantId||'unknown'}`;
const LONG={name:'Universidad Nacional Autónoma de Investigación y Desarrollo Tecnológico',tag:'Formando profesionales comprometidos con la transformación social y el desarrollo sostenible'};

function preview(d,surface,long){
 const nm=long?LONG.name:d.name,tg=long?LONG.tag:d.tagline,logo=d.logo?`<img src="${d.logo}" alt="">`:e(d.name[0]||'?');
 const st=`style="--brand:${d.color}"`;
 if(surface==='login')return `<div class="pv" ${st}><div class="pv-login"><div class="pv-hero ${d.loginImg==='g2'?'g2s':d.loginImg==='g3'?'g3s':''}"><div class="logo" style="margin-bottom:auto;background:#ffffff33">${logo}</div><b style="font-size:16px">${e(nm)}</b><small style="color:#fff;opacity:.85">${e(tg)}</small></div><div class="pv-form"><b>Iniciar sesión</b><small class="mut">${e(d.welcome)}</small><span class="btn sec" style="justify-content:flex-start">Continuar con Microsoft</span><span class="btn sec" style="justify-content:flex-start">Continuar con Google</span><small class="mut">${e(d.legal)}</small></div></div></div>`;
 if(surface==='app')return `<div class="pv" ${st}><div class="pv-bar"><div class="logo" style="background:#ffffff33;width:28px;height:28px">${logo}</div><b style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${e(nm)}</b></div><div style="display:grid;grid-template-columns:110px 1fr;min-height:200px"><div style="border-right:1px solid var(--line);padding:10px;font-size:12px"><div class="navl on" style="padding:6px 8px">Mis materias</div><div class="navl" style="padding:6px 8px">Perfil</div><div class="navl" style="padding:6px 8px">Avisos</div></div><div style="padding:14px"><b>Hola, Laura</b><p class="mut">Continúa donde quedaste</p><div class="card" style="padding:10px"><b>Fundamentos de Analítica en Excel</b><div style="margin:6px 0">${UI.bar(45)}</div><span class="btn sm">Continuar</span> <span class="tag">En desarrollo</span></div></div></div></div>`;
 if(surface==='email')return App.emailHtml('Nuevo taller publicado: Fundamentos de Analítica en Excel','Tu docente publicó un nuevo taller en Analítica de Negocios y Emprendimiento. Vence en 5 días.','Abrir taller',d);
 return `<div class="phone" ${st}><div class="pv-bar"><div class="logo" style="background:#ffffff33;width:24px;height:24px;font-size:11px">${logo}</div><b style="font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${e(nm)}</b></div><div style="padding:12px;font-size:12px"><b>Hola, Laura</b><div class="card" style="padding:8px;margin:8px 0"><b>Fundamentos de Analítica en Excel</b>${UI.bar(45)}<span class="btn sm" style="margin-top:6px">Continuar</span></div><div class="row"><span class="tag">En desarrollo</span><span class="tag ok">Con apoyo</span></div></div></div>`;
}

App.reg('admin','brand',{
 label:'nav.brand',
 icon:'drop',
 nav:1,
 order:2,
 mount(){
  if(App.store.server.get(brandKey()).status==='idle'&&App.loadInstitutionBranding)
   App.loadInstitutionBranding().then(()=>App.refresh());
 },
 render(){
  const resource=App.store.server.get(brandKey());
  if(resource.status==='error')return UI.page('Marca e idiomas','',UI.callout(e(resource.error?.message||'No fue posible cargar la configuración institucional.'),'err')+UI.btn('Reintentar','brandReload',{kind:'sec'}));
  if(resource.status!=='success')return UI.page('Marca e idiomas','',UI.loading('Cargando configuración institucional…'));
  const s=S();if(!s.brandDraft)s.brandDraft=U.clone(s.brand);
 const d=s.brandDraft,ratio=U.contrast(d.color,'#ffffff'),aa=ratio>=4.5,aaa=ratio>=7,long=!!App.ui.f.longText,surf=UI.tabOf('bp','login');
 const tab=UI.tabOf('bt','id');
 const L=[['es','Español'],['en','English']];
 const WL=[['es','Español'],['en','English'],['fr','Français'],['pt','Português']];
 const enabledWorkshopLanguages=Array.isArray(d.workshopLanguages)&&d.workshopLanguages.length?d.workshopLanguages:['es','en','fr','pt'];
 const id=`<div class="field"><label>Nombre de la institución</label>${UI.input('n',d.name,{bind:'brandDraft.name',live:1})}</div>
  <div class="field"><label for="b-brandDraft.academicGrouping">${academicText('groupBy')}</label>
   ${UI.sel('academicGrouping',[['FACULTY',academicText('facultyChoice')],['GRADE',academicText('gradeChoice')]],d.academicGrouping||'FACULTY',{bind:'brandDraft.academicGrouping'})}
   <small>${academicText('groupingHint')}</small>
  </div>
  <div class="field"><label>Color principal</label><div class="row"><input type="color" value="${d.color}" style="width:64px" data-bind="brandDraft.color" data-live="1" id="b-brandDraft.color" aria-label="Color">${UI.input('c',d.color,{bind:'brandDraft.color',live:1})}</div>
   <div class="chips" style="margin-top:8px">${PRESETS.map(c=>`<button type="button" class="chip" data-act="brandColor" data-c="${c}" style="border-left:14px solid ${c}">${c}</button>`).join('')}</div>
   <div class="callout ${aa?'ok':'err'}" style="margin-top:8px">${UI.i(aa?'check':'alert',16)}<div><b>Contraste texto/botón: ${ratio.toFixed(2)}:1</b> · ${aaa?'AAA':aa?'AA aprobado':'No cumple WCAG AA (4.5:1)'} ${aa?'':UI.btn('Oscurecer automáticamente','brandDarken',{size:'sm',kind:'sec'})}</div></div></div>
  <div class="field"><label>Logo</label><div class="row"><div class="logo" style="width:48px;height:48px">${d.logo?`<img src="${d.logo}" alt="">`:e(d.name[0]||'?')}</div><input type="file" accept="image/*" data-chg="brandLogo" aria-label="Logo" style="flex:1">${d.logo?UI.btn('Quitar','brandLogoClear',{kind:'sec',size:'sm'}):''}</div><small>PNG/SVG/JPG, máx. 300 KB. Se adapta a cualquier proporción.</small></div>
  <div class="field"><label>Favicon</label><input type="file" accept="image/png,image/jpeg,image/webp,image/x-icon" data-chg="brandFavicon" aria-label="Favicon"><small>32×32 px recomendado, máximo 300 KB. ${d.favicon?"Favicon configurado.":""}</small>${d.favicon?UI.btn("Quitar favicon","brandFaviconClear",{kind:"sec",size:"sm"}):""}</div>
  <div class="field"><label>Imagen de acceso</label><div class="chips">${[['g1','Degradado diagonal'],['g2','Oscuro'],['g3','Radial']].map(x=>`<button type="button" class="chip ${d.loginImg===x[0]?'on':''}" data-act="brandImg" data-v="${x[0]}">${x[1]}</button>`).join('')}</div></div>`;
 const lg=`<div class="field"><label>Idiomas de interfaz, tutor y notificaciones</label>${L.map(l=>`<label class="check"><input type="checkbox" ${d.langs.includes(l[0])?'checked':''} data-chg="brandLang" data-l="${l[0]}"> ${l[1]}</label>`).join('')}<small>El mínimo es un idioma. Estas preferencias no limitan el idioma del contenido de los talleres.</small></div>
  <div class="grid g2">${UI.field('Idioma de la interfaz',UI.sel('a',L.filter(l=>d.langs.includes(l[0])),d.uiLang,{bind:'brandDraft.uiLang'}))}${UI.field('Idioma del tutor',UI.sel('a',L.filter(l=>d.langs.includes(l[0])),d.tutorLang,{bind:'brandDraft.tutorLang'}))}${UI.field('Idioma de notificaciones',UI.sel('a',L.filter(l=>d.langs.includes(l[0])),d.notifLang,{bind:'brandDraft.notifLang'}))}</div>
  <hr><div class="field"><label>Idiomas de contenido habilitados para talleres</label>${WL.map(l=>`<label class="check"><input type="checkbox" ${enabledWorkshopLanguages.includes(l[0])?'checked':''} data-chg="brandWorkshopLanguage" data-l="${l[0]}"> ${l[1]}</label>`).join('')}<small>Debe quedar habilitado al menos un idioma. Cada taller puede elegir uno de estos idiomas sin cambiar la interfaz ni el tutor independiente.</small></div>
  ${UI.field('Idioma predeterminado para nuevos talleres',UI.sel('a',WL.filter(l=>enabledWorkshopLanguages.includes(l[0])),enabledWorkshopLanguages.includes(d.workshopLang)?d.workshopLang:enabledWorkshopLanguages[0],{bind:'brandDraft.workshopLang'}))}
  ${UI.callout('El idioma del taller se guarda en cada borrador y versión publicada. Los talleres existentes conservan su idioma.')}
  <label class="check"><input type="checkbox" ${long?'checked':''} data-chg="brandLong"> Probar con textos largos (traducciones extensas)</label>`;
 const tx=`${UI.field('Eslogan',UI.input('t',d.tagline,{bind:'brandDraft.tagline',live:1}))}${UI.field('Mensaje de bienvenida (acceso)',UI.input('w',d.welcome,{bind:'brandDraft.welcome',live:1}))}${UI.field('Texto legal / pie',UI.input('l',d.legal,{bind:'brandDraft.legal',live:1}))}${UI.field('Pie de correos',UI.area('f',d.emailFooter,{bind:'brandDraft.emailFooter',live:1,rows:2}))}`;
 const danielaGallery=`<div class="callout info" style="margin-bottom:12px">${UI.i('spark',16)}<div><b>Sistema de Identidad Coherente de Daniela (9 Variantes):</b> Cada ilustración se activa únicamente en su rol o evento específico para acompañar sin saturar la interfaz.</div></div>
  <div class="grid g3" style="gap:10px">${Object.entries(UI.DANIELA_VARIANTS||{}).map(([k,v])=>`<div class="card" style="padding:10px;display:flex;align-items:center;gap:10px;border-left:4px solid ${v.border}">${UI.daniela(k,{size:'lg',sticker:true,decorative:true})}<div><b style="font-size:12.5px;display:block">${e(v.label)}</b><small class="mut" style="font-size:11px;line-height:1.3;display:block">${e(v.sub)}</small><code style="font-size:10px;color:#475467">${e(k)}</code></div></div>`).join('')}</div>`;
 return UI.page('Marca e idiomas','Se aplica al acceso, navegación, talleres, reportes, correos y notificaciones.',
 `<div class="split-34"><div>${UI.card('',`${UI.tabs('bt',[{k:'id',l:'Identidad'},{k:'lg',l:'Idiomas'},{k:'tx',l:'Textos'},{k:'dan',l:'Personaje Daniela (9)'}],'id')}${tab==='id'?id:tab==='lg'?lg:tab==='dan'?danielaGallery:tx}
  <hr><div class="row">${dirty(s)?UI.tag('Cambios sin aplicar','warn'):UI.tag('Aplicado','ok')}<span class="sp"></span>${UI.btn('Descartar','brandDiscard',{kind:'sec',disabled:!dirty(s)||s.brandSaving})}${UI.btn(s.brandSaving?'Guardando…':'Aplicar marca','brandApply',{icon:'check',disabled:!dirty(s)||s.brandSaving})}</div>`)}</div>
  <div>${UI.card('Vista previa en vivo',`${UI.tabs('bp',[{k:'login',l:'Acceso'},{k:'app',l:'Aplicación'},{k:'email',l:'Correo'},{k:'mobile',l:'Móvil'}],'login')}${preview(d,surf,long)}`)}</div></div>`);
}});
App.act('brandColor',el=>App.mutate(s=>{s.brandDraft.color=el.dataset.c}));
App.act('brandImg',el=>App.mutate(s=>{s.brandDraft.loginImg=el.dataset.v}));
App.act('brandDarken',()=>App.mutate(s=>{let c=s.brandDraft.color.replace('#','').match(/../g).map(h=>parseInt(h,16));for(let i=0;i<30&&U.contrast('#'+c.map(v=>v.toString(16).padStart(2,'0')).join(''),'#ffffff')<4.5;i++)c=c.map(v=>Math.floor(v*.92));s.brandDraft.color='#'+c.map(v=>v.toString(16).padStart(2,'0')).join('')}));
App.act('brandLong',el=>{App.ui.f.longText=el.checked;App.refresh()});
App.act('brandLang',el=>{const s=S(),l=el.dataset.l,cur=s.brandDraft.langs;if(!el.checked&&cur.length<=1){UI.toast('Debe haber al menos un idioma','err');return App.refresh()}App.mutate(s=>{const set=new Set(s.brandDraft.langs);el.checked?set.add(l):set.delete(l);s.brandDraft.langs=[...set];['uiLang','tutorLang','notifLang'].forEach(k=>{if(!s.brandDraft.langs.includes(s.brandDraft[k]))s.brandDraft[k]=s.brandDraft.langs[0]})})});
App.act('brandWorkshopLanguage',el=>{const s=S(),language=el.dataset.l,current=Array.isArray(s.brandDraft.workshopLanguages)?s.brandDraft.workshopLanguages:['es','en','fr','pt'];if(!el.checked&&current.length<=1){UI.toast('Debe quedar habilitado al menos un idioma para talleres','err');return App.refresh()}App.mutate(state=>{const set=new Set(state.brandDraft.workshopLanguages||['es','en','fr','pt']);el.checked?set.add(language):set.delete(language);state.brandDraft.workshopLanguages=[...set];if(!set.has(state.brandDraft.workshopLang)){state.brandDraft.workshopLang=[...set][0];state.brandDraft.defaultWorkshopLang=[...set][0]}})});
App.act('brandLogo',el=>{const f=el.files[0];if(!f)return;if(f.size>300*1024){UI.toast('El logo supera 300 KB','err');el.value='';return}const r=new FileReader();r.onload=()=>App.mutate(s=>{s.brandDraft.logo=r.result});r.readAsDataURL(f)});
App.act('brandFavicon',el=>{const f=el.files[0];if(!f)return;if(f.size>300*1024||!/^image\/(png|jpeg|webp|x-icon|vnd.microsoft.icon)$/.test(f.type)){UI.toast('Usa PNG, JPG, WebP o ICO de máximo 300 KB','err');return}const owner=S(),r=new FileReader();r.onload=()=>{if(S()===owner)App.mutate(s=>{s.brandDraft.favicon=r.result})};r.readAsDataURL(f)});
App.act('brandFaviconClear',()=>App.mutate(s=>{s.brandDraft.favicon=null}));
App.act('brandLogoClear',()=>App.mutate(s=>{s.brandDraft.logo=null}));
App.act('brandDiscard',()=>App.mutate(s=>{s.brandDraft=U.clone(s.brand)}));
App.act('brandReload',async()=>{await App.loadInstitutionBranding(true);App.refresh()});
App.act('brandApply',async()=>{
 const s=S();if(U.contrast(s.brandDraft.color,'#ffffff')<4.5)return UI.toast('El color no cumple contraste AA. Usa «Oscurecer automáticamente».','err');
 if(!s.brandDraft.name.trim())return UI.toast('El nombre es obligatorio','err');
 if(s.brandSaving)return;
 if(!App.api?.put)return UI.toast('No hay conexión con el servicio de configuración.','err');
 const key=brandKey(),submitted=U.clone(s.brandDraft),applied={...submitted,saved:true};
 const settings=App.store.server.get(key).data||{};
 const regional={uiLang:applied.uiLang,workshopLang:applied.workshopLang,tutorLang:applied.tutorLang,notifLang:applied.notifLang};
 s.brandSaving=true;App.refresh();
 try{
  const response=await App.api.put('/api/v1/settings/branding',{expectedVersion:settings.controlVersion,name:applied.name,branding:applied,regional});
  if(!response?.success)throw new Error('El servidor no confirmó el guardado.');
  if(S()!==s)return;
  App.store.server.set(key,{...settings,name:applied.name,branding:applied,regional,controlVersion:response.controlVersion});
  App.mutate(state=>{
   if(state.brand.academicGrouping!==applied.academicGrouping)delete App.ui.f.academicGrade;
   state.brand=applied;state.region={...state.region,...regional};state.lang=applied.uiLang;
   if(JSON.stringify(state.brandDraft)===JSON.stringify(submitted))state.brandDraft=U.clone(applied);
   App.log('Actualizó la marca',applied.name);
  },true);
  UI.toast('Marca aplicada y persistida en el servidor');
 }catch(err){if(S()===s)UI.toast('Error al persistir marca: '+err.message,'err')}
 finally{s.brandSaving=false;if(S()===s)App.refresh()}
});
})();
