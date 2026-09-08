const api=globalThis.browser||chrome;const status=document.getElementById('status');
async function count(){const {comments=[]}=await api.storage.local.get('comments');status.textContent=comments.length+' comentarios guardados (máximo 20).'}count();
document.getElementById('start').onclick=async()=>{try{const [tab]=await api.tabs.query({active:true,currentWindow:true});if(!/^https?:/.test(tab?.url||''))throw Error('Abre una página web HTTP(S); las páginas internas del navegador no admiten anotaciones.');await api.scripting.executeScript({target:{tabId:tab.id},files:['content.js']});window.close()}catch(e){status.textContent=e.message}};
document.getElementById('export').onclick=async()=>{try{const {comments=[]}=await api.storage.local.get('comments');if(!comments.length){status.textContent='No hay comentarios para exportar.';return}const json=JSON.stringify({version:1,source:'visual-feedback-extension',comments},null,2);const url=URL.createObjectURL(new Blob([json],{type:'application/json'}));await api.downloads.download({url,filename:'visual-feedback-'+Date.now()+'.json',saveAs:true});setTimeout(()=>URL.revokeObjectURL(url),10000);status.textContent='Exportado. Adjunta el JSON a tu agente para incorporar los comentarios.'}catch(e){status.textContent=e.message}};
document.getElementById('clear').onclick=async()=>{if(confirm('¿Vaciar los comentarios locales? Exporta primero los que quieras conservar.')){await api.storage.local.set({comments:[]});count()}};

 document.getElementById('debug').onclick=async()=>{try{
  const [tab]=await api.tabs.query({active:true,currentWindow:true});if(!/^https?:/.test(tab?.url||''))throw Error('Abre una página HTTP(S).');
  const [result]=await api.scripting.executeScript({target:{tabId:tab.id},func:()=>{
   const visible=e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0};
   const controls=[...document.querySelectorAll('button,a[href],input,select,textarea')].filter(visible);
   const url=new URL(location.href);
   return {at:new Date().toISOString(),url:url.origin+url.pathname,viewport:{width:innerWidth,height:innerHeight},scope:'DOM heuristics; not console/network/native testing',horizontalOverflow:document.documentElement.scrollWidth>innerWidth+1,signals:controls.map(e=>{const r=e.getBoundingClientRect();const label=e.getAttribute('aria-label')||e.getAttribute('aria-labelledby')||e.innerText||e.getAttribute('title')||(e.labels&&[...e.labels].map(l=>l.textContent).join(''));const findings=[];if(!label?.trim())findings.push('Revisar nombre accesible');if(r.width<24||r.height<24)findings.push('Revisar tamaño objetivo/excepciones');return {tag:e.tagName,id:e.id,bounds:{x:r.x,y:r.y,width:r.width,height:r.height},findings}}).filter(e=>e.findings.length)};
  }});
  const url=URL.createObjectURL(new Blob([JSON.stringify(result.result,null,2)],{type:'application/json'}));await api.downloads.download({url,filename:'visual-debug-'+Date.now()+'.json',saveAs:true});setTimeout(()=>URL.revokeObjectURL(url),10000);status.textContent='Diagnóstico exportado. Son señales para revisar, no errores confirmados.';
 }catch(e){status.textContent=e.message}};

document.getElementById('studio').onclick=async()=>{try{const w=await api.windows.getCurrent();await api.sidePanel.open({windowId:w.id});window.close()}catch(e){status.textContent=e.message}};
