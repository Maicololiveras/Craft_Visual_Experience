import unittest,tempfile,subprocess,sys
from pathlib import Path
SCRIPT=Path(__file__).resolve().parents[1]/'scripts/install.py'
class InstallerTests(unittest.TestCase):
 def test_dryrun_install_idempotent_and_backup(self):
  with tempfile.TemporaryDirectory() as tmp:
   root=Path(tmp)
   def run(*args):return subprocess.run([sys.executable,str(SCRIPT),'--project',str(root),*args],capture_output=True,text=True)
   self.assertEqual(run('--dry-run').returncode,0);self.assertEqual(list(root.iterdir()),[])
   for host,folder in [('gentle','skills'),('pi','.pi/skills'),('codex','.agents/skills'),('claude','.claude/skills')]:
    self.assertEqual(run('--host',host).returncode,0)
    target=root/folder/'craft-visual-experience';self.assertTrue((target/'SKILL.md').is_file())
    self.assertIn('Already',run('--host',host).stdout)
    (target/'SKILL.md').write_text('personal version')
    self.assertNotEqual(run('--host',host).returncode,0)
    self.assertEqual(run('--host',host,'--replace').returncode,0)
    self.assertTrue(any((p/'SKILL.md').read_text()=='personal version' for p in target.parent.glob('*.backup-*')))
 def test_missing_project(self):
  with tempfile.TemporaryDirectory() as tmp:
   run=subprocess.run([sys.executable,str(SCRIPT),'--project',str(Path(tmp)/'missing')],capture_output=True)
   self.assertNotEqual(run.returncode,0)
if __name__=='__main__':unittest.main()
