const {accessSync,constants}=require('node:fs');
const {resolve,join}=require('node:path');
function binaryName(platform=process.platform,arch=process.arch){
 return platform==='win32'&&arch==='x64'?'codegraft-windows-amd64.exe':platform==='darwin'&&arch==='arm64'?'codegraft-darwin-arm64':platform==='win32'?'codegraft.exe':'codegraft';
}
function nativeExecutable(root,{explicit=process.env.CRAFT_CODEGRAFT_BIN,requireBinary=false}={}){
 const candidate=explicit?resolve(explicit):join(root,'dist',binaryName());
 try{accessSync(candidate,constants.X_OK);return {command:candidate,prefix:[],mode:'binary'}}catch{
  if(explicit||requireBinary)throw Error('Codegraft binary unavailable: '+candidate+'. Run npm run build:native or correct CRAFT_CODEGRAFT_BIN.');
 }
 return {command:'go',prefix:['-C',join(root,'engine'),'run','./cmd/codegraft'],mode:'go-run'};
}
module.exports={binaryName,nativeExecutable};
