import {readFile,mkdir,writeFile,realpath} from 'node:fs/promises';
import {resolve,sep} from 'node:path';
import {createRequire} from 'node:module';
import {createHash,randomUUID} from 'node:crypto';

export function httpOrigin(value){
 const u=new URL(value);
 if(!['http:','https:'].includes(u.protocol)||u.username||u.password||u.hostname.includes('*'))throw Error('Only exact HTTP(S) origins without credentials are allowed');
 return u.origin;
}
export function previewOrigins(session){
 const origins=new Set();
 for(const d of session.directions||[])for(const item of [d,...(d.views||[])])for(const key of ['url','preview','runtimeUrl']){
  const value=item[key];if(!value||value.startsWith('data:image/'))continue;
  origins.add(httpOrigin(value));
 }
 return [...origins].sort();
}
export class BrowserSession {
 constructor(project,{onComment}={}){this.project=project;this.onComment=onComment;this.tail=Promise.resolve();this.closed=false;this.owner='agent';this.sequence=0}
 call(args){const next=this.tail.then(()=>{if(this.closed)throw Error('Browser manager is shutting down');return this.dispatch(args)});this.tail=next.catch(()=>{});return next}
 async dispatch(a={}){
  const action=a.action||'run';
  if(action==='close'){await this.close();return {open:false}}
  if(action==='open'){if(this.browser)throw Error('Close the current browser before opening another');await this.open(a);return this.inspect()}
  if(action==='run'){
   if(this.browser)throw Error('Use act on the open session, or close it before a headless run');
   await this.open({...a,mode:'headless'});
   try{return await this.steps(a.steps)}finally{await this.close()}
  }
  if(!this.browser)throw Error('Open a browser session first');
  await this.checkRevision();
  if(action==='inspect')return this.inspect(a);
  if(action==='capture'){const evidence=await this.capture();return {evidence,...(a.image?{_image:(await readFile(resolve(this.project,evidence.artifact))).toString('base64')}:{})}}
  if(action==='act'){if(this.owner==='human')throw Error('Human has control; wait for Resume agent in Craft');if(a.viewport)await this.page.setViewportSize(this.viewport(a.viewport));return this.steps(a.steps)}
  throw Error('Unknown browser action');
 }
 viewport(v={width:1280,height:900}){if(!Number.isInteger(v.width)||!Number.isInteger(v.height)||v.width<320||v.width>2560||v.height<320||v.height>1800)throw Error('Viewport outside supported bounds');return v}
 async open(a){
  if(!['visible','headless'].includes(a.mode||'visible'))throw Error('mode must be visible or headless');
  const viewport=this.viewport(a.viewport);
  this.session=JSON.parse(await readFile(resolve(this.project,'.craft/session.json'),'utf8'));
  this.direction=this.session.directions.find(d=>d.id===(a.directionId||this.session.workflow?.selectedDirection));
  if(!this.direction)throw Error('Unknown direction');
  this.views=(this.direction.views||[]).map(v=>({...v,url:a.target==='runtime'?(v.runtimeUrl||v.url):v.url})).filter(v=>v.url);
  if(!this.views.length&&this.direction.url)this.views=[{id:'direction-preview',title:this.direction.title,url:this.direction.url}];
  this.origins=new Set(this.views.map(v=>httpOrigin(v.url)));
  if(!this.origins.size)throw Error('Register an HTTP view before opening the browser');
  const require=createRequire(resolve(this.project,'package.json'));let chromium;
  try{({chromium}=require('playwright'))}catch{try{({chromium}=createRequire(import.meta.url)('playwright'))}catch{throw Error('Install playwright and its Chromium in the project or Craft package before opening Craft Browser')}}
  this.mode=a.mode||'visible';this.signals=[];this.tabs=new Map();this.owner=a.owner==='human'?'human':'agent';this.observation=null;
  try{
   // launch creates a temporary profile. No userDataDir, CDP attachment or storageState.
   this.browser=await chromium.launch({executablePath:process.env.CRAFT_CHROMIUM_PATH||undefined,headless:this.mode==='headless',slowMo:this.mode==='visible'?100:0});
   this.context=await this.browser.newContext({viewport,serviceWorkers:'block',acceptDownloads:false});
   await this.context.route('**/*',async route=>{
    let response;
    try{
     if(!this.origins.has(httpOrigin(route.request().url())))return await route.abort();
     // continue() can follow redirects without invoking this handler again.
     // Fetch one hop, validate Location BEFORE allowing Chromium to follow it.
     response=await route.fetch({maxRedirects:0,timeout:15000});
     if(response.status()>=300&&response.status()<400&&response.headers().location&&!this.origins.has(httpOrigin(new URL(response.headers().location,route.request().url()).href)))return await route.abort();
     await route.fulfill({response});
    }catch{await route.abort().catch(()=>{})}finally{await response?.dispose()}
   });
   if(typeof this.context.routeWebSocket!=='function')throw Error('Playwright 1.48+ is required');
   await this.context.routeWebSocket('**/*',socket=>{
    try{const u=new URL(socket.url());u.protocol=u.protocol==='wss:'?'https:':'http:';if(this.origins.has(httpOrigin(u.href)))return socket.connectToServer()}catch{}
    return socket.close();
   });
   await this.context.exposeBinding('__craftHuman',async({page,frame},message)=>{
    if(frame!==page.mainFrame()||!this.origins.has(httpOrigin(page.url())))throw Error('Unregistered review surface');
    if(message.kind==='control'){this.owner=message.owner==='agent'?'agent':'human';return {owner:this.owner}}
    if(message.kind==='comment'){
     await this.checkRevision();const view=this.views.find(v=>new URL(v.url).href===page.url());
     if(!view||!this.onComment)throw Error('Open a registered review view with Studio to comment');
     if(typeof message.text!=='string'||!message.text.trim()||message.text.length>4000)throw Error('Invalid comment');
     return this.onComment({revision:this.session.revision,directionId:this.direction.id,viewId:view.id,text:message.text,anchor:message.anchor});
    }
   });
   await this.context.addInitScript(browserReviewOverlay);
   this.context.on('page',page=>this.track(page));
   this.page=await this.context.newPage();
   await this.navigate(a.viewId||this.views[0].id);
  }catch(e){await this.close();throw e}
 }
 async checkRevision(){const s=JSON.parse(await readFile(resolve(this.project,'.craft/session.json'),'utf8'));if(s.projectId!==this.session.projectId||s.revision!==this.session.revision||JSON.stringify(s.directions)!==JSON.stringify(this.session.directions)){await this.close();throw Error('Review changed; reopen the browser for the current revision')}}
 async navigate(id){
  const v=this.views.find(v=>v.id===id);if(!v)throw Error('Unknown HTTP view');
  try{await this.page.goto(v.url,{waitUntil:'domcontentloaded',timeout:15000})}catch(e){
   // A denied navigation can commit Chromium's error document just after goto rejects.
   // Recover once to the explicitly registered view, never to the blocked destination.
   if(!e.message.includes('interrupted by another navigation to "chrome-error://'))throw e;
   const interrupted=this.page;this.page=await this.context.newPage();await interrupted.close();
   await this.page.goto(v.url,{waitUntil:'domcontentloaded',timeout:15000});
  }
  this.view=v;
 }
 track(page){
  if(this.tabs.size>=8){void page.close();return}
  const id='tab-'+(++this.sequence);this.tabs.set(id,page);
  page.on('close',()=>{this.tabs.delete(id);if(this.page===page)this.page=[...this.tabs.values()][0]||null});
  const signal=(kind,message)=>{this.signals.push({kind,message:message.slice(0,600)});this.signals=this.signals.slice(-20)};
  page.on('pageerror',e=>signal('pageerror',e.message));
  page.on('console',e=>{if(['error','warning'].includes(e.type()))signal('console.'+e.type(),e.text())});
  page.on('requestfailed',r=>signal('requestfailed',r.url()+' '+r.failure()?.errorText));
  page.on('response',r=>{if(r.status()>=400)signal('http',r.status()+' '+r.url())});
  page.on('dialog',d=>{if(this.owner==='human'&&d.type()==='prompt')return;void d.dismiss().catch(()=>{})});
 }
 setControl(owner){if(!['agent','human'].includes(owner))throw Error('Invalid control owner');this.owner=owner;return {owner}}
 async inspect(a={}){
  if(!this.page||this.page.isClosed())throw Error('Browser window was closed; close the session and reopen');
  const url=this.page.url();if(!this.origins.has(httpOrigin(url)))throw Error('Current page is outside registered origins');
  const limit=a.detail==='full'?12000:2500;
  const snapshot=await this.page.evaluate(limit=>{
   const key='__craftObservation';if(!window[key])window[key]={prefix:crypto.randomUUID().slice(0,8),next:0};const state=window[key];
   const elements=[];
   for(const el of document.querySelectorAll('button,a[href],input,select,textarea,[role],[tabindex]')){
    if(el.closest('[data-craft-overlay]')||!el.getClientRects().length||getComputedStyle(el).visibility==='hidden')continue;
    if(elements.length>=80)break;
    if(!el.dataset.craftRef)el.dataset.craftRef=state.prefix+'-'+(++state.next);
    const implicit={BUTTON:'button',A:'link',SELECT:'combobox',TEXTAREA:'textbox',INPUT:el.type==='checkbox'?'checkbox':el.type==='radio'?'radio':el.type==='password'?'password':'textbox'};
    const label=el.getAttribute('aria-labelledby')?.split(/\s+/).map(id=>document.getElementById(id)?.textContent||'').join(' ');
    elements.push({ref:el.dataset.craftRef,role:el.getAttribute('role')||implicit[el.tagName]||el.tagName.toLowerCase(),name:(el.getAttribute('aria-label')||label||el.labels?.[0]?.textContent||el.innerText||el.getAttribute('placeholder')||'').trim().slice(0,100),disabled:!!el.disabled,filled:el.tagName==='INPUT'&&el.type!=='password'?!!el.value:undefined,checked:el.checked,pressed:el.getAttribute('aria-pressed')||undefined});
   }
   return {dom:(document.body.innerText||'').replace(/\s+/g,' ').trim().slice(0,limit),elements};
  },limit);
  const tabs=[...this.tabs].map(([id,p])=>({id,url:p.url(),active:p===this.page}));
  const data={url,viewport:this.page.viewportSize(),title:await this.page.title(),...snapshot,tabs,signals:this.signals};
  const observation=createHash('sha256').update(JSON.stringify(data)).digest('hex').slice(0,16);
  if(a.since===observation)return {open:true,owner:this.owner,observation,unchanged:true};
  return {open:true,mode:this.mode,owner:this.owner,observation,...data};
 }
 target(step){
  if(step.ref){if(!/^[a-f0-9]{8}-[0-9]+$/.test(step.ref))throw Error('Invalid element reference');return this.page.locator('[data-craft-ref="'+step.ref+'"]')}
  if(step.role&&typeof step.name==='string')return this.page.getByRole(step.role,{name:step.name,exact:true});
  if(typeof step.selector!=='string'||!step.selector||step.selector.length>500)throw Error('Use ref or role/name from inspect, or a bounded selector');
  if(step.selector.includes('data-craft-overlay'))throw Error('Review controls are for the human');
  return this.page.locator(step.selector);
 }
 async steps(steps){
  if(!Array.isArray(steps)||!steps.length||steps.length>30)throw Error('Use 1–30 steps');
  const evidence=[];
  for(const s of steps){
   if(this.owner==='human')throw Error('Human took control; remaining actions stopped');
   await this.checkRevision();
   switch(s.action){
    case 'view':await this.navigate(s.viewId);break;
    case 'click':await this.target(s).click({timeout:5000});break;
    case 'fill':if(typeof s.text!=='string'||s.text.length>2000)throw Error('Invalid text');await this.target(s).fill(s.text,{timeout:5000});break;
    case 'select':await this.target(s).selectOption(String(s.value).slice(0,500));break;
    case 'check':await this.target(s).setChecked(s.checked!==false);break;
    case 'scroll':await this.page.mouse.wheel(0,Math.max(-2000,Math.min(2000,Number(s.y)||500)));break;
    case 'reload':await this.page.reload({waitUntil:'domcontentloaded'});break;
    case 'back':await this.page.goBack({waitUntil:'domcontentloaded'});break;
    case 'forward':await this.page.goForward({waitUntil:'domcontentloaded'});break;
    case 'tab':if(!this.tabs.has(s.tabId))throw Error('Unknown tab');this.page=this.tabs.get(s.tabId);await this.page.bringToFront();break;
    case 'new-tab':if(this.tabs.size>=8)throw Error('Maximum eight tabs');this.page=await this.context.newPage();await this.navigate(s.viewId);break;
    case 'close-tab':await this.page.close();break;
    case 'key':if(!['Tab','Enter','Escape','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(s.key))throw Error('Unsupported key');await this.page.keyboard.press(s.key);break;
    case 'expect-text':if(typeof s.text!=='string'||s.text.length>2000||!(await this.target(s).innerText({timeout:5000})).includes(s.text))throw Error('Text expectation failed');break;
    case 'capture':evidence.push(await this.capture());break;
    default:throw Error('Unsupported action');
   }
  }
  return {...await this.inspect(),evidence};
 }
 async capture(){
  const view=this.views.find(v=>new URL(v.url).href===this.page.url());if(!view)throw Error('Register/open the current view before capturing');
  const out=resolve(this.project,'.codegraft/evidence');await mkdir(out,{recursive:true});if(!(await realpath(out)).startsWith(this.project+sep))throw Error('Evidence directory outside project');
  const id=randomUUID(),bytes=await this.page.screenshot({fullPage:false,style:'[data-craft-overlay]{visibility:hidden!important}'});
  const record={schema:'codegraft.evidence.v1',id,projectId:this.session.projectId,revision:this.session.revision,directionId:this.direction.id,viewId:view.id,surface:'browser',artifact:'.codegraft/evidence/'+id+'.png',sha256:createHash('sha256').update(bytes).digest('hex'),at:new Date().toISOString(),signals:this.signals};
  await writeFile(resolve(out,id+'.png'),bytes);await writeFile(resolve(out,id+'.json'),JSON.stringify(record,null,2));return record;
 }
 async close(){const browser=this.browser;this.browser=null;this.page=null;this.context=null;if(browser)await browser.close();this.tabs?.clear()}
 async shutdown(){this.closed=true;await this.tail;await this.close()}
}

// Fixed review controls run only in the temporary browser; no site scripts are supplied by the model.
function browserReviewOverlay(){
 if(window!==top)return;
 addEventListener('DOMContentLoaded',()=>{
  const root=document.createElement('div');root.dataset.craftOverlay='';const shadow=root.attachShadow({mode:'open'});
  shadow.innerHTML='<style>:host{all:initial;position:fixed;bottom:12px;right:12px;z-index:2147483647}div{display:flex;gap:6px;background:#182b24;padding:9px;border-radius:12px;box-shadow:0 4px 20px #0004;font:12px system-ui}button{font:inherit;padding:8px;border:0;border-radius:6px;cursor:pointer}span{color:white;padding:8px}</style><div><span>Craft</span><button id="take">Tomar control</button><button id="resume">Seguir agente</button><button id="comment">Comentar elemento</button><span id="status"></span></div>';
  document.documentElement.append(root);let commenting=false;
  const status=t=>shadow.getElementById('status').textContent=t;
  shadow.getElementById('take').onclick=async()=>{await window.__craftHuman({kind:'control',owner:'human'});status('Tu turno')};
  shadow.getElementById('resume').onclick=async()=>{commenting=false;await window.__craftHuman({kind:'control',owner:'agent'});status('Agente')};
  shadow.getElementById('comment').onclick=async()=>{await window.__craftHuman({kind:'control',owner:'human'});commenting=true;status('Señala un elemento')};
  addEventListener('click',async e=>{
   if(!commenting||e.composedPath().includes(root))return;e.preventDefault();e.stopImmediatePropagation();commenting=false;
   const el=e.target,rect=el.getBoundingClientRect();const text=prompt('¿Qué quieres cambiar aquí?');if(!text)return;
   try{await window.__craftHuman({kind:'comment',text,anchor:{elementId:el.dataset.craftId||el.id||null,text:(el.innerText||el.getAttribute('aria-label')||'').slice(0,160),x:e.clientX/innerWidth,y:e.clientY/innerHeight,rect:{x:rect.x,y:rect.y,width:rect.width,height:rect.height},viewport:{width:innerWidth,height:innerHeight}}});status('Borrador en Studio')}catch(err){status(err.message)}
  },true);
 });
}
