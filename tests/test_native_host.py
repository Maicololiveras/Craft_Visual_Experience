import importlib.util, io, json, struct, tempfile, unittest, uuid
from pathlib import Path
spec=importlib.util.spec_from_file_location('host',Path(__file__).resolve().parents[1]/'native-host/host.py')
host=importlib.util.module_from_spec(spec);spec.loader.exec_module(host)
class NativeHostTests(unittest.TestCase):
 def test_delivery_retry_revision_and_continue(self):
  with tempfile.TemporaryDirectory() as d:
   root=Path(d);(root/'.craft').mkdir()
   s={'projectId':'p','revision':'r1','directions':[{'id':'a','views':[{'id':'home'}]}]}
   (root/'.craft/session.json').write_text(json.dumps(s))
   event={'id':str(uuid.uuid4()),'kind':'feedback.submitted','projectId':'p','revision':'r1','directionId':'a','comments':[{'text':'Más contraste','viewId':'home','projectId':'p','directionId':'a','revision':'r1'}]}
   msg={'type':'event','event':event}
   self.assertTrue(host.dispatch(msg,root)['ok']);host.dispatch(msg,root)
   self.assertEqual(len(list((root/'.craft/events').glob('*.json'))),1)
   event['revision']='r2'
   with self.assertRaises(ValueError):host.dispatch(msg,root)
   event['revision']='r1';event['kind']='implementation.requested'
   with self.assertRaises(ValueError):host.dispatch(msg,root)
   event['comments']=[];event['id']=str(uuid.uuid4())
   self.assertTrue(host.dispatch(msg,root)['ok'])
   payload=json.dumps({'type':'session'}).encode();out=io.BytesIO()
   host.run(io.BytesIO(struct.pack('=I',len(payload))+payload),out,root)
   self.assertEqual(json.loads(out.getvalue()[4:])['session']['revision'],'r1')
 def test_truncated_and_oversized_frames(self):
  for raw in [b'1',struct.pack('=I',host.MAX_MESSAGE+1),struct.pack('=I',10)+b'{}']:
   with self.assertRaises(ValueError):host.run(io.BytesIO(raw),io.BytesIO(),Path('.'))
