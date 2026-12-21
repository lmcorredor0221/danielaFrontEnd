/* Sistema de Navegación Guiada, Onboarding Adaptativo por Rol, Tour Spotlight y Ayudas Contextuales 4D (Qué hace, Para qué sirve, Cuándo usarlo, Qué sucede al interactuar). */
(()=>{
const e=U.esc,S=()=>App.S(),Q=()=>App.q;

App.ui.helpMode=(typeof localStorage!=='undefined'&&localStorage.getItem('ag_tt4d')==='1')||false;
App.ui.bannerCollapsed=false;
App.ui.tour=null; // {role, idx}

/* 1. Agrupación lógica del menú lateral por rol (Pilar 3) */
function schoolHelp(action,description){
 return {t:academicText(action),what:academicText(description),why:academicText('catalogPurpose'),when:academicText('catalogWhen'),effect:academicText('catalogEffect')};
}
const NAV_GROUPS={
 admin:[
  {title:'1. Visión general',keys:['home']},
  {title:'2. Configuración institucional',keys:['brand','auth','platform']},
  {title:'3. Operación académica',keys:['academic','mastery','users','templates']},
  {title:'4. Gobierno y control',keys:['analytics','audit','notifs','guide']}
 ],
 docente:[
  {title:'1. Mis cursos',keys:['sections']},
  {title:'2. Diseño pedagógico',keys:['pedagogy','knowledge','tutors']},
  {title:'3. Talleres y publicación',keys:['workshops','create','weights']},
  {title:'4. Seguimiento y evaluación',keys:['group','mastery','review','gauss','notifs','guide']}
 ],
 estudiante:[
  {title:'1. Mi aprendizaje',keys:['subjects','pathway']},
  {title:'2. Mi avance y avisos',keys:['profile','notifs','guide']}
 ]
};

/* 2. Secuencia de trabajo guiada por rol (Pilar 4) */
const ROLE_STEPS={
 admin:[
  {k:'brand',l:'1. Marca e idioma'},
  {k:'auth',l:'2. Identidad e IA'},
  {k:'academic',l:'3. Estructura académica'},
  {k:'users',l:'4. Usuarios y roles'},
  {k:'templates',l:'5. Notificaciones'},
  {k:'analytics',l:'6. Analítica y control'}
 ],
 docente:[
  {k:'sections',l:'1. Mis secciones'},
  {k:'pedagogy',l:'2. Catálogo pedagógico'},
  {k:'create',l:'3. Crear taller'},
  {k:'knowledge',l:'4. Fuentes compartidas del curso'},
  {k:'tutors',l:'5. Biblioteca y administración de tutores'},
  {k:'weights',l:'6. Cortes y pesos'},
  {k:'review',l:'7. Revisar evidencias'},
  {k:'gauss',l:'8. Analítica y Gauss'},
  {k:'group',l:'9. Panel e intervención'}
 ],
 estudiante:[
  {k:'subjects',l:'1. Mis materias y talleres'},
  {k:'pathway',l:'2. Mi ruta adaptativa'},
  {k:'tutor',l:'3. Tutor de asignatura'},
  {k:'profile',l:'4. Mi progreso por competencia'},
  {k:'notifs',l:'5. Retroalimentación y avisos'}
 ]
};

/* 3. Diccionario de orientación contextual por pantalla (4 dimensiones) */
const PAGES={
 'admin/home':{
  title:'Resumen institucional',
  what:'Muestra el estado general de la institución, indicadores rápidos y una lista de verificación de puesta en marcha.',
  why:'Permite comprobar de un vistazo si la institución ya tiene marca, proveedores de acceso, estructura académica y modelos de IA listos.',
  when:'Al iniciar sesión como administrador o para detectar tareas administrativas pendientes.',
  effect:'Desde aquí puedes saltar directamente a cualquier módulo de configuración con un clic.'
 },
 'admin/brand':{
  title:'Marca e idiomas institucionales',
  what:'Personaliza el nombre, logotipo, color primario, textos legales e idiomas por defecto de tu institución.',
  why:'Garantiza que toda la plataforma y los correos se presenten con la identidad visual oficial y contraste accesible (WCAG AA).',
  when:'Al dar de alta la institución o cuando cambie la imagen corporativa.',
  effect:'Actualiza en tiempo real la vista previa de inicio de sesión, aplicación web, correos y versión móvil.'
 },
 'admin/auth':{
  title:'Autenticación e integraciones de IA',
  what:'Configura los proveedores de inicio de sesión (Microsoft, Google, OIDC) y los modelos de IA asignados a cada función pedagógica.',
  why:'Separa quién confirma la identidad del usuario de los permisos internos y controla el presupuesto mensual de IA.',
  when:'Antes de invitar usuarios o publicar talleres con tutoría conversacional.',
  effect:'Habilita botones de acceso en el login y conecta los motores de conversación, evaluación y recomendación.'
 },
 'admin/platform':{
  title:'Infraestructura Multi-institución, Ambientes y LMS',
  what:'Gestiona múltiples instituciones aisladas (tenants), ambientes (Desarrollo/Pruebas/Producción), archivos cifrados e integraciones LMS.',
  why:'Asegura aislamiento de datos, cumplimiento regional y sincronización con sistemas como Moodle o Canvas.',
  when:'Al administrar múltiples sedes, subir documentos fuente o sincronizar listas y calificaciones.',
  effect:'Cambia el contexto institucional activo, verifica el cifrado AES-256 o sincroniza datos con el LMS.'
 },
 'admin/academic':{
  title:'Estructura académica e inscripciones',
  get what(){return isGradeCatalog()?academicText('catalogHelp'):'Administra facultades, períodos, materias, secciones dictadas (grupo + horario + salón + docente único) e inscripciones de estudiantes.'},
  get why(){return isGradeCatalog()?academicText('groupChecks'):'Evita cruces de horarios de docentes o estudiantes y asegura que cada sección tenga un único docente responsable.'},
  when:'Al inicio de cada período académico o durante el proceso de matrícula.',
  get effect(){return isGradeCatalog()?academicText('groupEffect'):'Crea o actualiza secciones, valida conflictos horarios automáticamente y asigna estudiantes a sus grupos.'}
 },
 'admin/users':{
  title:'Usuarios, membresías y permisos',
  what:'Gestiona el directorio de administradores, docentes y estudiantes de la institución y la matriz de permisos por rol.',
  why:'Controla quién puede acceder y qué acciones tiene autorizadas dentro de la institución.',
  when:'Para invitar nuevos docentes/estudiantes individualmente o importar listas en lote.',
  effect:'Envía invitaciones institucionales y activa o suspende cuentas con registro en auditoría.'
 },
 'admin/analytics':{
  title:'Analítica institucional y trazabilidad de IA',
  get what(){return isGradeCatalog()?academicText('analyticsHelp'):'Presenta indicadores agregados de adopción por facultad, consumo financiero de IA y bitácora técnica de llamadas al modelo.'},
  why:'Permite supervisar el uso y auditar las entradas y salidas estructuradas de la IA respetando la privacidad individual.',
  when:'Durante el seguimiento semanal del piloto o cierre de período.',
  effect:'Permite inspeccionar el JSON de entrada/salida, latencia y confianza de cada invocación de IA.'
 },
 'admin/audit':{
  title:'Registro inmutable de auditoría',
  what:'Lista cronológica de todas las acciones relevantes realizadas por administradores, docentes y estudiantes.',
  why:'Brinda transparencia, seguridad y trazabilidad institucional ante cualquier cambio de configuración o nota.',
  when:'Cuando se requiere verificar quién modificó una configuración, publicó un taller o corrigió una evaluación.',
  effect:'Permite filtrar eventos por rol y exportar el historial completo en formato CSV.'
 },
 'admin/templates':{
  title:'Reglas, plantillas y entregas de notificación',
  what:'Configura qué eventos disparan avisos al centro interno o al correo, sus plantillas bilingües y la cola programada.',
  why:'Automatiza recordatorios de vencimiento, alertas de inactividad y avisos de revisión docente con marca propia.',
  when:'Al definir la política de comunicación institucional o auditar si un correo fue entregado.',
  effect:'Activa/desactiva canales por evento, previsualiza correos y despacha notificaciones programadas.'
 },
 'docente/sections':{
  title:'Mis secciones dictadas',
  what:'Muestra todas las secciones (materia + grupo + horario) donde eres el docente responsable en el período activo.',
  why:'Te da un panorama inmediato de cuántos estudiantes, talleres publicados, avance y revisiones pendientes tiene cada grupo.',
  when:'Al iniciar tu jornada docente para elegir sobre qué grupo trabajar.',
  effect:'Al seleccionar una sección, todo el menú docente (talleres, pesos, panel y revisión) se enfoca en ese grupo.'
 },
 'docente/pedagogy':{
  title:'Catálogo pedagógico estructurado',
  what:'Gestiona las entidades pedagógicas de primera clase: Competencias, Conceptos, Objetivos, Criterios de logro, Fuentes y Reglas del tutor.',
  why:'Permite que la IA trabaje sobre reglas académicas formales y verificables en lugar de texto improvisado.',
  when:'Antes o durante el diseño de talleres para estandarizar qué competencias evalúa la materia.',
  effect:'Alimenta automáticamente el creador de tutorías y genera especificaciones de prompt auditables.'
 },
 'docente/workshops':{
  title:'Talleres y tutorías de la materia',
  what:'Lista los talleres de la materia con su estado (Borrador, En revisión, Publicado), versión congelada y configuración.',
  why:'Permite consultar, duplicar o crear nuevas versiones sin alterar las sesiones que los estudiantes ya iniciaron.',
  when:'Para revisar el catálogo de actividades de tu materia o actualizar un taller existente.',
  effect:'Abre el detalle completo del taller o inicia el asistente conversacional para crear uno nuevo.'
 },
 'docente/workshop':{
  title:'Ficha detallada y versiones del taller',
  what:'Muestra la configuración pedagógica completa del taller, sus fases, el system prompt compilado y el historial de versiones.',
  why:'Garantiza trazabilidad entre lo que definió el docente y las instrucciones exactas que sigue el tutor de IA.',
  when:'Cuando deseas auditar las preguntas, pistas, errores esperados o crear una nueva versión publicada.',
  effect:'Permite congelar una nueva versión o abrir el simulador para probar el taller como estudiante.'
 },
 'docente/create':{
  title:'Creador conversacional de tutorías (4 pasos)',
  what:'Asistente guiado por chat donde defines un taller en lenguaje natural, revisas la propuesta, lo pruebas como estudiante y lo publicas.',
  why:'Elimina la necesidad de saber ingeniería de prompts: el sistema detecta vacíos o contradicciones pedagógicas por ti.',
  when:'Cuando quieres crear un nuevo taller diagnóstico, formativo o calificable para tu sección.',
  effect:'Genera la configuración estructurada, compila el prompt, valida criterios de calidad y publica el taller.'
 },
 'docente/weights':{
  title:'Ponderaciones y publicación en la sección',
  what:'Guarda los cortes del período y el porcentaje de talleres de cada corte, incluso antes de publicar talleres. Después distribuye sus pesos.',
  why:'Los cortes suman 100 % del período. Los talleres calificables de cada corte poblado suman 100 % de su componente de talleres.',
  when:'Al planificar la evaluación de la sección o antes de publicar un nuevo taller.',
  effect:'Guarda la estructura y la distribución por separado. La nota permanece pendiente mientras falten talleres o calificaciones.'
 },
 'docente/group':{
  title:'Diagnóstico pedagógico del grupo',
  what:'Selecciona una competencia, concepto, objetivo o criterio en el mapa para ver quién necesita apoyo y cómo intervenir.',
  why:'Distingue comprensión, autonomía y actividades aún en curso.',
  when:'Semanalmente para monitorear el progreso de la clase y decidir intervenciones.',
  effect:'Abre el perfil o la revisión para decidir el refuerzo. Las notas siguen en Resultados.'
 },
 'docente/student':{
  title:'Expediente y trazabilidad del estudiante',
  what:'Muestra el perfil de dominio por competencia de un estudiante, su línea de tiempo de sesiones y todas sus evidencias.',
  why:'Permite comprender exactamente cómo razonó el estudiante, qué errores cometió y cuántas pistas necesitó.',
  when:'Al atender una alerta individual o preparar una tutoría personalizada con el estudiante.',
  effect:'Permite inspeccionar conversaciones completas, aprobar o ajustar niveles y enviar retroalimentación directa.'
 },
 'docente/gauss':{
   title:'Analítica de Cohorte y Campana de Gauss',
   what:'Muestra el promedio, la mediana, la dispersión y la distribución de las notas oficiales de un taller calificable.',
   why:'Ayuda a interpretar cómo se distribuyeron los resultados y cuándo conviene revisarlos desde el contexto pedagógico del grupo.',
   when:'Al revisar los resultados oficiales de una sección y un período académico.',
   effect:'Presenta el histograma, una referencia normal y una tabla equivalente; los datos se ocultan si el grupo no alcanza el umbral de privacidad.'
  },
  'docente/review':{
  title:'Bandeja de revisión docente (Humano en el bucle)',
  what:'Reúne las evidencias e interpretaciones propuestas por la IA para que el docente las apruebe o corrija.',
  why:'Materializa el principio rector: la IA propone con un nivel de confianza, pero el docente tiene la última palabra.',
  when:'Cuando recibes avisos de nuevas evidencias completadas o respuestas con baja confianza de la IA.',
  effect:'Confirma el nivel estimado o lo modifica con nota pedagógica, actualizando el perfil del estudiante.'
 },
 'estudiante/subjects':{
  title:'Mis materias, horarios y talleres activos',
  what:'Muestra tus materias inscritas en el período, tu grupo y horario asignado, y la lista de talleres pendientes, en curso o completados.',
  why:'Te indica con claridad qué actividades tienes por hacer, cuándo vencen y qué peso tienen en tu materia.',
  when:'Al entrar a la plataforma para iniciar o retomar una sesión de aprendizaje.',
  effect:'Al pulsar «Iniciar» o «Continuar», abre la conversación adaptativa con el tutor exactamente donde la dejaste.'
 },
 'estudiante/workshop':{
  title:'Sesión de aprendizaje con el tutor adaptativo',
  what:'Espacio conversacional dividido en fases donde resuelves actividades paso a paso con acompañamiento de IA.',
  why:'El tutor no te da la respuesta directa: te hace preguntas orientadoras y te ofrece pistas graduales para que construyas el aprendizaje.',
  when:'Para realizar un taller diagnóstico, de práctica o calificable asignado por tu docente.',
  effect:'Registra tus respuestas y razonamientos como evidencias de aprendizaje y actualiza tu avance por competencia.'
 },
 'estudiante/pathway':{
  title:'Mi ruta de aprendizaje adaptativa',
  what:'Muestra tu itinerario dinámico de talleres conectado en un grafo visual según tu nivel de dominio en cada competencia.',
  why:'Adapta la secuencia de actividades: sugiere refuerzos guiados si detecta fricción y desbloquea retos avanzados al demostrar autonomía.',
  when:'Antes de elegir tu siguiente taller o después de completar una sesión con TutorAgent.',
  effect:'Te permite abrir directamente el taller recomendado o disponible y ver los prerrequisitos de los nodos bloqueados.'
 },
 'estudiante/profile':{
  title:'Mi progreso y dominio por competencia',
  what:'Presenta tu nivel actual (Insuficiente, En desarrollo, Con apoyo, Independiente) en cada competencia de tus materias.',
  why:'Te permite saber qué habilidades ya dominas de forma autónoma y en cuáles conviene practicar más.',
  when:'Después de completar un taller o cuando tu docente publica una revisión o retroalimentación.',
  effect:'Muestra el historial de evidencias verificadas y los comentarios personalizados de tu docente.'
 },
 'shared/notifs':{
  title:'Centro de notificaciones y preferencias',
  what:'Lista tus avisos recientes (talleres publicados, vencimientos, revisiones, recordatorios) y tus preferencias de canal.',
  why:'Mantiene a estudiantes, docentes y administradores informados a tiempo sin perder eventos críticos.',
  when:'Cuando el icono de campana muestra avisos sin leer o quieres ajustar la anticipación de recordatorios.',
  effect:'Permite abrir directamente la pantalla relacionada con el aviso o marcar notificaciones como leídas.'
 },
 'shared/guide':{
  title:'Guía interactiva del rol y arquitectura',
  what:'Presenta las misiones paso a paso de tu perfil actual, el recorrido global de 11 flujos, el glosario oficial y el estado del piloto.',
  why:'Sirve como mapa de referencia permanente para explorar todas las capacidades de la solución.',
  when:'En cualquier momento en que quieras verificar tu progreso en la demostración o consultar un concepto oficial.',
  effect:'Te lleva directamente a la pantalla correspondiente de cada paso con un clic.'
 }
};

/* 4. Siguiente paso sugerido dinámico según el rol y estado actual */
function nextSuggestion(role,key){
 const s=S(),q=Q();
 if(role==='admin'){
  const noTeacher=s.sections.find(x=>!x.teacherId);
  const noGroup=s.enrollments.find(x=>!x.sectionId);
  if(key!=='academic'&&(noTeacher||noGroup))return {label:`Asignar docente/grupo pendiente en Estructura académica`,go:'admin/academic'};
  if(key==='academic'&&noTeacher)return {label:`Sección «${q.secName(noTeacher)}» no tiene docente: asígnalo en la tabla`,go:'admin/academic'};
  if(key!=='brand')return {label:'Probar personalización de marca e idiomas en vivo',go:'admin/brand'};
  return {label:'Revisar trazabilidad de llamadas de IA en Analítica',go:'admin/analytics'};
 }
 if(role==='docente'){
  const sec=q.sectionOfTeacher();
  if(key==='group')return {label:'Revisar las evidencias de la sección',go:'docente/review'};
  const pend=sec?App.pendingEv(sec.id):0;
  const wSum=sec?q.weightSum(sec.id):100;
  if(key!=='create'&&!s.creator.done&&s.workshops.length<=5)return {label:'Crear o completar un taller con el asistente por chat',go:'docente/create'};
  if(key!=='weights'&&wSum!==100)return {label:`Ajustar ponderaciones de la sección (actual: ${wSum} % → meta: 100 %)`,go:'docente/weights'};
  if(key!=='review'&&pend>0)return {label:`Revisar ${pend} evidencia(s) propuestas por la IA`,go:'docente/review'};
  return {label:'Consultar el diagnóstico pedagógico del grupo',go:'docente/group'};
 }
 if(role==='estudiante'){
  const studentId=App.me('estudiante')?.id;
  const paused=s.sessions.find(x=>x.studentId===studentId&&x.status!=='Completada');
  if(key!=='workshop'&&paused?.assignmentId){
   const title=q.ws(q.asg(paused.assignmentId)?.workshopId)?.title;
   return {label:title?`Retomar «${title}»`:'Retomar mi taller',go:'estudiante/workshop/'+paused.assignmentId};
  }
  if(key==='workshop')return paused?{label:'Continuar con la pregunta activa',go:`estudiante/workshop/${paused.assignmentId}`}:{label:'Ver mi perfil de progreso por competencia',go:'estudiante/profile'};
  return {label:'Revisar mis materias y talleres disponibles',go:'estudiante/subjects'};
 }
 return null;
}

/* 5. Diccionario exhaustivo de Tooltips 4D para acciones (data-act) */
const ACTS={
 // Acciones de ayuda y navegación disponibles en el producto
 openTour:{t:'Recorrido guiado interactivo (Onboarding)',what:'Abre la guía de bienvenida de tu rol y el tour paso a paso sobre la pantalla.',why:'Explica qué hace la plataforma y dónde están las funciones clave de tu perfil sin leer manuales.',when:'La primera vez que usas la plataforma o cuando quieras repasar el flujo de tu rol.',effect:'Muestra el resumen ejecutivo de tu perfil y permite iniciar el tour iluminado (Spotlight).'},
 toggleHelpMode:{t:'Ayuda contextual',what:'Muestra una explicación al enfocar o recorrer controles que tienen una ficha disponible.',why:'Aclara para qué sirve un control y qué sucede al usarlo.',when:'Cuando necesites orientación sobre una acción o campo.',effect:'Activa o desactiva las explicaciones contextuales disponibles.'},
 toggleBanner:{t:'Mostrar / ocultar brújula de pantalla',what:'Despliega o compacta la franja de orientación contextual en la parte superior de la vista.',why:'Permite ganar espacio vertical cuando ya conoces la pantalla sin perder el acceso a la explicación.',when:'En cualquier momento según tu preferencia de lectura.',effect:'Alterna entre la vista detallada y la barra compacta de orientación.'},
 menu:{t:'Menú de navegación lateral',what:'Abre o cierra el panel de navegación izquierdo tanto en escritorio como en dispositivos móviles.',why:'Permite ocultar el menú de navegación para ganar más espacio horizontal durante el trabajo o la conversación con Daniela.',when:'En cualquier momento para expandir o colapsar el panel izquierdo.',effect:'Muestra u oculta el menú lateral izquierdo.'},
 toggleLeftPanel:{t:'Ocultar / expandir panel izquierdo (◧)',what:'Colapsa o despliega de forma independiente la columna de navegación izquierda.',why:'Libera +248 px de ancho horizontal para la conversación con Daniela y los recursos visuales.',when:'Cuando quieras más espacio en pantalla sin perder el panel derecho.',effect:'Conmuta inmediatamente la visibilidad del menú lateral izquierdo.'},
 toggleFocusMode:{t:'Modo Enfoque de Tutoría (⛶)',what:'Activa o desactiva la vista inmersiva ocultando las barras externas y cabeceras secundarias.',why:'Dedica el 100 % del área útil de la pantalla a la interacción con Daniela y al recurso visual del ejercicio.',when:'Al resolver talleres extensos o tablas detalladas sin distracciones.',effect:'Maximiza el espacio del taller; pulsa de nuevo para restaurar la vista estándar.'},
 sesSetLayout:{t:'Selector de distribución del taller',what:'Permite elegir entre Vista Dividida (55/45), Chat Amplio (70/30) o Solo Chat (100 %).',why:'Adapta el espacio según la actividad: más lienzo para tablas/gráficos o más ancho para lectura y redacción.',when:'Durante la sesión de aprendizaje según tu preferencia.',effect:'Reajusta al instante las columnas de la sesión sin perder lo que estás escribiendo.'},
 sesToggleRight:{t:'Ocultar / expandir panel derecho (◨)',what:'Muestra u oculta de forma independiente el Lienzo de Apoyo (Recurso Visual, Guía y Evidencias).',why:'Permite concentrarse exclusivamente en el chat o volver a abrir la tabla de referencia en un clic.',when:'En cualquier momento de la conversación con Daniela.',effect:'Despliega o repliega la columna derecha.'},
 sesOpenCases:{t:'Consultar caso en el Lienzo',what:'Abre la pestaña Casos y destaca el contexto asociado a esta pregunta.',why:'Permite volver al caso sin buscarlo entre los mensajes del chat; también conserva a la vista los contextos que ya trabajaste.',when:'Cuando el caso sea largo o quieras comparar lo que cambió entre preguntas.',effect:'Solo cambia la vista. No consume pistas, intentos ni puntos.'},
 sesSelectCase:{t:'Consultar contexto anterior',what:'Mantiene expandido un contexto que ya apareció en una pregunta anterior.',why:'Ayuda a revisar la información sin confundirla con el caso que acompaña la pregunta actual.',when:'Al comparar decisiones o retomar un dato trabajado.',effect:'No modifica respuestas, avance ni calificación.'},
 sesReturnCurrentCase:{t:'Volver al caso de la pregunta actual',what:'Restablece el contexto que acompaña la pregunta que estás respondiendo.',why:'Distingue el caso activo de los antecedentes que estás consultando.',when:'Después de revisar un contexto anterior.',effect:'Solo cambia el elemento destacado en el Lienzo.'},
 sesSetAnsMode:{t:'Modo de respuesta: Por puntos vs. Texto único',what:'Alterna entre responder cada sub-pregunta en su propio campo numerado (1, 2…) o escribir en un cuadro de texto único.',why:'Cuando Daniela hace varias preguntas en un mismo turno, responder por puntos evita olvidar alguna parte.',when:'En fases que contienen 2 o más interrogantes.',effect:'Cambia el compositor manteniendo tu borrador actual.'},
 sesZoomVisual:{t:'Ampliar recurso visual con pregunta y respuesta (🔍)',what:'Abre la tabla, gráfico o diagrama a pantalla amplia junto con la pregunta activa y un cuadro para responder allí mismo.',why:'Permite inspeccionar tablas grandes de Excel o diagramas complejos sin perder de vista la pregunta ni salir al chat.',when:'Cuando necesites ver todos los detalles de un apoyo visual mientras redactas.',effect:'Abre el visor ampliado interactivo.'},
 sesToggleInlineVis:{t:'Mostrar / ocultar copia visual dentro de la burbuja',what:'Despliega u oculta el recurso visual directamente dentro de la burbuja del chat.',why:'Evita que las tablas grandes se dupliquen y se corten cuando ya están visibles en el panel derecho.',when:'Si prefieres ver el gráfico incrustado dentro del historial del chat.',effect:'Muestra u oculta el bloque visual en esa burbuja.'},
 sesFocusRightVis:{t:'Enfocar recurso en el panel derecho',what:'Abre la pestaña «📊 Recurso Visual» en el lienzo derecho y desplaza la vista hacia ella.',why:'Te lleva directo a la tabla o gráfico completo sin cortarse.',when:'Al pulsar sobre el anclaje visual de una pregunta.',effect:'Activa y enfoca el recurso visual a la derecha.'},
 sesOpenEvTab:{t:'Ver evidencia vinculada',what:'Abre la pestaña «🏅 Evidencias» en el panel derecho mostrando el detalle del logro registrado.',why:'Conecta cada turno exitoso del chat con la evidencia auditada por EvaluatorAgent.',when:'Al hacer clic sobre el sello verde de evidencia bajo la retroalimentación de Daniela.',effect:'Muestra la lista de evidencias y puntajes sugeridos de la sesión.'},
 logout:{t:'Cerrar sesión institucional',what:'Finaliza la sesión actual y regresa a la portada de autenticación.',why:'Protege tu cuenta cuando terminas de trabajar o en equipos compartidos.',when:'Al finalizar tus actividades o para probar el inicio de sesión con otro proveedor.',effect:'Cierra la vista actual y muestra la pantalla de acceso con la marca de la institución.'},
 ctxSection:{t:'Selector de sección dictada activa',what:'Cambia el grupo y horario sobre el cual estás trabajando como docente.',why:'Un mismo docente puede dictar varios grupos de una o varias materias en el período.',when:'Antes de configurar pesos, revisar evidencias o consultar el panel grupal.',effect:'Actualiza inmediatamente los talleres, estudiantes, alertas y métricas al grupo seleccionado.'},

 // Login
 loginGo:{t:'Iniciar sesión con proveedor institucional',what:'Inicia sesión con el proveedor externo que la institución haya habilitado.',why:'Confirma tu identidad mediante el mecanismo institucional configurado.',when:'Cuando el botón del proveedor esté habilitado en la pantalla de acceso.',effect:'Redirige al proveedor y regresa a la plataforma cuando la identidad se haya confirmado.'},

 // Admin · Marca
 brandColor:{t:'Color rápido de marca',what:'Aplica un color institucional predefinido al borrador de marca.',why:'Permite probar paletas con buen contraste en un clic.',when:'Al personalizar la apariencia visual de la institución.',effect:'Actualiza las vistas previas y verifica automáticamente el contraste WCAG AA.'},
 brandImg:{t:'Estilo visual de portada de acceso',what:'Cambia el fondo artístico de la pantalla de inicio de sesión.',why:'Adapta la bienvenida al estilo gráfico de la universidad o colegio.',when:'Al configurar la página de acceso institucional.',effect:'Actualiza al instante la miniatura de vista previa del login.'},
 brandLogo:{t:'Subir logotipo institucional',what:'Permite cargar una imagen (PNG/SVG) como escudo o logo oficial.',why:'Identifica visualmente a la institución en el menú, login y correos.',when:'Durante la configuración inicial de marca.',effect:'Muestra el logo en todas las vistas previas.'},
 brandLogoClear:{t:'Quitar logotipo personalizado',what:'Restaura la inicial tipográfica de la institución en lugar de la imagen.',why:'Útil si deseas cambiar un archivo cargado por error.',when:'Cuando quieras reemplazar o limpiar el logo.',effect:'Vuelve al icono con la inicial institucional.'},
 brandSave:{t:'Guardar cambios de marca e idioma',what:'Aplica de forma definitiva la identidad visual y los idiomas por defecto.',why:'Hace efectivos los cambios para todos los usuarios de la institución.',when:'Tras verificar en la vista previa que el contraste y los textos son correctos.',effect:'Actualiza el tema global de la aplicación y registra el cambio en auditoría.'},
 brandReset:{t:'Descartar cambios sin guardar',what:'Revierte el formulario de marca a los últimos valores guardados.',why:'Evita aplicar cambios accidentales de color o texto.',when:'Si hiciste pruebas visuales que no deseas conservar.',effect:'Restaura la configuración previa.'},

 // Admin · Autenticación e IA
 authCfg:{t:'Configurar proveedor de identidad',what:'Abre el panel técnico para definir Client ID, Issuer URL, dominio permitido y rol por defecto.',why:'Conecta la plataforma con el directorio oficial de cuentas de la institución.',when:'Al integrar Microsoft Entra ID, Google Workspace, GitHub u OIDC.',effect:'Abre un panel lateral con los parámetros de conexión y prueba.'},
 authTest:{t:'Probar conexión de identidad',what:'Verifica que las credenciales y el endpoint del proveedor respondan correctamente.',why:'Evita bloquear el acceso a los usuarios por un error de configuración.',when:'Antes de activar un proveedor de inicio de sesión.',effect:'Ejecuta una validación simulada y muestra confirmación de éxito.'},
 aiCfg:{t:'Configurar modelo de IA por función',what:'Permite elegir el proveedor (Anthropic, OpenAI, Google), modelo, clave API y tope mensual en USD.',why:'La arquitectura desacopla los modelos: puedes usar uno para conversar y otro para evaluar evidencias.',when:'Al activar las funciones de IA o ajustar límites de presupuesto.',effect:'Abre el modal de configuración del conector de IA seleccionado.'},

 // Admin · Plataforma / Multi-tenant / LMS
 instSwitch:{t:'Cambiar institución activa (Multi-tenant)',what:'Cambia el espacio institucional completo (`tenantId`) sobre el que opera la sesión.',why:'Demuestra el aislamiento lógico entre distintas instituciones en la misma plataforma.',when:'Al administrar múltiples sedes o clientes.',effect:'Actualiza nombre, color primario y contexto de la institución activa.'},
 instNew:{t:'Crear nueva institución',what:'Registra una organización educativa nueva con su propio dominio, color y zona horaria.',why:'Permite incorporar nuevas instituciones al entorno multi-tenant en segundos.',when:'Al iniciar un nuevo piloto o dar de alta una institución.',effect:'Abre el formulario de alta y crea el espacio aislado.'},
 instEdit:{t:'Editar datos de la institución',what:'Modifica el nombre, dominio, color, estado o lema de la institución.',why:'Mantiene al día los metadatos administrativos del tenant.',when:'Cuando cambie el estado de Piloto a Activa o sus datos básicos.',effect:'Abre el modal de edición y guarda los cambios.'},
 envSwitch:{t:'Cambiar ambiente operativo',what:'Conmuta la vista entre Desarrollo, Pruebas/Piloto y Producción.',why:'Permite verificar cómo se aíslan las bases de datos, archivos y modo sandbox de IA.',when:'Durante validaciones técnicas o paso a producción.',effect:'Actualiza el indicador de ambiente en la barra superior.'},
 fileUpload:{t:'Subir archivo cifrado a la bóveda',what:'Registra un nuevo documento PDF o activo institucional con cifrado AES-256.',why:'Protege el material académico y garantiza que solo la institución propietaria pueda leerlo.',when:'Al cargar libros guía o documentos de referencia para los talleres.',effect:'Añade el archivo cifrado al inventario y registra el evento en auditoría.'},
 fileVerify:{t:'Verificar firma y cifrado del archivo',what:'Comprueba la integridad SHA-256 y el estado del cifrado AES-256 del documento.',why:'Confirma que el archivo no ha sido alterado y cumple las políticas de seguridad.',when:'En revisiones de seguridad o auditoría técnica.',effect:'Muestra una notificación con el resultado de la verificación criptográfica.'},
 lmsCfg:{t:'Configurar integración con LMS',what:'Define la URL del servidor LMS (Moodle, Canvas, Classroom, Blackboard) y qué datos sincronizar.',why:'Conecta la plataforma con el ecosistema académico existente en la institución (Entrega 10).',when:'Al activar la sincronización de listas de clase o calificaciones aprobadas.',effect:'Abre la ventana de configuración LTI 1.3 / API y guarda los parámetros.'},
 lmsSync:{t:'Sincronizar ahora con el LMS',what:'Ejecuta el intercambio inmediato de matrículas y calificaciones con el LMS conectado.',why:'Mantiene alineadas las listas de estudiantes y los resultados revisados por el docente.',when:'Tras cambios de matrícula o cierre de evaluaciones.',effect:'Actualiza la marca de última sincronización y registra la operación.'},

 // Admin · Estructura académica
 get facNew(){return isGradeCatalog()?schoolHelp('createUnit','unitFormHelp'):{t:'Crear facultad o departamento',what:'Añade una unidad académica (ej. Ingeniería, Ciencias, Humanidades).',why:'Organiza las materias y permite ver analítica agregada por facultad.',when:'Al estructurar el catálogo académico institucional.',effect:'Abre un modal para nombrar la facultad y la agrega al listado.'}},
 perNew:{t:'Crear período académico',what:'Registra un nuevo ciclo lectivo (ej. 2027-1) y permite marcarlo como período actual.',why:'Separa las secciones, inscripciones y talleres por semestre o trimestre.',when:'Antes de planificar las clases de un nuevo ciclo.',effect:'Crea el período y actualiza el selector de ciclo activo.'},
 get subNew(){return isGradeCatalog()?schoolHelp('createSubject','subjectFormHelp'):{t:'Crear materia o asignatura',what:'Registra un curso con su código, nombre, créditos y facultad a la que pertenece.',why:'Las materias agrupan las competencias, talleres y secciones dictadas.',when:'Al dar de alta el plan de estudios.',effect:'Añade la materia al catálogo institucional.'}},
 get secNew(){return isGradeCatalog()?schoolHelp('createSection','groupSchedule'):{t:'Crear sección dictada (Grupo + Horario)',what:'Crea un grupo específico de una materia con días, hora de inicio/fin, aula, cupo y docente único.',why:'Es la unidad operativa donde se encuentran un docente, sus estudiantes y los talleres publicados.',when:'Al programar los horarios de clase del período.',effect:'Valida que el docente no tenga cruce de horario y crea la sección.'}},
 secTeacher:{t:'Asignar o cambiar docente responsable',what:'Define quién es el único docente titular de esta sección dictada.',why:'Por regla del dominio, cada sección tiene un único docente responsable de revisar evidencias y pesos.',when:'Cuando una sección está vacante o cambia de profesor.',effect:'Comprueba que no exista solapamiento horario y asigna al docente.'},
 enrNew:{t:'Inscribir estudiante en materia y grupo',what:'Matricula a un estudiante en una materia y lo ubica en una sección dictada.',why:'Permite al estudiante ver la materia, su horario y acceder a los talleres publicados.',when:'Durante el proceso de inscripción individual.',effect:'Valida que el estudiante no tenga cruce de horario y registra la matrícula.'},
 enrGroup:{t:'Asignar o cambiar grupo del estudiante',what:'Ubica a un estudiante inscrito en el Grupo A o Grupo B de la materia.',why:'Completa el paso de «Asignación al grupo» posterior a la inscripción.',when:'Cuando un estudiante aparece «Sin grupo» o solicita cambio de horario.',effect:'Verifica cruces de horario con sus demás materias y actualiza el grupo.'},
 csvImport:{t:'Importación masiva por CSV',what:'Permite pegar o cargar múltiples filas para crear usuarios, materias o inscripciones de una sola vez.',why:'Ahorra tiempo al inicio del semestre evitando cargar registros uno por uno.',when:'Al migrar listas de clase desde el sistema de registro académico.',effect:'Procesa las líneas, valida el formato e incorpora los registros con reporte de éxito.'},

 // Admin · Usuarios y Notificaciones
 userInvite:{t:'Invitar usuario a la institución',what:'Envía una invitación por correo asignando rol (Administrador, Docente o Estudiante) y proveedor.',why:'Incorpora nuevos miembros de forma controlada al espacio de la institución.',when:'Cuando un nuevo profesor o estudiante debe sumarse a la plataforma.',effect:'Crea el usuario en la lista, envía notificación de invitación y registra en auditoría.'},
 userStatus:{t:'Activar o suspender cuenta de usuario',what:'Cambia el estado de membresía del usuario entre Activo y Suspendido.',why:'Permite revocar temporalmente el acceso sin borrar el historial académico ni las evidencias.',when:'Por retiro temporal o baja administrativa.',effect:'Actualiza el estado del usuario de inmediato.'},
 auditCsv:{t:'Exportar bitácora de auditoría (CSV)',what:'Descarga todos los eventos de seguridad y operación en un archivo compatible con Excel.',why:'Facilita revisiones externas de cumplimiento y control institucional.',when:'Cuando se requiere respaldar o analizar la trazabilidad de acciones.',effect:'Genera y descarga el archivo CSV con los registros filtrados.'},
 ruleToggle:{t:'Conmutar canal de notificación',what:'Activa o desactiva el envío por Centro de notificaciones interno o por Correo electrónico.',why:'Permite decidir qué eventos ameritan un correo y cuáles solo un aviso dentro de la app.',when:'Al ajustar la política de notificaciones de la institución.',effect:'Guarda el cambio al instante y registra la modificación en auditoría.'},
 tplEdit:{t:'Editar plantilla bilingüe de notificación',what:'Abre el editor lateral con el asunto y cuerpo del mensaje en Español e Inglés y vista previa en vivo.',why:'Asegura que cada correo automático lleve el tono, variables dinámicas y marca de la institución.',when:'Cuando quieras personalizar el texto de un aviso o recordatorio.',effect:'Abre el panel de edición con previsualización instantánea del correo.'},
 schedSend:{t:'Enviar notificación programada ahora',what:'Despacha inmediatamente un aviso que estaba en la cola de envíos futuros.',why:'Permite adelantar un recordatorio urgente sin esperar a la hora programada.',when:'Si necesitas avisar de inmediato a un grupo o docente.',effect:'Marca el envío como «Enviada» y añade la constancia en el Registro de entregas (`DeliveryLog`).'},
 schedCancel:{t:'Cancelar envío programado',what:'Detiene una notificación en cola antes de que sea despachada.',why:'Evita enviar avisos que ya no son necesarios.',when:'Si la actividad cambió de fecha o ya fue atendida.',effect:'Cambia el estado del elemento en cola a «Cancelada».'},
 schedNew:{t:'Programar nuevo recordatorio en cola',what:'Agenda el envío futuro de una notificación para un grupo o usuario específico.',why:'Automatiza el seguimiento proactivo de entregas y revisiones.',when:'Para programar avisos preventivos antes de una fecha de corte.',effect:'Abre un formulario y añade la tarea a `ScheduledNotification`.'},
 aiLogInspect:{t:'Inspeccionar Entrada / Salida de IA',what:'Muestra el detalle técnico completo de una llamada al modelo de IA (JSON de entrada y salida).',why:'Permite auditar exactamente qué contexto recibió el modelo y qué estructura devolvió (Fase 9).',when:'Al verificar la calidad de las respuestas del tutor o investigar un error.',effect:'Abre una ventana modal con los bloques `Input` y `Output` formateados.'},

 // Docente · Secciones, Talleres y Creador
 pickSec:{t:'Abrir y enfocar esta sección dictada',what:'Selecciona este grupo como sección activa de trabajo y te lleva al destino elegido.',why:'Contextualiza todas las herramientas docentes en el grupo y horario seleccionado.',when:'Al elegir con qué curso trabajar desde «Mis secciones».',effect:'Fija la sección en el menú lateral y abre Talleres, Pesos o Panel del grupo.'},
 goCreate:{t:'Ir al creador de talleres',what:'Abre el asistente guiado para diseñar actividades, probarlas en sandbox y publicar un taller.',why:'Mantiene la configuración del acompañamiento de la materia en un espacio aparte.',when:'Cuando quieras diseñar una actividad para tu materia.',effect:'Abre «Crear taller» en el paso de diseño.'},
 wsOpen:{t:'Abrir ficha completa del taller',what:'Muestra el detalle de configuración, fases, prompt compilado y versiones de este taller.',why:'Permite inspeccionar cómo está construido el taller y gestionar su ciclo de vida.',when:'Al seleccionar un taller desde el listado de la materia.',effect:'Navega a la vista detallada del taller seleccionado.'},
 wsDup:{t:'Duplicar taller como borrador',what:'Crea una copia editable del taller con toda su configuración pedagógica.',why:'Ahorra tiempo cuando quieres crear una actividad similar o adaptarla a otro tema.',when:'Para reutilizar la estructura de un taller exitoso.',effect:'Añade el nuevo taller en estado «Borrador» a la lista.'},
 wsNewVer:{t:'Congelar nueva versión publicada',what:'Guarda una instantánea inmutable (`v2`, `v3`…) de la configuración y el prompt actual del taller.',why:'Protege a los estudiantes que ya iniciaron sesión en una versión anterior sin impedir mejoras.',when:'Después de ajustar pistas, objetivos o ejercicios de un taller.',effect:'Solicita una nota de versión, congela el nuevo snapshot y actualiza la versión publicada.'},
 wsTry:{t:'Probar taller en el simulador',what:'Carga este taller en el entorno de prueba para que converses con el tutor como si fueras estudiante.',why:'Permite comprobar que el tutor guía bien y no regala respuestas antes de asignarlo al grupo.',when:'Antes de publicar un taller o tras editar su configuración.',effect:'Abre el paso «Prueba» del creador con una sesión simulada que no afecta estadísticas reales.'},
 crStep:{t:'Cambiar paso del creador de tutorías',what:'Navega entre las 4 etapas: 1. Conversación → 2. Propuesta → 3. Prueba → 4. Publicación.',why:'Organiza el diseño pedagógico desde la idea inicial hasta la publicación verificada.',when:'A medida que avanzas en la creación o quieres volver a ajustar un paso previo.',effect:'Muestra la etapa seleccionada conservando todo tu trabajo actual.'},
 crSend:{t:'Enviar respuesta al asistente pedagógico',what:'Registra tu respuesta a la pregunta actual del asistente de diseño.',why:'El asistente extrae de tu respuesta la configuración estructurada y valida coherencia.',when:'Después de escribir tu respuesta en el cuadro de texto del creador.',effect:'Añade el dato a la «Configuración extraída», verifica advertencias y formula la siguiente pregunta.'},
 crExample:{t:'Insertar respuesta de ejemplo',what:'Rellena el campo actual con un ejemplo pedagógico bien formulado.',why:'Te orienta sobre cómo responder cada una de las 16 preguntas del diseño.',when:'Si tienes dudas sobre qué nivel de detalle espera la pregunta actual.',effect:'Coloca el texto sugerido listo para enviar o personalizar.'},
 crSkip:{t:'Saltar esta pregunta por ahora',what:'Deja el parámetro actual con un valor por defecto y pasa a la siguiente pregunta.',why:'No te bloquea si aún no has decidido un detalle; podrás completarlo luego en «Propuesta».',when:'Cuando prefieras avanzar rápido y afinar detalles más adelante.',effect:'Marca el campo como pendiente y avanza a la siguiente pregunta.'},
 crEdit:{t:'Editar parámetro pedagógico puntual',what:'Abre una ventana para modificar directamente este campo de la configuración extraída.',why:'Permite corregir cualquier punto sin tener que repetir el chat desde el principio.',when:'Al revisar el panel «Configuración extraída» o atender una advertencia.',effect:'Abre un modal con el valor actual y actualiza automáticamente el prompt al guardar.'},
 crReset:{t:'Reiniciar el asistente desde cero',what:'Limpia la conversación actual del creador para empezar el diseño de una tutoría nueva.',why:'Permite descartar una prueba o iniciar otro taller limpio.',when:'Cuando terminaste de publicar un taller o quieres cambiar de tema por completo.',effect:'Reinicia el estado del creador al paso 1.'},
 crSbStart:{t:'Iniciar / reiniciar simulación de estudiante',what:'Arranca una conversación de prueba en vivo con el tutor usando tu configuración actual.',why:'Verifica en la práctica cómo saluda, pregunta y da pistas el tutor antes de que lo vean tus alumnos.',when:'En el paso 3 (Prueba) del creador de tutorías.',effect:'Inicia el chat de simulación y activa el panel de verificaciones automáticas.'},
 crSbQuick:{t:'Atajo de prueba rápida del tutor',what:'Envía automáticamente una respuesta correcta, incorrecta, «No sé» o fuera de alcance.',why:'Permite comprobar en un clic cómo reacciona el tutor ante distintos comportamientos del estudiante.',when:'Al validar la lista de «Verificaciones automáticas» en el simulador.',effect:'Envía el mensaje simulado y actualiza los indicadores de calidad a la derecha.'},
 crSbHint:{t:'Probar solicitud de pista gradual',what:'Pide una pista al tutor simulado tal como lo haría un estudiante con dudas.',why:'Comprueba que las pistas sean graduales, respeten el límite máximo y no revelen la respuesta.',when:'Durante la prueba del taller en el paso 3.',effect:'Entrega la siguiente pista disponible y marca la verificación de pistas graduales.'},
 crPub:{t:'Guardar borrador, enviar a revisión o publicar',what:'Finaliza el asistente creando el taller y asignándolo a la sección elegida.',why:'Permite guardar tu avance en borrador o publicarlo de inmediato notificando a los estudiantes.',when:'En el paso 4 (Publicación) tras definir sección, peso y fecha límite.',effect:'Valida la suma del 100 % en calificables, congela la versión v1 y notifica al grupo.'},

 // Docente · Pesos, Grupo, Estudiante y Revisión
 wPub:{t:'Publicar taller en la sección',what:'Cambia el estado del taller en esta sección de Borrador a Publicado.',why:'Hace que el taller sea visible y accesible para los estudiantes inscritos en el grupo.',when:'Cuando el taller está listo y su peso no hace que la sección supere el 100 %.',effect:'Congela la versión, habilita el acceso a los estudiantes y les envía notificación.'},
 wUnpub:{t:'Pasar taller a borrador',what:'Retira el taller de la lista de actividades publicadas de la sección.',why:'Permite ajustar la planificación si un taller aún no debe realizarse.',when:'Antes de que cierre el período de evaluación.',effect:'Cambia el estado a Borrador y recalcula el total del 100 % de la sección.'},
 wAssign:{t:'Asignar otro taller a esta sección',what:'Vincula un taller del catálogo de la materia a este grupo con su peso y fecha límite.',why:'Permite reutilizar talleres de la materia en distintos grupos (Grupo A, Grupo B).',when:'Al armar el plan de evaluación de la sección.',effect:'Abre un modal para elegir taller, tipo (Calificable/Formativo), peso y vencimiento.'},
 alertAct:{t:'Ejecutar acción sobre alerta del grupo',what:'Envía un recordatorio de actividad, un refuerzo personalizado o programa una intervención grupal.',why:'Convierte las alertas analíticas en acciones pedagógicas inmediatas y trazables.',when:'Cuando el panel detecta estudiantes sin actividad o con brechas en una competencia.',effect:'Envía la notificación al estudiante o al grupo, la registra en `DeliveryLog` y marca la alerta como atendida.'},
 alertEv:{t:'Ver expediente y evidencias del estudiante',what:'Abre la ficha individual del estudiante asociado a esta alerta.',why:'Permite revisar sus respuestas reales antes de decidir cómo apoyarlo.',when:'Al analizar una alerta individual en el panel del grupo.',effect:'Navega directamente al expediente detallado del estudiante.'},
 openStudent:{t:'Abrir expediente individual del estudiante',what:'Muestra el detalle por competencia, sesiones y evidencias de este estudiante.',why:'Permite hacer seguimiento personalizado y comparar la estimación de la IA con tu criterio docente.',when:'Al hacer clic sobre una fila de la tabla de estudiantes.',effect:'Abre la vista «Detalle del estudiante» para el alumno seleccionado.'},
 recApprove:{t:'Aprobar y enviar recomendación de la IA',what:'Valida la sugerencia pedagógica generada por la IA y se la envía al estudiante.',why:'Ahorra tiempo de redacción manteniendo siempre la supervisión del docente (Fase 11).',when:'Cuando estás de acuerdo con la recomendación propuesta por el modelo.',effect:'Cambia el estado a «Aprobada», notifica al estudiante y registra el evento en auditoría.'},
 recEdit:{t:'Editar recomendación antes de enviar',what:'Abre el texto sugerido por la IA para que lo ajustes con tus propias palabras antes de enviarlo.',why:'Combina la detección automática de la IA con el criterio y tono cercano del profesor.',when:'Si deseas precisar o ampliar la sugerencia antes de que la reciba el estudiante.',effect:'Abre un modal de edición y, al confirmar, envía tu versión al estudiante.'},
 recDiscard:{t:'Descartar recomendación de la IA',what:'Retira esta sugerencia de la lista sin enviar ningún aviso al estudiante.',why:'El docente tiene pleno control para ignorar sugerencias que no considere oportunas.',when:'Si ya atendiste el caso en clase o la sugerencia no aplica.',effect:'Oculta la recomendación y deja constancia en la bitácora.'},
 revPick:{t:'Seleccionar evidencia para revisión',what:'Carga en el panel derecho todos los detalles de esta respuesta del estudiante y el análisis de la IA.',why:'Permite comparar lado a lado qué respondió el alumno, qué pistas usó y por qué la IA propone ese nivel.',when:'Al recorrer la bandeja de evidencias pendientes o revisadas.',effect:'Actualiza el panel de inspección y el formulario de decisión docente.'},
 revOk:{t:'Confirmar interpretación de la IA',what:'Aprueba el nivel de dominio estimado por la IA para esta evidencia.',why:'Valida formalmente la evidencia dentro del perfil de progreso del estudiante.',when:'Cuando coincides con el nivel (0 a 3) y la justificación propuesta por el modelo.',effect:'Marca la evidencia como «Confirmada por docente», notifica al alumno y avanza a la siguiente pendiente.'},
 revMod:{t:'Modificar nivel y guardar criterio docente',what:'Permite asignar un nivel distinto al propuesto por la IA e incluir una observación pedagógica.',why:'Garantiza que el juicio humano prevalezca siempre sobre la estimación algorítmica.',when:'Si observas en el razonamiento del estudiante un logro o brecha que la IA no valoró bien.',effect:'Despliega el selector de nivel y nota; al guardar, el nivel del docente reemplaza al de la IA.'},

 // Estudiante · Materias, Sesión y Perfil
 openWs:{t:'Entrar al taller conversacional',what:'Abre o reanuda tu sesión de aprendizaje adaptativa con el tutor de IA.',why:'Te permite practicar a tu ritmo desde donde quedaste, con la versión del taller garantizada.',when:'Para iniciar un taller pendiente o continuar uno que habías pausado.',effect:'Abre la pantalla de conversación con el tutor y carga tu historial de avance.'},
 sesSend:{t:'Enviar respuesta y razonamiento al tutor',what:'Envía tu solución o explicación del paso actual al tutor conversacional.',why:'El tutor analiza no solo el resultado final sino cómo lo pensaste para darte retroalimentación a medida.',when:'Después de escribir tu intento o explicación en el cuadro de mensaje.',effect:'El tutor evalúa tu respuesta, ofrece guía si hay un error o registra tu evidencia de logro.'},
 sesHint:{t:'Solicitar pista gradual al tutor',what:'Pide una orientación adicional sin que el tutor te revele la respuesta final.',why:'Te desbloquea paso a paso (de menor a mayor ayuda) para que logres resolverlo por ti mismo.',when:'Cuando no estás seguro de qué paso dar en el ejercicio actual.',effect:'Muestra la siguiente pista disponible en el chat y actualiza el contador de pistas usadas.'},
 sesQuick:{t:'Pedir orientación al tutor',what:'Envía «No sé cómo resolverlo, ¿me ayudas?» para solicitar orientación sobre el paso actual.',why:'Permite expresar una duda sin inventar ni completar una respuesta por ti.',when:'Cuando no sepas cómo continuar con la actividad.',effect:'Daniela recibe tu solicitud y responde según las reglas del taller y el historial de la conversación.'},
 sesAskTeacher:{t:'Solicitar revisión o ayuda a tu docente',what:'Envía una alerta directa a tu profesor con tu duda sobre el ejercicio actual.',why:'En cualquier momento puedes pedir que un humano revise tu procedimiento o aclare un punto.',when:'Si sientes que las pistas del tutor no son suficientes o crees que tu respuesta alternativa es válida.',effect:'Abre un cuadro para tu comentario y envía una notificación prioritaria a la bandeja del docente.'},
 sesPause:{t:'Pausar sesión y guardar avance',what:'Guarda el punto exacto de la conversación y regresa a la lista de tus materias.',why:'Puedes estudiar en varios momentos desde el móvil o el computador sin perder nada de lo avanzado.',when:'Cuando necesites interrumpir la práctica y retomarla más tarde.',effect:'Marca la sesión como «Pausada» y conserva todas tus respuestas y evidencias.'},
 sesRestart:{t:'Iniciar una nueva práctica del taller',what:'Comienza un recorrido nuevo por el taller conservando tus evidencias históricas.',why:'Permite volver a practicar una vez que ya completaste el taller para afianzar tu dominio.',when:'Después de haber finalizado todas las fases del taller.',effect:'Pide confirmación y crea una nueva sesión limpia desde la Fase 1.'},
 // Acciones adicionales de cobertura total (100 % de App.acts)
 tourNext:{t:'Siguiente paso del Tour',what:'Avanza al siguiente elemento destacado del recorrido interactivo.',why:'Permite recorrer las funciones clave de tu rol paso a paso.',when:'Cuando hayas leído la explicación del elemento actual.',effect:'Ilumina el siguiente componente en pantalla o navega a la vista correspondiente.'},
 tourPrev:{t:'Paso anterior del Tour',what:'Regresa al punto previo del recorrido guiado.',why:'Permite volver a leer la explicación del componente anterior.',when:'Durante el tour interactivo de bienvenida.',effect:'Mueve el foco al paso previo.'},
 tourEnd:{t:'Finalizar o cerrar el Tour',what:'Cierra el recorrido interactivo y devuelve el control total de la pantalla.',why:'Puedes salir del tour en cualquier momento y reabrirlo cuando quieras desde «🎓 Tour guiado».',when:'Cuando desees operar directamente sobre la interfaz.',effect:'Oculta la capa de resaltado manteniendo la vista actual.'},
 modalClose:{t:'Cerrar ventana',what:'Cierra esta ventana de diálogo o panel lateral sin guardar cambios adicionales.',why:'Permite regresar de forma segura a la pantalla anterior.',when:'Si deseas cancelar la operación o ya terminaste de consultar la información.',effect:'Cierra el modal (también puedes pulsar la tecla Esc).'},
 notifRead:{t:'Marcar aviso como leído',what:'Cambia el estado de esta notificación a leída.',why:'Ayuda a mantener despejada tu bandeja de avisos pendientes.',when:'Tras haber revisado el mensaje.',effect:'Descuenta el aviso del contador rojo de la campana.'},
 notifAll:{t:'Marcar todas como leídas',what:'Limpia el indicador de no leídas en todas tus notificaciones actuales.',why:'Ahorra tiempo cuando ya estás al tanto de las novedades.',when:'En el centro de notificaciones.',effect:'Actualiza todas las notificaciones a estado leído.'},
 notifOpen:{t:'Ir al elemento de la notificación',what:'Marca la notificación como leída y abre la pantalla directamente relacionada.',why:'Te lleva en un clic al taller, revisión o sección que originó el aviso.',when:'Al atender una notificación con enlace de acción.',effect:'Navega a la ruta vinculada con el aviso.'},
 notifMail:{t:'Ver correo electrónico generado',what:'Muestra cómo se ve esta notificación enviada por correo con la marca institucional.',why:'Permite comprobar el diseño, encabezado, pie legal e idioma del mensaje.',when:'Al inspeccionar un aviso en el centro de notificaciones.',effect:'Abre una ventana modal con la vista previa del correo electrónico.'},
 guideGo:{t:'Ir a esta función de la plataforma',what:'Te lleva directamente a la pantalla donde se ejecuta este paso del flujo.',why:'Conecta la guía interactiva con la herramienta real sin buscarla en el menú.',when:'Al recorrer la guía de tu rol o los 11 flujos del proyecto.',effect:'Abre la vista seleccionada.'},
 brandDarken:{t:'Ajustar contraste automáticamente (WCAG AA)',what:'Oscurece el color primario hasta cumplir el estándar de accesibilidad visual 4.5:1.',why:'Garantiza que los botones y encabezados sean legibles para todos los usuarios.',when:'Cuando el selector de color advierte de bajo contraste.',effect:'Calcula y aplica el tono accesible más cercano.'},
 brandLong:{t:'Probar nombre institucional extenso',what:'Inserta un nombre largo de prueba para verificar que el diseño no se rompa.',why:'Comprueba la resiliencia visual del menú, login y correos.',when:'Durante las pruebas de diseño de marca.',effect:'Actualiza el borrador con un nombre de institución largo.'},
 brandLang:{t:'Habilitar idioma en la institución',what:'Activa o desactiva un idioma disponible (Español / Inglés) en la plataforma.',why:'Define qué idiomas pueden elegir los usuarios y los talleres.',when:'Al configurar el alcance lingüístico de la institución.',effect:'Actualiza la lista de idiomas habilitados (siempre queda al menos uno activo).'},
 brandDiscard:{t:'Descartar borrador de marca',what:'Revierte los cambios no guardados del formulario de marca.',why:'Permite deshacer pruebas de color o texto antes de publicarlas.',when:'Si prefieres conservar la marca que ya estaba guardada.',effect:'Restaura los valores oficiales actuales.'},
 brandApply:{t:'Guardar y aplicar marca institucional',what:'Guarda el nombre, color, logo, textos e idiomas como configuración oficial.',why:'Aplica la identidad visual a toda la institución.',when:'Tras validar las 4 vistas previas (login, app, correo y móvil).',effect:'Actualiza el tema global y registra el evento en auditoría.'},
 authToggle:{t:'Activar o desactivar proveedor de acceso',what:'Habilita o deshabilita este método de inicio de sesión en la portada institucional.',why:'Controla con qué cuentas pueden autenticarse los miembros de la institución.',when:'Tras haber configurado y probado la conexión del proveedor.',effect:'Actualiza al instante los botones visibles en la pantalla de login.'},
 aiToggle:{t:'Activar o desactivar función de IA',what:'Enciende o apaga el modelo asignado a esta tarea (conversación, evaluación, recomendación o análisis grupal).',why:'Permite controlar qué capacidades de IA están activas en la institución.',when:'Al gestionar conectores y presupuesto de IA.',effect:'Cambia el estado operativo de la función de IA.'},
 aiTest:{t:'Probar llamada al modelo de IA',what:'Envía un pulso de prueba al proveedor configurado y registra la latencia en la bitácora.',why:'Verifica que la clave API y el modelo respondan dentro del tiempo esperado.',when:'Después de configurar un modelo o durante diagnósticos técnicos.',effect:'Añade una entrada de prueba en la trazabilidad de IA y muestra la latencia en milisegundos.'},
 acadFilter:{t:'Buscar en estructura académica',what:'Filtra en tiempo real las filas de la tabla por nombre, código o correo.',why:'Facilita encontrar rápidamente una materia, sección o estudiante.',when:'En listados con múltiples registros.',effect:'Muestra únicamente las filas que coinciden con tu búsqueda.'},
 acadFilterSel:{t:'Filtrar por materia o estado',what:'Restringe la tabla según el criterio seleccionado (ej. solo secciones sin docente o alumnos sin grupo).',why:'Permite detectar y resolver pendientes administrativos en segundos.',when:'Al revisar secciones o inscripciones.',effect:'Actualiza la tabla con el subconjunto elegido.'},
 get facEdit(){return isGradeCatalog()?schoolHelp('editUnit','unitFormHelp'):{t:'Crear o editar facultad',what:'Abre el diálogo para definir el nombre de la facultad, programa o departamento.',why:'Mantiene organizada la estructura académica de la institución.',when:'Al añadir o renombrar una unidad académica.',effect:'Abre un modal y guarda el cambio en el catálogo.'}},
 get facDel(){return isGradeCatalog()?schoolHelp('removeUnit','unitDeleteHelp'):{t:'Eliminar facultad',what:'Retira esta facultad del catálogo si no tiene materias dependientes.',why:'Permite limpiar registros creados por error.',when:'Solo cuando la facultad no tenga materias asociadas.',effect:'Valida dependencias y elimina el registro.'}},
 perEdit:{t:'Crear o editar período académico',what:'Define el código del ciclo lectivo (ej. 2026-2).',why:'Organiza las secciones dictadas y matrículas por semestre.',when:'Al abrir un nuevo ciclo académico.',effect:'Abre el modal de edición y guarda el período.'},
 perCur:{t:'Marcar como período académico actual',what:'Establece este ciclo como el período activo por defecto en toda la institución.',why:'Enfoca las vistas de docentes y estudiantes en el semestre vigente.',when:'Al iniciar formalmente las clases del nuevo período.',effect:'Actualiza el indicador de período vigente y registra en auditoría.'},
 get subEdit(){return isGradeCatalog()?schoolHelp('editSubject','subjectFormHelp'):{t:'Crear o editar materia',what:'Define código, nombre, facultad y créditos de una asignatura.',why:'Establece el catálogo de cursos sobre los que se crean talleres y secciones.',when:'Al gestionar el plan de estudios.',effect:'Abre el formulario de la materia y guarda los datos.'}},
 get subDel(){return isGradeCatalog()?schoolHelp('removeSubject','deleteSubjectHelp'):{t:'Eliminar materia',what:'Borra la asignatura si no tiene secciones dictadas asociadas.',why:'Evita borrar accidentalmente cursos con actividad académica.',when:'Cuando una materia fue creada por error y no tiene grupos.',effect:'Verifica dependencias y elimina la materia.'}},
 get secEdit(){return isGradeCatalog()?schoolHelp('editSection','groupSchedule'):{t:'Crear o editar sección dictada (Grupo + Horario)',what:'Configura materia, grupo (A/B), días, hora de inicio/fin, aula, cupo y docente responsable.',why:'Valida automáticamente que el docente no tenga cruce de horario con otra sección.',when:'Al programar la oferta de grupos del período.',effect:'Abre el formulario de sección y comprueba conflictos horarios antes de guardar.'}},
 get secDel(){return isGradeCatalog()?schoolHelp('removeSection','groupRemoval'):{t:'Eliminar sección dictada',what:'Elimina el grupo del período actual.',why:'Permite depurar grupos que no se abrirán.',when:'Antes de iniciar actividades académicas en esa sección.',effect:'Pide confirmación y retira la sección.'}},
 get secAssign(){return isGradeCatalog()?schoolHelp('assignGroup','oneTeacher'):{t:'Asignar docente único a la sección',what:'Selecciona al profesor responsable de esta sección dictada.',why:'Aplica la regla de un único docente titular por sección y verifica que no tenga cruce de horario.',when:'Cuando una sección aparece «Sin docente asignado».',effect:'Abre el selector de docentes, valida horarios y notifica la asignación.'}},
 enrAssign:{t:'Asignar o cambiar grupo del estudiante',what:'Ubica al estudiante inscrito dentro de una sección dictada (con horario y salón).',why:'Verifica automáticamente que el horario del grupo no se cruce con otras materias del estudiante.',when:'Cuando el estudiante figura «Sin grupo» o solicita cambio.',effect:'Valida cruces horarios y actualiza la sección del estudiante.'},
 enrAdd:{t:'Inscribir estudiante en una materia',what:'Registra la matrícula de un estudiante en una asignatura y opcionalmente su grupo.',why:'Habilita al estudiante para ver la materia y realizar sus talleres.',when:'Durante inscripciones individuales.',effect:'Verifica duplicados y cruces de horario y crea la inscripción.'},
 enrImport:{t:'Importar inscripciones por lote (CSV)',what:'Permite cargar múltiples matrículas pegando líneas con correo, código de materia y grupo.',why:'Agiliza la carga masiva al inicio del período.',when:'Al importar listados desde registro académico.',effect:'Procesa el lote, reporta cuántos se inscribieron y registra en auditoría.'},
 userFilter:{t:'Buscar usuario por nombre o correo',what:'Filtra instantáneamente el directorio institucional.',why:'Permite localizar a cualquier estudiante, docente o administrador en segundos.',when:'Al gestionar cuentas o verificar el estado de un usuario.',effect:'Actualiza las filas visibles de la tabla.'},
 userRoleFilter:{t:'Filtrar directorio por rol',what:'Muestra todos los usuarios o únicamente Administradores, Docentes o Estudiantes.',why:'Facilita revisar cada estamento por separado.',when:'En la vista «Usuarios y permisos».',effect:'Actualiza el listado según el rol seleccionado.'},
 userRole:{t:'Cambiar rol institucional del usuario',what:'Modifica el perfil asignado al usuario (Administrador, Docente o Estudiante).',why:'Los roles y permisos los gobierna la plataforma de forma independiente al proveedor de login.',when:'Cuando cambia la responsabilidad de un miembro en la institución.',effect:'Actualiza los permisos del usuario y deja constancia en auditoría.'},
 auditFilter:{t:'Buscar en el registro de auditoría',what:'Filtra los eventos por usuario, acción o entidad afectada.',why:'Permite rastrear rápidamente un cambio específico.',when:'Durante revisiones de seguridad o trazabilidad.',effect:'Muestra solo los eventos que coinciden con el texto.'},
 auditRole:{t:'Filtrar auditoría por rol ejecutor',what:'Muestra los eventos realizados por Administradores, Docentes o Estudiantes.',why:'Ayuda a segmentar acciones administrativas, pedagógicas o de aprendizaje.',when:'En la vista de Auditoría.',effect:'Filtra cronológicamente la tabla.'},
 tplPv:{t:'Actualizar vista previa de plantilla',what:'Refresca en tiempo real el correo electrónico simulado mientras editas el asunto o el mensaje.',why:'Permite comprobar cómo se reemplazan las variables `{{nombre}}` y `{{materia}}`.',when:'Al escribir en el editor de plantillas de notificación.',effect:'Actualiza el bloque inferior de previsualización.'},
 regionSave:{t:'Guardar configuración regional',what:'Aplica la zona horaria, formato de fecha/hora, separador decimal y moneda de la institución.',why:'Asegura que todos los vencimientos y reportes respeten el estándar local (Fase 1).',when:'Al configurar los parámetros regionales del tenant.',effect:'Guarda los ajustes regionales y registra el cambio en auditoría.'},
 fileDel:{t:'Eliminar archivo del almacenamiento seguro',what:'Retira el documento cifrado de la bóveda institucional.',why:'Permite depurar archivos obsoletos manteniendo el control del almacenamiento.',when:'Cuando un documento ya no se utiliza en ningún taller.',effect:'Solicita confirmación y elimina el archivo.'},
 secPick:{t:'Establecer como sección activa',what:'Fija este grupo como tu contexto actual de trabajo docente.',why:'Todas las vistas de talleres, pesos, panel grupal y revisión operarán sobre esta sección.',when:'En la vista «Mis secciones».',effect:'Actualiza el recuadro «Sección activa» del menú lateral.'},
 secGo:{t:'Ir al Panel del grupo de esta sección',what:'Selecciona esta sección y abre directamente su panel de avance, alertas y estudiantes.',why:'Te lleva en un paso al seguimiento pedagógico de la clase.',when:'Desde la tarjeta de una sección dictada.',effect:'Cambia la sección activa y navega a «Panel del grupo».'},
 secGoR:{t:'Ir a Revisión de evidencias de esta sección',what:'Selecciona esta sección y abre la bandeja de evidencias pendientes de aprobación.',why:'Permite atender de inmediato las propuestas de evaluación de la IA para este grupo.',when:'Cuando la tarjeta de la sección muestra evidencias por revisar.',effect:'Activa la sección y abre la vista «Revisión».'},
 wsFilter:{t:'Filtrar talleres por estado',what:'Muestra todos los talleres o filtra por Borrador, En revisión o Publicado.',why:'Organiza el catálogo de actividades de tu materia.',when:'En el listado de «Talleres y tutorías».',effect:'Actualiza las tarjetas visibles.'},
 goWs:{t:'Ver detalle completo del taller',what:'Abre la ficha técnica y pedagógica del taller con sus fases, prompt y versiones.',why:'Permite revisar o editar la estructura del taller.',when:'Al hacer clic sobre un taller.',effect:'Navega a la vista detallada del taller.'},
 goWsList:{t:'Volver al listado de talleres',what:'Regresa a la vista general de talleres de la materia.',why:'Permite cambiar de taller o crear uno nuevo.',when:'Desde el detalle de un taller individual.',effect:'Abre la pantalla «Talleres y tutorías».'},
 wsTo:{t:'Cambiar estado editorial del taller',what:'Pasa el taller a «En revisión» o lo publica congelando una versión inmutable.',why:'Controla el flujo de calidad antes de que los estudiantes interactúen con el tutor.',when:'Cuando has terminado de configurar y probar el taller.',effect:'Congela snapshot de versión, cambia el estado y registra en auditoría.'},
 wsPrompt:{t:'Ver System Prompt compilado',what:'Muestra las instrucciones exactas generadas para el modelo conversacional de IA.',why:'Garantiza transparencia total: el prompt es un artefacto auditable derivado de tu configuración.',when:'Al inspeccionar cómo guiará el tutor al estudiante.',effect:'Abre una ventana con el prompt completo de la versión.'},
 wsRestore:{t:'Restaurar versión anterior como borrador',what:'Copia la configuración de una versión histórica (`v1`, `v2`…) al borrador editable actual.',why:'Permite recuperar un diseño previo sin afectar las sesiones ya iniciadas por estudiantes.',when:'En el historial de versiones de un taller.',effect:'Actualiza la configuración actual a partir de la versión elegida.'},
 wsAssign:{t:'Asignar taller a una sección dictada',what:'Vincula este taller con un grupo específico definiendo su tipo, peso y fecha límite.',why:'Conecta el diseño del taller con los estudiantes de un grupo concreto.',when:'Desde la ficha de un taller.',effect:'Abre el diálogo de asignación a sección.'},
 wsEdit:{t:'Editar configuración pedagógica del taller',what:'Abre un formulario estructurado para ajustar objetivo, pistas, criterios o ejercicio ejemplo.',why:'Permite refinar el comportamiento del tutor de forma controlada.',when:'En la ficha detallada del taller.',effect:'Al guardar, actualiza la configuración y regenera el prompt.'},
 pedAddComp:{t:'Crear nueva competencia (Competency)',what:'Añade una habilidad observable al catálogo oficial de la materia.',why:'Las competencias vertebran la evaluación por evidencias (niveles 0 a 3) y el perfil del estudiante.',when:'En el Catálogo pedagógico (Fase 4).',effect:'Abre un modal para nombrar la competencia y la incorpora a la materia.'},
 pedDelComp:{t:'Eliminar competencia del catálogo',what:'Retira esta competencia de la lista de la materia.',why:'Permite depurar competencias que no se evaluarán.',when:'En la pestaña Competencias del catálogo pedagógico.',effect:'Elimina el registro.'},
 pedDelItem:{t:'Eliminar entidad pedagógica',what:'Borra este concepto, objetivo, criterio, fuente o regla del tutor.',why:'Mantiene limpio el catálogo estructurado de la materia.',when:'Al editar el catálogo pedagógico.',effect:'Elimina el elemento seleccionado.'},
 pedAddConcept:{t:'Añadir concepto clave (Concept)',what:'Registra una noción teórica vinculada a una competencia de la materia.',why:'Orienta al tutor sobre qué conceptos debe verificar durante el diálogo.',when:'En la pestaña Conceptos del catálogo pedagógico.',effect:'Abre el formulario y guarda el nuevo concepto.'},
 pedAddObj:{t:'Añadir objetivo de aprendizaje (LearningObjective)',what:'Define un propósito formativo concreto asociado a una competencia.',why:'Guía la secuencia de fases y preguntas del tutor.',when:'En la pestaña Objetivos y Criterios.',effect:'Agrega el objetivo estructurado a la materia.'},
 pedAddCrit:{t:'Añadir criterio de logro (AchievementCriterion)',what:'Establece la condición observable y el mínimo de ejercicios sin ayuda para estimar dominio independiente.',why:'Hace explícito y auditable cuándo un estudiante alcanza el nivel 3.',when:'En la pestaña Objetivos y Criterios.',effect:'Registra el criterio de logro en la materia.'},
 pedAddSrc:{t:'Añadir fuente de conocimiento (KnowledgeSource)',what:'Vincula un documento PDF cifrado, guía interna o repositorio como referencia oficial de la materia.',why:'Acota las explicaciones del tutor a fuentes autorizadas por el docente.',when:'En la pestaña Fuentes y Reglas del tutor.',effect:'Crea la referencia verificada en el catálogo.'},
 pedAddRule:{t:'Añadir regla pedagógica del tutor (TutorRule)',what:'Define una norma de interacción, pistas, alcance o retroalimentación para el agente de IA.',why:'Asegura que el tutor respete siempre los límites pedagógicos del profesor.',when:'En la pestaña Fuentes y Reglas del tutor.',effect:'Incorpora la regla al catálogo de la materia.'},
 pedViewPrompt:{t:'Inspeccionar PromptSpecification',what:'Muestra el artefacto de prompt compilado automáticamente a partir de las entidades pedagógicas del taller.',why:'Verifica cómo se traducen las reglas pedagógicas en instrucciones para la IA (Fase 4 · §7).',when:'En la pestaña PromptSpecification del catálogo.',effect:'Abre un modal amplio con la especificación completa.'},
 crComp:{t:'Seleccionar / deseleccionar competencia',what:'Marca o desmarca esta competencia del catálogo para trabajarla en el taller.',why:'Conecta las evidencias que genere el taller con el perfil de dominio del estudiante.',when:'En la pregunta de competencias del creador conversacional.',effect:'Alterna la selección del chip.'},
 crPhases:{t:'Definir fases de la sesión',what:'Actualiza los nombres de las etapas que recorrerá el estudiante (separadas por coma).',why:'Estructura la tutoría desde la exploración inicial hasta la comprobación final sin ayuda.',when:'En el paso 2 (Propuesta) del creador.',effect:'Actualiza la estructura de fases del taller.'},
 crPrompt:{t:'Edición manual avanzada del System Prompt',what:'Permite ajustar directamente el texto del prompt generado si deseas un matiz específico.',why:'Ofrece flexibilidad total al docente avanzado manteniendo un aviso de «editado a mano».',when:'En el paso 2 (Propuesta) del creador.',effect:'Guarda el ajuste manual y habilita el botón para regenerar desde la configuración.'},
 crRegen:{t:'Regenerar prompt desde la configuración',what:'Descarta la edición manual del texto y vuelve a compilar el prompt limpio desde los datos estructurados.',why:'Restaura la coherencia automática entre los campos pedagógicos y el prompt.',when:'Si editaste el prompt a mano y prefieres volver al generado por el sistema.',effect:'Recompila el prompt estándar.'},
 crSbSend:{t:'Enviar mensaje de prueba como estudiante',what:'Envía tu respuesta simulada al tutor dentro del entorno de prueba (Sandbox).',why:'Te permite experimentar la conversación exactamente como la vivirá un alumno.',when:'En el paso 3 (Prueba) del creador.',effect:'El tutor responde según tu configuración y actualiza las verificaciones automáticas.'},
 goWeights:{t:'Ir a Pesos y publicación de la sección',what:'Abre la pantalla donde se distribuye el 100 % de ponderación entre los talleres del grupo.',why:'Permite verificar y equilibrar el peso de todas las actividades calificables.',when:'Tras crear un taller o desde la ficha de una sección.',effect:'Navega a la vista «Pesos y publicación».'},
 crAsStudent:{t:'Probar taller recién publicado como estudiante',what:'Cambia temporalmente al rol Estudiante y abre este taller en vivo.',why:'Permite comprobar de inmediato la experiencia real del alumno tras publicar.',when:'En la pantalla de confirmación final del creador.',effect:'Conmuta al rol Estudiante y abre la sesión del taller.'},
 wgType:{t:'Cambiar tipo de evaluación (Calificable / Formativo)',what:'Define si el taller aporta porcentaje a la nota de la sección (Calificable) o es práctica libre de peso 0 % (Formativo).',why:'Permite combinar talleres diagnósticos/formativos con talleres evaluativos que suman 100 %.',when:'En la tabla de «Pesos y publicación».',effect:'Si eliges Formativo, fija el peso en 0 % y recalcula el total de la sección.'},
 wgWeight:{t:'Definir peso porcentual del taller (0–100 %)',what:'Establece qué porcentaje del 100 % de la sección representa este taller calificable.',why:'La plataforma valida que la suma de los talleres calificables publicados sea exactamente 100 %.',when:'Al distribuir la ponderación de la sección.',effect:'Actualiza al instante la barra apilada y el indicador de suma total.'},
 wgDue:{t:'Cambiar fecha límite del taller',what:'Actualiza la fecha de vencimiento para los estudiantes de esta sección.',why:'Determina cuándo se disparan los recordatorios automáticos de próximo vencimiento.',when:'Al planificar o reprogramar entregas del grupo.',effect:'Guarda la nueva fecha límite.'},
 wgPub:{t:'Publicar u ocultar taller en la sección',what:'Alterna el estado del taller entre Publicado (visible para estudiantes) y Borrador.',why:'Controla en qué momento se abre la actividad para el grupo.',when:'En la pantalla de «Pesos y publicación».',effect:'Actualiza el estado, recalcula la barra del 100 % y notifica al grupo al publicar.'},
 wgArch:{t:'Archivar asignación del taller',what:'Pasa la asignación a estado Archivado para que no cuente como activa.',why:'Conserva las evidencias históricas sin mantener el taller abierto.',when:'Al cerrar una actividad extraordinaria.',effect:'Cambia el estado a Archivado.'},
 wgDel:{t:'Quitar taller de esta sección',what:'Desvincula el taller en borrador de esta sección dictada (el taller sigue existiendo en el catálogo).',why:'Permite limpiar actividades que finalmente no se aplicarán en este grupo.',when:'Cuando la asignación aún está en Borrador.',effect:'Elimina la fila de la tabla de ponderaciones de la sección.'},
 wgOpen:{t:'Abrir ficha del taller desde Pesos',what:'Te lleva al detalle técnico y pedagógico de este taller.',why:'Permite revisar sus preguntas o versiones sin salir del flujo docente.',when:'Desde la tabla de ponderaciones.',effect:'Abre la vista detallada del taller.'},
 wgAdd:{t:'Asignar taller existente a la sección',what:'Vincula otro taller del catálogo de la materia a este grupo.',why:'Permite incorporar talleres ya creados al plan de evaluación de la sección.',when:'Al pulsar «Asignar taller a la sección».',effect:'Abre un modal para elegir taller, tipo y peso.'},
 goGroup:{t:'Volver al Panel del grupo',what:'Regresa a la vista general de la sección con el listado de estudiantes y alertas.',why:'Permite continuar revisando al resto de la clase tras consultar un expediente individual.',when:'Desde la ficha individual de un estudiante.',effect:'Abre la pantalla «Panel del grupo».'},
 stReview:{t:'Revisar o ajustar nivel de esta evidencia',what:'Permite aprobar el nivel estimado por la IA o modificarlo dejando una observación pedagógica.',why:'Garantiza que el docente pueda intervenir sobre cualquier evidencia directamente desde el expediente del alumno.',when:'Al inspeccionar las evidencias de un estudiante.',effect:'Abre el diálogo de revisión humana y actualiza el perfil por competencia.'},
 stRemind:{t:'Enviar mensaje o recordatorio al estudiante',what:'Envía una notificación personalizada al centro de avisos y correo del estudiante.',why:'Permite acompañar oportunamente al alumno con una orientación o felicitación directa.',when:'Desde la cabecera del expediente individual del estudiante.',effect:'Abre un cuadro de mensaje, envía la notificación y registra la entrega en `DeliveryLog`.'},
 stTranscript:{t:'Ver conversación completa de la sesión',what:'Muestra el diálogo íntegro entre el estudiante y el tutor de IA (preguntas, intentos y pistas).',why:'Brinda contexto total al docente sobre cómo razonó el alumno paso a paso.',when:'Desde la línea de tiempo de sesiones del estudiante.',effect:'Abre una ventana modal con la transcripción completa del chat.'},
 rvFilter:{t:'Filtrar bandeja de revisión docente',what:'Filtra las evidencias por estado: Pendientes de revisión, Confirmadas o Modificadas por el docente.',why:'Te ayuda a enfocarte primero en las evidencias que requieren tu validación.',when:'En la pantalla «Revisión».',effect:'Actualiza la lista izquierda de evidencias.'},
 rvPick:{t:'Inspeccionar esta evidencia',what:'Muestra a la derecha la respuesta del estudiante, el error observado, las ayudas usadas y la propuesta de la IA.',why:'Reúne todos los elementos de juicio en una sola vista para que tomes una decisión informada.',when:'Al seleccionar un elemento de la lista de revisión.',effect:'Carga el detalle completo de la evidencia elegida.'},
 rvAct:{t:'Confirmar o corregir propuesta de la IA',what:'Elige si apruebas el nivel estimado por la IA o si asignas un nivel distinto con tu propio comentario.',why:'Aplica el principio de supervisión humana en la evaluación.',when:'Tras leer la respuesta y justificación del estudiante.',effect:'Registra tu decisión docente y actualiza el dominio de la competencia.'},
 rvSave:{t:'Guardar modificación docente de nivel',what:'Aplica el nuevo nivel de dominio elegido por el profesor junto con su nota de retroalimentación.',why:'Prevalece sobre la estimación automática de la IA y orienta al estudiante.',when:'Al corregir una interpretación en la bandeja de revisión.',effect:'Actualiza la evidencia a «Modificada por docente», notifica al alumno y registra en auditoría.'},
 estOpenWs:{t:'Abrir o reanudar taller conversacional',what:'Inicia o continúa tu sesión de aprendizaje adaptativa con el tutor de IA.',why:'Conserva todo tu avance previo y la versión exacta del taller con la que empezaste.',when:'Desde la tarjeta de cualquiera de tus materias.',effect:'Abre la sala de conversación paso a paso con el tutor.'},
 estBack:{t:'Volver a Mis materias',what:'Regresa al panel principal con tus asignaturas, horarios y lista de talleres.',why:'Tu avance en la sesión queda guardado automáticamente.',when:'Desde la sesión de un taller.',effect:'Abre la vista «Mis materias».'},
 estGoProfile:{t:'Ir a Mi progreso por competencia',what:'Abre tu perfil de aprendizaje con el nivel alcanzado en cada competencia y las notas de tu docente.',why:'Te permite ver cómo tus evidencias hacen crecer tu dominio en la materia.',when:'Al completar un taller o desde tu panel principal.',effect:'Navega a la pantalla «Mi progreso».'},
 profSub:{t:'Cambiar materia en Mi progreso',what:'Filtra tu perfil de competencias y evidencias según la asignatura seleccionada.',why:'Permite revisar por separado tu evolución en cada curso inscrito.',when:'En la vista «Mi progreso».',effect:'Actualiza las barras de dominio y el historial de evidencias.'}
};

/* 6. Resolución inteligente de Tooltip 4D para cualquier elemento del DOM */
function resolve(el){
 if(!el)return null;
 // 1. Atributo explícito data-help-json
 if(el.dataset&&el.dataset.helpJson){try{return JSON.parse(el.dataset.helpJson)}catch(x){}}
 // 2. Acción data-act
 const act=el.dataset&&el.dataset.act;
 if(act&&ACTS[act])return ACTS[act];
 if(act==='tab'){
  const label=(el.textContent||'').trim();
  return {
   t:'Pestaña · '+label,
   what:`Cambia la vista de esta sección para mostrar el contenido de «${label}».`,
   why:'Organiza la información en bloques temáticos sin recargar una sola pantalla.',
   when:`Cuando necesites consultar o gestionar los datos de «${label}».`,
   effect:'Actualiza al instante el panel inferior manteniendo tu sesión y filtros.'
  };
 }
 if(act==='guideGo'){
  return {
   t:'Ir directamente a este paso del flujo',
   what:'Te lleva de forma automática a la pantalla donde se realiza esta actividad.',
   why:'Conecta la guía paso a paso con la interfaz real de operación.',
   when:'Al recorrer la lista de misiones de tu rol o del flujo integral.',
   effect:'Cambia a la vista correspondiente (y ajusta el rol en modo demostración si es necesario).'
  };
 }
 // 3. Navegación data-go
 const go=el.dataset&&el.dataset.go;
 if(go){
  const [r,k]=go.split('/');
  const pKey=(k==='notifs'||k==='guide')?`shared/${k}`:`${r}/${k}`;
  const pg=PAGES[pKey]||PAGES[`${r}/${k}`];
  const label=(el.textContent||el.getAttribute('aria-label')||pg?.title||go).trim();
  if(pg){
   return {
    t:pg.title,
    what:pg.what,
    why:pg.why,
    when:pg.when,
    effect:`Al hacer clic, abre la pantalla «${pg.title}».`
   };
  }
  return {
   t:'Navegar a · '+label,
   what:`Abre la vista «${label}» dentro del espacio de trabajo actual.`,
   why:'Permite desplazarte entre los módulos principales sin perder tus cambios guardados.',
   when:'Cuando quieras consultar o realizar acciones en esa sección.',
   effect:'Actualiza el área principal con la pantalla seleccionada.'
  };
 }
 // 4. Interruptores (.sw)
 if(el.classList&&el.classList.contains('sw')){
  const inp=el.querySelector('input');
  const lbl=(inp&&inp.getAttribute('aria-label'))||'Interruptor de configuración';
  const on=inp&&inp.checked;
  return {
   t:`Interruptor · ${lbl} (${on?'Activo':'Inactivo'})`,
   what:`Activa o desactiva la opción «${lbl}».`,
   why:'Permite habilitar o deshabilitar reglas y canales con un solo clic.',
   when:'Al personalizar reglas de notificación, proveedores o preferencias.',
   effect:`Al hacer clic, cambia inmediatamente a ${on?'Inactivo':'Activo'} y guarda el ajuste.`
  };
 }
 // 5. Campos de formulario (.field) o inputs/selects/textareas
 if(el.matches&&el.matches('input,select,textarea')){
  const fld=el.closest('.field');
  const lbl=fld&&fld.querySelector('label')?fld.querySelector('label').textContent.trim():(el.getAttribute('aria-label')||el.placeholder||el.name||'Campo de entrada');
  const hint=fld&&fld.querySelector('small')?fld.querySelector('small').textContent.trim():'';
  const isSel=el.tagName==='SELECT';
  return {
   t:(isSel?'Selector · ':'Campo · ')+lbl,
   what:isSel?`Permite elegir una opción válida para «${lbl}».`:`Campo de captura para especificar «${lbl}».`,
   why:hint||`Define el valor de «${lbl}» dentro del registro o configuración actual.`,
   when:'Al completar o editar los datos de este formulario.',
   effect:el.dataset.bind?'Actualiza el estado en tiempo real mientras escribes o seleccionas.':'Registra el valor para validarlo y guardarlo al confirmar el formulario.'
  };
 }
 // 6. Indicadores KPI (.kpi)
 if(el.classList&&el.classList.contains('kpi')){
  const l=el.querySelector('.l')?el.querySelector('.l').textContent.trim():'Indicador clave';
  const v=el.querySelector('.v')?el.querySelector('.v').textContent.trim():'';
  const f=el.querySelector('small')?el.querySelector('small').textContent.trim():'';
  return {
   t:`Indicador KPI · ${l} (${v})`,
   what:`Resume en tiempo real la métrica «${l}» calculada a partir de los registros activos.`,
   why:`Permite evaluar el estado actual (${v}) ${f?'— '+f:''} sin revisar tablas extensas.`,
   when:'Al abrir el panel para monitorear el avance académico o el consumo operativo.',
   effect:'Se actualiza automáticamente cada vez que se registran sesiones, revisiones o cambios.'
  };
 }
 // 7. Tarjetas y paneles (.card > .chead)
 if(el.classList&&el.classList.contains('chead')){
  const h=el.querySelector('h3')?el.querySelector('h3').textContent.trim():'Panel de información';
  const sub=el.querySelector('.sub')?el.querySelector('.sub').textContent.trim():'';
  return {
   t:'Sección · '+h,
   what:sub||`Agrupa los controles y registros correspondientes a «${h}».`,
   why:'Estructura la pantalla en bloques claros para facilitar la lectura y operación.',
   when:`Cuando trabajes sobre los datos o acciones de «${h}».`,
   effect:'Puedes interactuar con las filas, filtros y botones contenidos dentro de esta tarjeta.'
  };
 }
 // 8. Niveles de dominio (.lvl o .tag)
 if(el.classList&&(el.classList.contains('lvl')||el.classList.contains('tag'))){
  const txt=(el.getAttribute('title')||el.textContent||'').trim();
  if(/Insuficiente|En desarrollo|Con apoyo|Independiente|Propuesta IA/i.test(txt)){
   return {
    t:'Estimación de dominio · '+txt,
    what:'Representa el nivel alcanzado en la competencia en una escala pedagógica de 0 a 3.',
    why:'Distingue si el logro es autónomo (Independiente), requirió pistas (Con apoyo), está En desarrollo o aún no tiene evidencia suficiente.',
    when:'Al interpretar el progreso de un estudiante o revisar propuestas de la IA.',
    effect:'Si dice «Propuesta IA», está pendiente de confirmación o ajuste por el docente.'
   };
  }
 }
 // 9. Cabecera de modal (.mod > header)
 if(el.closest&&el.closest('.mod>header')&&!el.dataset.act){
  const h=el.closest('header').querySelector('h3');
  const title=h?h.textContent.trim():'Ventana de diálogo';
  return {
   t:'Ventana · '+title,
   what:`Ventana enfocada para completar la tarea «${title}» sin perder el contexto de la pantalla de fondo.`,
   why:'Solicita únicamente los datos necesarios y valida las reglas antes de aplicar cambios.',
   when:'Al crear, editar o confirmar una operación.',
   effect:'Pulsa el botón principal inferior para guardar o «Cancelar / Cerrar (Esc)» para salir sin cambios.'
  };
 }
 // 10. Botones de envío de formulario (type="submit") o botones genéricos
 if(el.tagName==='BUTTON'){
  const txt=(el.textContent||el.getAttribute('title')||'Acción').trim();
  const dis=el.disabled;
  return {
   t:'Botón · '+txt+(dis?' (Deshabilitado)':''),
   what:`Ejecuta la acción «${txt}» en el contexto actual.`,
   why:dis?'Este botón está temporalmente deshabilitado porque falta completar un requisito previo (ej. elegir un campo obligatorio o habilitar el proveedor).':'Permite confirmar y procesar la operación seleccionada.',
   when:dis?'Se habilitará automáticamente en cuanto completes los datos requeridos.':'Cuando hayas verificado la información en pantalla.',
   effect:el.type==='submit'?'Valida los campos del formulario, guarda los cambios y muestra una confirmación.':'Aplica la acción de inmediato y actualiza la interfaz.'
  };
 }
 return null;
}

/* 7. Renderizado de la Brújula Contextual en cada página (Pilar 4) */
function pageBanner(){
 const s=S();if(!s||!s.session||!s.session.auth)return '';
 const p=App.parse(),role=s.session.role,key=p.key||App.START[role];
 const pKey=(key==='notifs'||key==='guide')?`shared/${key}`:`${role}/${key}`;
 const info=PAGES[pKey]||PAGES[`${role}/${key}`];
 if(!info)return '';
 const steps=ROLE_STEPS[role]||[];
 const sug=nextSuggestion(role,key);
 const roleLabel=t('role.'+role);

 if(App.ui.bannerCollapsed){
  return `<div class="ctx-banner compact" id="ctx-banner">
   <span class="tag info">🧭 Guía ${e(roleLabel)}</span>
   <span class="mut" style="font-size:12px"><b>${e(info.title)}:</b> ${e(info.what)}</span>
   <span class="sp"></span>
   ${sug?`<a class="ctx-next" href="#/${e(sug.go)}" data-go="${e(sug.go)}">Siguiente sugerido: <b>${e(sug.label)}</b> →</a>`:''}
   <button type="button" class="btn ghost sm" data-act="toggleBanner">${UI.i('info',14)}<span>Ver detalles de ayuda</span></button>
  </div>`;
 }

 return `<div class="ctx-banner" id="ctx-banner">
  <div class="ctx-top">
   <div class="ctx-badge">${UI.i('compass',16)}<span>Ruta guiada · <b>${e(roleLabel)}</b></span></div>
   <div class="ctx-steps" role="group" aria-label="Pasos del recorrido" tabindex="0">${steps.map(st=>{
    const on=st.k===key;
    const target=st.go||`${role}/${st.k}`;
    return `<a class="ctx-step ${on?'on':''}" href="#/${e(target)}" data-go="${e(target)}">${e(st.l)}</a>`;
   }).join('<span class="ctx-arr">›</span>')}</div>
   <span class="sp"></span>
   <button type="button" class="btn ghost sm" data-act="toggleBanner" title="Compactar guía">Ocultar</button>
  </div>
  <div class="ctx-grid">
   <div><b>📌 ¿Qué haces en esta pantalla?</b><p>${e(info.what)}</p></div>
   <div><b>🎯 ¿Para qué sirve y cuándo usarla?</b><p>${e(info.why)} <i>(${e(info.when)})</i></p></div>
   <div class="ctx-actbox">
    <b>⚡ Siguiente paso recomendado para ti</b>
    ${sug?`<p>Según el estado actual de tus datos:</p><a class="btn sm" href="#/${e(sug.go)}" data-go="${e(sug.go)}">${UI.i('chev',14)}<span>${e(sug.label)}</span></a>`:`<p>${e(info.effect)}</p>`}
   </div>
  </div>
 </div>`;
}

/* 8. Onboarding Adaptativo por Rol (Modal de Bienvenida + Tour Spotlight) */
const ONBOARDING={
 admin:{
  title:'Bienvenido, Administrador Institucional',
  subtitle:'Gobierna la identidad, la estructura académica y el uso seguro de la IA sin depender de soporte técnico.',
  get value(){return isGradeCatalog()?academicText('gradeIntro'):'Esta plataforma te permite operar múltiples facultades y períodos garantizando aislamiento de datos, marca propia, control de presupuesto de IA y auditoría completa.'},
  missions:[
   {icon:'drop',title:'1. Identidad, Marca y Acceso',desc:'Personaliza colores, logo e idiomas en «Marca e idiomas» y conecta Microsoft Entra ID o Google en «Autenticación e IA».'},
   {icon:'grid',title:'2. Estructura Académica sin Conflictos',get desc(){return isGradeCatalog()?academicText('catalogHelp'):'Crea materias, secciones dictadas (con un único docente responsable) e inscribe estudiantes validando cruces de horario.'}},
   {icon:'chart',title:'3. Analítica, Trazabilidad y Notificaciones',get desc(){return isGradeCatalog()?academicText('analyticsHelp'):'Supervisa la adopción por facultad, inspecciona las entradas/salidas de IA y automatiza recordatorios institucionales.'}}
  ],
  tour:[
   {sel:'#side',go:'admin/home',title:'1/5 · Menú lateral por etapas de gobierno',what:'Agrupa tus módulos en 4 bloques lógicos: Visión general, Configuración institucional, Operación académica y Gobierno/Control.',why:'Te permite ubicar rápidamente dónde configurar la institución y dónde supervisar la operación.',when:'En cualquier momento para cambiar de módulo.',effect:'Al pasar el cursor sobre cualquier opción del menú verás su ficha de ayuda 4D.'},
   {sel:'#ctx-banner',go:'admin/home',title:'2/5 · Brújula contextual y ruta del Administrador',what:'Encabeza cada pantalla explicando qué haces allí, en qué etapa estás y cuál es el siguiente paso recomendado.',why:'Hace que la plataforma sea 100 % autodescriptiva sin manuales externos.',when:'Al entrar a cualquier vista; puedes compactarla cuando ya la conozcas.',effect:'Pulsa cualquiera de los pasos numerados para saltar directamente a esa etapa.'},
   {sel:'#view .card',go:'admin/brand',title:'3/5 · Configuración de marca e idiomas con vista previa',what:'Permite personalizar logo, color primario, textos e idiomas (UI, tutor, talleres y notificaciones).',why:'Valida automáticamente el contraste WCAG AA y muestra en vivo cómo se verá en login, web, correo y móvil.',when:'Al configurar la identidad de la institución.',effect:'Cualquier ajuste actualiza al instante el simulador visual de la derecha.'},
   {sel:'#view .card',go:'admin/academic',title:'4/5 · Secciones dictadas y validación de horarios',what:'Gestiona materias, grupos, horarios, asignación de un único docente por sección e inscripciones de estudiantes.',why:'Detecta e impide automáticamente cruces de horario tanto de docentes como de estudiantes.',when:'Al planificar el período académico.',effect:'Si una sección no tiene docente o un alumno no tiene grupo, el sistema lo resalta para resolverlo en un clic.'},
   {sel:'#top',go:'admin/analytics',title:'5/5 · Ayuda, notificaciones y trazabilidad IA',what:'El menú «Ayuda» reúne el tour guiado, la ayuda contextual y esta guía de tu perfil. El encabezado también muestra tus notificaciones y acceso de usuario.',why:'Encuentras orientación sin ocupar varios espacios permanentes del encabezado.',when:'Abre «Ayuda» cuando quieras retomar un recorrido o consultar una explicación.',effect:'Selecciona el recurso que necesitas y vuelve al trabajo cuando termines.'}
  ]
 },
 docente:{
  title:'Bienvenido, Docente Responsable',
  subtitle:'Diseña tutorías adaptativas conversando en lenguaje natural y acompaña a tu grupo con evidencias reales.',
  value:'Aquí no necesitas saber programar ni redactar prompts complejos: tú defines la pedagogía, el tutor de IA guía a tus estudiantes con pistas graduales (sin regalar respuestas) y tú conservas siempre la última palabra evaluativa.',
  missions:[
   {icon:'spark',title:'1. Diseñar talleres y configurar tutores por separado',desc:'Usa «Crear taller» para actividades, evaluación y publicación. Usa «Tutores de asignatura» para el acompañamiento conversacional permanente, sus reglas y sus fuentes.'},
   {icon:'scale',title:'2. Publicar y ponderar al 100 %',desc:'Define qué talleres son Formativos (0 %) o Calificables y asegúrate de que los pesos de tu sección sumen exactamente 100 %.'},
   {icon:'check',title:'3. Revisar evidencias e intervenir a tiempo',desc:'Aprueba o corrige las estimaciones de dominio de la IA en «Revisión» y envía refuerzos o recordatorios desde el «Panel del grupo».'}
  ],
  tour:[
   {sel:'#side',go:'docente/sections',title:'1/5 · Menú docente organizado en 3 etapas',what:'Divide tus herramientas en: 1. Mis cursos, 2. Diseño pedagógico y 3. Seguimiento y evaluación.',why:'Sigue el orden natural de tu trabajo académico durante el semestre.',when:'Al navegar entre tus secciones, el creador de talleres y la revisión de evidencias.',effect:'Muestra en todo momento cuál es tu «Sección activa» e indica cuántas evidencias tienes por revisar.'},
   {sel:'#ctx-banner',go:'docente/sections',title:'2/5 · Brújula pedagógica y siguiente acción sugerida',what:'Te indica qué hace la pantalla actual y detecta automáticamente qué tarea requiere tu atención (ej. pesos incompletos o evidencias pendientes).',why:'Evita que olvides pasos críticos como completar el 100 % de ponderación o confirmar revisiones de IA.',when:'Al inicio de cada pantalla.',effect:'Haz clic en el botón de «Siguiente paso recomendado» para ir directo a la tarea prioritaria.'},
   {sel:'#view .card',go:'docente/create',title:'3/6 · Crear talleres',what:'En 4 pasos (Diseño → Propuesta → Prueba → Publicación) preparas el contenido y la evaluación del taller.',why:'La prueba de sandbox valida el recorrido sin convertirlo en un tutor de consulta abierta.',when:'Cuando quieras crear una actividad para el grupo.',effect:'Los tutores de asignatura se configuran en su espacio independiente.'},
   {sel:'#view .card',go:'docente/review',title:'4/5 · Revisión docente (Humano en el bucle)',what:'Presenta cada evidencia generada por tus estudiantes junto con el nivel propuesto por la IA (0 a 3) y su porcentaje de confianza.',why:'Ninguna interpretación de la IA es definitiva hasta que tú la confirmas o la corriges con tu nota pedagógica.',when:'A medida que los estudiantes avanzan en los talleres.',effect:'Al confirmar o modificar, se actualiza de inmediato el perfil de competencias del estudiante.'},
   {sel:'#view .card',go:'docente/group',title:'5/5 · Diagnóstico pedagógico del grupo',what:'Elige una fila del mapa para consultar las brechas y las evidencias de cada estudiante.',why:'Permite decidir qué reforzar, con quién y cómo verificarlo.',when:'Para el seguimiento continuo de tu sección.',effect:'Recuerda que puedes pasar el cursor sobre cualquier botón o etiqueta para ver su ayuda en 4 dimensiones.'}
  ]
 },
 estudiante:{
  title:'Bienvenido a tu Espacio de Aprendizaje',
  subtitle:'Aprende a tu propio ritmo con un tutor conversacional que te guía paso a paso.',
  value:'En lugar de calificarte con un simple «correcto o incorrecto», el tutor conversa contigo, te ofrece pistas graduales cuando te atascas y registra tus avances para que tú y tu docente vean tu progreso real por competencia.',
  missions:[
   {icon:'book',title:'1. Consultar tus materias y talleres activos',desc:'En «Mis materias» ves tu grupo, horario, fechas de entrega y el estado de cada taller (Pendiente, En curso o Completado).'},
   {icon:'chat',title:'2. Practicar con pistas graduales',desc:'Conversa con el tutor, explica cómo pensaste cada paso, pide pistas si lo necesitas y pausa/retoma cuando quieras.'},
   {icon:'chart',title:'3. Ver tu dominio por competencia',desc:'En «Mi progreso» consulta tu nivel alcanzado en cada habilidad y lee la retroalimentación verificada por tu docente.'}
  ],
  tour:[
   {sel:'#side',go:'estudiante/subjects',title:'1/4 · Navegación clara y enfocada en tu aprendizaje',what:'Tu menú contiene únicamente lo que necesitas: Mis materias, Mi progreso por competencia, Notificaciones y Guía.',why:'Elimina distracciones para que te concentres en tus talleres y tu evolución.',when:'En escritorio lo ves a la izquierda; en móvil se convierte en una cómoda barra inferior.',effect:'Haz clic en cualquier opción para cambiar de vista al instante.'},
   {sel:'#view .card',go:'estudiante/subjects',title:'2/4 · Tarjetas de materias y talleres asignados',what:'Muestra cada materia con tu grupo, horario, salón, docente responsable y los talleres publicados.',why:'Sabes de un vistazo qué talleres son formativos (práctica libre) y cuáles tienen peso calificable y fecha de vencimiento.',when:'Al elegir qué actividad iniciar o continuar hoy.',effect:'Pulsa «Continuar» o «Iniciar» para entrar a la conversación con el tutor.'},
   {sel:'#view .card',go:'estudiante/tutor',title:'3/4 · Tutor de asignatura',what:'Elige la materia para consultar los tutores que haya habilitado tu docente.',why:'Puedes pedir orientación sobre un concepto sin resolver un taller por ti.',when:'Cuando necesites practicar o aclarar una duda.',effect:'Para pedir una pista sobre una pregunta concreta, vuelve al taller desde Mis materias.'},
   {sel:'#view .card',go:'estudiante/profile',title:'4/4 · Tu perfil de progreso por competencia',what:'Muestra tu nivel actual (En desarrollo, Con apoyo, Independiente) respaldado por tus evidencias y la revisión de tu docente.',why:'Te da claridad total sobre qué temas dominas y qué te recomienda reforzar tu profesor.',when:'Al terminar un taller o recibir una notificación de nueva retroalimentación.',effect:'¡Listo! Pasa el cursor o toca cualquier botón para ver siempre su explicación detallada.'}
  ]
 }
};

function openOnboarding(role){
 const r=role||S().session.role||'docente',cfg=ONBOARDING[r]||ONBOARDING.docente;
 UI.modal({
  wide:true,
  title:`🎓 ${e(cfg.title)}`,
  cancelLabel:'Explorar por mi cuenta',
  submit:'Iniciar recorrido interactivo paso a paso →',
  body:`
   <div class="onb-hero">
    <div class="onb-sub">${e(cfg.subtitle)}</div>
    <p>${e(cfg.value)}</p>
   </div>
   <h3 style="margin:14px 0 8px">¿Cuáles son tus 3 funciones principales como ${e(t('role.'+r))}?</h3>
   <div class="grid g3">${cfg.missions.map(m=>`
    <div class="card onb-card">
     <div class="onb-ic">${UI.i(m.icon,20)}</div>
     <b>${e(m.title)}</b>
     <p class="mut" style="font-size:12px;margin:6px 0 0">${e(m.desc)}</p>
    </div>`).join('')}
   </div>
   <div class="callout ok" style="margin-top:14px">
    ${UI.i('info',16)}
    <div><b>Orientación disponible:</b> Abre el menú <b>Ayuda</b> del encabezado para iniciar el tour, activar la ayuda contextual o consultar la guía de tu perfil.</div>
   </div>`,
  onSubmit:()=>{
   markOnboardingSeen(r);
   setTimeout(()=>startTour(r),60);
  }
 });
 markOnboardingSeen(r);
}

function markOnboardingSeen(role){
 const s=S();if(!s)return;
 s.onboardingSeen=s.onboardingSeen||{};
 s.onboardingSeen[role]=true;
 App.store.save();
}

function startTour(role){
 const r=role||S().session.role||'docente';
 App.ui.tour={role:r,idx:0};
 syncTourRoute();
}

function syncTourRoute(){
 const tr=App.ui.tour;if(!tr){renderTour();return}
 const steps=(ONBOARDING[tr.role]||ONBOARDING.docente).tour;
 const step=steps[tr.idx];if(!step){App.ui.tour=null;renderTour();return}
 const [r,k,p]=step.go.split('/');
 const cur=App.parse();
 if(cur.role!==r||cur.key!==k||(p&&cur.param!==p)){
  App.go(r,k,p);
 }
 setTimeout(renderTour,50);
}

function stageBounds(){
 const st=document.getElementById('stage');
 if(st&&st.getBoundingClientRect){
  const r=st.getBoundingClientRect();
  if(r.width>0&&r.height>0)return r;
 }
 const w=window.innerWidth||1024,h=window.innerHeight||800;
 return {top:0,left:0,right:w,bottom:h,width:w,height:h};
}

function renderTour(){
 let box=document.getElementById('tour-layer');
 if(!box){
  box=document.createElement('div');
  box.id='tour-layer';
  document.body.appendChild(box);
 }
 const tr=App.ui.tour;
 if(!tr){box.innerHTML='';return}
 const steps=(ONBOARDING[tr.role]||ONBOARDING.docente).tour;
 const step=steps[tr.idx];
 if(!step){box.innerHTML='';return}

 const sb=stageBounds(),isMobile=sb.width<=860;
 const sel=(step.sel==='#side'&&isMobile)?'#bottom':step.sel;
 const target=document.querySelector(sel)||document.querySelector('#view')||document.body;
 const rect=target.getBoundingClientRect?target.getBoundingClientRect():{top:sb.top+80,left:sb.left+20,width:sb.width-40,height:160};
 const pad=5;
 const stTop=Math.max(sb.top+4,rect.top-pad),stLeft=Math.max(sb.left+4,rect.left-pad);
 const stW=Math.max(80,Math.min(rect.width+pad*2,sb.right-stLeft-4));
 const stH=Math.max(40,Math.min(rect.height+pad*2,sb.bottom-stTop-12));

 // Posicionar tarjeta del tour dentro de los límites de #stage (móvil, tableta o escritorio)
 const cardW=Math.min(360,sb.width-20);
 const cardTop=stTop+stH+12;
 let cardLeft=Math.min(Math.max(sb.left+10,stLeft),Math.max(sb.left+10,sb.right-cardW-10));

 box.innerHTML=U.html`
  <div class="tour-spot" style="top:${stTop}px;left:${stLeft}px;width:${stW}px;height:${stH}px"></div>
  <div class="tour-card" style="top:${cardTop}px;left:${cardLeft}px;width:${cardW}px" role="dialog" aria-label="${step.title}">
   <div class="tour-hd">
    <span class="tag info">🎓 Tour · ${t('role.'+tr.role)}</span>
    <span class="sp"></span>
    <button type="button" class="btn ghost sm" data-act="tourEnd" title="Cerrar tour">${U.raw(UI.i('x',14))}</button>
   </div>
   <h4>${step.title}</h4>
   <div class="tt4d-list">
    <div><b>📌 Qué hace:</b> ${step.what}</div>
    <div><b>🎯 Para qué sirve:</b> ${step.why}</div>
    <div><b>⏱️ Cuándo usarlo:</b> ${step.when}</div>
    <div><b>⚡ Al interactuar:</b> ${step.effect}</div>
   </div>
   <div class="row" style="margin-top:10px">
    ${U.raw(tr.idx>0?'<button type="button" class="btn sec sm" data-act="tourPrev">← Ant.</button>':'')}
    <span class="sp"></span>
    <button type="button" class="btn ghost sm" data-act="tourEnd">Saltar</button>
    <button type="button" class="btn sm" data-act="tourNext">${tr.idx+1<steps.length?'Siguiente ('+(tr.idx+1)+'/'+steps.length+') →':'¡Finalizar!'}</button>
   </div>
  </div>`;
 const card=box.querySelector('.tour-card');
 if(card){
  const height=card.getBoundingClientRect().height;
  const belowFits=cardTop+height<=sb.bottom-10;
  const preferred=belowFits?cardTop:stTop-height-12;
  card.style.top=Math.max(sb.top+10,Math.min(preferred,sb.bottom-height-10))+'px';
 }
}

/* 9. Controlador del Popover Flotante de Tooltips 4D (#tt4d) */
let hoverTimer=null,activeEl=null;

function ensurePopover(){
 let p=document.getElementById('tt4d');
 if(!p){
  p=document.createElement('div');
  p.id='tt4d';
  p.setAttribute('role','tooltip');
  document.body.appendChild(p);
 }
 return p;
}

function showTooltip(el){
 if(!App.ui.helpMode){hideTooltip();return}
 const data=resolve(el);
 const p=ensurePopover();
 if(!data){hideTooltip();return}
 activeEl=el;
 p.innerHTML=U.html`
  <div class="tt4d-hd">${U.raw(UI.i('info',14))}<b>${data.t||'Ayuda contextual'}</b></div>
  <div class="tt4d-body">
   <div><span>📌 Qué hace:</span> ${data.what}</div>
   <div><span>🎯 Para qué sirve:</span> ${data.why}</div>
   <div><span>⏱️ Cuándo utilizarlo:</span> ${data.when}</div>
   <div><span>⚡ Qué sucede al interactuar:</span> ${data.effect}</div>
  </div>`;
 p.classList.add('on');
 if(el.getBoundingClientRect){
  const r=el.getBoundingClientRect(),sb=stageBounds();
  const inStage=el.closest&&el.closest('#stage');
  const minX=inStage?sb.left+8:8,maxX=inStage?sb.right-8:(window.innerWidth||1024)-8;
  const minY=inStage?sb.top+8:8,maxY=inStage?sb.bottom-8:(window.innerHeight||800)-8;
  const pw=Math.min(330,maxX-minX),ph=185;
  p.style.width=pw+'px';
  let top=r.bottom+8;
  if(top+ph>maxY)top=Math.max(minY,r.top-ph-8);
  let left=Math.min(Math.max(minX,r.left),Math.max(minX,maxX-pw));
  p.style.top=top+'px';
  p.style.left=left+'px';
 }
}

function hideTooltip(){
 clearTimeout(hoverTimer);
 activeEl=null;
 const p=document.getElementById('tt4d');
 if(p)p.classList.remove('on');
}

function findHelpTarget(node){
 if(!node||!node.closest)return null;
 return node.closest('[data-help-json],[data-act],[data-go],.sw,button,input,select,textarea,.kpi,.chead,.lvl,.tag,.mod>header');
}

if(document.addEventListener){
 document.addEventListener('mouseover',ev=>{
  if(!App.ui.helpMode){hideTooltip();return}
  const t=findHelpTarget(ev.target);
  if(!t){clearTimeout(hoverTimer);return}
  if(t===activeEl)return;
  clearTimeout(hoverTimer);
  hoverTimer=setTimeout(()=>showTooltip(t),120);
 });
 document.addEventListener('mouseout',ev=>{
  const rel=ev.relatedTarget;
  if(activeEl&&(!rel||!activeEl.contains(rel)))hideTooltip();
 });
 document.addEventListener('focusin',ev=>{
  if(!App.ui.helpMode)return;
  const t=findHelpTarget(ev.target);
  if(t)showTooltip(t);
 });
 document.addEventListener('focusout',()=>hideTooltip());
 document.addEventListener('mousedown',()=>hideTooltip());
}

/* 10. Registro de acciones globales de ayuda y tour */
App.act('openTour',()=>openOnboarding(S().session.role));
App.act('toggleHelpMode',()=>{
 App.ui.helpMode=!App.ui.helpMode;
 try{if(typeof localStorage!=='undefined')localStorage.setItem('ag_tt4d',App.ui.helpMode?'1':'0')}catch(x){}
 if(!App.ui.helpMode)hideTooltip();
 document.body.classList.toggle('help-mode',App.ui.helpMode);
 UI.toast(App.ui.helpMode?'Ayuda contextual activada. Enfoca un control para consultar su explicación.':'Ayuda contextual desactivada.');
 App.refresh();
});
App.act('toggleBanner',()=>{App.ui.bannerCollapsed=!App.ui.bannerCollapsed;App.refresh()});
App.act('tourNext',()=>{
 const tr=App.ui.tour;if(!tr)return;
 const steps=(ONBOARDING[tr.role]||ONBOARDING.docente).tour;
 tr.idx++;
 if(tr.idx>=steps.length){App.ui.tour=null;renderTour();UI.toast('¡Recorrido completado! Ya conoces las funciones clave de tu rol.');return}
 syncTourRoute();
});
App.act('tourPrev',()=>{
 const tr=App.ui.tour;if(!tr)return;
 tr.idx=Math.max(0,tr.idx-1);
 syncTourRoute();
});
App.act('tourEnd',()=>{App.ui.tour=null;renderTour()});

App.help={
 NAV_GROUPS,
 ROLE_STEPS,
 PAGES,
 ACTS,
 ONBOARDING,
 resolve,
 pageBanner,
 openOnboarding,
 startTour,
 renderTour
};
})();
