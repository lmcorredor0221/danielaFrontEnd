/* Local scaffold for structured answers. Opening or applying it never requests a hint or submits a turn. */
(()=>{
 const e=U.esc,memory=new Map(),activeContexts=new Map();
 const TEXT={
  es:{placeholder:'Escribe tu respuesta para esta parte.',archive:'Ver partes anteriores conservadas',copy:'No se cargaron en filas distintas. Puedes copiar el texto si todavía te sirve.',disclosure:'Ver pregunta y caso',organize:'Organiza tus ideas. Completa las partes que te ayuden y revísalas antes de enviarlas. Esta herramienta no consume pistas.',continue:'Continuar mis partes',complete:'Completar por partes',noHints:'sin gastar pistas',close:'Cerrar',submit:'Añadir a mi respuesta',table:'Tabla de trabajo',sequence:'Secuencia de pasos',example:'Ejemplo análogo',organizer:'Organiza tu respuesta',support:'Apoyo'},
  en:{placeholder:'Write your answer for this part.',archive:'View saved earlier parts',copy:'These were not loaded into separate rows. You can copy the text if it is still useful.',disclosure:'View question and case',organize:'Organize your ideas. Complete the parts that help and review them before submitting. This tool does not use hints.',continue:'Continue my parts',complete:'Complete in parts',noHints:'without using hints',close:'Close',submit:'Add to my answer',table:'Work table',sequence:'Step sequence',example:'Analogous example',organizer:'Organize your answer',support:'Support'},
  fr:{placeholder:'Rédigez votre réponse pour cette partie.',archive:'Voir les parties précédentes conservées',copy:'Elles n’ont pas été chargées dans des lignes séparées. Vous pouvez copier le texte s’il reste utile.',disclosure:'Voir la question et le cas',organize:'Organisez vos idées. Complétez les parties utiles et relisez-les avant de les envoyer. Cet outil ne consomme pas d’indices.',continue:'Continuer mes parties',complete:'Répondre par parties',noHints:'sans utiliser d’indice',close:'Fermer',submit:'Ajouter à ma réponse',table:'Tableau de travail',sequence:'Séquence d’étapes',example:'Exemple analogue',organizer:'Organiser votre réponse',support:'Support'},
  pt:{placeholder:'Escreva sua resposta para esta parte.',archive:'Ver partes anteriores preservadas',copy:'Elas não foram carregadas em linhas separadas. Você pode copiar o texto se ainda for útil.',disclosure:'Ver pergunta e caso',organize:'Organize suas ideias. Complete as partes que ajudam e revise antes de enviar. Esta ferramenta não consome dicas.',continue:'Continuar minhas partes',complete:'Responder por partes',noHints:'sem gastar dicas',close:'Fechar',submit:'Adicionar à minha resposta',table:'Tabela de trabalho',sequence:'Sequência de etapas',example:'Exemplo análogo',organizer:'Organize sua resposta',support:'Apoio'}
 };
 const languageOf=value=>['en','fr','pt'].includes(value)?value:'es',textFor=value=>TEXT[languageOf(value)];
 const storageKey=key=>'response_organizer_'+key;
 const signatureOf=(labels,context='')=>JSON.stringify({rows:[...labels].map(label=>String(label).trim()).sort(),context});
 const scopedKey=(key,signature)=>storageKey(key)+'__'+encodeURIComponent(signature);
 const migratedKey=key=>storageKey(key)+'__migration_done';
 const archiveKey=key=>storageKey(key)+'__archived_parts';
 const archivedFor=(key,signature)=>{
  const explicit=readStored(archiveKey(key));if(explicit)return explicit;
  const prefix=storageKey(key)+'__',skip=[migratedKey(key),archiveKey(key)],candidates=[];
  try{for(let i=0;i<sessionStorage.length;i++){const storedKey=sessionStorage.key(i);if(storedKey?.startsWith(prefix)&&!skip.includes(storedKey)&&storedKey!==scopedKey(key,signature))candidates.push(storedKey)}}catch{}
  for(const storedKey of candidates.reverse()){const value=readStored(storedKey);if(Array.isArray(value?.parts)&&value.parts.some(Boolean))return value}
  return null;
 };
 const readStored=key=>{
  if(memory.has(key))return memory.get(key);
  try{return JSON.parse(sessionStorage.getItem(key)||'null')}catch{return null}
 };
 const writeStored=(key,value)=>{
  memory.set(key,value);
  try{sessionStorage.setItem(key,JSON.stringify(value));return true}catch{return false}
 };
 const read=(key,labels,context='')=>{
  const signature=signatureOf(labels,context),stored=readStored(scopedKey(key,signature));
  if(stored)return {value:stored,signature,archived:archivedFor(key,signature)};
  const legacy=readStored(migratedKey(key))?null:readStored(storageKey(key));
  if(!legacy||!Array.isArray(legacy.parts))return {value:{parts:[],labels},signature,archived:archivedFor(key,signature)};
  const oldLabels=Array.isArray(legacy.labels)?legacy.labels:[];
  if(oldLabels.length===labels.length&&signatureOf(oldLabels)===signatureOf(labels)){
   const remaining=legacy.parts.map((part,index)=>({part,label:oldLabels[index]}));
   const parts=labels.map(label=>{const index=remaining.findIndex(item=>item.label===label);return index<0?'':remaining.splice(index,1)[0].part||''});
   const value={...legacy,parts,labels};write(key,signature,value);return {value,signature,archived:readStored(archiveKey(key))};
  }
  writeStored(archiveKey(key),legacy);
  return {value:{parts:[],labels},signature,archived:legacy};
 };
 const write=(key,signature,value)=>{const saved=writeStored(scopedKey(key,signature),value);writeStored(migratedKey(key),true);return saved};

 function panelContent({key,signature,labels,question,supportPlan,disabled,action,aid,itemId,context,archived,language='es'}){
  const t=textFor(language),lang=languageOf(language);
  const state=read(key,labels,context),value=state.value;
  const transfer=App.acts[action];
  const fields=labels.map((label,index)=>`<label lang="${lang}">${e(label)}<textarea rows="2" name="organized-part-${index}" data-in="organizerIn" data-key="${e(key)}" data-signature="${e(signature)}" data-field="part" data-index="${index}" data-label="${e(label)}" placeholder="${e(t.placeholder)}">${e(value.parts?.[index]||'')}</textarea></label>`).join('');
  const old=archived||state.archived;
  const archiveNotice=old&&Array.isArray(old.parts)&&old.parts.some(Boolean)?`<details class="organizer-archive" lang="${lang}"><summary>${e(t.archive)}</summary><ul>${old.parts.map((part,index)=>part?`<li><b>${e(old.labels?.[index]||`Parte ${index+1}`)}:</b> ${e(part)}</li>`:'').join('')}</ul><small>${e(t.copy)}</small></details>`:'';
  const disclosure=`<details class="organizer-question" lang="${lang}"><summary>${e(t.disclosure)}</summary><div>${e(question||'')}</div></details>`;
  return `<div class="organizer-panel" lang="${lang}" data-testid="organizer-panel" data-organizer-key="${e(key)}" data-organizer-signature="${e(signature)}" data-context="${e(context||'')}">
   <p id="organizer-description" class="organizer-description">${e(supportPlan?.content||t.organize)}</p>
   ${disclosure}${archiveNotice}
   <fieldset ${disabled?'disabled':''}>${fields}</fieldset>
  </div>`;
 }

 UI.responseOrganizer=({key,diagnosis,format,supportPlan,question,action,aid='',itemId='',context='',isContextActive,disabled=false,language='es'})=>{
  const t=textFor(language),lang=languageOf(language);
  if(supportPlan?.usage==='REQUIRED_INPUT')return '';
  const configured=supportPlan?.type;
  if(configured==='NONE')return '';
  if(configured&&!['TABLE','RESPONSE_ORGANIZER'].includes(configured))return '';
  if(supportPlan?.trigger==='WHEN_STUCK'&&!((diagnosis?.requirements||[]).some(row=>row.status!=='MET')))return '';
  if(!configured&&!format?.trim())return '';
  const labels=[...new Set((supportPlan?.rows?.length?supportPlan.rows:(format||'').split('\n').map(line=>line.split(':')[0])).map(value=>String(value).trim()).filter(Boolean))];
  if(!labels.length)return '';
  const signature=signatureOf(labels,context),state=read(key,labels,context),hasSaved=(state.value.parts||[]).some(Boolean)||!!(state.archived?.parts||[]).some(Boolean),activeToken=JSON.stringify([key,context]);
  if(typeof isContextActive==='function')activeContexts.set(activeToken,isContextActive);
  return `<button type="button" lang="${lang}" class="response-organizer-trigger" data-testid="response-organizer" data-act="organizerOpen" data-key="${e(key)}" data-signature="${e(signature)}" data-labels="${e(JSON.stringify(labels))}" data-question="${e(question||'')}" data-action="${e(action)}" data-aid="${e(aid)}" data-item-id="${e(itemId)}" data-context="${e(context)}" data-language="${lang}" data-active-token="${e(activeToken)}" ${disabled?'disabled':''}>${hasSaved?t.continue:t.complete} <span>· ${e(t.noHints)}</span></button>`;
 };

 App.act('organizerOpen',button=>{
  let labels=[];try{labels=JSON.parse(button.dataset.labels||'[]')}catch{}
  if(!labels.length)return;
  const {key,signature,question,action,aid,itemId,context,activeToken}=button.dataset,language=languageOf(button.dataset.language);
  const state=read(key,labels,context);
  const body=panelContent({key,signature,labels,question,action,aid,itemId,context,disabled:button.disabled,archived:state.archived,language});
  const transfer=()=>{
   const fn=App.acts[action];
   if(typeof fn!=='function')return false;
   const result=fn({dataset:{key,signature,labels:button.dataset.labels,aid,itemId,context},buttonDisabled:button.disabled}, {fromOrganizer:true});
   return result!==false;
  };
  const t=textFor(language);
  UI.drawer({title:t.complete,className:'response-organizer-dialog',descriptionId:'organizer-description',body,cancelLabel:t.close,submit:t.submit,submitDisabled:button.disabled||!(state.value.parts||[]).some(part=>String(part||'').trim()),workshopOrganizer:true,
   isContextActive:activeContexts.get(activeToken)||(()=>document.getElementById('app')?.classList.contains('workshop-mode')&&document.querySelector('#overlay .organizer-panel')?.dataset.organizerKey===key),
   onSubmit:()=>transfer(),
   onClosed:()=>{if(App.ui.organizerNotice){const notice=App.ui.organizerNotice;App.ui.organizerNotice=null;UI.toast(notice.message,notice.kind)}}
  });
 });

 UI.questionSupport=({plan,language='es'})=>{
  if(!plan||!plan.type||plan.type==='NONE')return '';
  const t=textFor(language),lang=languageOf(language);
  if(plan.usage!=='REQUIRED_INPUT'&&plan.trigger==='WHEN_STUCK'&&!((plan.diagnosis?.requirements||[]).some(row=>row.status!=='MET')))return '';
  if(plan.type==='FUNCTION_GRAPH')return UI.graph.render(plan,language);
  const open=plan.usage==='REQUIRED_INPUT'||plan.trigger==='INITIAL'?'open':'';
  const title=plan.title||({TABLE:t.table,SEQUENCE:t.sequence,ANALOGOUS_EXAMPLE:t.example,RESPONSE_ORGANIZER:t.organizer}[plan.type]||t.support);
  const rows=Array.isArray(plan.rows)?plan.rows:[],cols=Array.isArray(plan.columns)?plan.columns:[];
  let content='';
  if(plan.type==='TABLE'&&rows.length&&cols.length)content=`${plan.content?`<p>${e(plan.content)}</p>`:''}<div style="overflow-x:auto"><table><thead><tr><th></th>${cols.map(col=>`<th>${e(col)}</th>`).join('')}</tr></thead><tbody>${rows.map((row,ri)=>`<tr><th>${e(row)}</th>${cols.map((_,ci)=>`<td>${e(plan.values?.[ri]?.[ci]??'　')}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  else if(plan.type==='SEQUENCE')content=`<ol>${rows.map(row=>`<li>${e(row)}</li>`).join('')}</ol>`;
  else content=`<p>${e(plan.content||'')}</p>`;
  return `<details class="question-support" lang="${lang}" data-testid="question-material" ${open}><summary>${e(title)}</summary><div class="question-support-content">${content}${plan.altText?`<span class="sr-only">${e(plan.altText)}</span>`:''}</div></details>`;
 };

 UI.organizedResponse=(key,signature)=>{
  const stored=readStored(scopedKey(key,signature)),parts=stored?.parts||[],labels=stored?.labels||[];
  return parts.map((part,index)=>String(part||'').trim()?`${labels[index]||`Parte ${index+1}`}: ${String(part).trim()}`:'').filter(Boolean).join('\n');
 };
 UI.clearOrganizer=(key,signature,labels)=>{
  const scoped=scopedKey(key,signature),previous=readStored(scoped),saved=write(key,signature,{parts:[],labels,open:true});
  if(!saved&&previous)memory.set(scoped,previous);
  return saved;
 };
 UI.organizerState=(key,signature)=>readStored(scopedKey(key,signature))||{parts:[],labels:[]};
 UI.restoreOrganizer=(key,signature,state)=>write(key,signature,state);
 UI.organizerHasContent=(key,signature)=>!!(readStored(scopedKey(key,signature))?.parts||[]).some(part=>String(part||'').trim());
 App.act('organizerIn',el=>{
  const panel=el.closest('.organizer-panel'),signature=el.dataset.signature||panel?.dataset.organizerSignature;
  if(!signature)return;
  const key=el.dataset.key||panel?.dataset.organizerKey,stored=readStored(scopedKey(key,signature))||{parts:[],labels:[]};
  const parts=[...(stored.parts||[])],labels=[...(stored.labels||[])],index=Number(el.dataset.index);
  parts[index]=el.value;labels[index]=el.dataset.label;
  write(key,signature,{...stored,parts,labels});
  const apply=document.querySelector('#overlay form [type="submit"]');
  if(apply)apply.disabled=!parts.some(part=>String(part||'').trim());
 });
})();
