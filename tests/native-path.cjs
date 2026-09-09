const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {binaryName,nativeExecutable}=require('../mcp/native-path.cjs');
test('packaged paths agree on Windows, Linux and macOS; explicit missing binaries never fall back',()=>{
 assert.equal(binaryName('win32','x64'),'codegraft-windows-amd64.exe');assert.equal(binaryName('darwin','arm64'),'codegraft-darwin-arm64');assert.equal(binaryName('linux','x64'),'codegraft');
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'craft-bin-'));try{assert.throws(()=>nativeExecutable(root,{explicit:path.join(root,'missing.exe')}),/binary unavailable/);assert.throws(()=>nativeExecutable(root,{explicit:'',requireBinary:true}),/binary unavailable/);assert.equal(nativeExecutable(root,{explicit:''}).mode,'go-run')}finally{fs.rmSync(root,{recursive:true,force:true})}
});
