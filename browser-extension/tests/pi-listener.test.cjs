const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs/promises');const path=require('node:path');const os=require('node:os');const {stripTypeScriptTypes}=require('node:module');
test('Pi listener delivers review and implementation once per receipt and stops',async()=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'craft-pi-'));const craft=path.join(root,'.craft');await fs.mkdir(path.join(craft,'events'),{recursive:true});
 await fs.writeFile(path.join(craft,'session.json'),JSON.stringify({projectId:'p',revision:'r1'}));
 for(const [i,kind]of ['feedback.submitted','implementation.requested','findings.approved','comments.saved'].entries())await fs.writeFile(path.join(craft,'events',i+'.json'),JSON.stringify({id:String(i),kind,projectId:'p',revision:'r1'}));
 const code=stripTypeScriptTypes(await fs.readFile(path.join(__dirname,'../../extensions/craft-review.ts'),'utf8'));const mod=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
 const commands={},hooks={},messages=[];mod.default({registerCommand:(k,v)=>commands[k]=v,on:(k,v)=>hooks[k]=v,sendUserMessage:(...x)=>messages.push(x)});
 const ctx={cwd:root,ui:{notify:()=>{}}};
 try{await commands['craft-listen'].handler('',ctx);assert.equal(messages.length,3);await commands['craft-listen'].handler('',ctx);assert.equal(messages.length,3);assert.equal((await fs.readdir(path.join(craft,'handled'))).length,3)}
 finally{await hooks.session_shutdown();await fs.rm(root,{recursive:true,force:true})}
});
