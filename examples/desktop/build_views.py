from pathlib import Path
import json,html,copy,math
from PIL import Image,ImageDraw,ImageFont
R=Path(__file__).parent; icons={i['name']:i for i in json.loads((R/'icons.json').read_text())}
INK='#203340';MUT='#64747D';LINE='#E2E7E8';BG='#FCFCFA';ACC='#086DA7';TINT='#EEF5F8';OK='#2E7255';RED='#AD493D'
font='/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf';bold='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf';mono='/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf'
seq=0
class View:
 def __init__(self,id,title,mode,note):
  self.id=id;self.title=title;self.mode=mode;self.note=note;self.e=[];self.svg=[];self.im=Image.new('RGB',(1200,800),BG);self.d=ImageDraw.Draw(self.im)
 def base(self,t,x,y,w,h,c=INK,b='transparent',sw=1):
  global seq;seq+=1
  e=dict(id=f'{self.id}-{seq}',type=t,x=x,y=y,width=w,height=h,angle=0,strokeColor=c,backgroundColor=b,fillStyle='solid',strokeWidth=sw,strokeStyle='solid',roughness=0,opacity=100,groupIds=[self.id],frameId=None,roundness=None,seed=seq,version=1,versionNonce=seq,isDeleted=False,boundElements=None,updated=1,link=None,locked=False)
  self.e.append(e);return e
 def box(self,x,y,w,h,fill=BG,stroke=LINE,r=6):
  e=self.base('rectangle',x,y,w,h,stroke,fill);e['roundness']={'type':3} if r else None
  self.svg.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}" fill="{fill}" stroke="{stroke}"/>');self.d.rounded_rectangle((x,y,x+w,y+h),radius=r,fill=fill,outline=stroke)
 def text(self,s,x,y,size=14,c=INK,heavy=False,code=False):
  f=ImageFont.truetype(mono if code else bold if heavy else font,size);width=max(self.d.textlength(line,font=f) for line in s.split('\n'));h=len(s.split('\n'))*size*1.4
  e=self.base('text',x,y,width,h,c);e.update(text=s,originalText=s,fontSize=size,fontFamily=3 if code else 2,textAlign='left',verticalAlign='top',containerId=None,autoResize=True,lineHeight=1.4)
  for i,line in enumerate(s.split('\n')):
   yy=y+i*size*1.4;self.svg.append(f'<text x="{x}" y="{yy+size}" font-family="{"monospace" if code else "Arial,sans-serif"}" font-size="{size}" fill="{c}" font-weight="{"600" if heavy else "400"}">{html.escape(line)}</text>');self.d.text((x,yy),line,font=f,fill=c)
 def path(self,pts,c=INK,sw=1.5):
  x,y=pts[0];xs=[p[0] for p in pts];ys=[p[1] for p in pts];e=self.base('line',x,y,max(xs)-min(xs),max(ys)-min(ys),c,sw=sw);e.update(points=[[a-x,b-y] for a,b in pts],lastCommittedPoint=None,startBinding=None,endBinding=None,startArrowhead=None,endArrowhead=None)
  self.svg.append('<polyline points="'+' '.join(f'{a:.2f},{b:.2f}' for a,b in pts)+f'" fill="none" stroke="{c}" stroke-width="{sw}" stroke-linecap="round" stroke-linejoin="round"/>');self.d.line(pts,fill=c,width=max(1,round(sw)),joint='curve')
 def rule(self,x,y,w):self.path([(x,y),(x+w,y)],LINE,1)
 def icon(self,name,x,y,size=20,c=INK):
  for p in icons[name]['paths']:self.path([(x+a*size/24,y+b*size/24) for a,b in p],c,1.4)
 def button(self,s,x,y,w=130,primary=False):
  self.box(x,y,w,36,ACC if primary else '#FFFFFF',ACC if primary else LINE);self.text(s,x+13,y+9,12,'#FFFFFF' if primary else INK)
 def tag(self,s,x,y,color=ACC):self.text(s,x,y,11,color,True)
 def heading(self,title,sub=''):
  self.text(title,108,100,25,heavy=True)
  if sub:self.text(sub,108,142,13,MUT)
 def row(self,y,icon,title,sub='',right='',x=108,w=1028):
  self.icon(icon,x+4,y+8,22);self.text(title,x+44,y+4,15);self.text(sub,x+44,y+28,12,MUT)
  if right:self.text(right,x+w-170,y+13,12,ACC)
  self.rule(x,y+59,w)
 def composer(self,context='',busy=False):
  if context:self.text(context,198,640,11,MUT)
  self.box(180,663,870,98,'#FFFFFF',LINE,12);self.text('Escribe lo que necesitas…',200,680,15,MUT);self.icon('paperclip',200,726,18);self.icon('microphone',236,726,18)
  self.text('Automático' if self.mode=='WORK' else 'Modelo automático',282,728,11,MUT);self.icon('chevron-down',403,727,14,MUT)
  self.box(1001,711,34,34,ACC,ACC,8);self.icon('stop' if busy else 'arrow-up',1008,718,20,'#FFFFFF')
  self.text('Detener' if busy else 'Enter para enviar · Mayús + Enter para otra línea',180,775,10,MUT)
 def shell(self,active='chat',project=None,busy=False,context=''):
  self.box(0,0,1200,800,BG,LINE,0);self.box(0,0,64,800,'#F3F5F4',LINE,0)
  self.icon('plus',21,24,22)
  nav=['chat','folder','globe','workflow','skill']
  for i,n in enumerate(nav):
   y=104+i*55
   if n==active:self.box(12,y-8,40,40,TINT,TINT,9)
   self.icon(n,22,y+2,20,ACC if n==active else MUT)
  self.icon('search',22,606,20,MUT);self.icon('settings',22,660,20,MUT)
  self.box(13,730,38,38,'#FFFFFF',LINE,6);self.text('WEG',17,742,11,ACC,True)
  self.text('WEGcode',90,22,17,heavy=True);self.tag(self.mode,192,28)
  self.text(project or ('ecosistema-praxisgenai' if self.mode=='DEV' else 'Proyecto · Informe de mantenimiento'),295,26,13,MUT)
  self.icon('chevron-down',616,27,14,MUT);self.icon('more-horizontal',1110,26,20,MUT);self.icon('user',1156,23,22,MUT)
  self.rule(64,64,1136);self.composer(context,busy)
 def paragraph(self,lines,x=198,y=200):self.text(lines,x,y,16)
 def save(self):
  (R/'vistas').mkdir(exist_ok=True);(R/'svg').mkdir(exist_ok=True);(R/'png').mkdir(exist_ok=True)
  payload=dict(type='excalidraw',version=2,source='https://excalidraw.com',elements=self.e,appState={'viewBackgroundColor':'#F1F3F4'},files={})
  (R/'vistas'/f'{self.id}.excalidraw').write_text(json.dumps(payload,ensure_ascii=False));(R/'svg'/f'{self.id}.svg').write_text('<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800" viewBox="0 0 1200 800">'+''.join(self.svg)+'</svg>');self.im.save(R/'png'/f'{self.id}.png')
