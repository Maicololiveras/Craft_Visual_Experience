const {test}=require('node:test');const assert=require('node:assert/strict');const vm=require('node:vm');const fs=require('node:fs');const {webcrypto}=require('node:crypto');
test('save serializes comments, redacts query and rejects invalid sender and full storage',async()=>{
 let listener,data={comments:[]},captures=0;
 const api={runtime:{id:'test',onMessage:{addListener:f=>listener=f}},tabs:{get:async()=>({id:1,active:true,windowId:1,url:'https://example.test/page?token=secret#private'}),captureVisibleTab:async()=>{captures++;return 'data:image/jpeg;base64,AA=='}},storage:{local:{get:async()=>structuredClone(data),set:async d=>{data=structuredClone(d)}}}};
 vm.runInNewContext(fs.readFileSync(__dirname+'/../chrome/background.js','utf8'),{chrome:api,URL,crypto:webcrypto,console});
 const save=(c,s={id:'test',tab:{id:1}})=>new Promise(r=>listener({type:'vf-save',comment:c},s,r));
 const comment={text:'Botón cortado',capture:false,anchor:[0,0,.1,.2],viewport:{width:390,height:800},scroll:{x:0,y:0}};
 assert.equal((await save(comment,{id:'wrong',tab:{id:1}})).ok,false);
 const results=await Promise.all([save(comment),save({...comment,capture:true})]);assert.ok(results.every(r=>r.ok));assert.equal(data.comments.length,2);assert.equal(captures,1);assert.equal(data.comments[0].screen,'https://example.test/page');assert.equal(data.comments[0].status,'open');
 for(let i=2;i<20;i++)assert.equal((await save(comment)).ok,true);
 assert.equal((await save(comment)).ok,false);assert.equal(data.comments.length,20);
});
