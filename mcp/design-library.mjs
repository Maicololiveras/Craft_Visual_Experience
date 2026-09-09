import {readFile,writeFile,mkdir,rm,realpath,stat} from 'node:fs/promises';
import {join,resolve,sep} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash,randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';

export class DesignLibrary {
 constructor(project,{codegraft,withSpec,origin,transact}){Object.assign(this,{project,codegraft,withSpec,origin,transact});this.cache=new Map()}
 async read(command){return JSON.parse(await this.codegraft(command))}
 async catalog(name){let stamp;try{stamp=(await stat(join(this.project,'.codegraft',name),{bigint:true})).mtimeNs.toString()}catch(e){if(e.code!=='ENOENT')throw e;return []}const previous=this.cache.get(name);if(previous?.stamp===stamp)return previous.value;const value=await this.read([name]);this.cache.set(name,{stamp,value});return value}
 async list(){return this.catalog('artifacts')}
 async references(){return this.catalog('references')}
 async generateImage(spec){const result=await this.transact(()=>this.withSpec(spec,p=>this.read(['image','--spec',p])));this.cache.delete('references');return result}
 async imageStatus(){return this.read(['image-status'])}
 async inspect(id){return this.read(['artifact','--artifact',id])}
 async edit(a){return this.transact(()=>this.withSpec({revision:a.revision,directionId:a.directionId,changes:a.changes,operations:a.operations},p=>this.read(['edit','--spec',p,'--base-url',this.origin()])))}
 async restore(a){return this.transact(()=>this.read(['restore','--artifact',a.artifactId,'--revision',a.revision,'--base-url',this.origin()]))}
 async reference(a){const result=await this.transact(()=>this.withSpec({path:a.path,title:a.title||'',notes:a.notes||'',sourceUrl:a.sourceUrl||'',notify:!!a.notify,revision:a.revision||''},p=>this.read(['reference','--spec',p])));this.cache.delete('references');return result}
 async upload(a){
  if(typeof a.data!=='string'||a.data.length>12*1024*1024||! /^[A-Za-z0-9+/]*={0,2}$/.test(a.data))throw Error('Invalid image data');
  const bytes=Buffer.from(a.data,'base64');if(bytes.length>8*1024*1024)throw Error('Reference exceeds 8 MiB');
  const dir=join(this.project,'.codegraft','.mcp-tmp');await mkdir(dir,{recursive:true});const path=join(dir,'upload-'+randomUUID());await writeFile(path,bytes,{mode:0o600});try{return await this.reference({...a,path,notify:true})}finally{await rm(path,{force:true})}
 }
 async image(id){const refs=await this.references(),ref=refs.find(r=>r.id===id);if(!ref)throw Error('Unknown reference');return {...ref,_image:(await readFile(join(this.project,ref.path))).toString('base64'),_mime:ref.mimeType}}
 async export(a){
  const artifact=await this.inspect(a.artifactId);if(a.viewId&&!artifact.screens.screens.some(v=>v.id===a.viewId))throw Error('Unknown artifact view');
  if(!['png','pdf'].includes(a.format))return this.read(['export','--artifact',a.artifactId,'--format',a.format||'html']);
  if(!artifact.html)throw Error('Native TUI export uses ANSI');
  const source=await realpath(join(this.project,artifact.html));if(!source.startsWith(this.project+sep))throw Error('Artifact escaped the project');
  const viewport=a.viewport||{width:1280,height:900};if(!Number.isInteger(viewport.width)||!Number.isInteger(viewport.height)||viewport.width<320||viewport.width>2560||viewport.height<320||viewport.height>1800)throw Error('Invalid viewport');
  const html=await readFile(source);const key=createHash('sha256').update(html).update(JSON.stringify({format:a.format,viewId:a.viewId||'',viewport,renderer:1})).digest('hex').slice(0,20);
  const relative='.codegraft/cards/library/'+artifact.id+'/'+key+'.'+a.format,path=join(this.project,relative);
  let cached=false;try{cached=(await stat(path)).size>0}catch(e){if(e.code!=='ENOENT')throw e}
  if(!cached){
   let chromium;try{({chromium}=createRequire(join(this.project,'package.json'))('playwright'))}catch{({chromium}=createRequire(import.meta.url)('playwright'))}
   const browser=await chromium.launch({headless:true,executablePath:process.env.CRAFT_CHROMIUM_PATH||undefined});
   try{const page=await browser.newPage({viewport});await page.route('http://**/*',r=>r.abort());await page.route('https://**/*',r=>r.abort());await page.goto(pathToFileURL(source).href+(a.viewId?'#'+a.viewId:''));await page.evaluate(()=>document.fonts.ready);const bytes=a.format==='png'?await page.screenshot({fullPage:true}):await page.pdf({format:'A4',printBackground:true,margin:{top:'12mm',bottom:'12mm',left:'10mm',right:'10mm'}});await writeFile(path,bytes,{mode:0o600})}finally{await browser.close()}
  }
  const bytes=await readFile(path);return {artifactId:a.artifactId,path:relative,format:a.format,sha256:createHash('sha256').update(bytes).digest('hex'),bytes:bytes.length,cached};
 }
}
