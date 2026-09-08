import importlib.util,sys,unittest
from pathlib import Path
from unittest.mock import patch
spec=importlib.util.spec_from_file_location('screenview_lite',Path(__file__).resolve().parents[1]/'adapters/screenview_lite.py')
module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
class AdapterTests(unittest.TestCase):
 def test_android_names_device_and_rejects_bad_output(self):
  with patch.object(module,'run',side_effect=[b'device\n',b'not a png']) as run:
   with self.assertRaises(RuntimeError):module.capture('android','device-123')
   self.assertEqual(run.call_args_list[1].args[0],['adb','-s','device-123','exec-out','screencap','-p'])
 def test_tui_is_named_and_not_claimed_graphical(self):
  with patch.object(module,'run',return_value=b'\x1b[31mTUI') as run:
   (data,meta),ext=module.capture('tui','demo:0.1')
   self.assertEqual(ext,'ansi');self.assertEqual(meta['kind'],'terminal-ansi')
   self.assertEqual(run.call_args.args[0],['tmux','capture-pane','-p','-e','-t','demo:0.1'])
 def test_no_implicit_target_or_native_platform_claim(self):
  with self.assertRaises(ValueError):module.capture('android','')
  if sys.platform!='win32':
   with self.assertRaises(RuntimeError):module.capture('windows','123',True)
