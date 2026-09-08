"""Original, bounded visual adapter; does not bundle private ScreenView code.
Snapshots always name a target. No unattended full-desktop capture.
"""
import argparse, hashlib, io, json, os, shutil, subprocess, sys, time, uuid
from pathlib import Path

KEYS={'enter':'ENTER','tab':'TAB','escape':'ESCAPE','up':'UP','down':'DOWN','left':'LEFT','right':'RIGHT'}

def run(argv, timeout=20):
    return subprocess.run(argv, stdout=subprocess.PIPE, stderr=subprocess.PIPE, check=True, timeout=timeout).stdout

def capabilities():
    try:
        import PIL.ImageGrab
        pillow=True
    except ImportError:
        pillow=False
    return {'schema':'codegraft.capabilities.v1','platform':sys.platform,'windows':sys.platform=='win32' and pillow,
            'android':bool(shutil.which('adb')),'ios-simulator':sys.platform=='darwin' and bool(shutil.which('xcrun')),
            'tui':bool(shutil.which('tmux')),'screenview-mcp':bool(shutil.which('screenview-mcp')),
            'note':'Executable availability only. Target authorization, permissions and capture must still be verified.'}

def windows_api():
    if sys.platform!='win32':raise RuntimeError('La captura de ventanas requiere Windows')
    import ctypes
    from ctypes import wintypes as w
    user=ctypes.WinDLL('user32',use_last_error=True)
    user.GetForegroundWindow.restype=w.HWND
    user.IsWindow.argtypes=[w.HWND];user.IsWindowVisible.argtypes=[w.HWND]
    user.ShowWindow.argtypes=[w.HWND,ctypes.c_int]
    user.SetForegroundWindow.argtypes=[w.HWND]
    user.GetWindowRect.argtypes=[w.HWND,ctypes.POINTER(w.RECT)]
    user.GetWindowThreadProcessId.argtypes=[w.HWND,ctypes.POINTER(w.DWORD)]
    user.GetWindowTextLengthW.argtypes=[w.HWND]
    user.GetWindowTextW.argtypes=[w.HWND,w.LPWSTR,ctypes.c_int]
    try:user.SetProcessDpiAwarenessContext(ctypes.c_void_p(-4))
    except AttributeError:pass
    return ctypes,w,user

def windows_list():
    c,w,user=windows_api();items=[]
    callback_type=c.WINFUNCTYPE(w.BOOL,w.HWND,w.LPARAM)
    user.EnumWindows.argtypes=[callback_type,w.LPARAM]
    def callback(hwnd,_):
        if user.IsWindowVisible(hwnd):
            length=user.GetWindowTextLengthW(hwnd);title=c.create_unicode_buffer(length+1);user.GetWindowTextW(hwnd,title,length+1)
            if title.value:
                pid=w.DWORD();user.GetWindowThreadProcessId(hwnd,c.byref(pid))
                items.append({'target':str(hwnd),'title':title.value,'pid':pid.value})
        return True
    user.EnumWindows(callback_type(callback),0)
    return items

def capture_windows(target,foreground):
    c,w,user=windows_api();hwnd=int(target,0)
    if not user.IsWindow(hwnd):raise ValueError('HWND inválido')
    if foreground:
        user.ShowWindow(hwnd,9);user.SetForegroundWindow(hwnd);time.sleep(.2)
    if user.GetForegroundWindow()!=hwnd:raise RuntimeError('La ventana no está al frente; Windows rechazó o no se solicitó el enfoque')
    rect=w.RECT()
    if not user.GetWindowRect(hwnd,c.byref(rect)):raise RuntimeError('No se pudo medir la ventana')
    bounds=(rect.left,rect.top,rect.right,rect.bottom)
    if rect.right<=rect.left or rect.bottom<=rect.top:raise RuntimeError('Ventana sin región visible')
    from PIL import ImageGrab
    im=ImageGrab.grab(bbox=bounds,all_screens=True)
    check=w.RECT();user.GetWindowRect(hwnd,c.byref(check))
    if user.GetForegroundWindow()!=hwnd or (check.left,check.top,check.right,check.bottom)!=bounds:raise RuntimeError('Cambió la ventana durante la captura; reintenta')
    pid=w.DWORD();user.GetWindowThreadProcessId(hwnd,c.byref(pid));buf=io.BytesIO();im.save(buf,'PNG')
    return buf.getvalue(),{'pid':pid.value,'origin':[rect.left,rect.top],'size':list(im.size),'scale':1,'foregroundVerified':True,
                          'limitation':'Visible framebuffer; topmost overlays can still occlude pixels.'}

