from pathlib import Path
from zipfile import ZipFile,ZIP_DEFLATED
root=Path(__file__).resolve().parents[1];out=root/'dist';out.mkdir(exist_ok=True)
with ZipFile(out/'visual-feedback-extension.zip','w',ZIP_DEFLATED) as z:
 for p in sorted((root/'browser-extension').rglob('*')):
  if p.is_file():z.write(p,p.relative_to(root/'browser-extension'))
print(out/'visual-feedback-extension.zip')
