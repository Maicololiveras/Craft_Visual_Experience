/* Native bridge is reachable only from our own extension pages. */
function ownedPanel(sender) {
 return sender.id===api.runtime.id && sender.url===api.runtime.getURL('panel.html');
}
async function craftAction(msg,sender) {
 if(!ownedPanel(sender))throw Error('Abre el panel de Craft para esta acción');
 if(msg.type==='craft-session') {
  const result=await api.runtime.sendNativeMessage('dev.craft.visual',{type:'session'});
  if(!result?.ok)throw Error(result?.error||'Puente no disponible');
  await api.storage.local.set({craftSession:result.session});return result;
 }
 const {craftSession:s,activeReview:r,comments=[]}=await api.storage.local.get(['craftSession','activeReview','comments']);
 if(!s)throw Error('Conecta primero el proyecto');
 if(msg.type==='craft-select') {
  const d=s.directions.find(d=>d.id===msg.directionId);
  if(!d||!d.views.length)throw Error('Propuesta sin vistas');
  const previous=comments.filter(c=>c.projectId===s.projectId&&c.revision===s.revision&&c.status==='open');
  if(previous.length&&r?.directionId!==d.id)throw Error('Envía los comentarios pendientes antes de cambiar de propuesta');
  const next={projectId:s.projectId,revision:s.revision,directionId:d.id,viewId:d.views[0].id};
  await api.storage.local.set({activeReview:next});return {ok:true};
 }
 if(!r||r.projectId!==s.projectId||r.revision!==s.revision)throw Error('Selecciona una propuesta de la revisión actual');
 const d=s.directions.find(d=>d.id===r.directionId);
 if(msg.type==='craft-view') {
  const v=d.views.find(v=>v.id===msg.viewId);if(!v)throw Error('Vista desconocida');
  if(v.surface&&v.surface!=='browser') {
   const result=await api.runtime.sendNativeMessage('dev.craft.visual',{type:'capture',projectId:r.projectId,revision:r.revision,directionId:r.directionId,viewId:v.id});
   if(!result?.ok)throw Error(result?.error||'No se pudo capturar la vista');
   await api.storage.local.set({activeReview:{...r,viewId:v.id,native:true,capture:result}});return {ok:true};
  }
  const u=new URL(v.url);if(!['http:','https:'].includes(u.protocol))throw Error('Vista HTTP(S) requerida');
  const [tab]=await api.tabs.query({active:true,currentWindow:true});
  await api.tabs.update(tab.id,{url:u.href});
  await api.storage.local.set({activeReview:{...r,viewId:v.id,tabId:tab.id,native:false,capture:null}});return {ok:true};
 }
 if(msg.type==='craft-native-comment') {
  if(!r.native||!r.capture)throw Error('Captura la vista primero');
  if(typeof msg.text!=='string'||!msg.text.trim()||msg.text.length>4000)throw Error('Comentario inválido');
  if(comments.length>=20)throw Error('Exporta y vacía los comentarios antes de añadir más');
  comments.push({id:crypto.randomUUID(),projectId:r.projectId,revision:r.revision,directionId:r.directionId,viewId:r.viewId,text:msg.text.trim(),author:'user',status:'open',evidence:r.capture.artifact,evidenceSha256:r.capture.sha256,at:new Date().toISOString()});
  await api.storage.local.set({comments});return {ok:true};
 }
 if(msg.type==='craft-approve-findings') {
  const ids=msg.findingIds;
  if(!Array.isArray(ids)||!ids.length)throw Error('Selecciona hallazgos concretos');
  const result=await api.runtime.sendNativeMessage('dev.craft.visual',{type:'event',event:{id:msg.eventId,kind:'findings.approved',projectId:r.projectId,revision:r.revision,directionId:r.directionId,findingIds:ids,findingHashes:msg.findingHashes}});
  if(!result?.ok)throw Error(result?.error||'No se recibió confirmación');
  return result;
 }
 if(msg.type==='craft-submit') {
  if(!['feedback.submitted','implementation.requested'].includes(msg.kind))throw Error('Acción desconocida');
  const pending=comments.filter(c=>c.projectId===r.projectId&&c.directionId===r.directionId&&c.revision===r.revision&&c.status==='open');
  if(msg.kind==='feedback.submitted'&&!pending.length)throw Error('Añade un comentario');
  if(msg.kind==='implementation.requested'&&pending.length)throw Error('Envía primero los comentarios pendientes');
  const event={id:msg.eventId,kind:msg.kind,projectId:r.projectId,revision:r.revision,directionId:r.directionId,viewId:r.viewId,comments:pending.map(({screenshotDataUrl,...c})=>c)};
  const result=await api.runtime.sendNativeMessage('dev.craft.visual',{type:'event',event});
  if(!result?.ok)throw Error(result?.error||'No se recibió confirmación');
  const ids=new Set(pending.map(c=>c.id));
  await api.storage.local.set({comments:comments.map(c=>ids.has(c.id)?{...c,status:'submitted',eventId:event.id}:c)});
  return result;
 }
 throw Error('Acción desconocida');
}
