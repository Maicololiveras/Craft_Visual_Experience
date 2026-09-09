#!/usr/bin/env node
import {createInterface} from 'node:readline';
import {spawn} from 'node:child_process';
import {readFile,realpath,writeFile,mkdir,rm,access} from 'node:fs/promises';
import {constants} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomUUID} from 'node:crypto';
import {BrowserSession,previewOrigins} from '../adapters/browser_session.mjs';

const packageRoot=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const project=await realpath(resolve(process.env.CRAFT_PROJECT||process.cwd()));
const MAX=800_000;
const STUDIO_URI='ui://craft-visual-experience/studio.html';
const browserSession=new BrowserSession(project);

const tools=[
 {name:'craft_studio',description:'Open or refresh the interactive Craft Studio. The human chooses cards, comments and approves inside the rendered UI.',inputSchema:{type:'object',additionalProperties:false,properties:{action:{enum:['open','refresh']}}},_meta:{ui:{resourceUri:STUDIO_URI,visibility:['model','app']}}},
 {name:'craft_review',description:'Persist a human action from Craft Studio.',inputSchema:{type:'object',additionalProperties:false,required:['action'],properties:{action:{enum:['select','comment','submit']},directionId:{type:'string'},viewId:{type:'string'},text:{type:'string',maxLength:4000},kind:{enum:['feedback.submitted','design.approved']},eventId:{type:'string'}}},_meta:{ui:{resourceUri:STUDIO_URI,visibility:['app']}}},
 {name:'craft_project',description:'Inspect the locked project, workflow or review session, and check exact source scope.',inputSchema:{type:'object',additionalProperties:false,required:['action'],properties:{action:{enum:['explore','workflow','session','check_scope']},allow:{type:'array',maxItems:100,items:{type:'string'}}}},annotations:{readOnlyHint:false}},
 {name:'craft_design',description:'Generate deterministic direction/screen cards or an implementation contract. Selection and approval remain human actions in Craft Studio.',inputSchema:{type:'object',additionalProperties:false,required:['action'],properties:{action:{enum:['shape','screens','implementation','stage']},spec:{type:'object'},baseUrl:{type:'string',maxLength:500},stack:{type:'string',maxLength:80},event:{enum:['implementation.started','validation.started','validation.passed']}}}},
 {name:'craft_browser',description:'Open an isolated visible browser, inspect or act on its persistent session, and close it. Default run preserves one-shot headless validation. Only registered HTTP origins; no personal profile.',inputSchema:{type:'object',additionalProperties:false,properties:{action:{enum:['run','open','inspect','act','close']},mode:{enum:['visible','headless']},directionId:{type:'string'},viewId:{type:'string'},viewport:{type:'object',required:['width','height'],properties:{width:{type:'integer',minimum:320,maximum:2560},height:{type:'integer',minimum:320,maximum:1800}}},steps:{type:'array',minItems:1,maxItems:30,items:{type:'object'}}}}},
 {name:'craft_finding',description:'List agent findings or add one observable finding tied to existing evidence and a registered view.',inputSchema:{type:'object',additionalProperties:false,required:['action'],properties:{action:{enum:['list','add']},directionId:{type:'string'},viewId:{type:'string'},text:{type:'string',maxLength:4000},evidence:{type:'string',maxLength:500}}}},
 {name:'craft_compare',description:'Compare equal-size approved and runtime PNG/JPEG captures and persist visual diff evidence.',inputSchema:{type:'object',additionalProperties:false,required:['approved','actual'],properties:{approved:{type:'string',maxLength:1000},actual:{type:'string',maxLength:1000}}}}
];

