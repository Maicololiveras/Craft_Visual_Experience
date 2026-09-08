import {mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
const [url,out]=process.argv.slice(2);
if(!url||!out)throw new Error('Usage: node web_probe.mjs URL NEW_OUTPUT_DIR');
if(!['http:','https:'].includes(new URL(url).protocol))throw new Error('HTTP(S) URL required');
const {chromium}=await import('playwright');
const folder=resolve(out);await mkdir(folder); // existing evidence must never be overwritten
const browser=await chromium.launch();const reports=[];
try{
 for(const width of [1440,390,360]){
  const context=await browser.newContext({viewport:{width,height:900}});const page=await context.newPage();const signals=[];
  page.on('pageerror',e=>signals.push({type:'pageerror',message:e.message}));
  page.on('console',m=>{if(m.type()==='error')signals.push({type:'console',message:m.text()})});
  page.on('response',r=>{if(r.status()>=400)signals.push({type:'http',status:r.status(),url:r.url()})});
  try{
   await page.goto(url,{waitUntil:'domcontentloaded',timeout:30000});await page.locator('body').waitFor();
   await page.screenshot({path:resolve(folder,`${width}.png`),fullPage:true});
   const layout=await page.evaluate(()=>({horizontalOverflow:document.documentElement.scrollWidth>innerWidth+1,unnamedButtons:[...document.querySelectorAll('button')].filter(b=>!b.textContent.trim()&&!b.getAttribute('aria-label')&&!b.getAttribute('aria-labelledby')&&!b.getAttribute('title')).length}));
   reports.push({width,status:'captured',layout,signals});
  }catch(e){reports.push({width,status:'failed',error:String(e),signals})}finally{await context.close()}
 }
}finally{await browser.close()}
await writeFile(resolve(folder,'report.json'),JSON.stringify({url,at:new Date().toISOString(),scope:'viewport smoke check, not native mobile or full accessibility audit',reports},null,2));
if(reports.some(r=>r.status==='failed'))process.exitCode=1;
