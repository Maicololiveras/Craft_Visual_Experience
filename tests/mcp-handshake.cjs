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