async function executable(){
 const explicit=process.env.CRAFT_CODEGRAFT_BIN;
 const packaged=process.platform==='win32'&&process.arch==='x64'?'codegraft-windows-amd64.exe':process.platform==='darwin'&&process.arch==='arm64'?'codegraft-darwin-arm64':process.platform==='linux'&&process.arch==='x64'?'codegraft':null;
 const candidates=explicit?[resolve(explicit)]:[join(packageRoot,'dist',packaged||(process.platform==='win32'?'codegraft.exe':'codegraft'))];
 for(const candidate of candidates){try{await access(candidate,constants.X_OK);return {command:candidate,prefix:[]}}catch{}}
 return {command:'go',prefix:['-C',join(packageRoot,'engine'),'run','./cmd/codegraft']};
}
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
async function studio(a={}){
 const action=a.action||'open';
 if(action==='open'||action==='refresh')return (await native({type:'session'})).session;
 const session=(await native({type:'session'})).session;
 const direction=a.directionId||session.workflow?.selectedDirection;
 if(action==='select')return native({type:'event',event:{id:a.eventId||randomUUID(),kind:'direction.selected',projectId:session.projectId,revision:session.revision,directionId:direction,comments:[]}});
 if(action==='comment'||action==='submit'){
  if(!direction)throw Error('Choose a direction first');
  const comments=action==='comment'?[{id:randomUUID(),projectId:session.projectId,revision:session.revision,directionId:direction,viewId:a.viewId,text:String(a.text||'').trim(),author:'user',status:'open',at:new Date().toISOString()}]:[];
  const kind=action==='comment'?'feedback.submitted':a.kind;
  return native({type:'event',event:{id:a.eventId||randomUUID(),kind,projectId:session.projectId,revision:session.revision,directionId:direction,viewId:a.viewId,comments}});
 }
 throw Error('unknown studio action');
}
function inside(path){const absolute=resolve(project,path);const prefix=project+(process.platform==='win32'?'\\':'/');if(absolute!==project&&!absolute.startsWith(prefix))throw Error('path outside locked project');return absolute}
async function call(name,a={}){
 if(name==='craft_studio'||name==='craft_review')return studio(a);
 if(name==='craft_project'){
  if(a.action==='session'){const b=await readFile(join(project,'.craft','session.json'),'utf8');if(b.length>MAX)throw Error('session exceeds limit');return b}
  if(a.action==='check_scope')return codegraft(['check-scope','--allow',(a.allow||[]).join(',')]);
  return codegraft([a.action]);
 }
 if(name==='craft_design'){
  if(a.action==='shape'||a.action==='screens')return withSpec(a.spec,p=>codegraft([a.action,'--spec',p,...(a.baseUrl?['--base-url',a.baseUrl]:[])]));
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
async function shutdown(){if(stopping)return;stopping=true;await browserSession.shutdown();lines.close()}
lines.on('close',()=>{void shutdown()});
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>{void shutdown().finally(()=>process.exit(0))});
lines.on('line',async line=>{
 let m;
 try{
  if(line.length>MAX)throw Error('message exceeds limit');m=JSON.parse(line);
  if(m.method==='initialize')return send({jsonrpc:'2.0',id:m.id,result:{protocolVersion:m.params?.protocolVersion||'2025-06-18',capabilities:{tools:{},resources:{}},serverInfo:{name:'craft-visual-browser',version:'1.4.0'},instructions:'Use shape first, open craft_studio for the human, wait for direction.selected, generate screens, iterate feedback, then create the implementation contract only after design.approved.'}});
  if(m.method==='notifications/initialized')return;
  if(m.method==='ping')return send({jsonrpc:'2.0',id:m.id,result:{}});
  if(m.method==='resources/list')return send({jsonrpc:'2.0',id:m.id,result:{resources:[{uri:STUDIO_URI,name:'Craft Visual Studio',description:'Interactive cards, views and comments',mimeType:'text/html;profile=mcp-app'}]}});
  if(m.method==='resources/read'){
   if(m.params?.uri!==STUDIO_URI)throw Error('resource not found');const html=await readFile(join(packageRoot,'mcp','studio.html'),'utf8');
   let session={directions:[]};try{session=JSON.parse(await readFile(join(project,'.craft','session.json'),'utf8'))}catch(e){if(e.code!=='ENOENT')throw e}
   const csp={resourceDomains:previewOrigins(session),connectDomains:[],frameDomains:[]};
   return send({jsonrpc:'2.0',id:m.id,result:{contents:[{uri:STUDIO_URI,mimeType:'text/html;profile=mcp-app',text:html,_meta:{ui:{csp}}}]}});
  }
  if(m.method==='tools/list')return send({jsonrpc:'2.0',id:m.id,result:{tools}});
  if(m.method==='tools/call'){
   try{const value=await call(m.params?.name,m.params?.arguments);const text=typeof value==='string'?value:JSON.stringify(value);return send({jsonrpc:'2.0',id:m.id,result:{content:[{type:'text',text:text||'ok'}],structuredContent:typeof value==='object'?value:undefined}})}
   catch(e){return send({jsonrpc:'2.0',id:m.id,result:{content:[{type:'text',text:e.message}],isError:true}})}
  }
  send({jsonrpc:'2.0',id:m.id,error:{code:-32601,message:'Method not found'}});
 }catch(e){send({jsonrpc:'2.0',id:m?.id??null,error:{code:-32600,message:e.message}})}
});
