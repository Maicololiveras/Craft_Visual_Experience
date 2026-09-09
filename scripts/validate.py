from pathlib import Path
import json,subprocess,sys,xml.etree.ElementTree as ET
root=Path(__file__).resolve().parents[1]
pkg=json.loads((root/'package.json').read_text(encoding='utf-8'));assert pkg['pi']['skills']==['./skills']
assert (root/'CHANGELOG.md').read_text(encoding='utf-8').splitlines()[0] == '# '+pkg['version'], 'Changelog must start with the package version'
assert 'CHANGELOG.md' in pkg['files'], 'Package must include the changelog'
for p in (root/'browser-extension').glob('*/manifest.json'):
 m=json.loads(p.read_text(encoding='utf-8'));assert m['manifest_version']==3
 for f in [m['action']['default_popup']]+list(m['background'].get('scripts',[]))+([m['background']['service_worker']] if 'service_worker' in m['background'] else []):assert (p.parent/f).is_file()
for p in (root/'examples').rglob('*.excalidraw'):
 d=json.loads(p.read_text(encoding='utf-8'));ids=[e['id'] for e in d['elements']];assert len(ids)==len(set(ids)),p
for p in (root/'browser-extension').rglob('*.js'):subprocess.run(['node','--check',str(p)],check=True)
subprocess.run([sys.executable,'-m','unittest','discover','-s',str(root/'tests')],check=True)
print('Package, manifests, Excalidraw IDs, JavaScript and installer validated.')

assert (root/'examples/interactive/index.html').read_bytes()==(root/'skills/craft-visual-experience/assets/interactive-preview.html').read_bytes(), 'Prototype copies drifted'
subprocess.run(['node','--check',str(root/'skills/craft-visual-experience/scripts/web_probe.mjs')],check=True)
