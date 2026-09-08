"""Generate editable Excalidraw/SVG mobile concepts. Optional PNG preview requires Pillow."""
import json,argparse,html,math
from pathlib import Path
p=argparse.ArgumentParser();p.add_argument('output',type=Path);p.add_argument('--title',default='WEGcode');a=p.parse_args();a.output.mkdir(parents=True,exist_ok=True)
root=Path(__file__).resolve().parents[1];icons={i['name']:i['paths'] for i in json.loads((root/'assets/icons.json').read_text())};scene=[];seq=0;svgs=[]
def base(t,x,y,w,h,stroke='#243845',fill='transparent'):
 global seq;seq+=1
 return dict(id='mv-'+str(seq),type=t,x=x,y=y,width=w,height=h,angle=0,strokeColor=stroke,backgroundColor=fill,fillStyle='solid',strokeWidth=1,strokeStyle='solid',roughness=0,opacity=100,groupIds=[],frameId=None,roundness=None,seed=seq,version=1,versionNonce=seq,isDeleted=False,boundElements=None,updated=1,link=None,locked=False)
try:
 from PIL import Image,ImageDraw,ImageFont
 font=next((q for q in ['/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf','C:/Windows/Fonts/arial.ttf','/System/Library/Fonts/Supplemental/Arial.ttf'] if Path(q).exists()),None)
