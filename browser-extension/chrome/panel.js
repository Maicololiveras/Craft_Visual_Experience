const api=globalThis.browser||chrome;
const $=id=>document.getElementById(id);
let session,review,comments=[],showChoices=false;
const note=t=>$('status').textContent=t;
function node(tag,text,cls){const n=document.createElement(tag);n.textContent=text;if(cls)n.className=cls;return n}
async function request(type,extra={}){const r=await api.runtime.sendMessage({type,...extra});if(!r?.ok)throw Error(r?.error||'Sin respuesta');return r}
function guard(fn){return async()=>{try{note('');await fn()}catch(e){note(e.message)}}}
async function load(){const d=await api.storage.local.get(['craftSession','activeReview','comments']);session=d.craftSession;review=d.activeReview;comments=d.comments||[];render()}
function render(){
 $('project').textContent=session?session.title+' · '+session.revision:'Tu próximo proyecto';
 const chosen=session?.directions.find(d=>d.id===review?.directionId);
 const editing=chosen&&review.revision===session.revision&&!showChoices;
 $('explore').hidden=!!editing;$('editor').hidden=!editing;
 for(const id of ['step1','step2','step3','step4'])$(id).removeAttribute('aria-current');
 const stage=session?.workflow?.stage;const step=stage==='design_approved'||stage==='implementation_spec_ready'?'step3':stage==='implementing'||stage==='validating'||stage==='completed'?'step4':editing?'step2':'step1';$(step).setAttribute('aria-current','step');
 $('empty').hidden=!!session;$('directions').replaceChildren();
 for(const [i,d] of (session?.directions||[]).entries()){
  const card=node('article','','direction');
  if(d.preview){const img=document.createElement('img');const u=new URL(d.preview);if(['http:','https:'].includes(u.protocol)){img.src=u.href;img.alt='Previsualización de '+d.title;card.append(img)}}
  card.append(node('span','DIRECCIÓN 0'+(i+1),'eyebrow'),node('h2',d.title),node('p',d.description),node('small',d.tradeoff));
  const choose=node('button','Elegir esta dirección →','primary');choose.onclick=guard(async()=>{await request('craft-select',{directionId:d.id,eventId:crypto.randomUUID()});showChoices=false;await request('craft-session');await load()});card.append(choose);$('directions').append(card);
 }
 if(!editing)return;
 $('directionTitle').textContent=chosen.title;$('views').replaceChildren();
 $('reviewLead').textContent=chosen.views.length?'Compara todas las vistas y estados. Comenta lo que quieras iterar o aprueba la revisión completa.':'Dirección guardada. El agente ya puede generar el mapa completo de vistas con el binario.';
 for(const v of chosen.views){const b=node('button',v.title);b.setAttribute('aria-pressed',String(v.id===review.viewId));b.onclick=guard(async()=>{await request('craft-view',{viewId:v.id});await load();note(review.native?'Vista capturada. Puedes revisarla y comentar.':'Vista abierta. Ya puedes señalar un elemento.')});$('views').append(b)}
 const selected=chosen.views.find(v=>v.id===review.viewId);const embedded=!!review.native||!!review.card;
 $('annotate').hidden=embedded||!selected;$('nativePreview').hidden=!embedded;
 if(embedded){const preview=review.capture?.preview||selected?.preview;$('nativeImage').hidden=!preview;if(preview)$('nativeImage').src=preview;const terminal=review.capture?.textPreview||selected?.textPreview||'';$('nativeTerminal').textContent=terminal;$('nativeTerminal').hidden=!terminal;$('nativeArtifact').textContent=review.capture?.artifact||''}
 $('findings').replaceChildren();
 const findings=(session.agentFindings||[]).filter(f=>f.directionId===chosen.id&&f.revision===session.revision);
 $('approve').hidden=!findings.length;
 if(!findings.length)$('findings').append(node('p','Sin hallazgos en esta revisión. Conectar proyecto actualiza la lista.','lead'));
 for(const f of findings){
  const item=node('article','','comment');const label=node('label');const check=document.createElement('input');check.type='checkbox';check.value=f.id;check.dataset.hash=f.contentSha256;check.disabled=f.status==='approved';label.append(check,document.createTextNode(' '+f.text));item.append(label,node('small','Agente · '+f.viewId+' · '+f.status));
  if(f.preview?.startsWith('data:image/jpeg;base64,')){const img=document.createElement('img');img.src=f.preview;img.alt='Evidencia del hallazgo: '+f.text;img.style.width='100%';item.append(img)}
  if(f.textPreview)item.append(node('pre',f.textPreview,'terminal'));
  item.append(node('small',f.evidence+' · SHA '+f.evidenceSha256?.slice(0,12)));$('findings').append(item);
 }
 const scoped=comments.filter(c=>c.projectId===session.projectId&&c.revision===session.revision&&c.directionId===chosen.id);
 $('count').textContent='· '+scoped.length;$('comments').replaceChildren();
 if(!scoped.length)$('comments').append(node('p','Todavía no hay comentarios. Abre una vista para empezar.','lead'));
 for(const c of scoped){const item=node('article','','comment');item.append(node('small',(chosen.views.find(v=>v.id===c.viewId)?.title||c.viewId)+' · '+(c.status==='submitted'?'Enviado':'Pendiente')),node('p',c.text));$('comments').append(item)}
 $('submit').disabled=!scoped.some(c=>c.status==='open');$('continue').disabled=!chosen.views.length||scoped.some(c=>c.status==='open')||stage==='changes_requested';
}
$('connect').onclick=guard(async()=>{await request('craft-session');showChoices=false;await load();note('Proyecto conectado.')});
$('back').onclick=()=>{showChoices=true;render()};
$('annotate').onclick=guard(async()=>{const [tab]=await api.tabs.query({active:true,currentWindow:true});if(tab.id!==review?.tabId)throw Error('Abre una vista con su botón antes de comentar');await api.scripting.executeScript({target:{tabId:tab.id},files:['content.js']})});
async function send(kind){
 const button=$(kind==='feedback.submitted'?'submit':'continue');button.disabled=true;
 const key=[session.projectId,session.revision,review.directionId,kind,comments.filter(c=>c.status==='open').map(c=>c.id).join(',')].join('|');
 const {craftRetry}=await api.storage.local.get('craftRetry');
 const eventId=craftRetry?.key===key?craftRetry.id:crypto.randomUUID();
 await api.storage.local.set({craftRetry:{key,id:eventId}});
 try{await request('craft-submit',{kind,eventId});await load();note('Guardado para el agente. Pi lo recibe si /craft-listen está activo.')}finally{render()}
}
$('submit').onclick=guard(()=>send('feedback.submitted'));
$('continue').onclick=guard(()=>send('design.approved'));
api.storage.onChanged.addListener(()=>load().catch(e=>note(e.message)));
load().catch(e=>note(e.message));

$('approve').onclick=guard(async()=>{
 const findingIds=[...document.querySelectorAll('#findings input:checked')].map(n=>n.value);
 const findingHashes=Object.fromEntries([...document.querySelectorAll('#findings input:checked')].map(n=>[n.value,n.dataset.hash]));
 await request('craft-approve-findings',{findingIds,findingHashes,eventId:crypto.randomUUID()});
 await request('craft-session');await load();note('Aprobación guardada. El agente puede implementar estos hallazgos con /craft-listen activo.');
});

$('nativeSave').onclick=guard(async()=>{await request('craft-native-comment',{text:$('nativeText').value});$('nativeText').value='';await load();note('Comentario guardado. Envía la revisión cuando esté lista.')});

$('sharedStudio').onclick=guard(()=>request('craft-open-studio'));
