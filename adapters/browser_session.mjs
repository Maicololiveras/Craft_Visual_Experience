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
 for(const d of session.directions||[])for(const item of [d,...(d.views||[])])for(const key of ['url','preview']){
  const value=item[key];if(!value||value.startsWith('data:image/'))continue;
  origins.add(httpOrigin(value));
 }
 return [...origins].sort();
}
export class BrowserSession {
 constructor(project){this.project=project;this.tail=Promise.resolve();this.closed=false}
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
  if(action==='inspect')return this.inspect();
  if(action==='act'){if(a.viewport)await this.page.setViewportSize(this.viewport(a.viewport));return this.steps(a.steps)}
  throw Error('Unknown browser action');
 }
 viewport(v={width:1280,height:900}){if(!Number.isInteger(v.width)||!Number.isInteger(v.height)||v.width<320||v.width>2560||v.height<320||v.height>1800)throw Error('Viewport outside supported bounds');return v}
 async open(a){
  if(!['visible','headless'].includes(a.mode||'visible'))throw Error('mode must be visible or headless');
  const viewport=this.viewport(a.viewport);
  this.session=JSON.parse(await readFile(resolve(this.project,'.craft/session.json'),'utf8'));
  this.direction=this.session.directions.find(d=>d.id===a.directionId);
  if(!this.direction)throw Error('Unknown direction');
  this.views=(this.direction.views||[]).filter(v=>v.url);
  this.origins=new Set(this.views.map(v=>httpOrigin(v.url)));
  if(!this.origins.size)throw Error('Register an HTTP view before opening the browser');
  const require=createRequire(resolve(this.project,'package.json'));let chromium;
  try{({chromium}=require('playwright'))}catch{throw Error('Install playwright and its Chromium in the project before opening Craft Browser')}
  this.mode=a.mode||'visible';this.signals=[];
  try{
   // launch creates a temporary profile. No userDataDir, CDP attachment or storageState.
   this.browser=await chromium.launch({headless:this.mode==='headless',slowMo:this.mode==='visible'?100:0});
   this.context=await this.browser.newContext({viewport,serviceWorkers:'block',acceptDownloads:false});
   await this.context.route('**/*',async route=>{
    let response;
    try{
     if(!this.origins.has(httpOrigin(route.request().url())))return await route.abort();
     // continue() can follow redirects without invoking this handler again.
     // Never follow a server redirect: register and open its final URL explicitly.
     response=await route.fetch({maxRedirects:0,timeout:15000});
     if(response.status()>=300&&response.status()<400&&response.headers().location)return await route.abort();
     await route.fulfill({response});
    }catch{await route.abort().catch(()=>{})}finally{await response?.dispose()}
   });
   // WebSockets are denied; routing HTTP requests does not intercept them.
   if(typeof this.context.routeWebSocket!=='function')throw Error('Playwright 1.48+ is required for WebSocket isolation');
   await this.context.routeWebSocket('**/*',socket=>socket.close());
   this.context.on('page',page=>{if(this.page&&page!==this.page)void page.close().catch(()=>{})});
   this.page=await this.context.newPage();
   this.page.on('pageerror',e=>{this.signals.push({kind:'pageerror',message:e.message.slice(0,1000)});this.signals=this.signals.slice(-20)});
   this.page.on('dialog',d=>void d.dismiss().catch(()=>{}));
   await this.navigate(a.viewId||this.views[0].id);
  }catch(e){await this.close();throw e}
 }
 async checkRevision(){const s=JSON.parse(await readFile(resolve(this.project,'.craft/session.json'),'utf8'));if(s.projectId!==this.session.projectId||s.revision!==this.session.revision||JSON.stringify(s.directions)!==JSON.stringify(this.session.directions)){await this.close();throw Error('Review changed; reopen the browser for the current revision')}}
 async navigate(id){const v=this.views.find(v=>v.id===id);if(!v)throw Error('Unknown HTTP view');await this.page.goto(v.url,{waitUntil:'domcontentloaded',timeout:15000});this.view=v}
 async inspect(){
  if(!this.page||this.page.isClosed())throw Error('Browser window was closed; close the session and reopen');
  const url=this.page.url();if(!this.origins.has(httpOrigin(url)))throw Error('Current page is outside registered origins');
  return {open:true,mode:this.mode,url,viewport:this.page.viewportSize(),title:await this.page.title(),dom:await this.page.locator('body').evaluate(el=>el.innerText.slice(0,12000)),signals:this.signals};
 }
 async steps(steps){
  if(!Array.isArray(steps)||!steps.length||steps.length>30)throw Error('Use 1–30 steps');
  const evidence=[];
  for(const s of steps){
   if(['click','fill','expect-text'].includes(s.action)&&(typeof s.selector!=='string'||!s.selector||s.selector.length>500))throw Error('Invalid selector');
   switch(s.action){
    case 'view':await this.navigate(s.viewId);break;
    case 'click':await this.page.locator(s.selector).click({timeout:5000});break;
    case 'fill':if(typeof s.text!=='string'||s.text.length>2000)throw Error('Invalid text');await this.page.locator(s.selector).fill(s.text,{timeout:5000});break;
    case 'key':if(!['Tab','Enter','Escape','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(s.key))throw Error('Unsupported key');await this.page.keyboard.press(s.key);break;
    case 'expect-text':if(typeof s.text!=='string'||s.text.length>2000||!(await this.page.locator(s.selector).innerText({timeout:5000})).includes(s.text))throw Error('Text expectation failed');break;
    case 'capture':evidence.push(await this.capture());break;
    default:throw Error('Unsupported action');
   }
  }
  return {...await this.inspect(),evidence};
 }
 async capture(){
  const view=this.views.find(v=>new URL(v.url).href===this.page.url());if(!view)throw Error('Register/open the current view before capturing');
  const out=resolve(this.project,'.codegraft/evidence');await mkdir(out,{recursive:true});if(!(await realpath(out)).startsWith(this.project+sep))throw Error('Evidence directory outside project');
  const id=randomUUID(),bytes=await this.page.screenshot({fullPage:false});
  const record={schema:'codegraft.evidence.v1',id,projectId:this.session.projectId,revision:this.session.revision,directionId:this.direction.id,viewId:view.id,surface:'browser',artifact:'.codegraft/evidence/'+id+'.png',sha256:createHash('sha256').update(bytes).digest('hex'),at:new Date().toISOString(),signals:this.signals};
  await writeFile(resolve(out,id+'.png'),bytes);await writeFile(resolve(out,id+'.json'),JSON.stringify(record,null,2));return record;
 }
 async close(){const browser=this.browser;this.browser=null;this.page=null;this.context=null;if(browser)await browser.close()}
 async shutdown(){this.closed=true;await this.tail;await this.close()}
}
