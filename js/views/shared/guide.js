/* Guía de navegación y conceptos, adaptada al rol autenticado y sin escenarios de demostración ficticios. */
(()=>{
const e=U.esc,S=()=>App.S();

function glossary(){return [
 ['Institución','Organización educativa que utiliza la plataforma y tiene su propio espacio aislado (`tenantId`).'],
 isGradeCatalog()?[academicText('unit'),academicText('gradeHelp')]:['Facultad / Programa / Departamento','Unidad académica opcional dentro de una institución.'],
 ['Período académico','Ciclo lectivo definido por la institución.'],
 [academicText('subject'),'Curso o asignatura académica asociada a una institución y un período.'],
 [academicText('group'),isGradeCatalog()?academicText('groupDefinition'):'División de una materia en un período (Grupo A, Grupo B, Grupo 01).'],
 ['Horario','Días, horas y salón o modalidad en que se dicta un grupo.'],
 ['Inscripción','Relación de un estudiante con una materia en un período.'],
 ['Asignación al grupo','Ubicación del estudiante en un grupo y horario específico de esa materia.'],
 ['Sección dictada','Combinación operativa de materia + período + grupo + horario + docente responsable.'],
 ['Docente responsable','Único docente asignado a una sección dictada.'],
 ['Taller / actividad guiada','Unidad de aprendizaje configurable y evaluable dentro de una materia o sección.'],
 ['Tutoría','Acompañamiento conversacional dentro de un taller.'],
 ['Sesión de aprendizaje','Interacción de un estudiante con un taller o tutoría (con versión fijada).'],
 ['Evidencia','Registro concreto de una respuesta, intento, razonamiento, error o avance del estudiante.'],
 ['Intervención','Pista, pregunta orientadora, ejemplo o explicación dada por el tutor o el docente.'],
 ['Competencia','Habilidad o conocimiento específico que se busca desarrollar y observar.'],
 ['Estimación de dominio','Lectura basada en evidencias sobre el nivel alcanzado por el estudiante en una competencia (niveles 0 a 3).']]}

['admin','docente','estudiante'].forEach(role=>App.reg(role,'guide',{label:'nav.guide',icon:'compass',nav:1,order:99,render(){
 const GLOSSARY=glossary();
 const steps=App.help?.ROLE_STEPS?.[role]||[],pages=App.help?.PAGES||{},tab=UI.tabOf('gdt','my');
 const roleTitle=t('role.'+role);

 const myView=`
  <div class="card">
   <div class="chead"><h3>Tu guía como ${e(roleTitle)}</h3><span class="sub">Accesos y explicaciones para tu perfil actual. El menú Ayuda del encabezado contiene el tour y la ayuda contextual.</span></div>
   <div class="list">${steps.map((st,i)=>{
    const target=role==='estudiante'&&st.k==='workshop'?'estudiante/subjects':`${role}/${st.k}`;
    const info=pages[`${role}/${st.k}`];
    const description=info?.what||info?.why||'Abre esta sección para consultar sus funciones.';
    return `<div class="li"><span class="avatar">${i+1}</span><div class="grow"><div class="t">${e(st.l.replace(/^\d+\.\s*/,''))}</div><div class="s">${e(description)}</div></div><a class="btn sec sm" data-go="${e(target)}">Abrir</a></div>`;
   }).join('')}</div>
  </div>
  `;

 const glossView=`
  ${UI.callout('<b>Principio de arquitectura (§18):</b> La plataforma se construye alrededor del flujo completo de una sección académica: <code>Institución → Materia → Grupo y horario → Docente asignado → Estudiantes inscritos → Taller creado por chat → Taller publicado con peso → Sesión del estudiante → Evidencia → Revisión docente → Perfil de progreso → Panel del grupo → Notificaciones</code>.')}
  <div class="card">
   <div class="chead"><h3>Glosario oficial de 17 términos (Fase 0 · §3)</h3><span class="sub">Nombres unificados en interfaz, base de datos, código y documentación</span></div>
   <div class="tbl"><table><thead><tr><th>#</th><th>Término oficial</th><th>Definición normativa</th></tr></thead><tbody>
   ${GLOSSARY.map((g,i)=>`<tr><td><code>${i+1}</code></td><td><b>${e(g[0])}</b></td><td>${e(g[1])}</td></tr>`).join('')}
   </tbody></table></div>
  </div>`;

 return UI.page('Guía de '+roleTitle,'Consulta los espacios de tu perfil y los conceptos principales de la plataforma.',
  `${UI.tabs('gdt',[
   {k:'my',l:'Mi guía'},
   {k:'gloss',l:'Glosario',n:GLOSSARY.length}],'my')}
  ${tab==='my'?myView:glossView}`);
}}));
})();
