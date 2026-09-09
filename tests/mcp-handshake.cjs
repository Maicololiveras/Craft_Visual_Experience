const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
test('Studio script completes SDK 1.7.2 handshake before requesting data',async()=>{
 const {McpUiInitializeRequestSchema}=await import('@modelcontextprotocol/ext-apps');
 const html=fs.readFileSync(path.join(__dirname,'../mcp/studio.html'),'utf8'),script=html.match(/<script>([\s\S]*?)<\/script>/)[1];
 const handlers=[];const dispatch=e=>handlers.forEach(fn=>fn(e));let initialized=false,requested=false;const nodes=new Map();
 const parent={postMessage(m){if(m.method==='ui/initialize'){McpUiInitializeRequestSchema.parse(m);queueMicrotask(()=>dispatch({source:parent,data:{jsonrpc:'2.0',id:m.id,result:{protocolVersion:'2026-01-26'}}}))}else if(m.method==='ui/notifications/initialized')initialized=true;else if(m.method==='tools/call'){assert.ok(initialized);requested=true;queueMicrotask(()=>dispatch({source:parent,data:{jsonrpc:'2.0',id:m.id,result:{structuredContent:{directions:[]}}}}))}}};
 const context={};
 vm.runInNewContext(script,{window:context,clearTimeout(){},parent,document:{getElementById(id){if(!nodes.has(id))nodes.set(id,{replaceChildren(){}});return nodes.get(id)}},addEventListener(name,fn){if(name==='message')handlers.push(fn)},setTimeout(){},setInterval(){},Map,Promise,Error});
 await new Promise(r=>setImmediate(r));assert.ok(requested);assert.equal(nodes.get('status')?.textContent,undefined);
});

test('Studio ignores late snapshots while preserving deferred human edits',()=>{
 const script=fs.readFileSync(path.join(__dirname,'../mcp/studio.html'),'utf8').match(/<script>([\s\S]*?)<\/script>/)[1],nodes=new Map(),context={};
 const env=vm.createContext({window:context,parent:{postMessage(){}},document:{getElementById(id){if(!nodes.has(id))nodes.set(id,{replaceChildren(){}});return nodes.get(id)}},addEventListener(){},setTimeout(){},clearTimeout(){},setInterval(){},Map,Promise,Error});
 vm.runInContext(script,env);
 vm.runInContext(`render=()=>{};renderLibrary=()=>{};renderReferences=()=>{};
 hydrate({directions:[],revision:'r1',snapshot:{source:'test',sequence:1}});
 hydrate({directions:[],revision:'r2',snapshot:{source:'test',sequence:3}});
 hydrate({directions:[],revision:'r1',snapshot:{source:'test',sequence:2}});`,env);
 assert.equal(vm.runInContext('session.revision',env),'r2');
 vm.runInContext(`editPatches.set('title',{text:'humano'});hydrate({directions:[],revision:'r3',snapshot:{source:'test',sequence:5}});hydrate({directions:[],revision:'r2',snapshot:{source:'test',sequence:4}});`,env);
 assert.equal(vm.runInContext('deferredSession.revision',env),'r3');assert.equal(vm.runInContext("editPatches.get('title').text",env),'humano');
 vm.runInContext("editPatches.clear();hydrate({directions:[],revision:'r2',snapshot:{source:'test',sequence:4}})",env);assert.equal(vm.runInContext('session.revision',env),'r3');assert.equal(vm.runInContext('deferredSession',env),null,'applying the saved revision must resume automatic refresh');
 vm.runInContext("hydrate({directions:[],revision:'r4',snapshot:{source:'test',sequence:6}})",env);assert.equal(vm.runInContext('session.revision',env),'r4');
});
