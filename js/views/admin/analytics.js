/* Analítica institucional: solo métricas devueltas por el servidor. */
(()=>{
const e=U.esc,S=()=>App.S(),key=()=>`admin_analytics_${S().session?.tenantId}`;
async function load(force=false){const k=key(),owner=S(),state=App.store.server.get(k);if(state.status==='loading'||(!force&&state.status!=='idle'))return;
 App.store.server.loading(k);try{const [tenant,ai]=await Promise.all([App.api.get('/api/v1/analytics/tenant'),App.api.get('/api/v1/analytics/ai-metrics')]);if(S()!==owner)return;App.store.server.set(k,{tenant,ai})}catch(err){if(S()===owner)App.store.server.error(k,err)}if(S()===owner&&App.parse().role==='admin'&&(App.parse().key==='analytics'))App.refresh();
}
App.reg('admin','analytics',{label:'nav.analytics',icon:'chart',nav:1,order:6,mount(){load()},render(){
 const state=App.store.server.get(key()),tab=UI.tabOf('an','use'),tenant=state.data?.tenant||{},ai=state.data?.ai||{},usage=ai.usage||{},calls=ai.calls||[];
 const use=tenant.isSuppressed?UI.callout(e(tenant.message||'No hay suficientes datos para presentar métricas respetando la privacidad.')):
 `<div class="grid g3">${UI.kpi('Estudiantes en cohortes',tenant.totalStudents??0)}${UI.kpi('Secciones analizadas',tenant.validSectionsCount??0)}${UI.kpi('Maestría promedio',tenant.overallAveragePercentage==null?'Sin datos':tenant.overallAveragePercentage+' %')}</div>`+
 UI.callout('Los indicadores de aprendizaje se agregan según el umbral de privacidad institucional. Secciones suprimidas: '+(tenant.suppressedSectionsCount??0)+'.');
 const metrics=`<div class="grid g4">${UI.kpi('Solicitudes en 30 días',usage.totalCalls??0)}${UI.kpi('Tokens de entrada',usage.totalInputTokens??0)}${UI.kpi('Tokens de salida',usage.totalOutputTokens??0)}${UI.kpi('Costo estimado en 30 días','US$ '+Number(usage.totalCostUsd||0).toFixed(4))}</div>
 <div class="card"><h3>Consumo y trazabilidad de IA</h3><p class="mut">Últimas 50 llamadas registradas.</p><div class="tbl"><table><thead><tr><th>Fecha</th><th>Agente / modelo</th><th>Tokens</th><th>Latencia</th><th>Estado</th><th></th></tr></thead><tbody>${calls.map(c=>`<tr><td>${U.dt(c.createdAt)}</td><td>${e(c.agentType)} · ${e(c.model)}</td><td>${(c.inputTokens||0)+(c.outputTokens||0)} (${c.cachedTokens||0} en caché)</td><td>${c.latencyMs??'—'} ms</td><td>${e(c.callStatus||'Sin estado')} · ${c.simulated?'Simulado':'En vivo'}</td><td>${UI.btn('Inspeccionar','aiLogInspect',{kind:'sec',data:{id:c.id}})}</td></tr>`).join('')||'<tr><td colspan="6">Sin llamadas registradas.</td></tr>'}</tbody></table></div></div>`;
 return UI.page('Analítica institucional','Métricas agregadas y consumo registrado.',UI.btn('Actualizar','analyticsReload',{kind:'sec'})+UI.tabs('an',[{k:'use',l:'Uso y adopción'},{k:'ai',l:'Consumo y trazabilidad de IA'}],'use')+(state.status==='error'?UI.callout(e(state.error?.message),'err'):state.status!=='success'?UI.loading('Consultando analítica…'):tab==='use'?use:metrics));
}});
App.act('analyticsReload',()=>load(true));
App.act('aiLogInspect',el=>{const c=App.store.server.get(key()).data?.ai?.calls?.find(x=>x.id===el.dataset.id);if(!c)return;UI.modal({title:'Detalle de ejecución',cancelLabel:'Cerrar',body:`<pre class="prompt">${e(JSON.stringify(c,null,2))}</pre>`})});
})();
