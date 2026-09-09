#!/usr/bin/env node
import {createInterface} from 'node:readline';
import {spawn} from 'node:child_process';
import {readFile,realpath,writeFile,mkdir,rm,access,rename} from 'node:fs/promises';
import nativePaths from './native-path.cjs';
import {dirname,join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomUUID} from 'node:crypto';
import {DesignLibrary} from './design-library.mjs';
import {ReviewStore} from './review-store.mjs';
import {LocalStudio} from './local-studio.mjs';
import {BrowserSession,previewOrigins} from '../adapters/browser_session.mjs';

const packageRoot=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const project=await realpath(resolve(process.env.CRAFT_PROJECT||process.cwd()));
const MAX=800_000;
const STUDIO_URI='ui://craft-visual-experience/studio.html';
const reviews=new ReviewStore(project,native);
const browserSession=new BrowserSession(project,{onComment:a=>reviews.action({...a,action:'comment'})});
const library=new DesignLibrary(project,{codegraft,withSpec,origin:()=>localStudio.origin,transact:fn=>reviews.transact(fn)});
const localStudio=new LocalStudio(project,{html:join(packageRoot,'mcp/studio.html'),session:sessionSnapshot,action:studio,browser:browserSession});

const tools=[
 {name:'craft_assets',description:'List saved designs and visual references with compact metadata. Get an artifact spec, import a project PNG/JPEG reference, request its image only when needed, export an archived design deterministically, or generate/cache artwork via Pollinations. Check image_status; generation uses provider credits and explicit local configuration.',inputSchema:{type:'object',additionalProperties:false,required:['action'],properties:{action:{enum:['list','get','export','references','add_reference','reference_image','generate_image','image_status']},spec:{type:'object'},artifactId:{type:'string'},referenceId:{type:'string'},path:{type:'string'},title:{type:'string',maxLength:120},notes:{type:'string',maxLength:2000},sourceUrl:{type:'string',maxLength:1000},format:{enum:['html','pdf','png','svg','json','ansi']},viewId:{type:'string'},limit:{type:'integer',minimum:1,maximum:100},offset:{type:'integer',minimum:0}}}},
 {name:'craft_studio',description:'Open or refresh the interactive Craft Studio. The human chooses cards, comments and approves inside the rendered UI.',inputSchema:{type:'object',additionalProperties:false,properties:{action:{enum:['open','refresh','local']}}},_meta:{ui:{resourceUri:STUDIO_URI,visibility:['model','app']}}},
 {name:'craft_review',description:'Persist a human action from Craft Studio.',inputSchema:{type:'object',additionalProperties:false,required:['action'],properties:{action:{enum:['select','comment','discard','submit','browser-open','browser-control','browser-close','edit','restore','export','reference-upload','resource']},path:{type:'string',maxLength:2000},changes:{type:'array',maxItems:24,items:{type:'object'}},operations:{type:'array',maxItems:24,items:{type:'object'}},artifactId:{type:'string'},format:{enum:['html','pdf','png','svg','json','ansi']},revision:{type:'string'},anchor:{type:'object'},commentId:{type:'string'},owner:{enum:['human','agent']},target:{enum:['prototype','runtime']},directionId:{type:'string'},viewId:{type:'string'},text:{type:'string',maxLength:4000},kind:{enum:['feedback.submitted','design.approved']},eventId:{type:'string'}}},_meta:{ui:{resourceUri:STUDIO_URI,visibility:['app']}}},
 {name:'craft_project',description:'Inspect the locked project, workflow or review session, and check exact source scope.',inputSchema:{type:'object',additionalProperties:false,required:['action'],properties:{action:{enum:['status','explore','workflow','session','check_scope','feedback','resolve_comment']},after:{type:'string'},limit:{type:'integer',minimum:1,maximum:50},commentId:{type:'string'},text:{type:'string',maxLength:2000},evidence:{type:'string'},allow:{type:'array',maxItems:100,items:{type:'string'}}}},annotations:{readOnlyHint:false}},
 {name:'craft_design',description:'Generate deterministic direction/screen cards or an implementation contract. Selection and approval remain human actions in Craft Studio.',inputSchema:{type:'object',additionalProperties:false,required:['action'],properties:{action:{enum:['shape','screens','bind','implementation','stage']},spec:{type:'object'},baseUrl:{type:'string',maxLength:500},stack:{type:'string',maxLength:80},event:{enum:['implementation.started','validation.started','validation.passed']}}}},
 {name:'craft_browser',description:'Open an isolated visible browser, inspect or act on its persistent session, and close it. Default run preserves one-shot headless validation. Use inspect for compact element refs and observation, then pass since to suppress unchanged output. Supports tabs, semantic targets, navigation and evidence. Human takeover pauses act. Only registered origins; no personal profile.',inputSchema:{type:'object',additionalProperties:false,properties:{action:{enum:['run','open','inspect','act','capture','close']},image:{type:'boolean'},since:{type:'string'},detail:{enum:['compact','full']},mode:{enum:['visible','headless']},target:{enum:['prototype','runtime']},directionId:{type:'string'},viewId:{type:'string'},viewport:{type:'object',required:['width','height'],properties:{width:{type:'integer',minimum:320,maximum:2560},height:{type:'integer',minimum:320,maximum:1800}}},steps:{type:'array',minItems:1,maxItems:30,items:{type:'object'}}}}},
 {name:'craft_finding',description:'List agent findings or add one observable finding tied to existing evidence and a registered view.',inputSchema:{type:'object',additionalProperties:false,required:['action'],properties:{action:{enum:['list','add']},directionId:{type:'string'},viewId:{type:'string'},text:{type:'string',maxLength:4000},evidence:{type:'string',maxLength:500}}}},
 {name:'craft_compare',description:'Compare equal-size approved and runtime PNG/JPEG captures and persist visual diff evidence.',inputSchema:{type:'object',additionalProperties:false,required:['approved','actual'],properties:{approved:{type:'string',maxLength:1000},actual:{type:'string',maxLength:1000}}}}
];

