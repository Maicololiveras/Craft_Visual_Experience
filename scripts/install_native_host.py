"""Install an explicit extension ID + project for the current OS/browser."""
import argparse, json, os, re, shlex, shutil, sys
from pathlib import Path
p=argparse.ArgumentParser()
p.add_argument('--extension-id', required=True)
p.add_argument('--project', type=Path, required=True)
p.add_argument('--browser', choices=['chrome','edge'], default='chrome')
p.add_argument('--binary', type=Path, help='Compiled codegraft binary; default dist/codegraft(.exe)')
p.add_argument('--destination', type=Path, default=Path.home()/'.craft-native')
a=p.parse_args()
if not re.fullmatch('[a-p]{32}', a.extension_id): p.error('ID de Chrome/Edge inválido')
project=a.project.resolve()
if not (project/'.craft/session.json').is_file(): p.error('Crea primero .craft/session.json en el proyecto')
dest=a.destination.resolve(); dest.mkdir(parents=True,exist_ok=True)
binary=(a.binary or Path(__file__).resolve().parents[1]/'dist'/('codegraft.exe' if sys.platform=='win32' else 'codegraft')).resolve()
if not binary.is_file(): p.error('Compila primero el motor Go: go -C engine build -o ../dist/codegraft ./cmd/codegraft (Windows: codegraft.exe)')
launcher=dest/('codegraft.exe' if sys.platform=='win32' else 'codegraft')
shutil.copy2(binary,launcher)
if sys.platform!='win32': launcher.chmod(0o700)
(dest/'adapters').mkdir(exist_ok=True)
shutil.copy2(Path(__file__).resolve().parents[1]/'adapters/screenview_lite.py',dest/'adapters/screenview_lite.py')
(dest/'config.json').write_text(json.dumps({'project':str(project),'python':sys.executable,'adapter':str(dest/'adapters/screenview_lite.py')}),encoding='utf-8')
manifest={'name':'dev.craft.visual','description':'Craft Visual local review bridge','path':str(launcher),'type':'stdio','allowed_origins':['chrome-extension://'+a.extension_id+'/']}
manifest_path=dest/'dev.craft.visual.json'
manifest_path.write_text(json.dumps(manifest,indent=2),encoding='utf-8')
if sys.platform=='win32':
    import winreg
    vendor='Google\\Chrome' if a.browser=='chrome' else 'Microsoft\\Edge'
    with winreg.CreateKey(winreg.HKEY_CURRENT_USER,'Software\\'+vendor+'\\NativeMessagingHosts\\dev.craft.visual') as k:
        winreg.SetValueEx(k,'',0,winreg.REG_SZ,str(manifest_path))
else:
    if sys.platform=='darwin':
        base=Path.home()/'Library/Application Support'/('Google/Chrome' if a.browser=='chrome' else 'Microsoft Edge')
    else:
        base=Path.home()/'.config'/('google-chrome' if a.browser=='chrome' else 'microsoft-edge')
    hosts=base/'NativeMessagingHosts';hosts.mkdir(parents=True,exist_ok=True)
    shutil.copy2(manifest_path,hosts/manifest_path.name)
print('Puente registrado para',project,'·',a.browser)
