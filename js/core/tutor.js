/* Utilidades de presentación del flujo de taller.
   La interacción, tutoría y evaluación oficiales se ejecutan mediante los servicios del servidor. */
(()=>{
const T=App.tutor={
 flat(cfg){const out=[];(cfg.phases||[]).forEach((p,pi)=>p.items.forEach((it,ii)=>out.push({pi,ii,phase:p.name,item:it})));return out},
 progress(s,cfg){const total=T.flat(cfg).length;return total?Math.round(Math.min(s.cur,total)/total*100):0}
};
})();
