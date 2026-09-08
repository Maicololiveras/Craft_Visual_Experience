import argparse,json,uuid,datetime,os
from pathlib import Path
p=argparse.ArgumentParser();p.add_argument('action',choices=['add','mark']);p.add_argument('file',type=Path);p.add_argument('id',nargs='?');p.add_argument('--screen');p.add_argument('--revision');p.add_argument('--text');p.add_argument('--status',choices=['addressed','verified','obsolete']);p.add_argument('--evidence',type=Path);p.add_argument('--kind',choices=['visual-static','browser','native']);p.add_argument('--result');a=p.parse_args()
data=json.loads(a.file.read_text()) if a.file.exists() else {'version':1,'comments':[]}
now=datetime.datetime.now(datetime.timezone.utc).isoformat()
if a.action=='add':
 if not all([a.screen,a.revision,a.text]):p.error('add requires screen, revision, text')
 item={'id':str(uuid.uuid4()),'screen':a.screen,'revision':a.revision,'text':a.text,'status':'open','history':[{'at':now,'status':'open'}]};data['comments'].append(item)
else:
 item=next((c for c in data['comments'] if c['id']==a.id),None)
 if not item:p.error('unknown comment ID')
 if not a.status:p.error('status is required')
 if a.status in ['addressed','verified'] and (not a.evidence or not a.evidence.is_file() or not a.kind or not a.result):p.error('requires existing evidence file, kind and result')
 item['status']=a.status;item['history'].append({'at':now,'status':a.status,'evidence':str(a.evidence.resolve()) if a.evidence else None,'kind':a.kind,'result':a.result})
a.file.parent.mkdir(parents=True,exist_ok=True)
tmp=a.file.with_name(a.file.name+'.'+uuid.uuid4().hex+'.tmp');tmp.write_text(json.dumps(data,ensure_ascii=False,indent=2));os.replace(tmp,a.file)
print(item['id'])