views=[]
def new(id,title,mode='DEV',note='',active='chat',busy=False):
 v=View(id,title,mode,note);v.shell(active,busy=busy);views.append(v);return v
# Development: actual visible task, not a dashboard.
v=new('D01','Inicio Dev',note='Entrada limpia. Explorador, navegador y actividad cerrados.');v.text('¿Qué vamos a construir?',280,260,31,heavy=True);v.text('Tu proyecto está listo. Empieza por una idea o un cambio.',280,312,15,MUT)
for y,s in [(385,'Explorar este proyecto'),(433,'Continuar el último cambio'),(481,'Revisar un problema')]:v.icon('arrow-right',284,y,18,MUT);v.text(s,317,y,14)
v=new('D02','Conversación y streaming',note='La respuesta crece en el mismo mensaje; el estado de herramientas se despliega a petición.',busy=True);v.text('Añade una búsqueda por nombre a la lista de proyectos.',200,132,17);v.rule(198,180,810);v.tag('WEGcode',198,211);v.paragraph('Voy a localizar la lista y comprobar cómo filtra los datos.\nDespués añadiré la búsqueda y verificaré el resultado.',y=244);v.box(198,350,670,58,TINT,TINT);v.icon('code',214,368);v.text('Leyendo ProjectList.tsx',248,367,14);v.text('Ver actividad',722,369,12,ACC);v.text('Puedes seguir escribiendo mientras avanzo.',198,449,13,MUT)
v=new('D03','Explorador y editor',active='folder',note='Se abre al pedir un archivo; selección anclada al archivo y su versión.');v.box(64,65,236,565,'#F8F9F7',LINE,0);v.text('ARCHIVOS',88,94,11,MUT,True)
for k,s in enumerate(['src','  components','    ProjectList.tsx','    SearchInput.tsx','  services','tests','package.json']):v.text(s,88,137+k*38,13,ACC if k==2 else INK)
v.text('ProjectList.tsx',327,98,16,heavy=True);v.text('src / components',327,129,12,MUT);v.rule(326,163,810);v.box(326,235,760,65,TINT,TINT,0);v.text('01  export function ProjectList({ projects }) {\n02    const [query, setQuery] = useState("");\n03    const filtered = projects.filter(project =>\n04      project.name.includes(query)\n05    );\n06    return <List items={filtered} />;\n07  }',330,192,15,code=True);v.button('Preguntar sobre selección',326,464,214);v.text('Líneas 3–4 seleccionadas',566,475,12,MUT)
v=new('D04','Navegador de desarrollo',active='globe',note='Abierto por el agente para comprobar UI. No roba foco si hay selección o edición activa.');v.box(102,95,1038,493,'#FFFFFF',LINE,8);v.icon('arrow-left',119,110);v.text('localhost:5173 / proyectos',160,112,13,MUT);v.text('Abierto para verificar la búsqueda',809,113,11,ACC);v.rule(102,148,1038);v.text('Proyectos',150,187,27,heavy=True);v.box(150,252,604,42,'#FFFFFF',LINE);v.icon('search',165,264,18,MUT);v.text('Energía',200,264,14)
for k,s in enumerate(['Energía solar · Norte','Energía y mantenimiento']):v.row(326+k*83,'folder',s,'Actualizado hoy','Abrir',150,880)
v=new('D05','Diff y revisión',active='folder',note='Se abre al existir una propuesta relevante; aplicar y descartar son explícitos.');v.heading('Revisar cambios','2 archivos · propuesta sin aplicar');v.button('Aplicar cambios',983,108,154,True);v.text('ProjectList.tsx',109,200,15,heavy=True);v.box(108,242,495,274,'#FFF7F5',LINE);v.box(620,242,517,274,'#F3F9F5',LINE);v.tag('ANTES',128,259,RED);v.tag('PROPUESTA',640,259,OK);v.text('const visible = projects;\n\nreturn (\n  <List items={visible} />\n);',129,307,15,code=True);v.text('const visible = filter(projects, query);\n\nreturn (\n  <SearchInput onChange={setQuery} />\n  <List items={visible} />\n);',640,307,14,code=True);v.button('Descartar',108,546,110);v.text('Consultar pruebas y comentarios',244,557,13,ACC)
v=new('D06','Orquestador y subagentes',active='workflow',busy=True,note='FG y BG explícitos. Detener una tarea no cancela automáticamente las demás.');v.heading('Actividad del proyecto','Un orquestador · 3 tareas delegadas');v.row(192,'orchestrator','Orquestador','Coordina la búsqueda y reúne los resultados','En curso')
for y,a,b,c in [(272,'Exploración','FG · Localizando componentes','Completado'),(352,'Implementación','FG · Añadiendo el filtro','En curso'),(432,'Revisión','BG · Comprobando casos límite','En curso')]:v.row(y,'subagent',a,b,c)
v.button('Ver conversación',108,548,165);v.button('Detener selección',291,548,167)
v=new('D07','Plan SDD',active='workflow',note='Plan desplegado solo para cambios que requieren ese recorrido.');v.heading('Cambio · Búsqueda de proyectos','Plan de trabajo y artefactos del cambio')
for k,(a,b,c) in enumerate([('Explorar','Contexto y restricciones','Listo'),('Definir','Propuesta · especificación · diseño','Listo'),('Construir','Tareas y cambios de código','En curso'),('Verificar','Pruebas y revisión','Pendiente'),('Cerrar','Sincronizar y archivar','Pendiente')]):v.row(181+k*75,'check-circle' if k<2 else 'workflow',a,b,c)
v=new('D08','Pruebas y revisión',active='workflow',note='Estado de ejemplo. La implementación deberá enlazar evidencias reales.');v.heading('Verificación','Evidencia de la última ejecución · datos de ejemplo');v.row(190,'check-circle','Pruebas de búsqueda','12 correctas · 0 fallidas','Ver salida');v.row(270,'check-circle','Tipos y formato','Sin errores en el alcance cambiado','Ver resultado');v.row(350,'comment','Revisión','1 observación: contemplar acentos','Ver comentario');v.box(108,459,1028,118,TINT,TINT);v.text('Antes de cerrar',130,476,17,heavy=True);v.text('Resolver la observación y repetir la comprobación afectada.',130,511,14);v.button('Continuar',948,510,154,True)
v=new('D09','Skills y creación',active='skill',note='Selección de skill más editor breve; instalación y permisos se revisan antes de activar.');v.heading('Habilidades','Proyecto y biblioteca personal');v.button('Crear habilidad',979,105,158,True);v.row(189,'skill','Revisión de arquitectura','Proyecto · DDD, ADD y ADR','Activa');v.row(265,'skill','Pruebas de interfaz','Personal · interacción y accesibilidad','Activa');v.box(676,342,460,254,'#FFFFFF',LINE);v.text('Nueva habilidad',699,363,19,heavy=True);v.text('Nombre',700,412,12,MUT);v.box(700,438,410,36);v.text('Revisar contratos de API',712,448,13);v.text('Describe qué debe hacer y cuándo usarla.',700,493,13,MUT);v.button('Preparar borrador',700,538,180,True)
v=new('D10','Conectores MCP',active='skill',note='Estados de conexión reales, alcance por proyecto y reconexión.');v.heading('Herramientas y conexiones','El agente usa solo las capacidades habilitadas');v.button('Añadir conexión',974,105,164,True)
for k,(a,b,c) in enumerate([('Archivos del proyecto','Lectura y escritura en este proyecto','Conectado'),('Navegador','Inspección y capturas','Conectado'),('Engram','Memoria del proyecto','Conectado'),('Documentos internos','Necesita iniciar sesión de nuevo','Reconectar')]):v.row(192+k*85,'connector',a,b,c)
v=new('D11','Modelos y asignación',active='skill',note='Login solo mediante proveedores compatibles; no presupone uso de una suscripción en APIs arbitrarias.');v.heading('Modelos','Conexiones y asignación por tarea');v.row(192,'model','Proveedor principal','Conectado · credenciales protegidas','Configurar');v.row(272,'orchestrator','Orquestación','Automático · priorizar calidad','Cambiar');v.row(352,'subagent','Exploración y tareas de fondo','Automático · priorizar rapidez','Cambiar');v.row(432,'shield','Revisión','Usar un modelo distinto cuando esté disponible','Cambiar');v.text('La disponibilidad depende del proveedor y del tipo de acceso.',108,555,13,MUT)
v=new('D12','Proyectos y sesiones',active='folder',note='Abrir proyecto no altera sesiones previas. Búsqueda por nombre.');v.heading('Proyectos','Continúa donde lo dejaste');v.button('Abrir proyecto',985,105,151,True)
for k,(a,b) in enumerate([('ecosistema-praxisgenai','Búsqueda de proyectos · hace 12 min'),('WEGcode Desktop','Visor de documentos · ayer'),('Ingenierías Aliadas','Galería de proyectos · lunes')]):v.row(205+k*101,'folder',a,b,'Continuar')
v=new('D13','Terminal y eventos',active='workflow',note='Salida de herramientas, no razonamiento privado. Panel técnico bajo demanda.');v.heading('Salida de herramientas','Pruebas · ejecución terminada');v.box(108,194,1028,355,'#F3F5F4',LINE);v.text('$ npm test\n\nPASS  ProjectList.test.tsx\n  búsqueda por nombre\n  búsqueda sin resultados\n  normalización de acentos\n\nTests: 12 passed\nExit code: 0',132,219,15,code=True);v.button('Copiar salida',108,573,144);v.text('Ejecución ilustrativa',900,582,12,MUT)
v=new('D14','Consumo y diagnóstico',active='workflow',note='Solo mostrar cuotas y costes si el proveedor los informa.');v.heading('Estado del entorno','Diagnóstico y uso por conexión');v.row(192,'check-circle','Motor de agentes','Disponible · última comprobación hace un minuto','Revisar');v.row(272,'check-circle','Habilidades y configuración','Sin incidencias detectadas','Ver detalles');v.row(352,'model','Consumo del proveedor','El proveedor no informa cuota disponible','Actualizar');v.row(432,'memory','Memoria','Conectada al proyecto actual','Abrir');v.button('Exportar diagnóstico',108,556,190)
# Work: no branches, no logs, no technical route names.
v=new('W01','Inicio Work','WORK',note='Mismo shell. El usuario expresa una tarea y no configura herramientas.');v.text('¿En qué te ayudo hoy?',292,268,32,heavy=True);v.text('Estás trabajando en el proyecto Informe de mantenimiento.',292,322,14,MUT)
for y,s in [(395,'Preparar un documento'),(443,'Analizar una hoja de cálculo'),(491,'Buscar información')]:v.icon('arrow-right',295,y,18,MUT);v.text(s,328,y,14)
v=new('W02','Conversación Work','WORK',busy=True,note='Avance en lenguaje cotidiano, sin comandos ni subagentes.');v.text('Prepara el resumen de mantenimiento con estos archivos.',198,138,17);v.rule(198,189,815);v.tag('WEGcode',198,222);v.paragraph('Estoy revisando los documentos del proyecto.\nPrepararé un resumen con los puntos pendientes\ny señalaré cualquier dato que necesite confirmar.',y=259);v.box(198,392,712,60,TINT,TINT);v.icon('file-text',214,410);v.text('Revisando 3 documentos',251,411,14);v.text('Ver avance',794,412,12,ACC)
v=new('W03','Elegir proyecto','WORK',active='folder',note='Nombre y contexto cotidiano, sin rutas ni ramas.');v.heading('¿En qué proyecto trabajamos?','Tus conversaciones y documentos se guardan juntos.');v.button('Nuevo proyecto',979,105,158,True)
for k,(a,b) in enumerate([('Informe de mantenimiento','3 documentos · actualizado hoy'),('Capacitación del equipo','2 conversaciones · ayer'),('Presupuesto anual','1 hoja de cálculo · la semana pasada')]):v.row(203+k*102,'briefcase',a,b,'Abrir')
v=new('W04','Documentos del proyecto','WORK',active='folder',note='Muestra formato y capacidad disponible; no promete edición universal.');v.heading('Documentos','Informe de mantenimiento');v.button('Añadir archivos',979,105,158,True)
for k,(a,b,c) in enumerate([('Resumen de mantenimiento.docx','Documento · editable','Abrir'),('Costos.xlsx','Hoja de cálculo · editable','Abrir'),('Manual de equipo.pdf','PDF · lectura y comentarios','Abrir'),('Plano original.dwg','Vista no disponible en esta versión','Descargar')]):v.row(190+k*88,'file-text',a,b,c)
v=new('W05','Documento y comentarios','WORK',active='folder',note='La propuesta queda vinculada a la selección y a la versión del documento.');v.box(126,99,661,514,'#FFFFFF',LINE);v.text('Resumen de mantenimiento',166,134,24,heavy=True);v.text('Borrador · versión 2',166,174,12,MUT);v.text('Durante agosto se revisaron los equipos programados.\nEl informe reúne las intervenciones realizadas\ny las actividades pendientes de confirmación.',166,224,16);v.box(166,323,568,52,'#E6F1F6','#E6F1F6',0);v.text('Se recomienda revisar los equipos pendientes\nantes de programar la siguiente intervención.',174,328,15);v.text('Observaciones y responsables',166,420,19,heavy=True);v.text('La lista final se confirmará con el área de mantenimiento.',166,468,14);v.text('COMENTARIO',829,117,11,MUT,True);v.text('Sobre el párrafo seleccionado',829,157,14,heavy=True);v.text('Hazlo más claro y añade\nuna recomendación breve.',829,201,15);v.button('Proponer cambio',829,280,211,True);v.text('Se conserva el original.',829,337,12,MUT)
v=new('W06','Hoja de cálculo','WORK',active='folder',note='Selección de celdas, fórmula propuesta y resumen; aplicar requiere revisar la propuesta.');v.heading('Costos de mantenimiento','Costos.xlsx · hoja Resumen');v.box(109,198,792,321,'#FFFFFF',LINE,0)
for j,(a,b,c,d) in enumerate([('Equipo','Actividad','Horas','Costo'),('Transformador A','Inspección','4','320'),('Transformador B','Ajuste','6','480'),('Tablero principal','Limpieza','3','240'),('Total','','13','1.040')]):
 y=215+j*58
 if j==4:v.box(110,y-9,790,54,TINT,TINT,0)
 for x,s in zip([128,350,619,755],[a,b,c,d]):v.text(s,x,y,14,heavy=j in [0,4])
 v.rule(110,y+43,790)
