const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto');
test('shared review preserves drafts, rejects stale approval, retries once and exposes compact feedback',async t=>{
 const {ReviewStore}=await import('../../mcp/review-store.mjs');
 const root=await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(),'craft-review-')));t.after(()=>fs.rm(root,{recursive:true,force:true}));
 const session={projectId:'project',revision:'r1',directions:[{id:'focus',views:[{id:'home'}]}]};const events=new Map();
 const store=new ReviewStore(root,async m=>{if(m.type==='session')return {session};events.set(m.event.id,m.event);await fs.mkdir(path.join(root,'.craft/events'),{recursive:true});await fs.writeFile(path.join(root,'.craft/events',m.event.id+'.json'),JSON.stringify({...m.event,receivedAt:'2026-09-09T00:00:00Z'}));return {ok:true}});
 await store.action({action:'comment',revision:'r1',directionId:'focus',viewId:'home',text:'Change heading',anchor:{elementId:'headline',x:.1,y:.2}});
 const restored=new ReviewStore(root,store.native);assert.equal((await restored.session()).review.drafts.length,1);
 await assert.rejects(restored.action({action:'submit',revision:'r1',directionId:'focus',kind:'design.approved'}),/pendientes/);
 await assert.rejects(restored.action({action:'comment',revision:'r0',directionId:'focus',viewId:'home',text:'old'}),/revisión/);
 const a={action:'submit',revision:'r1',directionId:'focus',kind:'feedback.submitted',eventId:crypto.randomUUID()};await restored.action(a);await restored.action(a);assert.equal(events.size,1);assert.equal((await restored.read()).drafts.length,0);
 const feedback=await restored.feedback();assert.equal(feedback.events[0].comments[0].anchor.elementId,'headline');assert.equal((await restored.feedback({after:feedback.next})).events.length,0);
});
test('local Studio serves only generated artifacts and requires its token for review writes',async t=>{
 const {LocalStudio}=await import('../../mcp/local-studio.mjs');const root=await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(),'craft-local-')));await fs.mkdir(path.join(root,'.codegraft/cards'),{recursive:true});await fs.writeFile(path.join(root,'.codegraft/cards/home.html'),'<h1>Preview</h1>');await fs.writeFile(path.join(root,'secret.txt'),'not served');
 const studio=new LocalStudio(root,{html:path.resolve(__dirname,'../../mcp/studio.html'),session:async()=>({directions:[]}),action:async()=>({saved:true}),browser:{}});t.after(async()=>{await studio.close();await fs.rm(root,{recursive:true,force:true})});const {url,origin}=await studio.start();const token=url.split('#')[1];
 assert.equal((await fetch(origin+'/.codegraft/cards/home.html')).status,200);assert.notEqual((await fetch(origin+'/secret.txt')).status,200);
 const post=(headers={})=>fetch(origin+'/api',{method:'POST',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify({action:'comment'})});assert.notEqual((await post()).status,200);assert.notEqual((await post({'X-Craft-Token':token,Origin:'https://external.example'})).status,200);assert.deepEqual(await(await post({'X-Craft-Token':token,Origin:origin})).json(),{saved:true});
 const asset=await studio.readArtifact('.codegraft/cards/home.html');assert.equal(asset.type,'text/html');assert.equal(asset.bytes.toString(),'<h1>Preview</h1>');
 for(const invalid of ['secret.txt','.codegraft/cards/../../secret.txt','/.codegraft/cards/../../secret.txt','http://example.com/a','.codegraft/cards/..\\..\\secret.txt'])await assert.rejects(studio.readArtifact(invalid));
 await fs.writeFile(path.join(root,'.codegraft/cards/large.html'),Buffer.alloc(8*1024*1024+1));await assert.rejects(studio.readArtifact('.codegraft/cards/large.html'),/Unsupported artifact/);
 if(process.platform!=='win32'){await fs.symlink(path.join(root,'secret.txt'),path.join(root,'.codegraft/cards/escaped.html'));await assert.rejects(studio.readArtifact('.codegraft/cards/escaped.html'),/outside cards/)}
 const html=await fetch(origin+'/studio');assert.match(html.headers.get('content-security-policy'),/frame-ancestors 'none'/);assert.equal(html.status,200);
});
