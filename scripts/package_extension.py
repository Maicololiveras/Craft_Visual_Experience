from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
root=Path(__file__).resolve().parents[1]; out=root/'dist'; out.mkdir(exist_ok=True)
for browser in ['chrome','firefox']:
    name='craft-studio-chrome.zip' if browser=='chrome' else 'visual-feedback-firefox.zip'
    with ZipFile(out/name,'w',ZIP_DEFLATED) as z:
        for p in sorted((root/'browser-extension'/browser).rglob('*')):
            if p.is_file(): z.write(p,p.relative_to(root/'browser-extension'/browser))
    with ZipFile(out/name) as z: assert 'manifest.json' in z.namelist()
    print(out/name)
# Keep the old artifact name for existing CI consumers, with a loadable manifest at root.
(out/'visual-feedback-extension.zip').write_bytes((out/'craft-studio-chrome.zip').read_bytes())
