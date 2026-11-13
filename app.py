"""ScriptTube — Backend de descarga (Flask + yt-dlp).

Expone una API local para analizar URLs, descargar video/audio y consultar el
progreso. La usa la aplicación de escritorio; solo escucha en 127.0.0.1.
"""

from __future__ import annotations

import hmac
import os
import shutil
import sys
import threading
from pathlib import Path
from urllib.parse import urlsplit

from flask import Flask, jsonify, request
from werkzeug.exceptions import HTTPException

from downloader import (MEDIA_EXTENSIONS, QUALITIES, DownloadCancelled, DownloadJob,
                        default_download_dir, download_media, existing_output, probe,
                        sanitize_filename, video_source)

DEFAULT_DOWNLOAD_DIR = Path(os.environ.get('SCRIPTTUBE_DOWNLOADS') or default_download_dir())
API_TOKEN = os.environ.get('SCRIPTTUBE_TOKEN')
LOCAL_HOSTS = {'127.0.0.1', 'localhost'}

app = Flask(__name__, static_folder=None)


@app.before_request
def guard_local_access():
    # Validar el Host frena el DNS rebinding: la petición llega aquí con el dominio del atacante.
    if urlsplit(f'//{request.host}').hostname not in LOCAL_HOSTS:
        return jsonify({'error': 'Acceso no autorizado'}), 403
    if API_TOKEN:
        supplied = request.headers.get('X-ScriptTube-Token', '').encode()
        if not hmac.compare_digest(supplied, API_TOKEN.encode()):
            return jsonify({'error': 'Acceso no autorizado'}), 403
        return None
    origin = request.headers.get('Origin')
    if origin and urlsplit(origin).hostname not in LOCAL_HOSTS:
        return jsonify({'error': 'Acceso no autorizado'}), 403
    return None


@app.errorhandler(HTTPException)
def http_error(error: HTTPException):
    return jsonify({'error': error.description}), error.code


@app.errorhandler(Exception)
def unexpected_error(error: Exception):
    app.logger.exception(error)
    return jsonify({'error': 'Error interno del motor de descarga.'}), 500


def json_body() -> dict:
    data = request.get_json(silent=True)
    return data if isinstance(data, dict) else {}


def requested_directory(data: dict) -> Path:
    raw = data.get('directory') or DEFAULT_DOWNLOAD_DIR
    if not isinstance(raw, (str, Path)):
        raise ValueError('Carpeta no válida')
    directory = Path(raw)
    if not directory.is_absolute() or not directory.is_dir():
        raise ValueError(f'La carpeta no existe: {directory}')
    return directory


class DownloadManager:
    """Gestiona una descarga a la vez y su estado de progreso."""

    def __init__(self) -> None:
        self._lock = threading.RLock()
        self._cancel = threading.Event()
        self._thread: threading.Thread | None = None
        self.state: dict = {'status': 'idle'}

    def _set_state(self, **kwargs) -> None:
        with self._lock:
            self.state = kwargs

    def get_state(self) -> dict:
        with self._lock:
            return dict(self.state)

    def start(self, job: DownloadJob) -> bool:
        """Inicia la descarga; devuelve False si ya hay otra en curso."""
        with self._lock:
            if self._thread is not None and self._thread.is_alive():
                return False
            self._cancel.clear()
            self._set_state(status='starting', percent=0)
            self._thread = threading.Thread(target=self._worker, args=(job,), daemon=True)
            self._thread.start()
            return True

    def cancel(self) -> None:
        self._cancel.set()

    def _on_progress(self, status: dict) -> None:
        if status['status'] == 'downloading':
            downloaded = status.get('downloaded_bytes') or 0
            total = status.get('total_bytes') or status.get('total_bytes_estimate') or 0
            self._set_state(
                status='downloading',
                percent=round(downloaded / total * 100, 1) if total else 0,
                speed=status.get('speed'),
                eta=status.get('eta'),
            )
        elif status['status'] == 'finished':
            self._set_state(status='processing', percent=100)

    def _worker(self, job: DownloadJob) -> None:
        try:
            target = download_media(job, self._on_progress, self._cancel)
            self._set_state(status='done', percent=100, file=str(target))
        except DownloadCancelled:
            self._set_state(status='cancelled')
        except Exception as error:
            self._set_state(status='error', detail=str(error))


