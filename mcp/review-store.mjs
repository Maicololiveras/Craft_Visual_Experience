import {readFile,writeFile,mkdir,rename,readdir,realpath} from 'node:fs/promises';
import {join,resolve,sep} from 'node:path';
import {randomUUID,createHash} from 'node:crypto';

export class ReviewStore {
 constructor(project,native){this.project=project;this.native=native;this.tail=Promise.resolve()}
 transact(fn){const next=this.tail.then(fn);this.tail=next.catch(()=>{});return next}
 async read(){try{return JSON.parse(await readFile(join(this.project,'.craft/studio-review.json'),'utf8'))}catch(e){if(e.code!=='ENOENT')throw e;return {drafts:[],receipts:[],resolutions:[]}}}
 async save(state){const dir=join(this.project,'.craft');await mkdir(dir,{recursive:true});const tmp=join(dir,'.review-'+randomUUID());await writeFile(tmp,JSON.stringify(state),{mode:0o600});await rename(tmp,join(dir,'studio-review.json'))}
 async session(){const session=(await this.native({type:'session'})).session;const state=await this.read();
  const dir=join(this.project,'.craft/events');let files=[];try{files=(await readdir(dir)).filter(f=>f.endsWith('.json'))}catch(e){if(e.code!=='ENOENT')throw e}
  const ids=new Set(state.receipts.map(r=>r.event.id));
  for(const file of files){const event=JSON.parse(await readFile(join(dir,file),'utf8'));if(event.projectId===session.projectId&&!ids.has(event.id)&&event.comments?.length)state.receipts.push({event,status:'persisted'})}
  return {...session,review:state};
 }
 async action(a){return this.transact(async()=>{
  const session=(await this.native({type:'session'})).session,state=await this.read();
  if(a.revision!==session.revision)throw Error('La revisión cambió. Actualiza antes de enviar.');
  const direction=session.directions.find(d=>d.id===(a.directionId||session.workflow?.selectedDirection));
  if(!direction)throw Error('Selecciona una dirección');
  const scope=c=>c.projectId===session.projectId&&c.revision===session.revision&&c.directionId===direction.id;
  if(a.action==='comment'){
   if(!(a.viewId==='proposal'&&direction.url)&&!direction.views.some(v=>v.id===a.viewId))throw Error('Vista no registrada');
   if(typeof a.text!=='string'||!a.text.trim()||a.text.length>4000)throw Error('Comentario inválido');
   if(state.drafts.filter(scope).length>=20)throw Error('Envía los 20 comentarios pendientes');
   const anchor=a.anchor;
   if(anchor&&(typeof anchor!=='object'||Array.isArray(anchor)||JSON.stringify(anchor).length>2000||!Number.isFinite(anchor.x)||!Number.isFinite(anchor.y)||anchor.x<0||anchor.x>1||anchor.y<0||anchor.y>1))throw Error('Ancla inválida');
   state.drafts.push({id:randomUUID(),projectId:session.projectId,revision:session.revision,directionId:direction.id,viewId:a.viewId,text:a.text.trim(),anchor,author:'user',status:'draft',at:new Date().toISOString()});await this.save(state);
  }else if(a.action==='discard'){
   state.drafts=state.drafts.filter(c=>!(scope(c)&&c.id===a.commentId));await this.save(state);
  }else if(a.action==='select'||a.action==='submit'){
   const kind=a.action==='select'?'direction.selected':a.kind;
   if(!['direction.selected','feedback.submitted','design.approved'].includes(kind))throw Error('Acción desconocida');
   const pending=state.drafts.filter(scope);
   if(kind==='design.approved'&&pending.length)throw Error('Envía o elimina los comentarios pendientes');
   const comments=kind==='feedback.submitted'?pending.map(c=>({...c,status:'open'})):[];
   const event={id:a.eventId||randomUUID(),kind,projectId:session.projectId,revision:session.revision,directionId:direction.id,comments};
   // Keep the exact envelope for retries: a lost response must not duplicate feedback.
   const retry=state.receipts.find(r=>r.event.id===event.id);
   if(retry&&retry.event.kind!==kind)throw Error('ID reutilizado con otra acción');
   const receipt=retry||{event,status:'sending'};
   if(!retry){state.receipts.push(receipt);await this.save(state)}
   await this.native({type:'event',event:receipt.event});receipt.status='persisted';
   const ids=new Set(receipt.event.comments.map(c=>c.id));state.drafts=state.drafts.filter(c=>!ids.has(c.id));await this.save(state);
  }else throw Error('Acción de revisión desconocida');
  return this.session();
 })}
 async feedback({after='',limit=20}={}){
  const dir=join(this.project,'.craft/events');let files=[];try{files=(await readdir(dir)).filter(f=>f.endsWith('.json'))}catch(e){if(e.code!=='ENOENT')throw e}
  const events=await Promise.all(files.map(async f=>JSON.parse(await readFile(join(dir,f),'utf8'))));
  const rows=events.map(e=>({...e,cursor:e.receivedAt+'|'+e.id})).sort((a,b)=>a.cursor.localeCompare(b.cursor)).filter(e=>e.cursor>after);
  const slice=rows.slice(0,Math.max(1,Math.min(50,limit)));const state=await this.read();
  return {events:slice,next:slice.at(-1)?.cursor||after,hasMore:rows.length>slice.length,resolutions:state.resolutions};
 }
 async resolve(a){return this.transact(async()=>{
  if(!a.commentId||typeof a.text!=='string'||!a.text.trim()||a.text.length>2000)throw Error('commentId and verification summary required');
  const feedback=await this.feedback({limit:50});let events=feedback.events,cursor=feedback.next,more=feedback.hasMore;
  while(more){const batch=await this.feedback({after:cursor,limit:50});events.push(...batch.events);cursor=batch.next;more=batch.hasMore}
  const comment=events.flatMap(e=>e.comments||[]).find(c=>c.id===a.commentId);if(!comment)throw Error('Unknown submitted comment');
  const evidence=await realpath(resolve(this.project,a.evidence||''));const base=await realpath(join(this.project,'.codegraft/evidence'));
  if(!evidence.startsWith(base+sep))throw Error('Evidence must be inside .codegraft/evidence');
  const bytes=await readFile(evidence);if(!bytes.length||bytes.length>32*1024*1024)throw Error('Invalid evidence');
  const state=await this.read();const record={commentId:a.commentId,sourceRevision:comment.revision,status:'addressed',text:a.text,evidence:a.evidence,sha256:createHash('sha256').update(bytes).digest('hex'),at:new Date().toISOString()};
  state.resolutions=state.resolutions.filter(r=>r.commentId!==a.commentId);state.resolutions.push(record);await this.save(state);return record;
 })}
}
