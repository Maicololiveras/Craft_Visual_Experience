/** Run a bounded browser review on explicitly declared prototype views.
 * node adapters/browser_review.mjs PROJECT FLOW.json
 * Requires playwright in the local project. No arbitrary JS evaluation.
 */
import {readFile,mkdir,writeFile,realpath} from 'node:fs/promises';
import {resolve,relative,sep} from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
const [projectArg,flowArg]=process.argv.slice(2);
if(!projectArg||!flowArg)throw Error('Usage: browser_review.mjs PROJECT FLOW.json');
const project=await realpath(resolve(projectArg));
const require=createRequire(resolve(project,'package.json'));
const {chromium}=require('playwright');
const session=JSON.parse(await readFile(resolve(project,'.craft/session.json'),'utf8'));
const flow=JSON.parse(await readFile(resolve(flowArg),'utf8'));
const direction=session.directions.find(d=>d.id===flow.directionId);
if(!direction)throw Error('Unknown direction');
if(!Array.isArray(flow.steps)||flow.steps.length>30)throw Error('Maximum 30 steps');
const urls=new Set(direction.views.map(v=>new URL(v.url).href));
const origins=new Set([...urls].map(u=>new URL(u).origin));
const out=resolve(project,'.codegraft/evidence');await mkdir(out,{recursive:true});
const realOut=await realpath(out);if(!realOut.startsWith(project+sep))throw Error('Evidence directory outside project');
const browser=await chromium.launch({headless:true});
const context=await browser.newContext({viewport:flow.viewport||{width:1280,height:900},serviceWorkers:'block',acceptDownloads:false});
// Requests are limited to declared prototype origins. Include local assets in the prototype.
await context.route('**/*',route=>origins.has(new URL(route.request().url()).origin)?route.continue():route.abort());
const page=await context.newPage();const signals=[];
page.on('pageerror',e=>signals.push({kind:'pageerror',message:e.message}));
let view;
try{
 for(const step of flow.steps){
  switch(step.action){
   case 'view':view=direction.views.find(v=>v.id===step.viewId);if(!view)throw Error('Unknown view');await page.goto(view.url,{waitUntil:'domcontentloaded',timeout:15000});break;
   case 'click':await page.locator(step.selector).click({timeout:5000});break;
   case 'fill':if(typeof step.text!=='string'||step.text.length>2000)throw Error('Invalid text');await page.locator(step.selector).fill(step.text,{timeout:5000});break;
   case 'key':if(!['Tab','Enter','Escape','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(step.key))throw Error('Unsupported key');await page.keyboard.press(step.key);break;
   case 'expect-text':if(!(await page.locator(step.selector).innerText({timeout:5000})).includes(step.text))throw Error('Text expectation failed');break;
   case 'capture':{
    if(!view)throw Error('Open a registered view first');
    if(page.url()!==new URL(view.url).href)throw Error('Route changed; open/register the new view before capturing');
    const id=randomUUID();const image=await page.screenshot({fullPage:false});await writeFile(resolve(out,id+'.png'),image);
    const evidence={schema:'codegraft.evidence.v1',id,projectId:session.projectId,revision:session.revision,directionId:direction.id,viewId:view.id,
      surface:'browser',artifact:'.codegraft/evidence/'+id+'.png',sha256:createHash('sha256').update(image).digest('hex'),at:new Date().toISOString(),signals};
    await writeFile(resolve(out,id+'.json'),JSON.stringify(evidence,null,2));console.log(JSON.stringify(evidence));break;
   }
   default:throw Error('Unsupported action');
  }
 }
}finally{await browser.close()}
