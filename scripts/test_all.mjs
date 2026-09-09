import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {dirname,resolve} from 'node:path';
import nativePaths from '../mcp/native-path.cjs';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
function run(command,args,env=process.env){const r=spawnSync(command,args,{cwd:root,stdio:'inherit',env});if(r.error){console.error(r.error.message);process.exit(1)}if(r.status!==0)process.exit(r.status||1)}
const browserOnly=process.argv.includes('--browser-only');
if(!browserOnly){
 run(process.execPath,['scripts/build_native.mjs']);
 run(process.execPath,['--test','browser-extension/tests/*.test.cjs']);
 run(process.platform==='win32'?'python':'python3',['scripts/validate.py']);
 run('go',['-C','engine','test','./...']);
}
const bin=nativePaths.nativeExecutable(root,{requireBinary:true});
run(process.execPath,['--test','tests/native-path.cjs','tests/mcp-handshake.cjs','tests/mcp-browser-e2e.cjs','tests/mcp-embedded-flow.cjs','tests/open-design-flow.cjs','tests/design-editor-flow.cjs','tests/artwork-flow.cjs','tests/canvas-flow.cjs','tests/layout-flow.cjs'],{...process.env,CRAFT_TEST_BROWSER:'1',CRAFT_CODEGRAFT_BIN:bin.command});
