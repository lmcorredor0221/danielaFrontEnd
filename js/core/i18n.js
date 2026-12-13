/* i18n mínimo: navegación y textos de marco. El idioma de interfaz es S.lang. */
(()=>{
const D={
es:{'nav.home':'Inicio','nav.brand':'Marca e idiomas','nav.auth':'Acceso e IA','nav.academic':'Estructura académica','nav.users':'Usuarios y roles','nav.analytics':'Analítica','nav.audit':'Auditoría y acceso','nav.templates':'Notificaciones','nav.platform':'Infraestructura y LMS','nav.sections':'Mis secciones','nav.workshops':'Talleres','nav.tutors':'Tutores de IA','nav.knowledge':'Fuentes del curso','nav.pedagogy':'Catálogo pedagógico','nav.create':'Crear tutoría','nav.createWorkshop':'Crear taller','nav.weights':'Pesos y publicación','nav.group':'Panel del grupo','nav.review':'Revisión de evidencias','nav.gauss':'Analítica de cohorte','nav.notifs':'Notificaciones','nav.guide':'Guía del recorrido','nav.subjects':'Mis materias','nav.pathway':'Mi ruta de aprendizaje','nav.profile':'Mi perfil de aprendizaje','signout':'Salir','role.admin':'Administrador','role.docente':'Docente','role.estudiante':'Estudiante','signin':'Iniciar sesión'},
en:{'nav.home':'Home','nav.brand':'Branding & languages','nav.auth':'Access & AI','nav.academic':'Academic structure','nav.users':'Users & roles','nav.analytics':'Analytics','nav.audit':'Audit & access','nav.templates':'Notifications','nav.platform':'Infrastructure & LMS','nav.sections':'My sections','nav.workshops':'Workshops','nav.tutors':'AI tutors','nav.knowledge':'Course sources','nav.pedagogy':'Pedagogical catalog','nav.create':'Create tutoring','nav.createWorkshop':'Create workshop','nav.weights':'Weights & publishing','nav.group':'Group dashboard','nav.review':'Evidence review','nav.gauss':'Cohort analytics','nav.notifs':'Notifications','nav.guide':'Walkthrough guide','nav.subjects':'My subjects','nav.pathway':'My learning pathway','nav.profile':'My learning profile','signout':'Sign out','role.admin':'Administrator','role.docente':'Teacher','role.estudiante':'Student','signin':'Sign in'}};
// Academic terminology is resolved at render time. Never rewrite catalog names or API identifiers.
const common={
 groupBy:['Organizar las materias por','Organize subjects by'],
 facultyChoice:['Facultad','Faculty'],gradeChoice:['Grado','Grade'],
 groupingHint:['Grado propone el nivel para los talleres al crear una asignatura. Los nombres y vínculos existentes se conservan.','Grade suggests the workshop level for new subjects. Existing names and links stay unchanged.'],
 structure:['Estructura académica','Academic structure'],code:['Código','Code'],name:['Nombre','Name'],
 credits:['Créditos','Credits'],save:['Guardar','Save'],edit:['Editar','Edit'],remove:['Eliminar','Delete'],
 required:['Código y nombre son obligatorios','Code and name are required'],
 offline:['No hay conexión con el servicio académico.','The academic service is unavailable.'],
 capacity:['Cupo predeterminado para nuevos grupos','Default capacity for new groups'],
 capacityHint:['Vacío hereda el valor institucional. Los grupos actuales conservan su cupo.','Leave blank to inherit the institution default. Existing groups keep their capacity.'],
 invalidCapacity:['El cupo debe ser un entero entre 1 y 1000, o vacío para heredar.','Enter a whole number from 1 to 1000, or leave blank.'],
 levelHint:['Se usa para diseñar y publicar talleres. El período académico se configura aparte.','Used to design and publish workshops. Set the academic period separately.'],
 view:['Ver asignaturas','View subjects'],all:['Ver todos los grados','View all grades'],
 levelShort:['El nombre supera los 100 caracteres. Escribe un nivel breve para los talleres.','The name exceeds 100 characters. Enter a shorter workshop level.'],
 levelMissing:['Escribe un nivel de 1 a 100 caracteres.','Enter a level between 1 and 100 characters.'],
 levelChange:['Confirmo el cambio de grado y nivel. Revisaré los borradores afectados.','I confirm the grade and level change and will review affected drafts.'],
 levelPrevious:['Se conserva el nivel guardado.','The saved level will be kept.'],
 group:['Grupo','Group'],noGroups:['Sin grupos','No groups'],gradeHelp:['Agrupa asignaturas del mismo nivel, como Quinto de primaria.','Groups subjects at the same level, such as fifth grade.'],
 catalogHelp:['Organiza las asignaturas por grado y los grupos por período.','Organize subjects by grade and groups by term.'],
 catalogPurpose:['Permite consultar las asignaturas del grado elegido.','Find the subjects of the selected grade.'],
 catalogWhen:['Al organizar el catálogo académico.','When organizing the academic catalog.'],
 catalogEffect:['Se conservan los programas y las matrículas.','Course programs and enrollments are preserved.'],
 unitFormHelp:['Registra el código y el nombre del grado. El nombre se propone como nivel en las asignaturas nuevas.','Enter the grade code and name. New subjects use the name as the suggested level.'],
 unitDeleteHelp:['Solo se puede retirar un grado sin asignaturas asociadas.','Only grades without subjects can be removed.'],
 subjectFormHelp:['Selecciona un grado para completar el nivel de los talleres.','Select a grade to fill in the workshop level.'],
 analyticsHelp:['Consulta la actividad y el consumo de IA de la institución.','Review activity and AI usage for your institution.'],
 gradeIntro:['Organiza grados, asignaturas y períodos desde Estructura académica.','Manage grades, subjects and terms under Academic structure.']
};
const faculty={
 capacityPolicy:['Se aplica a grupos nuevos cuando la materia no define un valor. Cambiarlo no modifica secciones existentes ni suma cupos entre grupos.','Applies to new groups without a subject default. Existing groups retain their capacity.'],
 rules:['Reglas: un único docente por sección · un docente puede tener varias secciones · una materia puede tener varias secciones · el sistema bloquea cruces de horario y de aula.','Each group has one teacher. Teachers and subjects may have multiple groups. Time and room conflicts are blocked.'],
 subjectDefault:['Vacío aplica el predeterminado de la materia o institución.','Leave blank to use the subject or institution default.'],
 duplicateGroup:['Ya existe ese grupo para la materia en el período','This group already exists for this subject and term.'],
 enrolled:['El estudiante ya está inscrito en esa materia','The student is already enrolled in this subject.'],
 pickSubject:['Selecciona una materia.','Select a subject.'],
 loadingOfferings:['Cargando materias y ediciones…','Loading subjects and offerings…'],
 copyOfferings:['Elige la edición activa de origen y la edición en preparación de la misma materia. Revisa el manifiesto antes de confirmar. Las copias conservan independencia por período.','Choose the active and draft offerings of the same subject. Review the copies before confirming. Each term keeps its own versions.'],
 hasSections:['No se puede eliminar porque tiene secciones.','Remove linked sections first.'],emptySections:['Sin secciones','No sections'],
 sectionUpdated:['Sección actualizada','Section updated'],sectionSaved:['Sección guardada','Section saved'],sectionDeleted:['Sección eliminada','Section deleted'],
 needSubject:['Crea una materia antes de agregar un grupo.','Create a subject before adding a group.'],oneTeacher:['Un único docente por sección.','One teacher per section.'],removeSection:['Eliminar sección','Delete section'],
 units:['Facultades','Faculties'],unit:['Facultad','Faculty'],createUnit:['Nueva facultad','New faculty'],editUnit:['Editar facultad','Edit faculty'],
 removeUnit:['Eliminar facultad','Delete faculty'],unitSaved:['Facultad guardada','Faculty saved'],unitDeleted:['Facultad eliminada','Faculty deleted'],
 unitExists:['Ya existe una facultad con ese código','A faculty with this code already exists'],missingUnit:['Selecciona una facultad.','Select a faculty.'],
 unitFailed:['No se pudo guardar la facultad','Could not save the faculty'],unitUsed:['No se puede eliminar porque tiene materias asociadas.','Remove linked subjects first.'],
 emptyUnits:['Sin facultades','No faculties'],subjects:['Materias','Subjects'],active:['Materias activas','Active subjects'],subject:['Materia','Subject'],
 createSubject:['Nueva materia','New subject'],editSubject:['Editar materia','Edit subject'],subjectSaved:['Materia guardada','Subject saved'],
 subjectDeleted:['Materia eliminada','Subject deleted'],subjectFailed:['No se pudo guardar la materia','Could not save the subject'],
 subjectExists:['Ya existe una materia con ese código','A subject with this code already exists'],emptySubjects:['Sin materias','No subjects'],
 allSubjects:['Todas las materias','All subjects'],sections:['Secciones','Sections'],sectionList:['Secciones dictadas','Sections taught'],
 createSection:['Nueva sección','New section'],editSection:['Editar sección','Edit section'],level:['Nivel académico','Academic level'],
 intro:['Crea la estructura y deja lista una sección para trabajar.','Set up the catalog and a section.']
};
const school={
 levelOptional:['Esta asignatura no tenía nivel. Puedes conservarlo vacío o definirlo para futuros talleres.','This subject had no level. Leave it blank or set a level for future workshops.'],
 removeSubject:['Eliminar asignatura','Delete subject'],deleteSubjectHelp:['Solo puedes eliminar una asignatura sin grupos asociados.','Only subjects without groups can be deleted.'],
 assignGroup:['Asignar docente al grupo','Assign a teacher to the group'],
 groupSchedule:['Organiza el horario, el aula y el cupo del grupo.','Set the schedule, classroom and group capacity.'],
 groupChecks:['Evita cruces de horarios y garantiza un único docente responsable por grupo.','Avoid scheduling conflicts and assign one teacher per group.'],
 groupEffect:['Comprueba los horarios y organiza los grupos del período.','Check schedules and manage groups for the term.'],
 groupRemoval:['Confirma que el grupo se puede retirar del período actual.','Confirm removal of the group from this term.'],
 groupDefinition:['División de una asignatura en un período, por ejemplo A y B.','Division of a subject within a term, for example A and B.'],
 capacityPolicy:['Se aplica a grupos nuevos cuando la asignatura no define un valor. Cambiarlo no modifica grupos existentes ni suma sus cupos.','Applies to new groups without a subject default. Existing groups retain their capacity.'],
 rules:['Cada grupo tiene un solo docente. Un docente y una asignatura pueden tener varios grupos. Se bloquean cruces de horario y de aula.','Each group has one teacher. Teachers and subjects may have multiple groups. Time and room conflicts are blocked.'],
 subjectDefault:['Si se deja vacío, se usa el cupo de la asignatura o de la institución.','Leave blank to use the subject or institution default.'],
 duplicateGroup:['Ya existe ese grupo para la asignatura en el período','This group already exists for this subject and term.'],
 enrolled:['El estudiante ya está inscrito en esa asignatura','The student is already enrolled in this subject.'],
 pickSubject:['Selecciona una asignatura.','Select a subject.'],
 loadingOfferings:['Cargando asignaturas y ediciones…','Loading subjects and offerings…'],
 copyOfferings:['Elige la edición activa de origen y la edición en preparación de la misma asignatura. Revisa el manifiesto antes de confirmar. Las copias conservan independencia por período.','Choose the active and draft offerings of the same subject. Review the copies before confirming. Each term keeps its own versions.'],
 hasSections:['Hay grupos asociados a esta asignatura.','Remove linked groups first.'],emptySections:['Sin grupos','No groups'],
 sectionUpdated:['Grupo actualizado','Group updated'],sectionSaved:['Grupo guardado','Group saved'],sectionDeleted:['Grupo eliminado','Group deleted'],
 needSubject:['Crea una asignatura antes de agregar un grupo.','Create a subject before adding a group.'],oneTeacher:['Un único docente por grupo.','One teacher per group.'],removeSection:['Eliminar grupo','Delete group'],
 units:['Grados','Grades'],unit:['Grado','Grade'],createUnit:['Nuevo grado','New grade'],editUnit:['Editar grado','Edit grade'],
 removeUnit:['Eliminar grado','Delete grade'],unitSaved:['Grado guardado','Grade saved'],unitDeleted:['Grado eliminado','Grade deleted'],
 unitExists:['Ya existe un grado con ese código','A grade with this code already exists'],missingUnit:['Selecciona un grado.','Select a grade.'],
 unitFailed:['No se pudo guardar el grado','Could not save the grade'],unitUsed:['No se puede eliminar el grado porque tiene asignaturas asociadas.','Remove linked subjects before deleting the grade.'],
 emptyUnits:['Sin grados','No grades'],subjects:['Asignaturas','Subjects'],active:['Asignaturas activas','Active subjects'],subject:['Asignatura','Subject'],
 createSubject:['Nueva asignatura','New subject'],editSubject:['Editar asignatura','Edit subject'],subjectSaved:['Asignatura guardada','Subject saved'],
 subjectDeleted:['Asignatura eliminada','Subject deleted'],subjectFailed:['No se pudo guardar la asignatura','Could not save the subject'],
 subjectExists:['Ya existe una asignatura con ese código','A subject with this code already exists'],emptySubjects:['Sin asignaturas','No subjects'],
 allSubjects:['Todas las asignaturas','All subjects'],sections:['Grupos','Groups'],sectionList:['Grupos de la asignatura','Subject groups'],
 createSection:['Nuevo grupo','New group'],editSection:['Editar grupo','Edit group'],level:['Nivel para los talleres','Workshop level'],
 intro:['Organiza los grados, sus asignaturas y los grupos de cada período.','Manage grades, their subjects and groups for each term.']
};
window.isGradeCatalog=()=>window.App?.S?.()?.brand?.academicGrouping==='GRADE';
window.academicText=key=>{
 const pair=(isGradeCatalog()?school:faculty)[key]||common[key];
 return pair[window.App?.S?.()?.lang==='en'?1:0];
};
window.t=k=>{const l=(App.S&&App.S())?App.S().lang:'es';return (D[l]&&D[l][k])||D.es[k]||k};
})();
