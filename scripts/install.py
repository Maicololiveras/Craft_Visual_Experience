#!/usr/bin/env python3
"""Offline skill installer. Python 3.9+. No admin rights, network or host config edits."""
import argparse,base64,shutil,tempfile,uuid
from pathlib import Path

def main():
 p=argparse.ArgumentParser(description=__doc__);p.add_argument('--project',required=True,type=Path);p.add_argument('--host',choices=['gentle','pi','codex','claude'],default='gentle');p.add_argument('--dry-run',action='store_true');p.add_argument('--replace',action='store_true');a=p.parse_args()
 root=a.project.expanduser().resolve()
 if not root.is_dir():p.error('Project folder does not exist')
 relative={'gentle':'skills','pi':'.pi/skills','codex':'.agents/skills','claude':'.claude/skills'}[a.host]
 target=root/relative/'craft-visual-experience'
 if target.is_symlink() or not target.parent.resolve().is_relative_to(root):p.error('Destination escapes project or is a symlink')
 source=Path(__file__).resolve().parents[1]/'skills'/'craft-visual-experience'
 if not (source/'SKILL.md').is_file():p.error('Skill source missing; clone the complete repository')
 files={str(f.relative_to(source)):base64.b64encode(f.read_bytes()).decode() for f in sorted(source.rglob('*')) if f.is_file() and '__pycache__' not in f.parts}
 for name in files:
  parts=Path(name).parts
  if Path(name).is_absolute() or '..' in parts:p.error('Unsafe payload path')
 print('Destination:',target)
 if a.dry_run:print('Dry run:',len(files),'files; no writes');return
 if target.exists():
  if not target.is_dir():p.error('Destination is not a directory')
  if all((target/n).is_file() and not (target/n).is_symlink() and (target/n).read_bytes()==base64.b64decode(v) for n,v in files.items()):print('Already installed; preserved existing files');return
  if not a.replace:p.error('Existing version differs. Use --replace to retain a backup and update.')
 target.parent.mkdir(parents=True,exist_ok=True);stage=Path(tempfile.mkdtemp(prefix='.craft-stage-',dir=target.parent));backup=None
 try:
  for name,value in files.items():
   file=stage/name;file.parent.mkdir(parents=True,exist_ok=True);file.write_bytes(base64.b64decode(value))
  if target.exists():backup=target.with_name(target.name+'.backup-'+uuid.uuid4().hex[:10]);target.rename(backup)
  try:stage.rename(target)
  except Exception:
   if backup and not target.exists():backup.rename(target)
   raise
 finally:
  if stage.exists():shutil.rmtree(stage)
 print('Installed craft-visual-experience')
 if backup:print('Previous version:',backup)
 if a.host=='gentle':print('Next, from your project: gentle-ai skill-registry refresh')
 else:print('Ask the host: Use craft-visual-experience for my UI task')
if __name__=='__main__':main()
