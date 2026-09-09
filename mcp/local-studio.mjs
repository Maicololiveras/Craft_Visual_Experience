import {createServer} from 'node:http';
import {randomBytes,timingSafeEqual} from 'node:crypto';
import {readFile,realpath,stat,writeFile,rename,rm,mkdir} from 'node:fs/promises';
import {join,resolve,sep,extname} from 'node:path';

export class LocalStudio {
 constructor(project,{html,session,action,browser}){Object.assign(this,{project,html,session,action,browser});this.token=randomBytes(32).toString('hex')}
 async start(){
  if(this.starting)return this.starting;
  this.starting=this.boot();try{return await this.starting}catch(e){await this.close().catch(()=>{});throw e}finally{this.starting=null}
 }
 async boot(){
  if(this.server)return {url:this.origin+'/studio#'+this.token,origin:this.origin};
  this.server=createServer((req,res)=>{void this.handle(req,res).catch(e=>{if(!res.headersSent)res.writeHead(400,{'Content-Type':'application/json'});res.end(JSON.stringify({error:e.message}))})});
  await new Promise((ok,fail)=>{this.server.once('error',fail);this.server.listen(0,'127.0.0.1',ok)});
  this.origin='http://127.0.0.1:'+this.server.address().port;
  // Restore generated previews after restart; never rewrite user application URLs.
  try{const file=join(this.project,'.craft/session.json'),s=JSON.parse(await readFile(file,'utf8'));for(const d of s.directions||[])for(const v of [d,...d.views||[]])for(const key of ['url','preview']){if(v[key]){const u=new URL(v[key]);if(u.pathname.startsWith('/.codegraft/cards/'))v[key]=this.origin+u.pathname}}const tmp=file+'.studio-tmp';await writeFile(tmp,JSON.stringify(s));await rename(tmp,file)}catch(e){if(e.code!=='ENOENT')throw e}
  await mkdir(join(this.project,'.craft'),{recursive:true});
  await writeFile(join(this.project,'.craft/studio-connection.json'),JSON.stringify({url:this.origin+'/studio#'+this.token}),{mode:0o600});
  return {url:this.origin+'/studio#'+this.token,origin:this.origin};
 }
 async handle(req,res){
  res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');
  if(req.headers.host!==new URL(this.origin).host)throw Error('Invalid host');
  const path=new URL(req.url,this.origin).pathname;
  if(path==='/api'){
   if(req.method!=='POST'||(req.headers.origin&&req.headers.origin!==this.origin))throw Error('Invalid request origin');
   const supplied=Buffer.from(req.headers['x-craft-token']||''),expected=Buffer.from(this.token);
   if(supplied.length!==expected.length||!timingSafeEqual(supplied,expected))throw Error('Invalid Studio token');
   let body='';for await(const bytes of req){body+=bytes;if(body.length>12*1024*1024)throw Error('Request exceeds limit')}
   const a=JSON.parse(body);let value;
   if(a.action==='open'||a.action==='refresh')value=await this.session();
   else if(a.action==='browser-open'){await this.browser.call({action:'open',mode:'visible',owner:'human',directionId:a.directionId,viewId:a.viewId,target:a.target||'runtime'});value=await this.session()}
   else if(a.action==='browser-control'){this.browser.setControl(a.owner);value=await this.session()}
   else if(a.action==='browser-close'){await this.browser.call({action:'close'});value=await this.session()}
   else value=await this.action(a);
   res.setHeader('Content-Type','application/json');res.end(JSON.stringify(value));return;
  }
  if(req.method!=='GET')throw Error('Method not allowed');
  if(path==='/studio'){
   const session=await this.session();const origins=new Set([this.origin]);for(const d of session.directions||[])for(const v of [d,...d.views||[]])for(const key of ['url','preview'])if(v[key]?.startsWith('http'))origins.add(new URL(v[key]).origin);
   res.setHeader('Content-Security-Policy',`default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: ${[...origins].join(' ')}; connect-src 'self'; frame-src ${[...origins].join(' ')}; frame-ancestors 'none'; base-uri 'none'; form-action 'none'`);
   res.setHeader('Content-Type','text/html; charset=utf-8');res.end(await readFile(this.html));return;
  }
  if(!path.startsWith('/.codegraft/cards/'))throw Error('Unknown resource');
  const {file,type,bytes}=await this.readArtifact(decodeURIComponent(path));
  res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'");if(new URL(req.url,this.origin).searchParams.has('download'))res.setHeader('Content-Disposition','attachment; filename=craft-'+file.split(/[\\/]/).at(-1));res.setHeader('Content-Type',type+'; charset=utf-8');res.end(bytes);
 }
 async readArtifact(path){
  if(typeof path!=='string'||!/^\/?\.codegraft\/cards\//.test(path)||path.includes('\\')||path.includes('\0'))throw Error('Invalid artifact path');
  const base=await realpath(join(this.project,'.codegraft/cards')),file=await realpath(resolve(this.project,path.replace(/^\//,'')));
  if(!base.startsWith(this.project+sep)||!file.startsWith(base+sep))throw Error('Resource outside cards');
  const types={'.html':'text/html','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.ansi':'text/plain','.json':'application/json','.pdf':'application/pdf'},type=types[extname(file)];
  const info=await stat(file);if(!type||!info.isFile()||info.size>8*1024*1024)throw Error('Unsupported artifact');
  const bytes=await readFile(file);if(bytes.length>8*1024*1024)throw Error('Unsupported artifact');return {file,type,bytes};
 }
 async close(){if(!this.server)return;const server=this.server;this.server=null;server.closeAllConnections();await rm(join(this.project,'.craft/studio-connection.json'),{force:true});await new Promise(r=>server.close(r))}
}
