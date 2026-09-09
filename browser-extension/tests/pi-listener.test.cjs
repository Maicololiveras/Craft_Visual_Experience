const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs/promises');const path=require('node:path');const os=require('node:os');const {pathToFileURL}=require('node:url');const {stripTypeScriptTypes}=require('node:module');
test('Pi listener delivers review and implementation once per receipt and stops',async()=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'craft-pi-'));const craft=path.join(root,'.craft');await fs.mkdir(path.join(craft,'events'),{recursive:true});
 await fs.writeFile(path.join(craft,'session.json'),JSON.stringify({projectId:'p',revision:'r1'}));
 for(const [i,kind]of ['feedback.submitted','implementation.requested','findings.approved','comments.saved','reference.added'].entries())await fs.writeFile(path.join(craft,'events',i+'.json'),JSON.stringify({id:String(i),kind,projectId:'p',revision:'r1'}));
 const code=stripTypeScriptTypes(await fs.readFile(path.join(__dirname,'../../extensions/craft-review.ts'),'utf8'));const modulePath=path.join(root,'craft-review.mjs');await fs.writeFile(modulePath,code);const mod=await import(pathToFileURL(modulePath));
 const commands={},hooks={},messages=[],registrations=[];mod.default({registerCommand:(k,v)=>commands[k]=v,on:(k,v)=>hooks[k]=v,sendUserMessage:(...x)=>messages.push(x),events:{emit:(name,request)=>{registrations.push({name,request});request.result={ok:true,registration:{dispose(){}}}}}});
 const ctx={cwd:root,ui:{notify:()=>{}}};
 try{await hooks.session_start({},ctx);assert.equal(registrations[0].name,'pi-mcp-adapter:runtime-register:v1');assert.equal(registrations[0].request.definition.env.CRAFT_PROJECT,root);assert.match(registrations[0].request.definition.args[0],/mcp[/\\]craft-mcp\.mjs$/);await commands['craft-listen'].handler('',ctx);assert.equal(messages.length,4);assert.match(messages.find(m=>m[0].includes('referencia visual'))[0],/No reinicies la elección/);await commands['craft-listen'].handler('',ctx);assert.equal(messages.length,4);assert.equal((await fs.readdir(path.join(craft,'handled'))).length,4)}
 finally{await hooks.session_shutdown();await fs.rm(root,{recursive:true,force:true})}
});
