import {spawnSync} from 'node:child_process';
import {mkdirSync} from 'node:fs';
import {dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const name=process.platform==='win32'&&process.arch==='x64'?'codegraft-windows-amd64.exe':process.platform==='darwin'&&process.arch==='arm64'?'codegraft-darwin-arm64':process.platform==='win32'?'codegraft.exe':'codegraft';
mkdirSync(resolve(root,'dist'),{recursive:true});
const output=resolve(root,'dist',name);
const result=spawnSync('go',['-C',resolve(root,'engine'),'build','-trimpath','-o',output,'./cmd/codegraft'],{stdio:'inherit',env:{...process.env,GOOS:undefined,GOARCH:undefined}});
if(result.error){console.error('No se pudo ejecutar Go. Instala Go 1.23+ y vuelve a ejecutar npm run build:native.');process.exit(1)}
if(result.status!==0)process.exit(result.status||1);
console.log('Binario creado: '+output);
