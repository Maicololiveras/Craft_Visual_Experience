if(typeof importScripts==='function')importScripts('studio-worker.js');
const api=globalThis.browser||chrome;
let queue=Promise.resolve();
async function action(msg,sender){
 if(msg.type.startsWith('craft-'))return craftAction(msg,sender);
 if(msg.type!=='vf-save')return;
 if(!sender.tab||sender.id!==api.runtime.id)throw Error('Origen no permitido');
 const c=msg.comment;
 if(!c||typeof c.text!=='string'||!c.text.trim()||c.text.length>4000)throw Error('Comentario inválido');
 const tab=await api.tabs.get(sender.tab.id);
 if(!tab.active)throw Error('Vuelve a la pestaña original para guardar');
 const url=new URL(tab.url);if(!['http:','https:'].includes(url.protocol))throw Error('Solo páginas HTTP(S)');
 const data=await api.storage.local.get(['comments','activeReview','craftSession']);const comments=data.comments||[];
 if(comments.length>=20)throw Error('Exporta y vacía los 20 comentarios guardados antes de añadir más');
 const item={id:crypto.randomUUID(),screen:url.origin+url.pathname,revision:new Date().toISOString(),text:c.text.trim(),status:'open',anchor:c.anchor,viewport:c.viewport,scroll:c.scroll,selector:String(c.selector||'').slice(0,500),screenshotDataUrl:null,history:[]};
 const r=data.activeReview;
 if(r){
  const session=data.craftSession;
  const view=session?.directions.find(d=>d.id===r.directionId)?.views.find(v=>v.id===r.viewId);
  if(!view||r.revision!==session.revision||r.tabId!==tab.id||new URL(view.url).href!==new URL(tab.url).href)throw Error('Abre la vista desde el panel antes de comentar');
  Object.assign(item,r);
 }
 if(c.capture){item.screenshotDataUrl=await api.tabs.captureVisibleTab(tab.windowId,{format:'jpeg',quality:65});const check=await api.tabs.get(tab.id);if(!check.active)throw Error('Cambió la pestaña durante la captura; inténtalo otra vez')}
 item.history.push({at:item.revision,status:'open'});comments.push(item);
 await api.storage.local.set({comments});return {id:item.id};
}
api.runtime.onMessage.addListener((msg,sender,respond)=>{
 if(msg.type!=='vf-save'&&!msg.type?.startsWith('craft-'))return false;
 queue=queue.then(()=>action(msg,sender));queue.then(result=>respond({ok:true,...result}),error=>respond({ok:false,error:error.message}));queue=queue.catch(()=>{});return true;
});
