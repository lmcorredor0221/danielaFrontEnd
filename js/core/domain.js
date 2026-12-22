/* Consultas de dominio, perfil de aprendizaje, RubricEngine determinista y generación de prompts (TutorPromptSpec + EvaluatorPromptSpec). */
(()=>{
const S=()=>App.S(),Q=App.q;
Q.user=id=>S().users.find(u=>u.id===id);
Q.section=id=>S().sections.find(s=>s.id===id);
Q.subject=id=>S().subjects.find(s=>s.id===id);
Q.faculty=id=>S().faculties.find(f=>f.id===id);
Q.comp=id=>S().competencies.find(c=>c.id===id);
Q.ws=id=>S().workshops.find(w=>w.id===id);
Q.asg=id=>S().assignments.find(a=>a.id===id);
Q.period=id=>S().periods.find(p=>p.id===id);
App.workshopCompetencySelection=cfg=>App.workshopPresentation?App.workshopPresentation.competencySelection(cfg):{ids:Array.isArray(cfg?.competencyIds)?cfg.competencyIds:Array.isArray(cfg?.compIds)?cfg.compIds:[],source:Array.isArray(cfg?.competencyIds)?'competencyIds':Array.isArray(cfg?.compIds)?'compIds':'none',conflict:false,invalidCanonical:false,invalidLegacy:false};
Q.catalogSubjectName=subject=>{
 const name=subject?.name||'—';
 if(typeof isGradeCatalog!=='function'||!isGradeCatalog())return name;
 const level=subject?.gradeLevel||subject?.grade_level||Q.faculty(subject?.facultyId)?.name;
 return level&&!name.toLowerCase().includes(level.toLowerCase())?name+' · '+level:name;
};
Q.secName=s=>s?`${Q.catalogSubjectName(Q.subject(s.subjectId))} · Grupo ${s.group}`:'—';
Q.sched=s=>`${s.days} ${s.start}–${s.end} · ${s.room}`;
Q.teacherName=s=>s.teacherId?Q.user(s.teacherId).name:'Sin asignar';
Q.secStudents=id=>S().enrollments.filter(e=>e.sectionId===id).map(e=>Q.user(e.studentId));
Q.secAssignments=id=>S().assignments.filter(a=>a.sectionId===id);
Q.mySections=tid=>S().sections.filter(s=>s.teacherId===tid);
Q.studentSections=sid=>S().enrollments.filter(e=>e.studentId===sid&&e.sectionId).map(e=>Q.section(e.sectionId));
// Server-backed academic context for a student taking the same subject in
// multiple periods. Selection and cache are scoped to the authenticated
// tenant/user; no local seed data is used as an authorization source.
App.studentAcademicContext=(()=>{
 const cacheKey=()=>App.store.scopedKey('student-academic-enrollments');
 const pendingLoads=new Map();
 let lastPublishedState='';
 const publishState=key=>{
  const route=App.parse?.(),state=App.store.server.get(key);
  if(route?.role!=='estudiante'||!['profile','pathway'].includes(route.key))return;
  const signature=`${key}:${state.status}:${state.updatedAt}`;
  if(signature===lastPublishedState)return;
  lastPublishedState=signature;App.refresh?.();
 };
 const rows=()=>App.store.server.get(cacheKey()).data?.enrollments||[];
 const selected=()=>{
  const all=rows(),picked=all.find(row=>row.enrollment_id===App.ui.f.studentEnrollmentId);
  if(picked)return picked;
  const current=all.filter(row=>row.is_current===true);
  if(current.length===1)return current[0];
  return current.length===0&&all.length===1?all[0]:null;
 };
 return {
  key:cacheKey,rows,selected,
  async load(force=false){
   const key=cacheKey(),cached=App.store.server.get(key);
   if(!force&&['success','empty'].includes(cached.status))return cached.data?.enrollments||[];
   if(!force&&cached.status==='error')throw cached.error||new Error('No se pudo consultar el contexto académico.');
   if(pendingLoads.has(key))return pendingLoads.get(key);
   if(!App.api?.get)throw new Error('No se puede consultar el contexto académico.');
   App.store.server.loading(key);
   const request=(async()=>{
    try{const result=await App.api.get('/api/v1/student/enrollments');
     if(!result?.success||!Array.isArray(result.enrollments))throw new Error('La lista de matrículas no es válida.');
     App.store.server.set(key,result);publishState(key);return result.enrollments;
    }catch(error){App.store.server.error(key,error);publishState(key);throw error}
   })();
   pendingLoads.set(key,request);
   try{return await request}finally{if(pendingLoads.get(key)===request)pendingLoads.delete(key)}
  },
  select(enrollmentId){
   if(!rows().some(row=>row.enrollment_id===enrollmentId))return false;
   App.ui.f.studentEnrollmentId=enrollmentId;App.store.save();return true;
  },
  label(row){return [row.subject_name,row.group_name?`Grupo ${row.group_name}`:null,row.period_name||'Edición anterior'].filter(Boolean).join(' · ')},
  selector(label='Materia y período'){
   const state=App.store.server.get(cacheKey()),all=rows(),current=selected();
   if(!all.length)return state.status==='loading'?UI.loading('Cargando tus materias y períodos…'):'';
   const options=[['',all.length>1?'Selecciona materia y período':'Seleccionar edición'],...all.map(row=>[row.enrollment_id,this.label(row)])];
   return UI.field(label,UI.sel('studentEnrollment',options,current?.enrollment_id||'',{chg:'studentAcademicSelect',id:'student-academic-context'}),
    current?(current.is_current?'Edición vigente':'Edición histórica · solo consulta'):all.length>1?'Elige la edición que quieres consultar.':'','student-academic-context');
  }
 };
})();
App.act('studentAcademicSelect',el=>{
 if(!App.studentAcademicContext.select(el.value))return;
 App.refresh();
});
Q.weightSum=secId=>U.sum(Q.secAssignments(secId).filter(a=>a.type==='Calificable'&&a.status!=='Archivado').map(a=>+a.weight||0));
Q.latest=w=>w.versions[w.versions.length-1]||null;
Q.pubVersion=w=>w.publishedV?w.versions.find(v=>v.v===w.publishedV):null;
Q.sectionOfTeacher=()=>{const my=Q.mySections(S().me.docente);return Q.section(S().ctx.sectionId)&&Q.section(S().ctx.sectionId).teacherId===S().me.docente?Q.section(S().ctx.sectionId):my[0]||null};
// Shared navigation belongs to the domain/UI adapter, not to the weights screen.
App.secSelector=()=>{const mine=Q.mySections(App.me('docente').id),sec=Q.sectionOfTeacher();return `<div style="min-width:240px">${UI.sel('s',mine.map(x=>[x.id,Q.secName(x)]),sec?sec.id:'',{chg:'ctxSection',id:'ctx-sec',ariaLabel:'Sección del curso'})}</div>`};
Q.evOf=(filter)=>S().evidences.filter(filter).sort((a,b)=>b.at-a.at);
Q.sessionOf=(sid,asgId)=>S().sessions.filter(x=>x.studentId===sid&&x.assignmentId===asgId).sort((a,b)=>b.last-a.last)[0]||null;

/* Perfil por competencia: nivel confirmado (aprobado/corregido) y propuesta IA pendiente */
Q.profile=(sid,subjectId)=>S().competencies.filter(c=>c.subjectId===subjectId).map(c=>{
 const ev=S().evidences.filter(e=>e.studentId===sid&&e.compId===c.id).sort((a,b)=>a.at-b.at);
 const conf=ev.filter(e=>e.review.status==='ok'||e.review.status==='mod'),last=conf[conf.length-1];
 const pend=ev.filter(e=>e.review.status==='pend'),lp=pend[pend.length-1];
 const lastEv=last||lp||null;
 const indep=lastEv?(!lastEv.help||/sin ayuda/i.test(lastEv.help)):null;
 return {comp:c,level:last?(last.review.status==='mod'?last.review.level:last.ai.level):null,pendingLevel:lp?lp.ai.level:null,n:ev.length,pending:pend.length,independent:indep};
});
Q.eff=p=>p.level!=null?p.level:p.pendingLevel;
Q.recommend=(sid,subjectId)=>{
 const p=Q.profile(sid,subjectId).filter(x=>Q.eff(x)!=null).sort((a,b)=>Q.eff(a)-Q.eff(b))[0];
 if(!p)return {text:'Empieza con el diagnóstico para conocer tu punto de partida.',comp:null};
 const l=Q.eff(p);
 return {comp:p.comp,text:l<=1?`Refuerza «${p.comp.name}»: practica 3 ejercicios guiados con ejemplos resueltos.`:l===2?`Practica «${p.comp.name}» sin pistas: 3 ejercicios nuevos de dificultad media.`:`Avanza: aplica «${p.comp.name}» en un problema integrador.`};
};

/* Sistema de pesos y vigencia */
Q.asgStatusTag=a=>({Publicado:'ok','Borrador':'warn','Archivado':'gr'}[a.status]||'gr');

/* Verificador de Citas Literales determinista (QuoteVerifier en frontend) */
App.quoteVerifier={
 normalizeText(text){
  return String(text||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/["'“”«»`´]/g,'').replace(/[^a-z0-9ñ\s]/g,' ').replace(/\s+/g,' ').trim();
 },
 verifyQuote(quote,rawText){
  const raw=String(rawText||'').trim(),q=String(quote||'').trim();
  if(!q||!raw)return {isGrounded:false,confidence:0};
  if(raw.toLowerCase().includes(q.toLowerCase()))return {isGrounded:true,confidence:100};
  const nr=this.normalizeText(raw),nq=this.normalizeText(q);
  if(nq.length>=3&&nr.includes(nq))return {isGrounded:true,confidence:95};
  const words=nq.split(' ').filter(w=>w.length>=3);
  if(words.length>=3&&words.every(w=>nr.includes(w)))return {isGrounded:true,confidence:85};
  return {isGrounded:false,confidence:0};
 }
};

/* Motor Matemático Determinista y CAS Ligero (MathEvaluatorEngine en frontend) */
App.mathEvaluator={
 EPS:1e-5,
 PTS:[1.3,2.1,3.4,4.2,5.5],
 normalize(expr){
  let c=String(expr||'').trim();
  c=c.replace(/\\cdot|\\times|×/g,'*').replace(/\\div|÷/g,'/').replace(/−/g,'-');
  c=c.replace(/\\frac\{([^}]+)\}\{([^}]+)\}/g,'(($1)/($2))');
  c=c.replace(/\\left\(/g,'(').replace(/\\right\)/g,')').replace(/\\left\[/g,'(').replace(/\\right\]/g,')');
  c=c.replace(/\\pm/g,'+-').replace(/\\pi\b|π/g,'(Math.PI)').replace(/\\sqrt\{([^}]+)\}/g,'sqrt($1)');
  c=c.replace(/\\(sin|cos|tan|asin|acos|atan|sinh|cosh|tanh|ln|log|exp|abs)\b/g,'$1');
  c=c.replace(/²/g,'^2').replace(/³/g,'^3');
  c=c.replace(/(\d+),(\d+)/g,'$1.$2').replace(/\s+/g,'');
  c=c.replace(/(\d)([a-zA-Z])/g,'$1*$2').replace(/(\d)\(/g,'$1*(').replace(/\)(\d)/g,')*$1').replace(/\)\(/g,')*(').replace(/\)([a-zA-Z])/g,')*$1');
  c=c.replace(/\bx\(/gi,'x*(').replace(/\^/g,'**');
  c=c.replace(/(?<!Math\.)\b(asin|acos|atan|sinh|cosh|tanh|sin|cos|tan|exp|sqrt|abs|ln|log)\(/g,(_m,fn)=>(fn==='ln'||fn==='log')?'Math.log(':'Math.'+fn+'(');
  c=c.replace(/(?<!Math\.)\be\*\*([a-zA-Z0-9]+|\([^\)]+\))/g,'Math.exp($1)');
  return c;
 },
 hasC(expr){
  return /[+\-]\s*[cC]\b/.test(String(expr||''))||/\+\s*constante/i.test(String(expr||''));
 },
 stripC(expr){
  return String(expr||'').replace(/[+\-]\s*[cC]\b/g,'').replace(/\+\s*constante/gi,'').trim();
 },
 isSafe(norm){
  const stripped=norm.replace(/Math\.(sin|cos|tan|asin|acos|atan|sinh|cosh|tanh|exp|log|sqrt|abs|PI|E)/g,'');
  return /^[0-9x+\-*/().*,\s]+$/i.test(stripped);
 },
 evalNum(expr){
  const n=this.normalize(expr);
  if(!this.isSafe(n)||/\bx\b/i.test(n))return null;
  const s=n.replace(/(\d+(\.\d+)?)%/g,'($1/100)');
  try{const fn=new Function('Math',`"use strict"; return (${s});`);const v=fn(Math);return (typeof v==='number'&&!isNaN(v)&&isFinite(v))?v:null;}catch(e){return null;}
 },
 areNumEq(a,b){
  const va=this.evalNum(a),vb=this.evalNum(b);
  if(va===null||vb===null)return false;
  return Math.abs(va-vb)<this.EPS;
 },
 evalAlgAt(expr,xVal){
  const clean=this.stripC(expr);
  const n=this.normalize(clean);
  if(!this.isSafe(n))return null;
  try{
   const s=n.replace(/\bx\b/gi,`(${xVal})`);
   const fn=new Function('Math',`"use strict"; return (${s});`);
   const v=fn(Math);
   return (typeof v==='number'&&!isNaN(v)&&isFinite(v))?v:null;
  }catch(e){return null;}
 },
 areAlgEq(a,b,pts){
  if(this.areNumEq(a,b))return true;
  const p=pts&&pts.length?pts:this.PTS;
  let ok=0;
  for(let i=0;i<p.length;i++){
   const va=this.evalAlgAt(a,p[i]),vb=this.evalAlgAt(b,p[i]);
   if(va===null||vb===null)return false;
   if(Math.abs(va-vb)>=this.EPS)return false;
   ok++;
  }
  return ok===p.length;
 },
 areIntEq(studentExpr,expectedExpr){
  const expC=this.hasC(expectedExpr),stuC=this.hasC(studentExpr);
  const fA=this.stripC(studentExpr),fB=this.stripC(expectedExpr);
  let isShiftEq=this.areAlgEq(fA,fB);
  if(!isShiftEq){
   const diffs=[];let allOk=true;
   for(let i=0;i<this.PTS.length;i++){
    const va=this.evalAlgAt(fA,this.PTS[i]),vb=this.evalAlgAt(fB,this.PTS[i]);
    if(va===null||vb===null){allOk=false;break;}
    diffs.push(va-vb);
   }
   if(allOk&&diffs.length===this.PTS.length){
    const d0=diffs[0];
    isShiftEq=diffs.every(d=>Math.abs(d-d0)<this.EPS);
   }
  }
  return {isEquivalent:isShiftEq&&(!expC||stuC),missingConstant:expC&&!stuC};
 },
 parseSteps(text){
  const lines=String(text||'').split(/\r?\n/).map(l=>l.trim()).filter(Boolean);
  const steps=[];
  lines.forEach(l=>{
   if(l.includes('=')){
    const parts=l.split('=').map(p=>p.trim()).filter(Boolean);
    if(parts.length>2){
     parts.forEach((p,idx)=>{
      if(idx===0&&/^[a-zA-Z](?:\([a-zA-Z0-9_]+\))?$/.test(p))return;
      steps.push(p);
     });
     return;
    }
   }
   let c=l.replace(/^=\s*/,'');
   if(/^[a-zA-Z](?:\([a-zA-Z0-9_]+\))?\s*=\s*/.test(c)){
    c=c.replace(/^[a-zA-Z](?:\([a-zA-Z0-9_]+\))?\s*=\s*/,'');
   }
   if(c.length)steps.push(c);
  });
  return steps;
 },
 auditProcedure(rawText,expectedSolution){
  const steps=this.parseSteps(rawText);
  const rows=[];let validUntil=0;let isPureMath=true;let isCalc=false;let missingC=false;
  steps.forEach((s,i)=>{
   const norm=this.normalize(s);
   const isNum=this.evalNum(s)!==null;
   const isSafe=this.isSafe(norm);
   if(/Math\.(sin|cos|tan|exp|log|sinh|cosh|tanh)|[+\-]\s*[cC]\b/i.test(norm)||this.hasC(s))isCalc=true;
   if(!isNum&&!isSafe)isPureMath=false;
   if(i===0){rows.push({stepIndex:1,raw:s,norm,isEq:true});validUntil=1;return;}
   let isEq=this.areAlgEq(steps[i-1],s);
   if(!isEq&&(this.hasC(steps[i-1])||this.hasC(s))){
    const intRes=this.areIntEq(s,steps[i-1]);
    if(intRes.isEquivalent)isEq=true;
   }
   rows.push({stepIndex:i+1,raw:s,norm,isEq,detectedErrorDescription:isEq?undefined:`La expresión no conserva la equivalencia matemática del paso anterior (${steps[i-1]} ≠ ${s}).`});
   if(isEq&&validUntil===i)validUntil=i+1;
  });
  let finalMatches=false;
  if(expectedSolution&&steps.length){
   const last=steps[steps.length-1];
   if(this.hasC(expectedSolution)||this.hasC(last)){
    isCalc=true;
    const intAudit=this.areIntEq(last,expectedSolution);
    finalMatches=intAudit.isEquivalent;
    missingC=intAudit.missingConstant;
   }else{
    finalMatches=this.areAlgEq(last,expectedSolution);
   }
  }
  return {isPureMath,totalSteps:steps.length,finalAnswerMatches:finalMatches,procedureValidUntilStep:validUntil,isCalculus:isCalc,missingConstantOfIntegration:missingC,steps:rows};
 }
};

/* Rúbrica estructurada y utilidades deterministas para VISTA PREVIA Y VALIDACIÓN EN CLIENTE (§7.3, §8 y §28.2).
   T080: El cálculo oficial de notas (EvaluationService/RubricEngine) se realiza estrictamente en el servidor. */
App.defaultRubric=cfg=>cfg&&cfg.rubricCriteria&&cfg.rubricCriteria.length?cfg.rubricCriteria:[
 {id:'crit1',name:'Comprensión conceptual y planteamiento',weight:40,desc:'Identifica la relación matemática o conceptual antes de operar.'},
 {id:'crit2',name:'Ejecución procedimental y autonomía',weight:35,desc:'Resuelve los pasos con precisión distinguiendo logro independiente vs. asistido.'},
 {id:'crit3',name:'Justificación y comprobación',weight:25,desc:'Explica con sus palabras por qué funciona el método en un caso nuevo.'}
];

/* Motor de Gobernanza Cognitiva y RAG léxico local (MEJ-02) */
App.knowledge={
 STRICT_REFUSAL:'Ese concepto no está cubierto en el material oficial de nuestro curso',
 MODES:[
  ['STRICT_DOCS','Exclusivo · Solo fuentes del curso (Zero Hallucination)'],
  ['HYBRID','Mixto · Fuentes oficiales + analogías socráticas IA'],
  ['AI_ONLY','Solo IA · Conocimiento general abierto']
 ],
 chunkText(text,title,sourceId){
  const clean=String(text||'').replace(/\r/g,'').trim();
  if(!clean)return [];
  const parts=clean.split(/\n\s*\n/).map(p=>p.replace(/\s+/g,' ').trim()).filter(Boolean);
  const out=[];let buf='';
  parts.forEach(p=>{
   if((buf+' '+p).length>900&&buf){out.push({id:U.uid('chk'),sourceId,sourceTitle:title||'Fuente',content:buf.trim()});buf=''}
   buf+=(buf?' ':'')+p;
  });
  if(buf.trim())out.push({id:U.uid('chk'),sourceId,sourceTitle:title||'Fuente',content:buf.trim()});
  return out;
 },
 getChunksForConfig(cfg){
  const chunks=Array.isArray(cfg&&cfg.documentChunks)?cfg.documentChunks.slice():[];
  const ids=(cfg&&cfg.knowledgeSourceIds)||[];
  if(ids.length&&S().knowledgeSources){
   S().knowledgeSources.filter(k=>ids.includes(k.id)).forEach(k=>{
    if(Array.isArray(k.chunks)&&k.chunks.length)k.chunks.forEach(ch=>chunks.push(ch));
    else if(k.content)this.chunkText(k.content,k.title,k.id).forEach(ch=>chunks.push(ch));
   });
  }
  return chunks;
 },
 resolveMode(cfg){
  const m=cfg&&cfg.knowledgeMode;
  if(m==='STRICT_DOCS'||m==='HYBRID'||m==='AI_ONLY')return m;
  const has=Boolean((cfg&&cfg.sources)||((cfg&&cfg.knowledgeSourceIds)||[]).length||((cfg&&cfg.documentChunks)||[]).length);
  return has?'HYBRID':'AI_ONLY';
 },
 governanceClause(cfg){
  const mode=this.resolveMode(cfg);
  const chunks=this.getChunksForConfig(cfg);
  const texts=[];
  if(cfg&&cfg.sources)texts.push(cfg.sources);
  chunks.slice(0,5).forEach(c=>texts.push(`«${c.sourceTitle||'Fuente'}» ${c.content}`));
  const list=texts.map((t,i)=>`[Fuente ${i+1}] ${t}`).join('\n\n');
  if(mode==='STRICT_DOCS'){
   return `POLÍTICA DE GOBERNANZA COGNITIVA: EXCLUSIVA (STRICT_DOCS)\nGROUNDING ESTRICTO (ZERO HALLUCINATION): Tu conocimiento está limitado con rigor absoluto a los textos suministrados en el bloque FUENTES AUTORIZADAS. Si la respuesta a la pregunta del estudiante no está contenida en dichas fuentes, tienes PROHIBIDO usar conocimiento externo y debes responder exactamente: '${this.STRICT_REFUSAL}'.\nFUENTES AUTORIZADAS:\n${list||'(Sin fragmentos cargados aún)'}`;
  }
  if(mode==='HYBRID'){
   return `POLÍTICA DE GOBERNANZA COGNITIVA: MIXTA (HYBRID · RAG + ANALOGÍAS IA)\n1. Las FUENTES AUTORIZADAS constituyen el marco conceptual obligatorio.\n2. Usa tu conocimiento general EXCLUSIVAMENTE para analogías didácticas y preguntas socráticas.\nFUENTES AUTORIZADAS:\n${list||'Solo conocimiento general del tema.'}`;
  }
  return `POLÍTICA DE GOBERNANZA COGNITIVA: MODELO GENERAL (AI_ONLY)\nUtiliza libremente el conocimiento general de la disciplina con estilo socrático.\n${list?'FUENTES DE REFERENCIA:\n'+list:'FUENTES AUTORIZADAS: Conocimiento general de la disciplina.'}`;
 }
};

/* Motor determinista de Rutas de Aprendizaje Adaptativas (MEJ-03) */
App.pathwayEngine={
 computeStudentPath(assignments,workshops,studentProfile,sessions){
  return (assignments||[]).map(asg=>{
   const ws=(workshops||[]).find(w=>w.id===asg.workshopId);
   const compIds=App.workshopCompetencySelection(ws&&ws.config).ids;
   const pcfg=asg.pathwayConfig||null;
   const compId=(pcfg&&pcfg.competencyId)||compIds[0]||'';
   const prof=(studentProfile||[]).find(p=>p.comp?p.comp.id===compId:p.competencyId===compId);
   const level=prof?(prof.level!=null?prof.level:(prof.pendingLevel!=null?prof.pendingLevel:null)):null;
   const ses=(sessions||[]).find(x=>x.assignmentId===asg.id);
   const isCompleted=Boolean(asg.isCompleted||(ses&&ses.status==='Completada'));
   const nodeType=(pcfg&&pcfg.nodeType)||(asg.isRemedial?'REMEDIAL':asg.isAdvanced?'ADVANCED':'CORE');
   let prerequisitesMet=true,unlockReason='Disponible en tu ruta de aprendizaje';
   const prereqs=(pcfg&&pcfg.prerequisites)||((asg.prerequisiteCompetencyId&&asg.minRequiredLevel!=null)?[{competencyId:asg.prerequisiteCompetencyId,minLevel:asg.minRequiredLevel}]:[]);
   for(let i=0;i<prereqs.length;i++){
    const pre=prereqs[i];
    const pp=(studentProfile||[]).find(p=>p.comp?p.comp.id===pre.competencyId:p.competencyId===pre.competencyId);
    const cur=pp?(pp.level!=null?pp.level:(pp.pendingLevel!=null?pp.pendingLevel:-1)):-1;
    if(cur<pre.minLevel){prerequisitesMet=false;unlockReason=`Requiere nivel ${pre.minLevel} en competencia previa`;break;}
   }
   if(prerequisitesMet&&nodeType==='ADVANCED'&&pcfg&&pcfg.activateWhenLevelAtLeast!=null){
    const cur=level!=null?level:-1;
    if(cur<pcfg.activateWhenLevelAtLeast){prerequisitesMet=false;unlockReason=`Se desbloquea al alcanzar nivel ${pcfg.activateWhenLevelAtLeast} (Independiente)`;}
   }
   let status='AVAILABLE';
   if(isCompleted){status='COMPLETED';unlockReason='Taller completado';}
   else if(!prerequisitesMet){status='LOCKED';}
   else if((nodeType==='REMEDIAL'&&level!=null&&level<=((pcfg&&pcfg.activateWhenLevelAtMost)!=null?pcfg.activateWhenLevelAtMost:1))||(level!=null&&level<=1&&asg.type==='Formativo')){
    status='RECOMMENDED';unlockReason='Recomendado de nivelación y andamiaje guiado';
   }else if(nodeType==='ADVANCED'&&level===3){
    status='AVAILABLE';unlockReason='Reto avanzado desbloqueado por dominio independiente';
   }
   return {assignmentId:asg.id,workshopId:asg.workshopId,title:ws?ws.title:'Taller',type:nodeType,competencyId:compId,status,masteryLevelDemonstrated:level,prerequisitesMet,unlockReason,weight:asg.weight,asgType:asg.type};
  });
 }
};

Q.studentPathway=(sid,subjectId)=>{
 const secs=Q.studentSections(sid).filter(sec=>!subjectId||sec.subjectId===subjectId);
 const secIds=secs.map(s=>s.id);
 const asgs=S().assignments.filter(a=>secIds.includes(a.sectionId)&&a.status==='Publicado');
 const subId=subjectId||(secs[0]&&secs[0].subjectId)||'sub3';
 const prof=Q.profile(sid,subId);
 const mySes=S().sessions.filter(x=>x.studentId===sid);
 return App.pathwayEngine.computeStudentPath(asgs,S().workshops,prof,mySes);
};

/* Construcción de TutorPromptVersion (TutorAgent) con bloque estático cacheable por sección */
App.buildPrompt=cfg=>{
 const comps=App.workshopCompetencySelection(cfg).ids.map(id=>{const c=Q.comp&&Q.comp(id);return c?c.name:id});
 const language=({es:'español',en:'inglés',fr:'francés',pt:'portugués'})[cfg.language||cfg.lang]||'español';
 const s=App.S();
 const sec=(cfg.sectionId&&Q.section&&Q.section(cfg.sectionId))||(s&&s.me&&s.me.docente&&Q.sectionOfTeacher&&Q.sectionOfTeacher());
 const subId=cfg.subjectId||(sec&&sec.subjectId);
 const rules=(s&&s.tutorRules?s.tutorRules:[]).filter(r=>!subId||r.subjectId===subId);
 const instRulesText=rules.length?`REGLAS INSTITUCIONALES HEREDADAS DE LA MATERIA (TutorRule · ${rules.length} activas)\n`+rules.map(r=>`- [${(r.kind||'Regla').toUpperCase()}] ${r.rule}`).join('\n'):'';
 return [
 `=== [BLOQUE 1: PREFIJO ESTÁTICO CACHEABLE POR SECCIÓN · TutorPromptSpec] ===`,
 `AGENTE: TutorAgent (Acompañamiento socrático · Prohibido asignar calificaciones)\nIdioma de respuesta del taller: ${language}. Responde y redacta todos los mensajes pedagógicos para el estudiante en ese idioma, conservando sin traducir citas, nombres propios, fórmulas, unidades y datos de fuentes.`,
 `OBJETIVO DE APRENDIZAJE\n${cfg.objective||'(pendiente)'}`,
 `COMPETENCIAS\n${comps.join('; ')||'(pendiente)'}${cfg.concepts?'\nConceptos: '+cfg.concepts:''}`,
 `REQUISITOS PREVIOS\n${cfg.prereq||'(no especificados)'}`,
 `FUERA DE ALCANCE\n${cfg.outOfScope||'(no especificado)'}. Si el estudiante pregunta por esto, redirige amablemente al objetivo.`,
 `FASES\n${(cfg.phases||[]).map((p,i)=>`${i+1}. ${p.name}`).join('\n')||'(pendiente)'}`,
 `REGLAS DE INTERACCIÓN Y EXPLICACIÓN\n${cfg.interaction||''}\nExplica cuando: ${cfg.explainWhen||''}`,
 ...(instRulesText?[instRulesText]:[]),
 `AYUDAS PERMITIDAS\n${cfg.hintsPolicy||''}\nMáximo de pistas por ejercicio: ${cfg.maxHints||3}. Nunca reveles la respuesta antes de agotar las ayudas.`,
 `REGLA DE ORO SOCRÁTICA (ANTI-SPOILER TRANSVERSAL)\n1. Jamás incluyas la respuesta esperada entre paréntesis dentro del enunciado de la pregunta.\n2. Los recursos visuales (tablas, gráficos, esquemas o bloques de código) son insumos de trabajo para que el estudiante los inspeccione y deduzca la conclusión; nunca adelantes la conclusión resuelta.\n3. En las pistas graduales, orienta primero el concepto (Pista 1), luego el foco en los datos (Pista 2) y por último la estructura del razonamiento (Pista 3), sin regalar la respuesta literal.`,
 `RETROALIMENTACIÓN Y ADAPTACIÓN\n${cfg.feedback||''}\nAdaptación: ${cfg.adapt||''}`,
 `APOYOS VISUALES EN CADA FASE\n${cfg.visualStyle||'Automático (Tablas tipo Excel, gráficos SVG comparativos y matrices de caso integrados en cada pregunta)'}. Referencia siempre los datos de la tabla o gráfico visible en la fase actual.`,
 App.knowledge.governanceClause(cfg),
 `=== [BLOQUE 2: SUFIJO DINÁMICO DE SESIÓN · ContextAssembler + Ley 1581] ===`,
 `Se inyecta en runtime: alias seudonimizado (EST_ALIAS), StudentMasteryProfile (<=250 tokens), session_rolling_summary (<=200 tokens), fragmentos RAG y últimos 6 turnos.`
 ].join('\n\n');
};

/* Construcción de EvaluatorPromptVersion (EvaluatorAgent) separado del tutor (§7.1, §26.8, §28.1) */
App.buildEvaluatorPrompt=cfg=>{
 const comps=App.workshopCompetencySelection(cfg).ids.map(id=>{const c=Q.comp&&Q.comp(id);return c?c.name:id});
 const rub=App.defaultRubric(cfg);
 return [
 `=== [BLOQUE 1: PREFIJO ESTÁTICO CACHEABLE POR SECCIÓN · EvaluatorPromptSpec] ===`,
 `AGENTE: EvaluatorAgent (Evaluación de evidencias frente a rúbrica · No actúa como tutor ni modifica evidencias)\nIdioma de la retroalimentación del taller: ${({es:'español',en:'inglés',fr:'francés',pt:'portugués'})[cfg.language||cfg.lang]||'español'}.`,
 `MODO DE EVALUACIÓN CONFIGURADO: ${cfg.evalMode||'Híbrida'} · Confianza mínima para no requerir revisión: ${cfg.minConfidence||75} % · Escala: 0.0 a 5.0`,
 `COMPETENCIAS Y CRITERIO DE LOGRO\nCompetencias: ${comps.join('; ')||'(pendiente)'}\nCriterio de logro: ${cfg.achievement||'(pendiente)'}`,
 `EVIDENCIAS A EVALUAR\n${cfg.evidences||'Respuesta, razonamiento, intentos y ayudas'}\nNueva comprobación: ${cfg.recheck||'Ejercicio de transferencia sin ayudas'}`,
 `RÚBRICA ANALÍTICA POR CRITERIOS\n${rub.map((r,i)=>`${i+1}. [${r.weight}%] ${r.name}: ${r.desc||r.description||""}`).join('\n')}`,
 `REGLA DE SEPARACIÓN CUALITATIVA / ARITMÉTICA\n1. Distingue explícitamente logro INDEPENDIENTE (sin pistas) de logro ASISTIDO (con pistas o múltiples intentos).\n2. Devuelve JSON estructurado con criterion_results, citas de evidencia y confianza.\n3. El servicio determinista RubricEngine calculará la nota ponderada exacta (suggested_score).`
 ].join('\n\n');
};

/* Advertencias y preguntas pendientes del creador conversacional (§28.3 incluye evaluación y rúbrica) */
App.QS=App.QS||[];

App.socratic={
 /* Limpia de raíz fugas de respuesta entre paréntesis o fórmulas resueltas dentro de un enunciado */
 sanitizeQuestion(q){
  if(!q)return '';
  return String(q)
   .replace(/\b(escala\s+(?:Nominal|Ordinal|Intervalo|Raz[oó]n))\s*\([^)]+\)/gi,'$1')
   .replace(/\b(Nominal|Ordinal|Intervalo|Raz[oó]n)\s*\((Ciudad|Nivel_Satisfacci[oó]n|Precio_Unitario|Categor[ií]a|ID_Pedido|Cantidad)\)/gi,'$1')
   .replace(/\(`?Venta_Total\s*=\s*F2\s*\*\s*G2`?\)/gi,'(`Venta_Total`)');
 },
 /* Audita transversalmente una fase o taller completo para detectar spoilers en enunciados, visuales o pistas */
 auditItem(it,phaseName){
  const issues=[];
  const q=String(it&&it.q||'');
  const vis=String(it&&it.visual||'');
  const h0=String(it&&it.hints&&it.hints[0]||'');
  if(/\b(Nominal|Ordinal|Intervalo|Raz[oó]n)\s*\((Ciudad|Nivel_Satisfacci[oó]n|Precio_Unitario|Categor[ií]a|ID_Pedido|Cantidad)\)/i.test(q)){
   issues.push(`Enunciado en «${phaseName}» revela la respuesta entre paréntesis junto a la categoría.`);
  }
  if(/Venta_Total\s*=\s*F2\s*\*\s*G2/i.test(q)){
   issues.push(`Enunciado en «${phaseName}» entrega la fórmula resuelta dentro de la pregunta.`);
  }
  if(/❌\s*Dato aislado[\s\S]*✅\s*Informaci[oó]n|⚠️\s*Fila exacta duplicada|⚠️\s*Registro duplicado|Hallazgo de Auditor[ií]a|👉\s*De nuestra tabla:|❌\s*Enfoque Tradicional[\s\S]*✅\s*Enfoque Anal[ií]tico Esperado|❌\s*Enfoque D[eé]bil[\s\S]*✅\s*Enfoque del H[eé]roe|❌\s*Rango Fijo[\s\S]*✅\s*Tabla Oficial|❌\s*Gr[aá]fico A:.*Chartjunk[\s\S]*✅\s*Gr[aá]fico B:|🚫\s*M[eé]tricas de Vanidad[\s\S]*✅\s*M[eé]tricas Accionables/i.test(vis)){
   issues.push(`Recurso visual en «${phaseName}» contiene etiquetas o veredictos resueltos que adelantan la respuesta al estudiante.`);
  }
  if(/\bej\.\s*(Ciudad|Precio_Unitario|Nivel_Satisfacci[oó]n)\b/i.test(h0)){
   issues.push(`Pista 1 en «${phaseName}» regala directamente el emparejamiento de una variable del ejercicio.`);
  }
  return issues;
 },
 auditConfig(cfg){
  const out=[];
  (cfg&&cfg.phases||[]).forEach((p,pi)=>{
   (p.items||[]).forEach(it=>{
    this.auditItem(it,p.name||('Fase '+(pi+1))).forEach(msg=>out.push(msg));
   });
  });
  return out;
 }
};