def capture(surface,target,foreground=False):
    if not target or target.startswith('-'):raise ValueError('Selecciona un destino explícito')
    if surface=='windows':return capture_windows(target,foreground),'png'
    if surface=='android':
        state=run(['adb','-s',target,'get-state']).decode().strip()
        if state!='device':raise RuntimeError('Dispositivo no disponible/autorizado')
        b=run(['adb','-s',target,'exec-out','screencap','-p'])
        if not b.startswith(b'\x89PNG\r\n\x1a\n'):raise RuntimeError('ADB no devolvió PNG')
        return (b,{'scale':1,'foregroundVerified':False,'note':'Pantalla visible del dispositivo seleccionado; no asume identidad de app.'}),'png'
    if surface=='ios-simulator':
        if sys.platform!='darwin':raise RuntimeError('iOS Simulator requiere macOS/Xcode')
        import tempfile
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)/'screen.png';run(['xcrun','simctl','io',target,'screenshot',str(p)]);b=p.read_bytes()
        return (b,{'scale':1,'foregroundVerified':False}),'png'
    if surface=='tui':
        b=run(['tmux','capture-pane','-p','-e','-t',target])
        return (b,{'kind':'terminal-ansi','note':'Texto/ANSI de la TUI; no es una captura gráfica de la ventana.'}),'ansi'
    raise ValueError('Superficie desconocida')

def main():
    p=argparse.ArgumentParser();p.add_argument('action',choices=['capabilities','list-windows','capture','key','tap'])
    p.add_argument('--surface',choices=['windows','android','ios-simulator','tui']);p.add_argument('--target')
    p.add_argument('--project',type=Path,default=Path('.'));p.add_argument('--foreground',action='store_true')
    p.add_argument('--key',choices=KEYS);p.add_argument('--x',type=int);p.add_argument('--y',type=int);a=p.parse_args()
    if a.action=='capabilities':result=capabilities()
    elif a.action=='list-windows':result=windows_list()
    elif a.action in ['key','tap']:
        if not a.target or a.target.startswith('-'):p.error('Destino explícito requerido')
        if a.action=='tap':
            if a.surface!='android' or a.x is None or a.y is None or min(a.x,a.y)<0:p.error('tap requiere Android y coordenadas positivas')
            run(['adb','-s',a.target,'shell','input','tap',str(a.x),str(a.y)])
        elif a.surface=='android':
            codes={'enter':'66','tab':'61','escape':'111','up':'19','down':'20','left':'21','right':'22'}
            if a.key not in codes:p.error('Especifica --key')
            run(['adb','-s',a.target,'shell','input','keyevent',codes[a.key]])
        elif a.surface=='tui':
            if a.key not in KEYS:p.error('Especifica --key')
            names={'enter':'Enter','tab':'Tab','escape':'Escape','up':'Up','down':'Down','left':'Left','right':'Right'}
            run(['tmux','send-keys','-t',a.target,names[a.key]])
        else:p.error('Entrada soportada en Android/TUI; Windows/iOS requieren herramienta de automatización de su framework')
        result={'ok':True,'surface':a.surface,'target':a.target,'action':a.action}
    else:
        (data,meta),ext=capture(a.surface,a.target,a.foreground)
        root=a.project.resolve();out=root/'.codegraft/evidence';out.mkdir(parents=True,exist_ok=True)
        if not out.resolve().is_relative_to(root):raise ValueError('Evidencia fuera del proyecto')
        event_id=str(uuid.uuid4());path=out/(event_id+'.'+ext);path.write_bytes(data)
        result={'schema':'codegraft.evidence.v1','id':event_id,'surface':a.surface,'target':a.target,'at':time.time(),
                'artifact':path.relative_to(root).as_posix(),'sha256':hashlib.sha256(data).hexdigest(),**meta}
        (out/(event_id+'.json')).write_text(json.dumps(result,indent=2),encoding='utf-8')
    print(json.dumps(result,ensure_ascii=False))
if __name__=='__main__':
    try:main()
    except Exception as e:print(json.dumps({'ok':False,'error':str(e)},ensure_ascii=False),file=sys.stderr);sys.exit(1)
