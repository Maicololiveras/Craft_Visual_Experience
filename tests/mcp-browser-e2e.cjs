const {test}=require('node:test');const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path'),http=require('node:http');
const {chromium}=require('playwright');
test('MCP App handshake, CSP previews and isolated persistent browser',{timeout:90000},async t=>{
 const {McpUiInitializeRequestSchema}=await import('@modelcontextprotocol/ext-apps');
 const {BrowserSession,previewOrigins}=await import('../adapters/browser_session.mjs');
 const root=await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(),'craft-browser-e2e-')));
 await fs.mkdir(path.join(root,'.craft'));
 await fs.mkdir(path.join(root,'node_modules'));await fs.symlink(path.dirname(require.resolve('playwright/package.json')),path.join(root,'node_modules/playwright'),'junction');
 const html=await fs.readFile(path.join(__dirname,'../mcp/studio.html'),'utf8');
 let origin,session,foreignHits=0;
 const foreign=http.createServer((req,res)=>{foreignHits++;res.end('foreign')});await new Promise(r=>foreign.listen(0,'127.0.0.1',r));
 const foreignOrigin='http://127.0.0.1:'+foreign.address().port;
 const server=http.createServer((req,res)=>{
  if(req.url==='/card.svg'){res.setHeader('Content-Type','image/svg+xml');return res.end('<svg xmlns="http://www.w3.org/2000/svg" width="300" height="200"><rect width="300" height="200" fill="coral"/></svg>')}
  if(req.url==='/studio'){res.setHeader('Content-Security-Policy',`default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: ${previewOrigins(session).join(' ')}; connect-src 'none';`);return res.end(html)}
  if(req.url==='/host')return res.end('<iframe src="/studio" width="1100" height="900"></iframe>');
  if(req.url==='/same-origin'){res.writeHead(302,{Location:origin+'/'});return res.end()}
  if(req.url==='/redirect'){res.writeHead(302,{Location:foreignOrigin+'/blocked'});return res.end()}
  res.end('<title>Craft test</title><input id="name"><button id="go" onclick="document.querySelector(\'#result\').textContent=document.querySelector(\'#name\').value">Apply</button><p id="result">Ready</p><a id="foreign" href="'+foreignOrigin+'/blocked">External</a>');
 });server.on('upgrade',(req,socket)=>{const accept=crypto.createHash('sha1').update(req.headers['sec-websocket-key']+'258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: '+accept+'\r\n\r\n');socket.write(Buffer.from([0x81,3,104,109,114]));socket.on('data',()=>socket.end());socket.on('error',()=>{})});await new Promise(r=>server.listen(0,'127.0.0.1',r));origin='http://127.0.0.1:'+server.address().port;
 session={projectId:'test',revision:'r1',directions:[{id:'a',title:'Direction A',description:'Preview',preview:origin+'/card.svg',views:[{id:'home',title:'Home',url:origin+'/',preview:origin+'/card.svg'}]}]};
 await fs.writeFile(path.join(root,'.craft/session.json'),JSON.stringify(session));
 let browser;const manager=new BrowserSession(root);
 t.after(async()=>{await manager.shutdown();await browser?.close();await Promise.all([new Promise(r=>server.close(r)),new Promise(r=>foreign.close(r))]);await fs.rm(root,{recursive:true,force:true})});
 browser=await chromium.launch({headless:true,executablePath:process.env.CRAFT_CHROMIUM_PATH||undefined});
 const page=await browser.newPage();let initialized=false,handshake=false,calls=0;
 await page.exposeFunction('craftHost',async m=>{
  if(m.method==='ui/initialize'){McpUiInitializeRequestSchema.parse(m);handshake=true;return {protocolVersion:'2026-01-26',hostInfo:{name:'test',version:'1'},hostCapabilities:{serverTools:{}},hostContext:{}}}
  if(m.method==='ui/notifications/initialized'){initialized=true;return null}
  if(m.method==='tools/call'){assert.ok(initialized);calls++;return {content:[],structuredContent:session}}
 });
 await page.addInitScript(()=>{if(parent!==window)return;addEventListener('message',async e=>{const result=await window.craftHost(e.data);if(e.data.id)e.source.postMessage({jsonrpc:'2.0',id:e.data.id,result},'*')})});
 await page.goto(origin+'/host');const frame=page.frameLocator('iframe');await frame.locator('.card').waitFor();assert.ok(handshake&&initialized&&calls);
 await frame.locator('.card img').evaluate(img=>img.decode());assert.equal(await frame.locator('.card img').evaluate(img=>img.complete&&img.naturalWidth>0),true);
 await frame.locator('.card').click();await frame.locator('#preview:not([hidden])').waitFor();await frame.locator('#preview').evaluate(img=>img.decode());assert.equal(await frame.locator('#preview').evaluate(img=>img.complete&&img.naturalWidth>0),true);
 const inner=page.frames().find(f=>f.url().endsWith('/studio'));
 assert.equal(await inner.evaluate(url=>new Promise(resolve=>{const img=new Image();img.onload=()=>resolve(true);img.onerror=()=>resolve(false);img.src=url;document.body.append(img)}),foreignOrigin+'/card.svg'),false);assert.equal(foreignHits,0);
 const mode=process.env.CRAFT_TEST_HEADED==='1'?'visible':'headless';
 const opened=await manager.call({action:'open',mode,directionId:'a'});assert.equal(opened.mode,mode);assert.equal(await manager.context.cookies().then(x=>x.length),0);
 await manager.call({action:'act',viewport:{width:390,height:844},steps:[{action:'fill',selector:'#name',text:'Saved'},{action:'click',selector:'#go'},{action:'expect-text',selector:'#result',text:'Saved'},{action:'capture'}]});
 assert.match((await manager.call({action:'inspect'})).dom,/Saved/);
 assert.equal((await manager.call({action:'inspect'})).viewport.width,390);
 await assert.rejects(manager.page.goto(origin+'/redirect'));assert.equal(foreignHits,0);
 await manager.call({action:'act',steps:[{action:'view',viewId:'home'}]});
 await manager.page.goto(origin+'/same-origin');assert.equal(manager.page.url(),origin+'/');
 const ws=await manager.page.evaluate(url=>new Promise((resolve,reject)=>{const socket=new WebSocket(url);socket.onmessage=e=>{resolve(e.data);socket.close()};socket.onerror=()=>reject(Error('WebSocket failed'))}),origin.replace('http:','ws:')+'/hmr');assert.equal(ws,'hmr');
 const observed=await manager.call({action:'inspect'});const go=observed.elements.find(e=>e.role==='button'&&e.name==='Apply');assert.ok(go.ref);
 assert.equal((await manager.call({action:'inspect',since:observed.observation})).unchanged,true);
 await manager.call({action:'act',steps:[{action:'fill',selector:'#name',text:'By reference'},{action:'click',ref:go.ref}]});assert.match((await manager.call({action:'inspect'})).dom,/By reference/);
 manager.setControl('human');await assert.rejects(manager.call({action:'act',steps:[{action:'click',ref:go.ref}]}),/Human has control/);manager.setControl('agent');
 await manager.call({action:'act',steps:[{action:'new-tab',viewId:'home'}]});assert.equal((await manager.call({action:'inspect'})).tabs.length,2);await manager.call({action:'act',steps:[{action:'close-tab'}]});assert.equal((await manager.call({action:'inspect'})).tabs.length,1);
 const instance=manager.browser;await manager.call({action:'close'});assert.equal(instance.isConnected(),false);
 const run=await manager.call({directionId:'a',steps:[{action:'view',viewId:'home'},{action:'capture'}]});assert.equal(run.evidence.length,1);assert.equal(manager.browser,null);
 await manager.call({action:'open',mode:'headless',directionId:'a'});const last=manager.browser;await manager.shutdown();assert.equal(last.isConnected(),false);
});