// Browser projection of the domain's narrow placeholder diagnostic (covered by parity tests).
App.authoringContentWarnings=cfg=>{
 const phases=Array.isArray(cfg?.phases)?cfg.phases:[],warnings=[],text=v=>typeof v==='string'?v.trim():'';
 const missing=path=>warnings.push({k:'warn',code:'AUTHORING_QUESTIONS_MISSING',path,m:'Faltan preguntas en esta parte del borrador.'});
 if(!phases.length)missing('phases');
 phases.forEach((phase,pi)=>{
  const items=Array.isArray(phase?.items)?phase.items:[];if(!items.length)missing(`phases[${pi}]`);
  items.forEach((item,ii)=>{
   const question=text(item?.question||item?.q||item?.prompt),reference=text(item?.expectedSolution||item?.sampleAnswer);
   const generic=['Resuelve el ejercicio planteado y explica tu procedimiento.','Observa el apoyo visual de esta fase y explica con tus palabras cómo llegaste a tu resultado y por qué funciona.','Comprobación: aplica lo aprendido a un caso nuevo observando los datos y explica tu resultado.','Escribe el enunciado de la actividad...'].includes(question);
   const genericReference=!reference||reference==='respuesta'||reference==='Analizando la tabla/gráfico paso a paso se comprueba la relación esperada en el ejercicio.';
   if(!question||(generic&&genericReference&&!text(item?.scenario||phase?.scenario)&&!item?.mathVerification))warnings.push({k:'warn',code:generic?'AUTHORING_TEMPLATE_INCOMPLETE':'AUTHORING_QUESTION_EMPTY',path:`phases[${pi}].items[${ii}]`,m:generic?'Esta pregunta conserva una plantilla incompleta: escribe el ejercicio concreto y su referencia esperada.':'Esta pregunta todavía no tiene enunciado.'});
  });
 });return warnings;
};
App.cfgWarnings=cfg=>{
 const w=App.authoringContentWarnings(cfg);const t=(x)=>String(x||'').toLowerCase();
 const phases=Array.isArray(cfg.phases)?cfg.phases:[],items=phases.flatMap(p=>(p.items||[]).map(item=>({phase:p,item}))),rubric=Array.isArray(cfg.rubricCriteria)?cfg.rubricCriteria:[];
 if(cfg.objective&&(!items.length||!rubric.length))w.push({k:'warn',code:'OBJECTIVE_EVIDENCE_NOT_LINKED',m:'<b>Falta revisar la evidencia del objetivo.</b> Comprueba cómo las preguntas y la rúbrica mostrarán lo que el estudiante aprendió.'});
 if(items.length&&rubric.length){const covered=new Set(items.flatMap(({item})=>[...(item.curriculum?.criterionIds||[]),...(item.assessmentSpec?.requirements||[]).map(r=>r.criterionId).filter(Boolean)].map(String)));const missing=rubric.filter(r=>r.id&&!covered.has(String(r.id)));if(missing.length)w.push({k:'warn',code:'RUBRIC_CRITERION_UNCOVERED',m:`<b>Hay criterios sin preguntas asociadas.</b> Vincula ${missing.length} criterio(s) de la rúbrica con las actividades que los evalúan.`})}
 const placeholders=items.filter(({item})=>/\b(?:caso|fuentes?|t[ií]tulo|escenario)\s+(?:concreto\s+)?est[aá] por definir\b|\bpor definir por el docente\b/i.test(`${item.scenario||''} ${item.question||''}`));
 if(placeholders.length&&items.length>placeholders.length)w.push({k:'warn',code:'AUTHORING_CONTEXT_TRANSITION_REVIEW',m:'<b>Revisa la continuidad del caso.</b> Algunas preguntas dejan el contexto abierto y otras presentan un caso concreto; confirma que el cambio esté explicado al estudiante.'});
 const requiresSources=cfg.knowledgeMode==='STRICT_DOCS'||items.some(({item})=>item.requiresKnowledgeSources===true||item.assessmentSpec?.requiresKnowledgeSources===true||(item.requiredKnowledgeSourceIds||[]).length>0);
 if(requiresSources&&!(cfg.knowledgeSourceIds||[]).length)w.push({k:cfg.knowledgeMode==='STRICT_DOCS'?'err':'warn',code:'KNOWLEDGE_SOURCE_REQUIRED',m:cfg.knowledgeMode==='STRICT_DOCS'?'<b>Faltan fuentes autorizadas.</b> El modo Solo documentos necesita materiales asociados para que el tutor continúe.':'<b>Una pregunta requiere fuentes.</b> Asocia documentos autorizados o ajusta la dependencia de esa actividad.'});
 const missingResource=phases.flatMap((phase,pi)=>(phase.items||[]).map((item,ii)=>({phase,item,pi,ii})))
  .filter(({phase,item})=>{
   const references=[item.question,item.scenario,...(item.hints||[]),item.explanation].filter(v=>typeof v==='string').join(' ');
   const plan=visualSupportForItem(phase,item);
   if(App.graphCount(item))return plan?.type!=='FUNCTION_GRAPH'||plan.usage!=='REQUIRED_INPUT'||plan.graph?.panels?.length<App.graphCount(item);
   return /\b(?:tabla|gr[aá]fic[oa]|mapa|matriz|diagrama)\s+(?:siguiente|anterior|adjunt[oa]|proporcionad[oa]|provided|de abajo|de arriba)\b/i.test(references)&&(!plan||plan.usage!=='REQUIRED_INPUT');
  });
 for(const row of missingResource)w.push({k:'warn',code:'VISUAL_SUPPORT_REFERENCED_BUT_MISSING',path:`phases[${row.pi}].items[${row.ii}].supportPlan`,phaseIndex:row.pi,itemIndex:row.ii,
  m:`<b>Falta un recurso visual mencionado.</b> Configura el apoyo de la pregunta ${row.ii+1} de la fase ${row.pi+1} o ajusta la consigna.`});
 if(/nunca|no entreg|sin dar/.test(t(cfg.interaction))&&/soluci[oó]n completa|muestra la respuesta|resuelve el ejercicio/.test(t(cfg.feedback)+' '+t(cfg.hintsPolicy)))
  w.push({k:'err',m:'<b>Contradicción:</b> la interacción prohíbe dar la respuesta, pero la retroalimentación/pistas la entregan. Define en qué momento exacto se muestra.'});
 if(/sin (ayuda|pistas)/.test(t(cfg.achievement))&&/siempre.*pista/.test(t(cfg.hintsPolicy)))
  w.push({k:'err',m:'<b>Contradicción:</b> el logro exige resolver sin ayudas, pero las pistas se dan siempre.'});
 if(cfg.outOfScope&&cfg.objective){const bad=t(cfg.outOfScope).split(/[\s,;.]+/).filter(x=>x.length>6&&t(cfg.objective).includes(x));if(bad.length)w.push({k:'warn',m:`<b>Alcance solapado:</b> «${bad[0]}» aparece en el objetivo y en lo que queda fuera.`})}
 if(cfg.maxHints>5)w.push({k:'warn',m:'<b>Demasiadas pistas</b> (>5): puede reducir la evidencia de logro independiente.'});
 if(cfg.achievement&&cfg.maxHints===0)w.push({k:'warn',m:'Sin pistas permitidas: considera al menos una ayuda graduada para estudiantes que se bloquean.'});
 if(App.socratic){
  App.socratic.auditConfig(cfg).forEach(issue=>w.push({k:'err',m:`<b>Auditoría Socrática (Anti-Spoiler):</b> ${issue}`}));
 }
 return w;
};
function visualSupportForItem(phase,item){const spec=item?.assessmentSpec||{},plan=item?.supportPlan||spec.supportPlan,mode=item?.supportPlanMode||spec.supportPlanMode||(plan?(plan.type==='NONE'?'NONE':'CUSTOM'):'INHERIT');if(mode==='NONE')return null;if(mode==='CUSTOM')return plan?.type&&plan.type!=='NONE'?plan:null;const shared=phase?.supportPlan;return shared?.questionIds?.includes(item?.id)?(shared.plan?.type&&shared.plan.type!=='NONE'?shared.plan:null):null}
App.visualSupportForItem=visualSupportForItem;
App.graphCount=item=>{
  const normalized=[item?.question||item?.q||item?.prompt,item?.scenario]
    .filter(x=>typeof x==='string').join(' ').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
    .replace(/\b(?:dibuja|traza|construye|elabora|representa|draw|plot|sketch|dessine|trace|construa|desenhe)\s+(?:(?:un[ao]?|la|el|las|los|su|sus|the|a|les|le|os|as|duas|deux|dos|two|both|ambas|2)\s+){0,3}(?:grafic[ao]|graph(?:ique)?|courbe|curve|curva)s?\b/g,' ')
    .replace(/\b(?:sin|without|sans|sem|no)\s+(?:(?:usar|utilizar|mirar|using|utiliser|ver)\s+)?(?:(?:la|el|the|le|o|a)\s+)?(?:grafic[ao]|graph(?:ique)?|courbe|curve|curva)s?\b/g,' ');
  if (/\b(?:grafic[oa]|graph(?:ique)?)\s+(?:circular|de barras|de sectores|en barres)|\b(?:pie|bar) chart/.test(normalized))return 0;
  const graph='(?:grafic[ao]|graph(?:ique)?|courbe|curve|curva)';
  if(new RegExp('\\b(?:dos|two|deux|duas|ambas|both|2)\\s+'+graph+'s\\b|\\b'+graph+'s?\\s+a\\b.{0,35}\\b(?:y|and|et|e)\\s+b\\b|\\b'+graph+'\\s+b\\b').test(normalized))return 2;
  if(new RegExp('\\b'+graph+'\\s+(?:siguiente|anterior|adjunt[oa]|proporcionad[oa]|provided|de abajo|de arriba|muestra|mostrad[ao]|below|above|shown|suivant[e]?|ci-dessous|seguinte|abaixo|apresentad[oa]|a\\b(?!\\s+partir))|\\b(?:a partir de|segun|observa|observe|mira|compara|lee|interpreta|analiza|consulta|usando|from|using|read|use|see|look at|shown in|sur|lis|regarde|d.apres|selon|leia|conforme|veja)\\s+(?:(?:la|el|las|los|the|le|les|du|o|a|da|do|esta|este|this|following|provided|ambas|cada)\\s+){0,3}'+graph+'s?\\b').test(normalized))return 1;
  return 0;
};
App.cfgPending=cfg=>App.QS.filter(q=>{
 if(q.k==='title')return false;
 if(q.k==='example')return !(cfg.exampleQ&&cfg.exampleA);
 if(q.k==='weight')return cfg.weight==null;
 if(q.k==='compIds')return !App.workshopCompetencySelection(cfg).ids.length;
 if(q.k==='sources'){const depends=(cfg.phases||[]).some(p=>(p.items||[]).some(i=>i.requiresKnowledgeSources===true||i.assessmentSpec?.requiresKnowledgeSources===true||(i.requiredKnowledgeSourceIds||[]).length>0));return (cfg.knowledgeMode==='STRICT_DOCS'||depends)&&!(Array.isArray(cfg.knowledgeSourceIds)&&cfg.knowledgeSourceIds.length)}
 if(q.k==='visualStyle'){if(typeof cfg.visualStyle==='string'&&cfg.visualStyle.trim())return false;const items=(cfg.phases||[]).flatMap(phase=>(phase.items||[]).map(item=>({phase,item})));if(!items.length)return true;return !items.every(({phase,item})=>{const spec=item?.assessmentSpec||{},plan=item?.supportPlan||spec.supportPlan,mode=item?.supportPlanMode||spec.supportPlanMode||(plan?(plan.type==='NONE'?'NONE':'CUSTOM'):'INHERIT');return mode==='NONE'||!!visualSupportForItem(phase,item)})}
 if(q.k==='rubricSpec')return !(Array.isArray(cfg.rubricCriteria)&&cfg.rubricCriteria.length);
 if(q.k==='hintsPolicy')return !(cfg.hintsPolicy&&Number.isInteger(cfg.maxHints));
 const field=q.id==='prereq'?'prerequisites':q.id==='interaction'?'interactionPolicy':q.id==='feedback'?'feedbackPolicy':q.id==='adapt'?'adaptationPolicy':q.id==='evidences'?'evidencesToCollect':q.id==='recheck'?'recheckExercise':q.id==='achievement'?'achievementCriterion':q.id;
 const value=cfg[field]??cfg[q.id];
 if(q.completion==='number')return !(typeof value==='number'&&Number.isInteger(value)&&value>=(q.minimum??Number.MIN_SAFE_INTEGER)&&value<=(q.maximum??Number.MAX_SAFE_INTEGER));
 if(q.completion==='competencies'||q.completion==='sources')return !(Array.isArray(value)&&value.length>0&&value.every(id=>typeof id==='string'&&id.trim()));
 if(q.completion==='rubric')return !(Array.isArray(value)&&value.length>0&&value.reduce((n,row)=>n+(Number(row.weight)||0),0)===100);
 if(q.completion==='evalMode'||q.completion==='hintGenerationMode')return !(typeof value==='string'&&q.validOptions?.includes(value));
 return !(typeof value==='string'&&value.trim());
}).map(q=>q.label);

