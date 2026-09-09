const {design,direction,screens}=spec;
const screen=spec.bundle?(screens.find(v=>v.id===decodeURIComponent(location.hash.slice(1)))||spec.screen):spec.screen;
const $=id=>document.getElementById(id);let reviewMode='interact',selected=null,drag=null,inline=null,zoom=0;
$('drawing').innerHTML=spec.markup[screen.id]||spec.markup[spec.screen.id];
function fit(){const scale=zoom||Math.min(1,$('drawing').clientWidth/screen.scene.width);$('sceneRoot').style.transform='scale('+scale+')';$('drawing').style.height=screen.scene.height*scale+'px';positionHandle()}new ResizeObserver(fit).observe($('drawing'));fit();
const effective=n=>({...n.style,...screen.elements?.[n.id]});
const nodeFor=id=>screen.scene.nodes.find(n=>n.id===id);
function reportLayers(){parent.postMessage({type:'craft.layers',viewId:screen.id,layers:screen.scene.nodes.map(n=>({id:n.id,parent:n.parent||'',type:n.type,name:n.name,text:effective(n).text??n.text??'',properties:effective(n)}))},'*')}
function positionHandle(){const handle=$('resizeHandle'),el=selected&&$(selected);if(!handle||!el)return;const r=el.getBoundingClientRect();handle.style.left=(r.right+scrollX-7)+'px';handle.style.top=(r.bottom+scrollY-7)+'px';handle.hidden=reviewMode!=='edit'||effective(nodeFor(selected)).locked||getComputedStyle(el).display==='none'}
function report(id){const n=nodeFor(id),el=$(id);if(!n||!el)return;selected=id;document.querySelectorAll('.selected-anchor').forEach(e=>e.classList.remove('selected-anchor'));el.classList.add('selected-anchor');if(!$('resizeHandle')){const h=document.createElement('div');h.id='resizeHandle';h.setAttribute('aria-label','Redimensionar componente');document.body.append(h)}positionHandle();const r=el.getBoundingClientRect(),p=effective(n);parent.postMessage({type:'craft.element',anchor:{elementId:id,text:p.text??n.text??'',x:Math.max(0,Math.min(1,r.x/innerWidth)),y:Math.max(0,Math.min(1,r.y/innerHeight))},properties:p,computed:{fontSize:p.fontSize||20,padding:p.padding||0,radius:p.radius||0}},'*')}
function apply(id,p){const n=nodeFor(id),el=$(id);if(!n||!el)return;screen.elements??={};screen.elements[id]={...screen.elements[id],...p};const keys={x:'left',y:'top',width:'width',height:'height',fontSize:'fontSize',padding:'padding',radius:'borderRadius'};for(const [k,css]of Object.entries(keys))if(p[k]!==undefined)el.style[css]=p[k]+'px';for(const k of ['color','background','fontFamily','fontWeight'])if(p[k]!==undefined)el.style[k]=p[k];if(p.opacity!==undefined)el.style.opacity=p.opacity/100;if(p.order!==undefined)el.style.zIndex=p.order;if(p.hidden!==undefined)el.style.display=p.hidden?'none':'';if(p.text!==undefined){if(n.type==='image')el.alt=p.text;else if(n.type==='input'){el.placeholder=p.text;el.setAttribute('aria-label',p.text)}else if(n.type==='text'||n.type==='button')el.textContent=p.text}positionHandle()}
function navigate(id){if(!screens.some(v=>v.id===id))return;if(parent!==window&&location.href.startsWith('about:srcdoc')){parent.postMessage({type:'craft.navigate',viewId:id},'*')}else location.href=spec.bundle?'#'+id:id+'.html'}
for(const v of screens){const a=document.createElement('a');a.href=spec.bundle?'#'+v.id:v.id+'.html';a.textContent=v.title;a.onclick=e=>{e.preventDefault();navigate(v.id)};$('nav').append(a)}if(spec.bundle)addEventListener('hashchange',()=>location.reload());
$('form').onsubmit=e=>{e.preventDefault();$('notice').textContent='Guardado: '+new FormData(e.target).get('name');$('dialog').close();e.target.reset()};$('cancel').onclick=()=>$('dialog').close();
addEventListener('message',e=>{if(e.source!==parent)return;const m=e.data;if(m?.type==='craft.zoom'){zoom=Number.isFinite(m.scale)?Math.max(0,Math.min(2,m.scale)):0;fit()}if(m?.type==='craft.mode'){reviewMode=m.mode;document.body.dataset.craftMode=reviewMode;reportLayers();positionHandle()}if(m?.type==='craft.properties'&&reviewMode==='edit')apply(m.elementId,m.properties);if(m?.type==='craft.select'&&reviewMode==='edit')report(m.elementId)});
addEventListener('pointerdown',e=>{const resizing=e.target.id==='resizeHandle';const el=resizing?$(selected):e.target.closest('[data-craft-id]');if(!el||reviewMode!=='edit'||e.target.id==='inlineText')return;e.preventDefault();report(el.id);const p=effective(nodeFor(el.id));if(p.locked)return;const scale=$('sceneRoot').getBoundingClientRect().width/screen.scene.width;drag={id:el.id,x:e.clientX,y:e.clientY,startX:p.x||0,startY:p.y||0,startWidth:p.width||200,startHeight:p.height||60,resizing,scale};el.setPointerCapture(e.pointerId)});
addEventListener('pointermove',e=>{if(!drag)return;const grid=e.altKey?1:4;if(drag.resizing){apply(drag.id,{width:Math.max(1,Math.round((drag.startWidth+(e.clientX-drag.x)/drag.scale)/grid)*grid),height:Math.max(1,Math.round((drag.startHeight+(e.clientY-drag.y)/drag.scale)/grid)*grid)});return}const x=Math.round((drag.startX+(e.clientX-drag.x)/drag.scale)/grid)*grid,y=Math.round((drag.startY+(e.clientY-drag.y)/drag.scale)/grid)*grid;apply(drag.id,{x,y})});
addEventListener('pointerup',e=>{if(!drag)return;const old=drag;drag=null;if(Math.abs(e.clientX-old.x)+Math.abs(e.clientY-old.y)<3)return;const p=effective(nodeFor(old.id));parent.postMessage({type:'craft.transform',elementId:old.id,properties:old.resizing?{width:p.width,height:p.height}:{x:p.x,y:p.y}},'*');reportLayers()});
addEventListener('dblclick',e=>{const el=e.target.closest('[data-craft-id]'),n=el&&nodeFor(el.id);if(reviewMode!=='edit'||!n||!['text','button'].includes(n.type)||effective(n).locked)return;e.preventDefault();inline?.remove();const r=el.getBoundingClientRect();inline=document.createElement('textarea');inline.id='inlineText';inline.value=effective(n).text??n.text;inline.style.left=Math.max(0,r.left)+'px';inline.style.top=Math.max(0,r.top)+'px';document.body.append(inline);inline.focus();inline.select();let done=false;const finish=save=>{if(done)return;done=true;const text=inline.value;inline.remove();inline=null;if(save){apply(n.id,{text});parent.postMessage({type:'craft.transform',elementId:n.id,properties:{text}},'*');reportLayers()}};inline.onblur=()=>finish(true);inline.onkeydown=e=>{if(e.key==='Escape')finish(false);if(e.key==='Enter'&&(e.ctrlKey||e.metaKey))finish(true)}});
addEventListener('click',e=>{const el=e.target.closest('[data-craft-id]');if(!el)return;if(reviewMode==='edit'){e.preventDefault();return}if(reviewMode==='comment'){e.preventDefault();const r=el.getBoundingClientRect();parent.postMessage({type:'craft.anchor',viewId:screen.id,anchor:{elementId:el.id,text:effective(nodeFor(el.id)).text??nodeFor(el.id).text??'',x:Math.max(0,Math.min(1,e.clientX/innerWidth)),y:Math.max(0,Math.min(1,e.clientY/innerHeight)),rect:{x:r.x,y:r.y,width:r.width,height:r.height}}},'*');return}if(el.dataset.nodeType==='button'){if(el.dataset.target)navigate(el.dataset.target);else $('dialog').showModal()}});
addEventListener('keydown',e=>{if(reviewMode!=='edit'||!selected||e.target.matches('input,textarea'))return;const n=nodeFor(selected),p=effective(n);if(p.locked)return;let patch;if(e.key==='Delete'||e.key==='Backspace')patch={hidden:true};if(e.key.startsWith('Arrow')){const step=e.shiftKey?10:1;patch={x:(p.x||0)+(e.key==='ArrowRight'?step:e.key==='ArrowLeft'?-step:0),y:(p.y||0)+(e.key==='ArrowDown'?step:e.key==='ArrowUp'?-step:0)}}if(patch){e.preventDefault();apply(selected,patch);parent.postMessage({type:'craft.transform',elementId:selected,properties:patch},'*');reportLayers()}});
if(parent!==window){parent.postMessage({type:'craft.view',viewId:screen.id},'*');reportLayers()}

