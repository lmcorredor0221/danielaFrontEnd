/* Deterministic, no-LLM guardrails for the teacher authoring questionnaire. */
(function(root){
 'use strict';
 const normalize=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
  .replace(/[¿?¡!,.;:]/g,' ').replace(/\s+/g,' ').trim();
 const helpPatterns=[
  /^no entiendo$/,
  /^no entiendo (?:las opciones|que (?:esperas|debo escribir|debo poner|significa|elegir|poner|se espera))$/,
  /^aqui que pongo$/,
  /^que pongo aqui$/,
  /^dame (?:un )?ejemplo(?: con mi taller)?$/,
  /^explicame(?: esto)?$/,
  /^ayuda$/
 ];
 function isHelpRequest(value){const text=normalize(value);return helpPatterns.some(pattern=>pattern.test(text));}
 function isContextualHelpRequest(value){const text=normalize(value);return /^(?:no entiendo|no se|explicame|me explicas|me puedes explicar|podrias explicar|puedes explicar|que esperas|que se espera|que debo|que pongo|que significa|para que|cual es el objetivo|guiame|orientame)\b/.test(text);}
 function numberAnswer(question,text){
  const id=question.k;
  if(id==='hintsPolicy'){
   const match=normalize(text).match(/^(?:\d{1,2}|.*\b(?:maximo|max|hasta)\s*(\d{1,2})\b.*)$/i);
   const number=match?Number(match[1]||text):Number.NaN;
   if(!Number.isInteger(number)||number<0||number>10)return {ok:false,error:'Indica explícitamente un máximo entero de 0 a 10 pistas; por ejemplo, “máximo 3”.'};
   return {ok:true,value:text,maxHints:number};
  }
  if(!/^\d{1,3}(?:\s*%)?$/.test(text))return {ok:false,error:'Escribe solo un número válido; puedes incluir el símbolo %.'};
  const number=Number(text.replace('%','').trim());
  const minimum=question.k==='weight'?0:0,maximum=question.k==='weight'?100:100;
  if(!Number.isInteger(number)||number<minimum||number>maximum)return {ok:false,error:`Indica un número entero entre ${minimum} y ${maximum}.`};
  return {ok:true,value:number};
 }
 function parseAnswer(question,input){
  const text=String(input||'').trim();
  if(!text)return {ok:false,error:'Escribe una respuesta o usa «Saltar».'};
  if(isHelpRequest(text))return {ok:false,help:true};
  if(question.kind==='number')return numberAnswer(question,text);
  if(question.k==='evalMode'){
   const value=normalize(text);
   const modes={'hibrida':'Híbrida','hibrido':'Híbrida','automatica':'Automática','automatico':'Automática','manual':'Manual'};
   return modes[value]?{ok:true,value:modes[value]}:{ok:false,error:'Elige Híbrida, Automática o Manual.'};
  }
  if(question.k==='hintGenerationMode'){
   const value=normalize(text);
   const modes={'docente':'TEACHER','estaticas del profesor':'TEACHER','daniela ia':'DANIELA_AI','ia':'DANIELA_AI','hibrido':'HYBRID','hibrida':'HYBRID'};
   return modes[value]?{ok:true,value:modes[value]}:{ok:false,error:'Elige Docente, Daniela IA o Híbrido.'};
  }
  if(question.k==='example'){
   const at=text.indexOf('|');
   if(at<1||!text.slice(0,at).trim()||!text.slice(at+1).trim())return {ok:false,error:'Usa el formato: pregunta | respuesta esperada.'};
   return {ok:true,value:{question:text.slice(0,at).trim(),answer:text.slice(at+1).trim()}};
  }
  return {ok:true,value:text};
 }
 root.AuthoringFlow=Object.freeze({isHelpRequest,isContextualHelpRequest,parseAnswer,normalize});
})(globalThis);