/* Motor Transversal de Apoyos Visuales Pedagógicos (Tablas Excel, Gráficos SVG, Matrices, Código y KPIs) */
App.visualEngine={
 TYPES:[
  ['auto','✨ Automático (según tema y fase)'],
  ['excel','📗 Tabla estilo Hoja de Cálculo (Excel)'],
  ['chart','📊 Gráfico Comparativo SVG (Barras / Tufte)'],
  ['matrix','⚖️ Matriz Comparativa de Casos (Caso A vs. B)'],
  ['kpi','🚦 Tarjetas de KPI con Semáforos'],
  ['code','💻 Bloque de Código / Arquitectura Técnica'],
  ['schema','🧩 Diagrama de Topología / Arquitectura de Sistema'],
  ['none','🚫 Solo texto (sin apoyo visual)']
 ],
 detectType(cfg,phaseName,idx){
  const mode=String(cfg&&cfg.visualMode||'auto').toLowerCase();
  const style=String(cfg&&cfg.visualStyle||'').toLowerCase();
  const pref=mode==='auto'?(style||'auto'):mode;
  if(pref==='none'||/sin apoyo|solo texto/.test(pref))return 'none';
  if(['excel','chart','matrix','kpi','code','schema','fractions'].includes(pref))return pref;
  if(/topolog|arquitectura de sistema|diagrama de sistema/.test(pref))return 'schema';
  if(/excel|tabla|hoja/.test(pref)&&!/gr[aá]fico/.test(pref))return 'excel';
  if(/gr[aá]fico|chart|svg|barras/.test(pref)&&!/excel|tabla/.test(pref))return 'chart';
  if(/matriz|comparat|mapa|plantilla/.test(pref))return 'matrix';
  if(/c[oó]digo|arquitectura|diagrama/.test(pref))return 'code';
  if(/kpi|sem[aá]foro/.test(pref))return 'kpi';
  const ctx=`${style} ${cfg&&cfg.objective||''} ${cfg&&cfg.concepts||''} ${cfg&&cfg.exampleQ||''} ${phaseName||''}`.toLowerCase();
  if(/fracci|denominador|numerador|pizza|taza|mitad|tercio|cuarto/.test(ctx))return 'fractions';
  if(/python|langgraph|agente|c[oó]digo|json|sql|api|algoritmo|variable|función|programa/.test(ctx))return idx%2===0?'code':'matrix';
  if(/dashboard|kpi|tufte|gestalt|gr[aá]fico|visualizaci|sem[aá]foro/.test(ctx))return idx%2===0?'kpi':'chart';
  if(/excel|tabla|fila|columna|din[aá]mica|medida|dimensi| Escala|venta| Flujo|cac|ltv|financi/.test(ctx))return idx%2===0?'excel':'chart';
  return idx===0?'matrix':idx%2===1?'excel':'chart';
 },
 generate(cfg,phaseName,idx,forcedType){
  const kind=(forcedType&&forcedType!=='auto')?forcedType:this.detectType(cfg,phaseName,idx);
  if(kind==='none')return null;
  const box='background:#f8fafc;border:1px solid #cbd5e1;border-radius:8px;padding:10px 12px;font-size:12px;line-height:1.45';
  const xl='width:100%;border-collapse:collapse;font-size:12px;background:#fff;border:1px solid #d0d7de;border-radius:6px;overflow:hidden;margin-top:6px';
  const th='background:#107c41;color:#fff;padding:5px 8px;text-align:left;font-weight:600;border:1px solid #0c5e31';
  const td='padding:5px 8px;border:1px solid #e5e7eb;color:#111827';
  const rh='background:#f3f4f6;color:#4b5563;padding:4px 6px;text-align:center;font-weight:700;border:1px solid #d0d7de;width:26px';
  const topic=U.esc((cfg&&cfg.concepts||cfg&&cfg.objective||'Caso práctico').slice(0,55));
  const ph=U.esc(phaseName||('Fase '+((idx||0)+1)));
  const exQ=U.esc((cfg&&cfg.exampleQ||'Analiza los datos del ejercicio').slice(0,80));

  if(kind==='excel'){
   return `<div style="${box}">
    <div style="display:flex;justify-content:space-between;align-items:center"><b>📗 Tabla de Referencia en Excel · ${ph}</b><span style="background:#dcfce7;color:#166534;padding:1px 6px;border-radius:4px;font-size:10px">Rango A1:E4</span></div>
    <table style="${xl}">
     <thead><tr><th style="${rh}">#</th><th style="${th}">A · ID_Registro</th><th style="${th}">B · Categoría / Segmento</th><th style="${th}">C · Variable / Estado</th><th style="${th}">D · Cantidad</th><th style="${th}">E · Valor_Unitario</th></tr></thead>
     <tbody>
      <tr><td style="${rh}">2</td><td style="${td}">REG-101</td><td style="${td}">Segmento Principal</td><td style="${td}">Alto / Activo</td><td style="${td};background:#fef9c3;font-weight:700">12</td><td style="${td}">$ 450.000</td></tr>
      <tr><td style="${rh}">3</td><td style="${td}">REG-102</td><td style="${td}">Segmento Secundario</td><td style="${td}">Medio / En revisión</td><td style="${td}">5</td><td style="${td}">$ 820.000</td></tr>
      <tr><td style="${rh}">4</td><td style="${td}">REG-103</td><td style="${td}">Segmento Crítico</td><td style="${td}">Bajo / Alerta</td><td style="${td}">3</td><td style="${td}">$ 1.150.000</td></tr>
     </tbody>
    </table>
    <small style="color:#475467;display:block;margin-top:5px">💡 <b>Foco analítico (${topic}):</b> Examina qué representa cada fila y qué columnas debes cruzar o agregar para responder.</small>
   </div>`;
  }
  if(kind==='chart'){
   return `<div style="${box}">
    <b>📊 Gráfico Comparativo de Referencia · ${ph}</b>
    <div style="background:#fff;border:1px solid #cbd5e1;border-radius:6px;padding:8px;margin-top:6px">
     <svg width="100%" height="84" viewBox="0 0 360 84">
      <text x="4" y="18" font-size="11" fill="#334155" font-weight="bold">Escenario A (Óptimo)</text><rect x="135" y="7" width="165" height="13" rx="3" fill="#1d4ed8"/><text x="306" y="18" font-size="11" font-weight="bold" fill="#1d4ed8">88 %</text>
      <text x="4" y="42" font-size="11" fill="#334155">Escenario B (Promedio)</text><rect x="135" y="31" width="110" height="13" rx="3" fill="#64748b"/><text x="251" y="42" font-size="11" fill="#475569">58 %</text>
      <text x="4" y="66" font-size="11" fill="#b91c1c" font-weight="bold">Escenario C (Brecha)</text><rect x="135" y="55" width="52" height="13" rx="3" fill="#ef4444"/><text x="193" y="66" font-size="11" font-weight="bold" fill="#b91c1c">28 % 🔴</text>
     </svg>
     <small style="color:#475467">Compara la brecha entre los escenarios y justifica tu conclusión usando los datos del gráfico.</small>
    </div></div>`;
  }
  if(kind==='kpi'){
   return `<div style="${box}">
    <b>🚦 Tablero de Indicadores (KPIs con Regla Semafórica) · ${ph}</b>
    <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:6px;text-align:center">
     <div style="background:#fff;border:1px solid #cbd5e1;border-top:4px solid #10b981;border-radius:6px;padding:7px"><small>KPI 1 · Cumplimiento</small><br><b style="font-size:14px">98,4 %</b><br><span style="color:#047857;font-size:10px">🟢 Meta &ge; 95%</span></div>
     <div style="background:#fff;border:1px solid #cbd5e1;border-top:4px solid #f59e0b;border-radius:6px;padding:7px"><small>KPI 2 · Margen / Conversión</small><br><b style="font-size:14px">31,0 %</b><br><span style="color:#b45309;font-size:10px">🟡 Umbral 30–35%</span></div>
     <div style="background:#fef2f2;border:1px solid #fca5a5;border-top:4px solid #ef4444;border-radius:6px;padding:7px"><small>KPI 3 · Nivel Crítico</small><br><b style="font-size:14px;color:#b91c1c">82,5 %</b><br><span style="color:#b91c1c;font-size:10px">🔴 Bajo meta (&lt;90%)</span></div>
    </div></div>`;
  }
  if(kind==='schema'){
   return `<div style="${box}"><b>🧩 Diagrama de Topología del Sistema · ${ph}</b>
    <svg width="100%" height="112" viewBox="0 0 520 112" role="img" aria-label="Diagrama de relación entre necesidad, evidencia, mapa y propuesta">
     <defs><marker id="schema-arrow-${idx||0}" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto"><path d="M0,0 L0,6 L7,3 z" fill="#64748b"/></marker></defs>
     <g fill="#fff" stroke="#64748b" stroke-width="1.5"><rect x="8" y="22" width="112" height="42" rx="8"/><rect x="145" y="22" width="112" height="42" rx="8"/><rect x="282" y="22" width="112" height="42" rx="8"/><rect x="419" y="22" width="92" height="42" rx="8"/></g>
     <g fill="#0f172a" font-size="12" font-family="sans-serif" text-anchor="middle"><text x="64" y="47">Necesidad</text><text x="201" y="47">Evidencia</text><text x="338" y="47">Mapa</text><text x="465" y="47">Propuesta</text></g>
     <g stroke="#64748b" stroke-width="2" marker-end="url(#schema-arrow-${idx||0})"><path d="M120 43 H139"/><path d="M257 43 H276"/><path d="M394 43 H413"/></g>
     <text x="10" y="91" fill="#475569" font-size="11" font-family="sans-serif">Contexto: ${topic}</text>
    </svg></div>`;
  }
  if(kind==='code'){
   return `<div style="${box}">
    <b>💻 Esquema Técnico y Estructura de Datos · ${ph}</b>
    <div style="display:grid;grid-template-columns:1.1fr 0.9fr;gap:8px;margin-top:6px">
     <div style="background:#0f172a;color:#e2e8f0;padding:8px;border-radius:6px;font-family:monospace;font-size:11px">
      <span style="color:#38bdf8"># Contexto: ${topic}</span><br>
      state = {<br>
      &nbsp;&nbsp;"fase": <span style="color:#86efac">"${ph}"</span>,<br>
      &nbsp;&nbsp;"validado": <span style="color:#fde047">False</span>,<br>
      &nbsp;&nbsp;"intentos": <span style="color:#4ade80">1</span><br>
      }
     </div>
     <div style="background:#fff;border:1px solid #cbd5e1;padding:8px;border-radius:6px;font-size:11px">
      <b>🔍 Regla de Verificación:</b><br>Analiza entradas, transformación y condición de salida antes de ejecutar el paso.
     </div>
    </div></div>`;
  }
  if(kind==='fractions'){
   return `<div style="${box}">
    <b>🍕 Representación Visual de Partes Equivalentes · ${ph}</b>
    <div style="display:flex;gap:14px;align-items:center;margin-top:6px">
     <svg width="52" height="52" viewBox="0 0 64 64"><circle cx="32" cy="32" r="28" fill="#fef3c7" stroke="#d97706" stroke-width="2"/><path d="M32,4 A28,28 0 0,1 32,60 Z" fill="#f59e0b"/></svg>
     <span style="font-size:12px">Compara el tamaño de cada parte antes de operar: <b>${exQ}</b></span>
    </div></div>`;
  }
  /* default: matrix */
  return `<div style="${box}">
   <b>⚖️ Matriz Comparativa de Casos · ${ph}</b>
   <table style="${xl}">
    <thead><tr><th style="${th}">Criterio de Inspección</th><th style="${th};background:#334155">Escenario A</th><th style="${th};background:#1d4ed8">Escenario B</th></tr></thead>
    <tbody>
     <tr><td style="${td}"><b>Insumo observado</b></td><td style="${td}">Datos aislados sin estructura de control</td><td style="${td}">Serie estructurada en contexto (${topic})</td></tr>
     <tr><td style="${td}"><b>Pregunta de análisis</b></td><td style="${td}">¿Qué limitación encuentras en este caso?</td><td style="${td}">¿Qué decisión permite sustentar este caso?</td></tr>
    </tbody>
   </table></div>`;
 },
 /* Solicita a DeepSeek en vivo una tabla/gráfico HTML a medida según la instrucción del docente */
 generateWithAI(cfg,phase,customPrompt,cb){
  const baseUrl=(window.location&&window.location.port==='5173')?'http://localhost:3000':'';
  const sys=`Eres AuthoringAgent, diseñador de recursos visuales socráticos. Devuelve ÚNICAMENTE un bloque HTML limpio y autocontenido (usando <div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:8px;padding:10px;font-size:12px"> con <table> estilo Excel de encabezados verdes #107c41 o <svg> limpio) sin bloques markdown \`\`\`html ni explicaciones fuera del HTML. PROHIBICIÓN ESTRICTA ANTI-SPOILER: El recurso visual es un insumo de datos crudos, escenario o código con huecos (___) para que el estudiante lo analice; JAMÁS incluyas la respuesta resuelta, ni etiquetas "✅ Correcto / ❌ Incorrecto", ni las fórmulas resueltas que se preguntan. Objetivo del taller: ${cfg.objective||''}. Fase: ${phase.name||''}.`;
  const usr=customPrompt||`Genera una tabla de ejemplo tipo Excel o gráfico SVG claro con 4 filas de datos realistas para que el estudiante pueda responder la pregunta: "${(phase.items&&phase.items[0]&&phase.items[0].q)||cfg.exampleQ||'Analiza los datos'}"`;
  if(typeof fetch!=='function'){cb(this.generate(cfg,phase.name,0,'excel'),false);return}
  fetch(baseUrl+'/api/ai/complete',{
   method:'POST',
   headers:{'Content-Type':'application/json'},
   body:JSON.stringify({systemPrompt:sys,userPrompt:usr,maxTokens:380,cacheKey:'visual_gen'})
  }).then(r=>r.ok?r.json():null).then(d=>{
   if(d&&d.success&&d.reply){
    const clean=d.reply.replace(/```html|```/gi,'').trim();
    if(clean.startsWith('<'))return cb(clean,true);
   }
   cb(this.generate(cfg,phase.name,0,cfg.visualMode||'excel'),false);
  }).catch(()=>cb(this.generate(cfg,phase.name,0,cfg.visualMode||'excel'),false));
 }
};