manager = DownloadManager()


# --------------------------------------------------------------------------- #
# Rutas
# --------------------------------------------------------------------------- #

@app.get('/api/config')
def config():
    return jsonify({
        'download_dir': str(DEFAULT_DOWNLOAD_DIR),
        'ffmpeg': shutil.which('ffmpeg') is not None,
    })


@app.post('/api/analyze')
def analyze():
    try:
        url, platform = video_source(json_body().get('url'))
        info = probe(url)
    except ValueError as error:
        return jsonify({'error': str(error)}), 400
    except Exception as error:
        print(f'[ERROR] analyze: {error}')
        return jsonify({'error': 'No se pudo obtener el video. '
                                 'Revisa la URL y tu conexión. El contenido debe ser público; '
                                 'la plataforma puede exigir iniciar sesión o restringir el acceso.'}), 502

    duration = int(info.get('duration') or 0)
    mins, secs = divmod(duration, 60)
    title = info.get('title') or 'Sin título'
    return jsonify({
        'title': title,
        'filename': sanitize_filename(title),
        'duration': f'{mins}:{secs:02d}',
        'thumbnail': info.get('thumbnail'),
        'channel': info.get('channel') or info.get('uploader') or '',
        'platform': platform,
    })


@app.post('/api/download')
def download():
    data = json_body()
    filename = data.get('filename')
    is_audio = data.get('format') == 'audio'
    quality = data.get('quality', 'Mejor')

    if not isinstance(filename, str) or not filename.strip():
        return jsonify({'error': 'Escribe un nombre de archivo'}), 400
    if quality not in QUALITIES:
        return jsonify({'error': 'Calidad no válida'}), 400
    if is_audio and not shutil.which('ffmpeg'):
        return jsonify({'error': 'Convertir a MP3 requiere FFmpeg en el PATH. '
                                 'Descárgalo de ffmpeg.org'}), 400
    try:
        url, _platform = video_source(data.get('url'))
        out_dir = requested_directory(data)
    except ValueError as error:
        return jsonify({'error': str(error)}), 400

    job = DownloadJob(url, sanitize_filename(filename), is_audio, quality, out_dir)
    existing = existing_output(job)
    if existing and not data.get('overwrite'):
        return jsonify({'exists': existing.name}), 200

    if not manager.start(job):
        return jsonify({'error': 'Ya hay una descarga en curso'}), 409
    return jsonify({'started': True})


@app.get('/api/progress')
def progress():
    return jsonify(manager.get_state())


@app.post('/api/cancel')
def cancel():
    manager.cancel()
    return jsonify({'ok': True})


@app.post('/api/open')
def open_path():
    """Abre un archivo descargado o una carpeta en el Explorador (app local)."""
    data = json_body()

    if data.get('kind') == 'file':
        raw = data.get('file') or manager.get_state().get('file')
        file = Path(raw) if isinstance(raw, str) else None
        # startfile ejecutaría un programa: solo se abren archivos multimedia.
        if (file is None or not file.is_absolute()
                or file.suffix.casefold() not in MEDIA_EXTENSIONS or not file.is_file()):
            return jsonify({'error': 'El archivo ya no está en esa carpeta'}), 404
        os.startfile(file)
        return jsonify({'ok': True})

    try:
        os.startfile(requested_directory(data))
    except ValueError as error:
        return jsonify({'error': str(error)}), 404
    return jsonify({'ok': True})


if __name__ == '__main__':
    # Con tubería, Windows usa cp1252 y un emoji en un mensaje de error haría fallar el print.
    sys.stdout.reconfigure(encoding='utf-8', errors='replace')
    sys.stderr.reconfigure(encoding='utf-8', errors='replace')
    if os.environ.get('SCRIPTTUBE_DESKTOP') == '1':
        from werkzeug.serving import make_server
        server = make_server('127.0.0.1', 0, app, threaded=True)
        print(f'SCRIPTTUBE_READY:{server.server_port}', flush=True)
        server.serve_forever()
    else:
        app.run(host='127.0.0.1', port=8570, debug=False)
