const {test}=require('node:test'),assert=require('node:assert/strict'),{spawn}=require('node:child_process'),readline=require('node:readline');
const fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto'),{pathToFileURL}=require('node:url');
test('artwork imports, renders in cards, survives review and exports offline',{timeout:90000},async t=>{
 const root=await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(),'craft-artwork-')));let browser;
 const child=spawn(process.execPath,[path.resolve(__dirname,'../mcp/craft-mcp.mjs')],{cwd:root,env:{...process.env,CRAFT_IMAGE_GENERATION:'0',CRAFT_CODEGRAFT_BIN:process.env.CRAFT_CODEGRAFT_BIN||path.resolve(__dirname,'../dist/codegraft'+(process.platform==='win32'?'.exe':''))},stdio:['pipe','pipe','pipe']});
 let seq=0;const pending=new Map(),lines=readline.createInterface({input:child.stdout});let errors='';child.stderr.on('data',b=>errors+=b);lines.on('line',line=>{const m=JSON.parse(line),r=pending.get(m.id);if(r){clearTimeout(r.timer);pending.delete(m.id);r.resolve(m.result)}});
 t.after(async()=>{await browser?.close();const closed=new Promise(r=>child.once('close',r));child.stdin.end();await closed;await fs.rm(root,{recursive:true,force:true})});
 const raw=(name,args)=>new Promise((resolve,reject)=>{const id=++seq,timer=setTimeout(()=>reject(Error('MCP timeout '+errors)),30000);pending.set(id,{resolve,reject,timer});child.stdin.write(JSON.stringify({jsonrpc:'2.0',id,method:'tools/call',params:{name,arguments:args}})+'\n')});
 const rpc=async(name,args)=>{const r=await raw(name,args);assert.ok(!r.isError,JSON.stringify(r));return r.structuredContent||JSON.parse(r.content[0].text)};
 await fs.copyFile(path.resolve(__dirname,'../docs/previews/Craft-hero.png'),path.join(root,'art.png'));
 const status=await rpc('craft_assets',{action:'image_status'});assert.equal(status.generationEnabled,false);assert.equal(typeof status.configured,'boolean');
 const uncached=await raw('craft_assets',{action:'generate_image',spec:{prompt:'New artwork',cacheOnly:true}});assert.equal(uncached.isError,true);
 const ref=await rpc('craft_assets',{action:'add_reference',path:'art.png',title:'Craft artwork'});
 const artwork={referenceId:ref.id,alt:'Ilustración de colaboración visual',layout:'split'};
 await rpc('craft_design',{action:'shape',spec:{projectId:'atelier',title:'Atelier',summary:'Diseña una experiencia con intención.',mode:'new',platform:'web',primaryAction:'Empezar',features:['Explorar','Crear','Revisar'],brand:{accent:'#B75434'},artwork}});
 const local=await rpc('craft_studio',{action:'local'}),u=new URL(local.url);
 const human=async a=>{const r=await fetch(u.origin+'/api',{method:'POST',headers:{'X-Craft-Token':u.hash.slice(1),'Content-Type':'application/json',Origin:u.origin},body:JSON.stringify(a)});const v=await r.json();assert.equal(r.status,200,JSON.stringify(v));return v};
 let session=await human({action:'refresh'});assert.match(await(await fetch(session.directions[0].preview)).text(),/data:image\/jpeg;base64,/);
 await human({action:'select',revision:'r1',directionId:'focus',eventId:crypto.randomUUID()});
 await rpc('craft_design',{action:'screens',spec:{screens:[{id:'home',title:'Inicio',headline:'Un espacio para tus ideas',primary:'Crear',items:['Proyecto Aurora']},{id:'team',title:'Equipo',headline:'Personas',artwork:{hidden:true},items:['Equipo']}]}});
 const artifact=(await rpc('craft_assets',{action:'list'})).items.find(a=>a.views===2);
 const exported=await rpc('craft_assets',{action:'export',artifactId:artifact.id,format:'html'});assert.match(await fs.readFile(path.join(root,exported.path),'utf8'),/data:image\/jpeg;base64,/);
 if(process.env.CRAFT_TEST_BROWSER==='1'){
  const {chromium}=require('playwright');browser=await chromium.launch({headless:true,executablePath:process.env.CRAFT_CHROMIUM_PATH||undefined});const page=await browser.newPage({viewport:{width:1440,height:1000}}),pageErrors=[];page.on('pageerror',e=>pageErrors.push(e.message));await page.goto(local.url);await page.locator('#interactive').click();const frame=page.frameLocator('#live');await frame.getByAltText(artwork.alt).waitFor();assert.ok(await frame.getByAltText(artwork.alt).evaluate(img=>img.complete&&img.naturalWidth>0));
  await page.locator('#mobile').click();assert.equal(await frame.locator('.hero').evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length),1);await page.locator('#desktop').click();
  await fs.mkdir(path.resolve(__dirname,'../artifacts'),{recursive:true});await page.screenshot({path:path.resolve(__dirname,'../artifacts/generated-artwork-studio.png'),fullPage:true});
  const offline=await browser.newPage();await offline.route('http://**/*',r=>r.abort());await offline.route('https://**/*',r=>r.abort());await offline.goto(pathToFileURL(path.join(root,exported.path)).href);assert.ok(await offline.getByAltText(artwork.alt).evaluate(img=>img.complete&&img.naturalWidth>0));await offline.getByRole('link',{name:'Equipo',exact:true}).click();await offline.getByRole('heading',{name:'Personas'}).waitFor();assert.equal(await offline.locator('#artwork').isHidden(),true);assert.deepEqual(pageErrors,[]);
  const png=await rpc('craft_assets',{action:'export',artifactId:artifact.id,format:'png'}),pdf=await rpc('craft_assets',{action:'export',artifactId:artifact.id,format:'pdf'});assert.ok(png.bytes>10000);assert.ok(pdf.bytes>10000);
 }
 await human({action:'submit',revision:'r1',directionId:'focus',kind:'design.approved',eventId:crypto.randomUUID()});await rpc('craft_design',{action:'implementation',stack:'react'});assert.match(await fs.readFile(path.join(root,'.codegraft/IMPLEMENTATION.md'),'utf8'),new RegExp(ref.id));
});
