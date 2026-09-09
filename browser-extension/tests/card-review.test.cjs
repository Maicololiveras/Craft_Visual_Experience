const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const {webcrypto}=require('node:crypto');

test('generated cards are reviewable and approval is a distinct event',async()=>{
 let listener;
 const session={projectId:'p',revision:'r1',workflow:{stage:'reviewing',selectedDirection:'focus'},directions:[{id:'focus',views:[{id:'today',surface:'card',preview:'http://127.0.0.1/today.svg'}]}]};
 const events=[];let data={comments:[]};
 const api={runtime:{id:'test',getURL:s=>'chrome-extension://test/'+s,onMessage:{addListener:f=>listener=f},sendNativeMessage:async(_,m)=>{if(m.type==='session')return{ok:true,session};events.push(m.event);return{ok:true,id:m.event?.id}}},storage:{local:{get:async()=>structuredClone(data),set:async d=>Object.assign(data,structuredClone(d))}}};
 const ctx=vm.createContext({chrome:api,URL,crypto:webcrypto});vm.runInContext(fs.readFileSync(__dirname+'/../chrome/studio-worker.js','utf8')+'\n'+fs.readFileSync(__dirname+'/../chrome/background.js','utf8'),ctx);
 const panel={id:'test',url:'chrome-extension://test/panel.html'};const call=(type,extra={})=>new Promise(r=>listener({type,...extra},panel,r));
 assert.equal((await call('craft-session')).ok,true);
 assert.equal(data.activeReview.directionId,'focus');
 assert.equal((await call('craft-view',{viewId:'today'})).ok,true);
 assert.equal(data.activeReview.card,true);
 assert.equal((await call('craft-native-comment',{text:'Aumenta el contraste'})).ok,true);
 assert.equal(data.comments[0].preview,'http://127.0.0.1/today.svg');
 assert.equal((await call('craft-submit',{kind:'design.approved',eventId:webcrypto.randomUUID()})).ok,false);
 assert.equal((await call('craft-submit',{kind:'feedback.submitted',eventId:webcrypto.randomUUID()})).ok,true);
 data.comments=[];
 assert.equal((await call('craft-submit',{kind:'design.approved',eventId:webcrypto.randomUUID()})).ok,true);
 assert.equal(events.at(-1).kind,'design.approved');
});
