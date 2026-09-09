const {test}=require('node:test'),assert=require('node:assert/strict'),{spawn}=require('node:child_process'),readline=require('node:readline');
const fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto');
// Real stdio MCP -> Go -> durable review -> local HTTP. No model or mock native bridge.
test('open design flow: shape, select, navigate, feedback, revision, approval, implementation',{timeout:90000},async t=>{
 const root=await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(),'craft-full-flow-')));
 const child=spawn(process.execPath,[path.resolve(__dirname,'../mcp/craft-mcp.mjs')],{cwd:root,env:{...process.env,CRAFT_CODEGRAFT_BIN:process.env.CRAFT_CODEGRAFT_BIN||path.resolve(__dirname,'../dist/codegraft'+(process.platform==='win32'?'.exe':''))},stdio:['pipe','pipe','pipe']});
 let seq=0;const requests=new Map(),lines=readline.createInterface({input:child.stdout});let stderr='';child.stderr.on('data',b=>stderr+=b);
 lines.on('line',line=>{const m=JSON.parse(line),r=requests.get(m.id);if(r){clearTimeout(r.timer);requests.delete(m.id);r.resolve(m)}});
 t.after(async()=>{const closed=new Promise(r=>child.once('close',r));child.stdin.end();await closed;await fs.rm(root,{recursive:true,force:true})});
 const rpc=(name,args)=>new Promise((resolve,reject)=>{const id=++seq,timer=setTimeout(()=>reject(Error('MCP timeout '+stderr)),30000);requests.set(id,{resolve,reject,timer});child.stdin.write(JSON.stringify({jsonrpc:'2.0',id,method:'tools/call',params:{name,arguments:args}})+'\n')}).then(m=>{assert.equal(m.result?.isError,undefined,JSON.stringify(m));return m.result.structuredContent||JSON.parse(m.result.content[0].text)});
 await rpc('craft_design',{action:'shape',spec:{schema:'craft.design.v1',projectId:'fieldnotes',title:'Fieldnotes',summary:'Organiza tus proyectos',mode:'new',platform:'web',primaryAction:'Crear proyecto',features:['Proyectos','Equipo','Agenda'],brand:{accent:'#B75434'}}});
 const local=await rpc('craft_studio',{action:'local'});const u=new URL(local.url),token=u.hash.slice(1);
 const human=async a=>{const r=await fetch(u.origin+'/api',{method:'POST',headers:{'Content-Type':'application/json','X-Craft-Token':token,Origin:u.origin},body:JSON.stringify(a)});const v=await r.json();assert.equal(r.status,200,JSON.stringify(v));return v};
 let browser,page;
 if(process.env.CRAFT_TEST_BROWSER==='1'){const {chromium}=require('playwright');browser=await chromium.launch({headless:true,executablePath:process.env.CRAFT_CHROMIUM_PATH||undefined});t.after(()=>browser.close());page=await browser.newPage()}
 let session=await human({action:'open'});assert.equal(session.directions.length,3);assert.match(await(await fetch(session.directions[0].url)).text(),/Prototipo interactivo/);
 session=await human({action:'select',revision:'r1',directionId:'focus',eventId:crypto.randomUUID()});assert.equal(session.workflow.stage,'direction_selected');
 const spec={schema:'craft.screens.v1',screens:[{id:'home',title:'Inicio',headline:'Tu espacio de trabajo',primary:'Crear proyecto',fields:['Nombre'],items:['Proyecto Aurora'],states:['default','empty','error','success']},{id:'settings',title:'Ajustes',headline:'Tu equipo',primary:'Volver',next:'home',items:['Equipo'],states:['default']}]};
 await rpc('craft_design',{action:'screens',spec});session=await human({action:'refresh'});assert.equal(session.workflow.stage,'reviewing');const home=session.directions[0].views[0];assert.equal(home.surface,'browser');assert.match(await(await fetch(home.url)).text(),/"next":"home"/);
 if(page){
  await page.goto(local.url);await page.locator('#interactive').click();await page.locator('#annotate').click();await page.frameLocator('#live').getByRole('heading',{name:'Tu espacio de trabajo'}).click();await page.locator('#anchor').filter({hasText:'headline'}).waitFor();await page.locator('#comment').fill('Usa Espacio del equipo');await page.locator('#save').click();await page.locator('#comments .comment').waitFor();session=await human({action:'refresh'});
 }else session=await human({action:'comment',revision:'r1',directionId:'focus',viewId:'home',text:'Usa Espacio del equipo',anchor:{elementId:'headline',x:.2,y:.2}});
 assert.equal(session.review.drafts.length,1);assert.equal(session.review.drafts[0].anchor.elementId,'headline');
 const eventId=crypto.randomUUID();session=await human({action:'submit',revision:'r1',directionId:'focus',kind:'feedback.submitted',eventId});session=await human({action:'submit',revision:'r1',directionId:'focus',kind:'feedback.submitted',eventId});assert.equal(session.workflow.stage,'changes_requested');
 const feedback=await rpc('craft_project',{action:'feedback'});assert.equal(feedback.events.filter(e=>e.kind==='feedback.submitted').length,1);
 spec.screens[0].headline='Espacio del equipo';await rpc('craft_design',{action:'screens',spec});session=await human({action:'refresh'});assert.equal(session.revision,'r2');
 session=await human({action:'submit',revision:'r2',directionId:'focus',kind:'design.approved',eventId:crypto.randomUUID()});assert.equal(session.workflow.stage,'design_approved');
 await rpc('craft_design',{action:'implementation',stack:'react'});assert.match(await fs.readFile(path.join(root,'.codegraft/IMPLEMENTATION.md'),'utf8'),/r2/);
 await rpc('craft_design',{action:'bind',spec:{revision:'r2',directionId:'focus',views:[{id:'home',url:'http://127.0.0.1:3000/'}]}});
 if(process.env.CRAFT_TEST_BROWSER==='1'){
  await page.reload();await page.locator('#stage').filter({hasText:'r2'}).waitFor();await page.locator('#interactive').click();const frame=page.frameLocator('#live');await frame.getByRole('heading',{name:'Espacio del equipo'}).waitFor();
  await frame.getByRole('button',{name:'Crear proyecto',exact:true}).click();await frame.getByLabel('Nombre',{exact:true}).fill('Nuevo proyecto');await frame.getByRole('button',{name:'Guardar',exact:true}).click();await frame.getByRole('button',{name:/Nuevo proyecto/}).waitFor();
  await page.locator('#mobile').click();assert.equal(await page.locator('#live').evaluate(e=>e.getBoundingClientRect().width),390);
  await page.screenshot({path:path.resolve(__dirname,'../artifacts/open-design-studio.png'),fullPage:true});
  await browser.close();
 }
});