v.text('Selección: D2:D4',933,216,12,MUT);v.text('Calcular el total',933,258,17,heavy=True);v.text('Sumaré los costos\nde las tres actividades.',933,303,14);v.button('Ver propuesta',933,377,184,True)
v=new('W07','Buscar y consultar fuentes','WORK',active='globe',note='El navegador se abre para mostrar una fuente; navegación técnica oculta.');v.heading('Información consultada','Fuentes del resumen de mantenimiento');v.box(108,194,685,404,'#FFFFFF',LINE);v.text('Manual del equipo',134,224,23,heavy=True);v.text('Documento interno · sección 4',134,267,12,MUT);v.text('Inspección periódica\n\nComprueba el estado de las conexiones y registra\nlos hallazgos antes de cerrar la intervención.\n\nConsulta la versión vigente del procedimiento\npara las condiciones aplicables al equipo.',134,323,16);v.text('Usado en tu resumen',830,225,17,heavy=True);v.text('Esta fuente respalda\nla lista de comprobaciones.',830,274,14);v.button('Ver documento',830,357,181);v.text('Fuente ilustrativa del diseño',134,556,11,MUT)
v=new('W08','Comparar cambios','WORK',active='folder',note='Antes y después, sin signos Git. Guardar como nueva versión permite volver atrás.');v.heading('Revisa la propuesta','Todavía no cambiamos tu documento.');v.box(108,208,492,270,'#FFFFFF',LINE);v.box(619,208,518,270,'#FFFFFF',LINE);v.tag('TEXTO ACTUAL',130,232,MUT);v.tag('TEXTO PROPUESTO',642,232);v.text('Se recomienda revisar los equipos\npendientes antes de programar\nla siguiente intervención.',130,294,16);v.text('Antes de programar la próxima intervención,\nconfirma qué equipos siguen pendientes\ny asigna una persona responsable\npara cada revisión.',642,294,16);v.button('Guardar nueva versión',891,520,246,True);v.button('Mantener el original',108,520,199)
v=new('W09','Avance del trabajo','WORK',active='workflow',busy=True,note='Agrupa tareas internas en resultados comprensibles; mantiene detener y pedir ayuda.');v.heading('Preparando tu informe','Puedes continuar con otra tarea mientras termino.');v.row(197,'check-circle','Documentos revisados','Se leyeron los 3 archivos disponibles','Completado');v.row(288,'edit','Resumen en preparación','Organizando hallazgos y pendientes','En curso');v.row(379,'shield','Comprobación final','Revisar datos y referencias','A continuación');v.button('Detener trabajo',108,522,169);v.text('Te avisaré aquí cuando esté listo.',310,533,14,MUT)
v=new('W10','Ayudas y preferencias','WORK',active='skill',note='Skills traducidas a ayudas; creación guiada por descripción sin editar archivos.');v.heading('Cómo quieres que te ayude','Estas preferencias se aplican a este proyecto.');v.row(192,'file-text','Redactar con claridad','Textos breves, directos y en español','Activado');v.row(272,'spreadsheet','Revisar cifras','Señalar datos faltantes antes de concluir','Activado');v.row(352,'building','Usar la plantilla de la empresa','Formato del informe y encabezado','Cambiar');v.button('Añadir una instrucción',108,486,212);v.text('Ejemplo: «Explica las siglas la primera vez que las uses».',108,545,14,MUT)
v=new('W11','Resultado y exportación','WORK',note='Entrega con vista previa; exportar no equivale a enviar a otras personas.');v.icon('check-circle',196,159,34,OK);v.text('Tu informe está listo',249,159,27,heavy=True);v.text('Resumen de mantenimiento · versión 3',198,219,15,MUT);v.box(198,286,785,204,'#FFFFFF',LINE);v.icon('file-text',220,312,31);v.text('Resumen de mantenimiento',274,312,19,heavy=True);v.text('Incluye hallazgos, tareas pendientes y fuentes.\nQueda un dato por confirmar: fecha de la próxima revisión.',221,381,15);v.button('Abrir documento',198,531,179,True);v.button('Descargar PDF',396,531,160);v.button('Descargar Word',573,531,175)
v=new('W12','Historial y recuperación','WORK',active='folder',note='Recuperar crea una nueva versión y conserva el historial.');v.heading('Tu trabajo anterior','Informe de mantenimiento');v.row(197,'clock','Informe completo','Hoy, 10:42 · versión actual','Abrir');v.row(288,'clock','Revisión de recomendaciones','Hoy, 10:15 · versión 2','Comparar');v.row(379,'clock','Primer borrador','Ayer, 16:30 · versión 1','Recuperar');v.text('Las versiones anteriores se conservan para que puedas volver a ellas.',108,517,14,MUT)
# Shared secondary states.
v=new('S01','Acceso y perfil','WORK',note='La empresa define los modos permitidos; el nombre de Windows no autentica por sí solo.');v.box(363,141,491,459,'#FFFFFF',LINE);v.text('Bienvenido a WEGcode',402,184,25,heavy=True);v.text('Conecta tu cuenta de trabajo.',402,236,15,MUT);v.text('Correo de la empresa',402,297,12,MUT);v.box(402,324,412,44);v.text('nombre@empresa.com',418,338,14,MUT);v.button('Continuar con mi empresa',402,402,412,True);v.text('Tu área y tus permisos se asignan al iniciar sesión.',402,467,12,MUT);v.text('¿Necesitas ayuda para entrar?',402,520,13,ACC)
v=new('S02','Ajustes','WORK',note='Preferencias globales; configuración técnica solo visible a perfiles autorizados.');v.heading('Ajustes','Configura tu espacio de trabajo.');v.row(194,'sun','Apariencia','Seguir el tema del sistema','Cambiar');v.row(271,'building','Identidad de la empresa','Isotipo, nombre y plantilla de documentos','Configurar');v.row(348,'shield','Privacidad y conexiones','Qué información puede usar el asistente','Revisar');v.row(425,'user','Tu perfil','Área: Ingeniería · modo Work','Ver cuenta');v.row(502,'info','Ayuda y accesibilidad','Texto, teclado y movimiento reducido','Abrir')
v=new('S03','Búsqueda y acciones','DEV',note='Accesible con teclado. Esc cierra y devuelve foco al control de origen.');v.box(299,137,615,426,'#FFFFFF',LINE);v.icon('search',320,158,22);v.text('Buscar un archivo, una conversación o una acción',358,159,14,MUT);v.rule(299,206,615)
for k,(ico,s,h) in enumerate([('folder','Abrir archivos','Ctrl + B'),('globe','Abrir navegador',''),('code','Revisar cambios',''),('chat','Nueva conversación','Ctrl + N'),('settings','Ajustes','')]):v.icon(ico,323,235+k*57,19);v.text(s,358,235+k*57,14);v.text(h,790,237+k*57,11,MUT)
v=new('S04','Decisión necesaria','WORK',note='Confirmación concreta de una acción con efecto externo. No pedirla para cada lectura.');v.box(310,171,587,393,'#FFFFFF',LINE);v.icon('shield',340,199,25,ACC);v.text('¿Compartimos este documento?',340,248,24,heavy=True);v.text('Se enviará la versión 3 del informe\na las 2 personas que seleccionaste.\n\nPodrán leerlo; no podrán editar el original.',340,300,16);v.button('Volver',340,491,105);v.button('Compartir',689,491,175,True)
v=new('S05','Error y reconexión','WORK',note='Conservar borrador y selección. Reintentar no duplica la acción anterior.');v.icon('wifi',198,176,35,MUT);v.text('Se interrumpió la conexión',198,245,28,heavy=True);v.text('Tu borrador sigue aquí. Volveré a conectarme\npara continuar desde el último punto guardado.',198,308,17);v.button('Reintentar ahora',198,403,187,True);v.button('Seguir escribiendo',403,403,191);v.text('Último guardado: hace un minuto',198,472,12,MUT)
v=new('S06','Ventana compacta','WORK',note='Diseño a 760 DIP de ancho: un solo panel. Navegador y documentos sustituyen el centro.');v.box(65,65,1134,734,'#F1F3F2','#F1F3F2',0);v.box(90,90,760,610,BG,LINE);v.text('Informe de mantenimiento',117,115,16,heavy=True);v.icon('close',810,114,20,MUT);v.rule(91,158,758);v.text('¿Qué quieres preparar?',137,241,27,heavy=True);v.text('Añade un documento o describe tu tarea.',137,294,15,MUT);v.box(117,554,707,109,'#FFFFFF',LINE,10);v.text('Escribe lo que necesitas…',136,576,15,MUT);v.icon('paperclip',137,627,19);v.icon('microphone',173,627,19);v.icon('arrow-up',782,624,22,ACC);v.text('Los paneles se abren de uno en uno.\nEl chat permanece accesible.',894,238,14,MUT)
for v in views:v.save()
def combined(name,subset):
 out=[]
 for k,v in enumerate(subset):
  ox=(k%3)*1320;oy=(k//3)*980
  # Native frame plus labels outside it. Child elements retain icon geometry.
  fid='frame-'+v.id
  f=v.base('frame',0,0,1200,800);v.e.pop();f.update(id=fid,x=ox,y=oy+70,name=v.id+' · '+v.title,groupIds=[]);out.append(f)
  for e in v.e:
   q=copy.deepcopy(e);q['x']+=ox;q['y']+=oy+70;q['frameId']=fid;out.append(q)
  label=copy.deepcopy(v.e[0]);label.update(id='label-'+v.id,type='text',x=ox,y=oy+886,width=1200,height=36,strokeColor=MUT,backgroundColor='transparent',groupIds=[],frameId=None,text=v.note,originalText=v.note,fontSize=14,fontFamily=2,textAlign='left',verticalAlign='top',containerId=None,autoResize=True,lineHeight=1.25);out.append(label)
 (R/name).write_text(json.dumps(dict(type='excalidraw',version=2,source='https://excalidraw.com',elements=out,appState={'viewBackgroundColor':'#EDEFEF'},files={}),ensure_ascii=False))
combined('WEGcode-todas-las-vistas.excalidraw',views)
combined('WEGcode-Dev.excalidraw',[v for v in views if v.id[0]=='D'])
combined('WEGcode-Work.excalidraw',[v for v in views if v.id[0] in 'WS'])
(R/'indice.json').write_text(json.dumps([dict(id=v.id,title=v.title,mode=v.mode,note=v.note) for v in views],ensure_ascii=False,indent=2))
for name,ids in [('Dev-preview',['D01','D03','D04','D05']),('Work-preview',['W01','W05','W06','W08'])]:
 im=Image.new('RGB',(1600,1160),'#EDEFEF');d=ImageDraw.Draw(im)
 for k,id in enumerate(ids):
  v=next(v for v in views if v.id==id);x=(k%2)*800;y=(k//2)*580;d.text((x+16,y+14),v.id+' / '+v.title,font=ImageFont.truetype(font,16),fill=INK);im.paste(v.im.resize((768,512),Image.Resampling.LANCZOS),(x+16,y+48))
 im.save(R/(name+'.png'))
print('32 pantallas, SVG/PNG y Excalidraw nativo: '+str(len(views)))