addEventListener('scroll',positionHandle,true);addEventListener('pointercancel',()=>{if(drag){const old=drag;drag=null;apply(old.id,{x:old.startX,y:old.startY,width:old.startWidth,height:old.startHeight})}});

// Measure browser typography locally. No model call or screenshot is required.
let layoutTimer;
function scheduleLayout(){clearTimeout(layoutTimer);layoutTimer=setTimeout(()=>{if(reviewMode==='edit')parent.postMessage({type:'craft.layout',viewId:screen.id,issues:measureLayout().issues},'*')},120)}
function measureLayout(){
 layoutObserver.disconnect();
 const scale=$('sceneRoot').getBoundingClientRect().width/screen.scene.width||1,boxes=[],issues=[];
 for(const n of screen.scene.nodes){
  if(!['text','button','input','image'].includes(n.type))continue;
  const el=$(n.id),p=effective(n);if(!el||!el.getClientRects().length||p.hidden)continue;
  const r=el.getBoundingClientRect();let height=r.height/scale,needed=height,visual=r;
  if(['text','button'].includes(n.type)){
   const clone=el.cloneNode(true);clone.removeAttribute('id');clone.removeAttribute('data-craft-id');clone.classList.remove('selected-anchor');Object.assign(clone.style,{height:'auto',minHeight:'0',maxHeight:'none',visibility:'hidden',pointerEvents:'none'});el.parentElement.append(clone);needed=Math.ceil(clone.getBoundingClientRect().height/scale);clone.remove();
   if(needed>height+1)issues.push({kind:'overflow',id:n.id,height:needed});
   const range=document.createRange();range.selectNodeContents(el);const glyph=range.getBoundingClientRect();if(glyph.width&&glyph.height)visual=glyph;
  }
  boxes.push({id:n.id,parent:n.parent||'',n,p,x:p.x||0,y:p.y||0,width:r.width/scale,height:Math.max(height,needed),needed,visual});
 }
 for(let i=0;i<boxes.length;i++)for(let j=i+1;j<boxes.length;j++){
  const a=boxes[i],b=boxes[j];if(a.parent!==b.parent)continue;
  const x=Math.min(a.visual.right,b.visual.right)-Math.max(a.visual.left,b.visual.left),y=Math.min(a.visual.bottom,b.visual.bottom)-Math.max(a.visual.top,b.visual.top);
  if(x>2*scale&&y>2*scale)issues.push({kind:'overlap',id:a.id,other:b.id});
 }
 layoutObserver.observe($('sceneRoot'),layoutObservation);return {boxes,issues:issues.slice(0,100)};
}
function layoutChanges(action,id){
 const {boxes}=measureLayout(),n=nodeFor(id);if(!n)return [];
 const selectedBox=boxes.find(b=>b.id===id);
 if(action==='fit')return selectedBox&&!effective(n).locked&&['text','button'].includes(n.type)&&selectedBox.needed<=8000?[{id,properties:{height:Math.max(1,selectedBox.needed)}}]:[];
 if(action!=='reflow')return [];
 const group=n.type==='group'?n.id:n.parent||'',siblings=boxes.filter(b=>b.parent===group).sort((a,b)=>a.y-b.y||a.x-b.x),placed=[],changes=[];
 for(const b of siblings){
  const overrides=screen.elements?.[b.id]||{},pinned=b.p.locked||b.n.manual||overrides.x!==undefined||overrides.y!==undefined;let y=b.y;
  if(!pinned)for(const prev of placed)if(Math.min(b.x+b.width,prev.x+prev.width)>Math.max(b.x,prev.x))y=Math.max(y,prev.y+prev.height+16);
  if(!pinned&&y!==b.y&&y<=8000)changes.push({id:b.id,properties:{y}});else y=b.y;
  placed.push({...b,y});
 }
 return changes;
}
addEventListener('message',e=>{if(e.source!==parent)return;if(['craft.properties','craft.mode','craft.zoom'].includes(e.data?.type))scheduleLayout();if(e.data?.type==='craft.layoutAction'&&reviewMode==='edit')parent.postMessage({type:'craft.layoutEdits',viewId:screen.id,changes:layoutChanges(e.data.action,e.data.elementId)},'*')});
const layoutObservation={subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['style']},layoutObserver=new MutationObserver(scheduleLayout);layoutObserver.observe($('sceneRoot'),layoutObservation);
document.fonts.ready.then(scheduleLayout);