/* Empty phase scaffolding never invents questions, answers or visual resources. */
App.buildPhases=cfg=>(cfg.phaseNames?.length?cfg.phaseNames:['Situación','Práctica','Comprobación']).map(name=>({name,items:[]}));
/* Legacy examples are available only through explicit teacher insertion; they remain incomplete. */
App.buildPhaseTemplate=cfg=>{
 const names=(cfg.phaseNames&&cfg.phaseNames.length?cfg.phaseNames:['Situación','Práctica','Comprobación']);
 const exQ=cfg.exampleQ||'Resuelve el ejercicio planteado y explica tu procedimiento.',exA=String(cfg.exampleA||'respuesta');
 const hints=['Relee el enunciado y subraya los datos en la tabla/gráfico.','Identifica qué operación o relación necesitas.','Resuelve paso a paso y comprueba tu resultado.'].slice(0,Math.max(1,cfg.maxHints||3));
 const c0=App.workshopCompetencySelection(cfg).ids[0]||null;
 return names.map((n,i)=>{
  const qText=i===0?exQ:i===names.length-1?'Comprobación: '+(cfg.recheck||'aplica lo aprendido a un caso nuevo observando los datos y explica tu resultado.'):'Observa el apoyo visual de esta fase y explica con tus palabras cómo llegaste a tu resultado y por qué funciona.';
  const exp=i===0?[exA.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')]:i===names.length-1?['.{15,}']:['.{20,}'];
  const vMode=(cfg.phaseVisualModes&&cfg.phaseVisualModes[i])||cfg.visualMode||'auto';
  const vis=App.visualEngine.generate(cfg,n,i,vMode);
  return {name:n,items:[{q:qText,expect:exp,sampleAnswer:i===0?exA:'Analizando la tabla/gráfico paso a paso se comprueba la relación esperada en el ejercicio.',visual:vis,visualMode:vMode,comp:c0,hints,explain:'Revisemos el procedimiento paso a paso apoyándonos en la tabla/gráfico. Respuesta esperada: '+exA}]};
 });
};
})();
