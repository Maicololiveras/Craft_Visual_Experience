const {test}=require('node:test');const assert=require('node:assert/strict');const vm=require('node:vm');const fs=require('node:fs');const {webcrypto}=require('node:crypto');
test('native view captures registered target, preserves artifact and approves only explicit IDs',async()=>{
 let listener;const session={projectId:'p',revision:'r1',directions:[{id:'a',views:[{id:'settings',surface:'windows',target:'123'}]}]};
 const events=[];let data={comments:[],craftSession:session};
 const api={runtime:{id:'test',getURL:s=>'chrome-extension://test/'+s,onMessage:{addListener:f=>listener=f},sendNativeMessage:async(_,m)=>{events.push(m);if(m.type==='capture')return{ok:true,artifact:'.codegraft/evidence/one.png',sha256:'hash',preview:'data:image/jpeg;base64,AA=='};return{ok:true}}},storage:{local:{get:async()=>structuredClone(data),set:async d=>Object.assign(data,structuredClone(d))}}};
 const ctx=vm.createContext({chrome:api,URL,crypto:webcrypto});vm.runInContext(fs.readFileSync(__dirname+'/../chrome/studio-worker.js','utf8')+'\n'+fs.readFileSync(__dirname+'/../chrome/background.js','utf8'),ctx);
 const panel={id:'test',url:'chrome-extension://test/panel.html'};const call=(type,extra={})=>new Promise(r=>listener({type,...extra},panel,r));
 await call('craft-select',{directionId:'a',eventId:webcrypto.randomUUID()});assert.equal((await call('craft-view',{viewId:'settings'})).ok,true);assert.equal(events[1].viewId,'settings');assert.equal(data.activeReview.native,true);
 assert.equal((await call('craft-native-comment',{text:'Botón fuera de vista'})).ok,true);assert.equal(data.comments[0].evidence,'.codegraft/evidence/one.png');assert.equal(data.comments[0].author,'user');
 assert.equal((await call('craft-approve-findings',{findingIds:[],eventId:webcrypto.randomUUID()})).ok,false);
 assert.equal((await call('craft-approve-findings',{findingIds:['chosen'],eventId:webcrypto.randomUUID()})).ok,true);assert.deepEqual(events.at(-1).event.findingIds,['chosen']);
 assert.equal((await call('craft-submit',{kind:'feedback.submitted',eventId:webcrypto.randomUUID()})).ok,true);assert.equal(events.at(-1).event.capture,undefined);assert.equal(data.comments[0].status,'submitted');
});
