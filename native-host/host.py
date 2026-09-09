"""Craft native messaging: bounded JSON protocol, no shell or arbitrary paths."""
import json, struct, sys, uuid, os, tempfile
from pathlib import Path
from datetime import datetime, timezone
MAX_MESSAGE = 800_000
CONFIG = Path(__file__).with_name('config.json')

def dispatch(message, root):
    directory = root / '.craft'
    session = json.loads((directory / 'session.json').read_text(encoding='utf-8'))
    if message.get('type') == 'session':
        return {'ok': True, 'session': session}
    if message.get('type') != 'event':
        raise ValueError('Operación desconocida')
    event = message.get('event', {})
    if event.get('kind') not in ['direction.selected', 'comments.saved', 'feedback.submitted', 'design.approved', 'implementation.requested']:
        raise ValueError('Evento desconocido')
    if event.get('projectId') != session['projectId'] or event.get('revision') != session['revision']:
        raise ValueError('El proyecto cambió; actualiza el panel')
    directions = {d['id']: d for d in session['directions']}
    direction = directions.get(event.get('directionId'))
    if not direction:
        raise ValueError('Selecciona una propuesta válida')
    comments = event.get('comments', [])
    if not isinstance(comments, list) or len(comments) > 20:
        raise ValueError('Máximo 20 comentarios por envío')
    view_ids = {v['id'] for v in direction['views']}
    for c in comments:
        if not isinstance(c.get('text'), str) or not 0 < len(c['text'].strip()) <= 4000:
            raise ValueError('Comentario inválido')
        if c.get('viewId') not in view_ids or c.get('revision') != session['revision'] or c.get('directionId') != direction['id'] or c.get('projectId') != session['projectId']:
            raise ValueError('Comentario de otra vista o revisión')
    if event['kind'] == 'feedback.submitted' and not comments:
        raise ValueError('No hay comentarios para enviar')
    if event['kind'] in ['design.approved', 'implementation.requested'] and comments:
        raise ValueError('Envía primero los comentarios pendientes')
    event_id = event.get('id', '')
    uuid.UUID(event_id)
    inbox = directory / 'events'
    inbox.mkdir(parents=True, exist_ok=True)
    target = inbox / (event_id + '.json')
    # Exclusive create: retries of the same event never create a second job.
    record = {**event, 'receivedAt': datetime.now(timezone.utc).isoformat()}
    fd, temporary = tempfile.mkstemp(dir=inbox, suffix='.tmp')
    try:
        with os.fdopen(fd, 'w', encoding='utf-8') as f:
            json.dump(record, f, ensure_ascii=False)
            f.flush()
            os.fsync(f.fileno())
        try:
            os.link(temporary, target)
        except FileExistsError:
            existing = json.loads(target.read_text(encoding='utf-8'))
            existing.pop('receivedAt', None)
            if existing != event:
                raise ValueError('ID reutilizado con otro contenido')
    finally:
        Path(temporary).unlink(missing_ok=True)
    return {'ok': True, 'id': event_id, 'delivery': 'persisted'}

def run(reader, writer, root):
    while True:
        header = reader.read(4)
        if not header:
            return
        if len(header) != 4:
            raise ValueError('Cabecera incompleta')
        length = struct.unpack('=I', header)[0]
        if length > MAX_MESSAGE:
            raise ValueError('Mensaje demasiado grande')
        payload = reader.read(length)
        if len(payload) != length:
            raise ValueError('Mensaje incompleto')
        try:
            result = dispatch(json.loads(payload), root)
        except Exception as e:
            result = {'ok': False, 'error': str(e)}
        data = json.dumps(result, ensure_ascii=False).encode('utf-8')
        if len(data) > MAX_MESSAGE:
            data = b'{"ok":false,"error":"Session exceeds native message limit"}'
        writer.write(struct.pack('=I', len(data)) + data)
        writer.flush()

if __name__ == '__main__':
    config = json.loads(CONFIG.read_text(encoding='utf-8'))
    run(sys.stdin.buffer, sys.stdout.buffer, Path(config['project']).resolve())