except ImportError:font=None
previews=[]
for di,(device,w,h) in enumerate([('iOS',390,844),('Android compacto',360,800),('Android amplio',412,915)]):
 for si,screen in enumerate(['Inicio','Conversación','Documento','Comentarios']):
  ox=si*490;oy=di*1060;parts=[];elems=[]
  if font:im=Image.new('RGB',(w,h),'#FCFCFA');draw=ImageDraw.Draw(im)
  def box(x,y,ww,hh,fill='#FFFFFF',stroke='#E2E7E8',r=8):
   e=base('rectangle',x,y,ww,hh,stroke,fill);e['roundness']={'type':3} if r else None;elems.append(e);parts.append(f'<rect x="{x}" y="{y}" width="{ww}" height="{hh}" rx="{r}" fill="{fill}" stroke="{stroke}"/>')
   if font:draw.rounded_rectangle((x,y,x+ww,y+hh),radius=r,fill=fill,outline=stroke)
  def text(s,x,y,size=14,c='#243845'):
   lines=s.split('\n');e=base('text',x,y,max(len(l) for l in lines)*size*.58,len(lines)*size*1.4,c);e.update(text=s,originalText=s,fontSize=size,fontFamily=2,textAlign='left',verticalAlign='top',containerId=None,autoResize=True,lineHeight=1.4);elems.append(e)
   for i,l in enumerate(lines):
    parts.append(f'<text x="{x}" y="{y+i*size*1.4+size}" font-size="{size}" font-family="Arial,sans-serif" fill="{c}">{html.escape(l)}</text>')
    if font:draw.text((x,y+i*size*1.4),l,font=ImageFont.truetype(font,size),fill=c)
  def icon(name,x,y):
   for path in icons[name]:
    pts=[(x+u*.8,y+v*.8) for u,v in path];xx,yy=pts[0];e=base('line',xx,yy,max(u for u,v in pts)-min(u for u,v in pts),max(v for u,v in pts)-min(v for u,v in pts));e.update(points=[[u-xx,v-yy] for u,v in pts],lastCommittedPoint=None,startBinding=None,endBinding=None,startArrowhead=None,endArrowhead=None,strokeWidth=1.4);elems.append(e);parts.append('<polyline points="'+' '.join(f'{u},{v}' for u,v in pts)+'" fill="none" stroke="#243845" stroke-width="1.4" stroke-linejoin="round" stroke-linecap="round"/>')
    if font:draw.line(pts,fill='#243845',width=1,joint='curve')
  box(0,0,w,h,'#FCFCFA','#DCE3E5',20);text('9:41',24,17,12);text('Wi-Fi  100%',w-101,17,11)
  text(a.title,24,64,20);icon('settings',w-44,63);text('Informe de mantenimiento',24,102,12,'#677983')
  if screen=='Inicio':
   text('¿En qué te ayudo?',24,229,26);text('Describe tu tarea o añade\nun documento del proyecto.',24,283,15,'#677983')
   for j,s in enumerate(['Preparar un documento','Revisar una hoja de cálculo','Buscar información']):box(24,374+j*56,w-48,44);text(s,39,387+j*56,13)
  elif screen=='Conversación':
   box(24,163,w-48,79,'#EEF5F8');text('Resume los documentos\ny señala los pendientes.',40,183,15)
   text(a.title,24,285,12,'#086DA7');text('Estoy revisando la información.\nPrepararé un resumen claro\ncon sus fuentes.',24,323,15)
   icon('file-text',24,429);text('Revisando 3 documentos',56,431,13);text('Ver avance',56,469,13,'#086DA7')
  elif screen=='Documento':
   box(17,157,w-34,h-425);text('Resumen de mantenimiento',31,182,17);text('Borrador · versión 2',31,218,11,'#677983');text('Durante agosto se revisaron\nlos equipos programados.\n\nEl informe reúne hallazgos\ny actividades pendientes.',31,260,14)
   box(29,386,w-58,67,'#E7F2F7','#E7F2F7');text('Confirmar la fecha de\nla próxima intervención.',38,403,14);text('Seleccionado · añadir comentario',31,479,12,'#086DA7')
  else:
   text('Comentarios',24,168,23);box(24,222,w-48,164);text('01 · Recomendación final',39,243,14);text('«Hazlo más claro y añade\nuna recomendación breve».',39,284,14);text('Pendiente',39,348,12,'#086DA7');box(24,416,w-48,48,'#086DA7','#086DA7');text('Preparar una propuesta',42,431,14,'#FFFFFF');text('El original se conserva.\nRevisarás el cambio antes de aplicarlo.',24,505,12,'#677983')
  box(17,h-196,w-34,102);text('Escribe lo que necesitas…',31,h-178,14,'#677983');icon('paperclip',31,h-133);icon('microphone',68,h-133);icon('arrow-up',w-49,h-133)
  for x,n,label in [(37,'chat','Chat'),(w/2-10,'folder','Proyecto'),(w-60,'comment','Avance')]:icon(n,x,h-67);text(label,x-2,h-38,10,'#677983')
  box(w/2-48,h-10,96,3,'#243845','#243845',1)
  title=base('text',ox,oy,440,30);label=f'{device} / {screen}';title.update(text=label,originalText=label,fontSize=18,fontFamily=2,textAlign='left',verticalAlign='top',containerId=None,autoResize=True,lineHeight=1.25);scene.append(title)
  for e in elems:e['x']+=ox;e['y']+=oy+50;e['groupIds']=[f'{di}-{si}'];scene.append(e)
  name=f'{di+1}-{si+1}';(a.output/(name+'.svg')).write_text(f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}">'+''.join(parts)+'</svg>')
  if font:
   im.save(a.output/(name+'.png'))
   if si==0 or si==3:previews.append((device+' / '+screen,im))
(a.output/'Mobile-views.excalidraw').write_text(json.dumps(dict(type='excalidraw',version=2,source='https://excalidraw.com',elements=scene,appState={'viewBackgroundColor':'#EDF0F1'},files={}),ensure_ascii=False))
if font:
 out=Image.new('RGB',(1350,1100),'#EDF0F1');d=ImageDraw.Draw(out)
 for j,(label,im) in enumerate(previews):
  col=j//2;row=j%2;x=col*450;y=row*550;d.text((x+20,y+12),label,font=ImageFont.truetype(font,14),fill='#243845');im.thumbnail((420,498));out.paste(im,(x+100,y+43))
 out.save(a.output/'Mobile-preview.png')
print('12 editable mobile views created')
