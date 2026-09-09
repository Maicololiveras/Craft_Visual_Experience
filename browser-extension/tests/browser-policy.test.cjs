const {test}=require('node:test');const assert=require('node:assert/strict');
test('Studio CSP uses only exact registered HTTP origins',async()=>{
 const {previewOrigins,httpOrigin}=await import('../../adapters/browser_session.mjs');
 assert.deepEqual(previewOrigins({directions:[{preview:'http://127.0.0.1:8080/card.svg',views:[{url:'http://127.0.0.1:8080/app',preview:'http://localhost:9090/view.svg'}]}]}),['http://127.0.0.1:8080','http://localhost:9090']);
 assert.equal(previewOrigins({directions:[]}).includes('https://external.example'),false);
 for(const value of ['file:///tmp/a','https://*.example/a','https://user:pass@example.com/a','javascript:alert(1)'])assert.throws(()=>httpOrigin(value));
});
