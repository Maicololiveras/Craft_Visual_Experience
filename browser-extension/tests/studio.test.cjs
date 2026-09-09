const {test}=require('node:test');const assert=require('node:assert/strict');const vm=require('node:vm');const fs=require('node:fs');const {webcrypto}=require('node:crypto');
test('studio keeps feedback pending on disconnect and isolates direction/revision',async()=>{
 let listener,fail=false;const session={projectId:'p',revision:'r1',directions:[{id:'a',views:[{id:'home',url:'https://example.test/'}]},{id:'b',views:[{id:'home',url:'https://example.test/'}]}]};
 let data={comments:[]};const events=[];
 const api={runtime:{id:'test',getURL:s=>'chrome-extension://test/'+s,onMessage:{addListener:f=>listener=f},sendNativeMessage:async(_,m)=>{if(fail)throw Error('Disconnected');if(m.type==='session')return{ok:true,session};events.push(m.event);return{ok:true,id:m.event.id}}},tabs:{query:async()=>[{id:1}],update:async()=>{},get:async()=>({id:1,active:true,url:'https://example.test/'})},storage:{local:{get:async()=>structuredClone(data),set:async d=>Object.assign(data,structuredClone(d))}}};
 const context=vm.createContext({chrome:api,URL,crypto:webcrypto});vm.runInContext(fs.readFileSync(__dirname+'/../chrome/studio-worker.js','utf8')+'\n'+fs.readFileSync(__dirname+'/../chrome/background.js','utf8'),context);
 const panel={id:'test',url:'chrome-extension://test/panel.html'};
 const call=(type,extra={},sender=panel)=>new Promise(r=>listener({type,...extra},sender,r));
 assert.equal((await call('craft-session',{}, {id:'test',tab:{id:1}})).ok,false);
 assert.equal((await call('craft-session')).ok,true);
 await call('craft-select',{directionId:'a',eventId:webcrypto.randomUUID()});await call('craft-view',{viewId:'home'});
 await call('vf-save',{comment:{text:'Contraste',capture:false}},{id:'test',tab:{id:1}});
 assert.equal(data.comments[0].viewId,'home');assert.equal((await call('craft-select',{directionId:'b',eventId:webcrypto.randomUUID()})).ok,false);
 assert.equal((await call('craft-submit',{kind:'implementation.requested',eventId:webcrypto.randomUUID()})).ok,false);
 fail=true;assert.equal((await call('craft-submit',{kind:'feedback.submitted',eventId:webcrypto.randomUUID()})).ok,false);assert.equal(data.comments[0].status,'open');
 fail=false;assert.equal((await call('craft-submit',{kind:'feedback.submitted',eventId:webcrypto.randomUUID()})).ok,true);assert.equal(data.comments[0].status,'submitted');assert.equal(events.length,2);
 data.craftSession.revision='r2';assert.equal((await call('craft-submit',{kind:'implementation.requested',eventId:webcrypto.randomUUID()})).ok,false);
});