async function executable(){return nativePaths.nativeExecutable(packageRoot)}
async function projectStatus(){
 let engine;try{const bin=await executable();engine={mode:bin.mode,path:bin.command}}catch(e){engine={mode:'unavailable',error:e.message}}
 return {path:project,binding:process.env.CRAFT_PROJECT?'CRAFT_PROJECT':'working-directory',mcp:'connected',engine,nativeValidation:'not-run',reconnect:'Changing the project or MCP configuration requires restarting the host connection.'};
}
const snapshotSource=randomUUID();let snapshotSequence=0;

function run(command,args,{timeout=120000}={}){return new Promise((ok,fail)=>{
 const child=spawn(command,args,{cwd:project,stdio:['ignore','pipe','pipe'],windowsHide:true});let out='',err='';
 const timer=setTimeout(()=>child.kill(),timeout);
 child.stdout.on('data',b=>{out+=b;if(out.length>MAX)child.kill()});child.stderr.on('data',b=>{err+=b;if(err.length>MAX)child.kill()});
 child.on('error',fail);child.on('close',code=>{clearTimeout(timer);code===0&&out.length<=MAX?ok(out.trim()):fail(Error((err||`Process exited ${code}`).slice(0,8000)))})
})}
async function codegraft(args){const bin=await executable();return run(bin.command,[...bin.prefix,...args,'--project',project])}
async function native(message){
 const bin=await executable();return new Promise((ok,fail)=>{
  const child=spawn(bin.command,[...bin.prefix,'native','--project',project],{cwd:project,stdio:['pipe','pipe','pipe'],windowsHide:true});let out=Buffer.alloc(0),err='';
  const timer=setTimeout(()=>child.kill(),120000);child.stdout.on('data',b=>out=Buffer.concat([out,b]));child.stderr.on('data',b=>err+=b);
  child.on('error',fail);child.on('close',code=>{clearTimeout(timer);if(code!==0)return fail(Error(err||`Native bridge exited ${code}`));if(out.length<4)return fail(Error('Native bridge returned no response'));const n=out.readUInt32LE(0);if(n>MAX||out.length<4+n)return fail(Error('Invalid native response'));try{const value=JSON.parse(out.subarray(4,4+n));value.ok?ok(value):fail(Error(value.error||'Native action failed'))}catch(e){fail(e)}});
  const body=Buffer.from(JSON.stringify(message));const header=Buffer.alloc(4);header.writeUInt32LE(body.length);child.stdin.end(Buffer.concat([header,body]));
 });
}
async function withSpec(value,fn){if(!value||typeof value!=='object'||Array.isArray(value))throw Error('spec object required');const dir=join(project,'.codegraft','.mcp-tmp');await mkdir(dir,{recursive:true});const path=join(dir,randomUUID()+'.json');await writeFile(path,JSON.stringify(value),{mode:0o600});try{return await fn(path)}finally{await rm(path,{force:true})}}
async function sessionSnapshot(){return reviews.transact(readSessionSnapshot)}
async function readSessionSnapshot(){
 let session;try{await access(join(project,'.craft/session.json'));session=await reviews.session()}catch(e){if(e.code!=='ENOENT')throw e;session={directions:[],review:{drafts:[],receipts:[],resolutions:[]}}}
 const origin=localStudio.origin;
 const artifacts=await library.list(),references=await library.references();
 let screens=[];try{screens=JSON.parse(await readFile(join(project,'.codegraft/screen-spec.json'),'utf8')).screens||[]}catch(e){if(e.code!=='ENOENT')throw e}
 let proposals={};try{const design=JSON.parse(await readFile(join(project,'.codegraft/design-spec.json'),'utf8'));proposals=Object.fromEntries((design.directions||[]).filter(d=>d.proposal).map(d=>[d.id,d.proposal]))}catch(e){if(e.code!=='ENOENT')throw e}
 return {...session,snapshot:{source:snapshotSource,sequence:++snapshotSequence},project:await projectStatus(),editableProposals:proposals,assetBase:origin,artifacts:artifacts.slice(0,100),references:references.map(r=>({...r,preview:origin?origin+'/'+r.path:undefined})),editableScreens:screens};
}
async function studio(a={}){
 const action=a.action||'open';
 if(action==='resource'){const {type,bytes}=await localStudio.readArtifact(a.path);return {path:a.path,mimeType:type,bytes:bytes.length,_uiResource:{mimeType:type,blob:bytes.toString('base64')}}}
 if(action==='local'){const result=await localStudio.start();return {...result,instructions:'Open this URL in your local browser. Human actions persist across MCP clients. This URL is a local capability; do not share it publicly.'}}
 if(action==='open'||action==='refresh'){await localStudio.start();return sessionSnapshot()}
 if(action==='edit'){await localStudio.start();await library.edit(a);return sessionSnapshot()}
 if(action==='restore'){await localStudio.start();await library.restore(a);return sessionSnapshot()}
 if(action==='export'){const result=await library.export(a);return {...result,url:localStudio.origin?localStudio.origin+'/'+result.path+'?download=1':undefined}}
 if(action==='reference-upload'){await library.upload(a);return sessionSnapshot()}
 if(action==='browser-open'){await browserSession.call({action:'open',mode:'visible',owner:'human',directionId:a.directionId,viewId:a.viewId,target:a.target||'runtime'});return sessionSnapshot()}
 if(action==='browser-control'){browserSession.setControl(a.owner);return sessionSnapshot()}
 if(action==='browser-close'){await browserSession.call({action:'close'});return sessionSnapshot()}
 await reviews.action(a);return sessionSnapshot();
}
function inside(path){const absolute=resolve(project,path);const prefix=project+(process.platform==='win32'?'\\':'/');if(absolute!==project&&!absolute.startsWith(prefix))throw Error('path outside locked project');return absolute}
async function call(name,a={}){
 if(name==='craft_assets'){
  if(a.action==='generate_image')return library.generateImage(a.spec);
  if(a.action==='image_status')return library.imageStatus();
  if(a.action==='list'){const items=await library.list();const offset=Math.max(0,a.offset||0),limit=Math.max(1,Math.min(100,a.limit||20));return {items:items.slice(offset,offset+limit),total:items.length,next:offset+limit<items.length?offset+limit:null}}
  if(a.action==='get')return library.inspect(a.artifactId);
  if(a.action==='export')return library.export(a);
  if(a.action==='references')return library.references();
  if(a.action==='add_reference')return library.reference(a);
  if(a.action==='reference_image')return library.image(a.referenceId);
  throw Error('Unknown asset action');
 }

 if(name==='craft_studio'){if(!['open','refresh','local'].includes(a.action||'open'))throw Error('Human review actions belong to craft_review');return studio(a)}
 if(name==='craft_review')return studio(a);
 if(name==='craft_project'){
  if(a.action==='status')return projectStatus();
  if(a.action==='feedback')return reviews.feedback(a);
  if(a.action==='resolve_comment')return reviews.resolve(a);
  if(a.action==='session'){const b=await readFile(join(project,'.craft','session.json'),'utf8');if(b.length>MAX)throw Error('session exceeds limit');return b}
  if(a.action==='check_scope')return codegraft(['check-scope','--allow',(a.allow||[]).join(',')]);
  return codegraft([a.action]);
 }
 if(name==='craft_design'){
  if(a.action==='shape'||a.action==='screens'){const baseUrl=a.baseUrl||(await localStudio.start()).origin;return reviews.transact(()=>withSpec(a.spec,p=>codegraft([a.action,'--spec',p,'--base-url',baseUrl])))}
  if(a.action==='bind')return reviews.transact(async()=>{
   const s=JSON.parse(await readFile(join(project,'.craft/session.json'),'utf8'));
   if(!a.spec||a.spec.revision!==s.revision||!Array.isArray(a.spec.views)||a.spec.views.length>24)throw Error('Current revision and up to 24 view bindings required');
   const d=s.directions.find(d=>d.id===a.spec.directionId);if(!d)throw Error('Unknown direction');
   for(const binding of a.spec.views){const view=d.views.find(v=>v.id===binding.id);if(!view)throw Error('Unknown view');const u=new URL(binding.url);if(!['http:','https:'].includes(u.protocol)||u.username||u.password)throw Error('Exact HTTP(S) runtime URL required');view.runtimeUrl=u.href}
   const tmp=join(project,'.craft/session.json.bind-tmp');await writeFile(tmp,JSON.stringify(s));await rename(tmp,join(project,'.craft/session.json'));return {bound:a.spec.views.length,revision:s.revision};
  });
  if(a.action==='implementation')return codegraft(['implementation','--stack',a.stack||'']);
  if(a.action==='stage')return codegraft(['stage','--event',a.event||'']);
 }
 if(name==='craft_browser')return browserSession.call(a);
 if(name==='craft_finding')return a.action==='list'?codegraft(['findings']):codegraft(['finding','--direction',a.directionId||'','--view',a.viewId||'','--text',a.text||'','--evidence',a.evidence||'']);
 if(name==='craft_compare')return codegraft(['compare','--approved',inside(a.approved),'--actual',inside(a.actual)]);
 throw Error('unknown tool or action');
}
function send(v){process.stdout.write(JSON.stringify(v)+'\n')}
const lines=createInterface({input:process.stdin,crlfDelay:Infinity});
let stopping=false;
async function shutdown(){if(stopping)return;stopping=true;await browserSession.shutdown();await localStudio.close();lines.close()}
lines.on('close',()=>{void shutdown()});
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>{void shutdown().finally(()=>process.exit(0))});
lines.on('line',async line=>{
 let m;
 try{
  if(line.length>MAX)throw Error('message exceeds limit');m=JSON.parse(line);
  if(m.method==='initialize')return send({jsonrpc:'2.0',id:m.id,result:{protocolVersion:m.params?.protocolVersion||'2025-06-18',capabilities:{tools:{},resources:{}},serverInfo:{name:'craft-visual-browser',version:'1.9.0'},instructions:'Use shape first, open craft_studio for the human, wait for direction.selected, generate screens, iterate feedback, then create the implementation contract only after design.approved.'}});
  if(m.method==='notifications/initialized')return;
  if(m.method==='ping')return send({jsonrpc:'2.0',id:m.id,result:{}});
  if(m.method==='resources/list')return send({jsonrpc:'2.0',id:m.id,result:{resources:[{uri:STUDIO_URI,name:'Craft Visual Studio',description:'Interactive cards, views and comments',mimeType:'text/html;profile=mcp-app'}]}});
  if(m.method==='resources/read'){
   if(m.params?.uri!==STUDIO_URI)throw Error('resource not found');await localStudio.start();const html=await readFile(join(packageRoot,'mcp','studio.html'),'utf8');
   let session={directions:[]};try{session=JSON.parse(await readFile(join(project,'.craft','session.json'),'utf8'))}catch(e){if(e.code!=='ENOENT')throw e}
   const origins=[...new Set([...previewOrigins(session),localStudio.origin])];const csp={resourceDomains:origins,connectDomains:[],frameDomains:origins};
   return send({jsonrpc:'2.0',id:m.id,result:{contents:[{uri:STUDIO_URI,mimeType:'text/html;profile=mcp-app',text:html,_meta:{ui:{csp}}}]}});
  }
  if(m.method==='tools/list')return send({jsonrpc:'2.0',id:m.id,result:{tools}});
  if(m.method==='tools/call'){
   try{const value=await call(m.params?.name,m.params?.arguments);const editor=value?.directions?{editableScreens:value.editableScreens,editableProposals:value.editableProposals}:null;if(editor){delete value.editableScreens;delete value.editableProposals;}const uiResource=value?._uiResource;if(uiResource)delete value._uiResource;const img=value?._image,mime=value?._mime||'image/png';if(img){delete value._image;delete value._mime;}const text=typeof value==='string'?value:JSON.stringify(value);return send({jsonrpc:'2.0',id:m.id,result:{content:[{type:'text',text:text||'ok'},...(img?[{type:'image',mimeType:mime,data:img}]:[])],structuredContent:typeof value==='object'?value:undefined,...((uiResource||editor)?{_meta:{...(uiResource?{'craft/resource':uiResource}:{}),...(editor?{'craft/editor':editor}:{})}}:{})}})}
   catch(e){return send({jsonrpc:'2.0',id:m.id,result:{content:[{type:'text',text:e.message}],isError:true}})}
  }
  send({jsonrpc:'2.0',id:m.id,error:{code:-32601,message:'Method not found'}});
 }catch(e){send({jsonrpc:'2.0',id:m?.id??null,error:{code:-32600,message:e.message}})}
});
