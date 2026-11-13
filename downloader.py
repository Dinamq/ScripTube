"""Motor de descarga de ScriptTube (yt-dlp), común a todas las interfaces."""

from __future__ import annotations

import os
import re
import shutil
import tempfile
import threading
from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path
from urllib.parse import urlsplit

import yt_dlp

QUALITIES = ('Mejor', '1080p', '720p', '480p')

_INVALID_FILENAME_CHARS = re.compile(r'[<>:"/\\|?*\x00-\x1f]')
_WINDOWS_RESERVED_NAMES = {
    'CON', 'PRN', 'AUX', 'NUL',
    *(f'COM{n}' for n in range(1, 10)),
    *(f'LPT{n}' for n in range(1, 10)),
}
_MAX_FILENAME_LENGTH = 150
_VIDEO_EXTENSIONS = {'.mp4', '.webm', '.mkv', '.mov', '.flv', '.3gp'}
MEDIA_EXTENSIONS = _VIDEO_EXTENSIONS | {'.mp3'}
_WORKDIR_PREFIX = '.scripttube-'

_PLATFORMS = (
    ('youtube.com', 'YouTube'), ('youtu.be', 'YouTube'),
    ('tiktok.com', 'TikTok'), ('instagram.com', 'Instagram'),
)
_BASE_OPTIONS = {
    'quiet': True,
    'no_warnings': True,
    'noplaylist': True,
    # Rechaza perfiles y colecciones sin resolver cada una de sus entradas.
    'extract_flat': 'in_playlist',
    'playlistend': 1,
    # Sin el extractor genérico, un enlace de redirección no puede salir de estas plataformas.
    'allowed_extractors': [
        r'(?i)youtube(:.*|ytbe|livestreamembed)?$',
        r'(?i)(vm\.)?tiktok(:.*)?$',
        r'(?i)instagram(ios|:.*)?$',
    ],
}


class DownloadCancelled(Exception):
    """El usuario canceló la descarga en curso."""


@dataclass(frozen=True)
class DownloadJob:
    url: str
    filename: str
    is_audio: bool
    quality: str
    out_dir: Path


def default_download_dir() -> Path:
    downloads = Path.home() / 'Downloads'
    return downloads if downloads.is_dir() else Path.home()


def sanitize_filename(name: str) -> str:
    clean = _INVALID_FILENAME_CHARS.sub('', name).strip()
    clean = clean[:_MAX_FILENAME_LENGTH].rstrip('. ')
    if clean.split('.')[0].strip().upper() in _WINDOWS_RESERVED_NAMES:
        clean = f'_{clean}'
    return clean or 'video'


def video_source(value: object) -> tuple[str, str]:
    """Valida un enlace y devuelve (url, plataforma); lanza ValueError si no es admisible."""
    if not isinstance(value, str) or not value.strip():
        raise ValueError('Pega un enlace de YouTube, TikTok o Instagram.')
    url = value.strip()
    # urlsplit descarta tabuladores y saltos: el host validado no sería el que recibe yt-dlp.
    if re.search(r'[\s\x00-\x1f\x7f]', url):
        raise ValueError('El enlace no puede contener espacios ni saltos de línea.')
    parsed = urlsplit(url)
    host = (parsed.hostname or '').lower()
    if parsed.scheme not in ('http', 'https') or parsed.username or parsed.password:
        raise ValueError('El enlace debe empezar por https:// o http://.')
    for domain, platform in _PLATFORMS:
        if host == domain or host.endswith('.' + domain):
            return url, platform
    raise ValueError('Usa un enlace de YouTube (incluidos Shorts), TikTok o Instagram.')


def require_video(info: dict | None) -> None:
    if not info or info.get('_type') in ('playlist', 'multi_video') or 'entries' in info:
        raise ValueError('Pega el enlace de un video individual o Reel, no de un perfil o colección.')
    if not info.get('formats') and not info.get('url'):
        raise ValueError('El enlace no contiene un video descargable.')


def probe(url: str) -> dict:
    """Obtiene los metadatos de un video individual sin descargarlo."""
    with yt_dlp.YoutubeDL(dict(_BASE_OPTIONS)) as ydl:
        info = ydl.extract_info(url, download=False)
    require_video(info)
    return info


def existing_output(job: DownloadJob) -> Path | None:
    """Devuelve el archivo que esta descarga podría reemplazar, si existe."""
    extensions = {'.mp3'} if job.is_audio else _VIDEO_EXTENSIONS
    expected = job.filename.casefold()
    for entry in job.out_dir.iterdir():
        if (entry.suffix.casefold() in extensions
                and entry.stem.casefold() == expected
                and entry.is_file()):
            return entry
    return None


def _format_selector(job: DownloadJob) -> str:
    if job.is_audio:
        return 'bestaudio/best'
    height = '' if job.quality == 'Mejor' else f'[height<={job.quality[:-1]}]'
    single_file = f'best{height}[ext=mp4]/best{height}/best'
    if shutil.which('ffmpeg'):
        return f'bestvideo{height}[ext=mp4]+bestaudio[ext=m4a]/{single_file}'
    return single_file


def _literal_path(path: Path) -> str:
    # yt-dlp expande %VAR% y $VAR en sus rutas; %% y $$ son los escapes de esa expansión.
    return str(path).replace('%', '%%').replace('$', '$$')


def _discard_stale_workdirs(out_dir: Path) -> None:
    for leftover in out_dir.glob(f'{_WORKDIR_PREFIX}*'):
        if leftover.is_dir():
            shutil.rmtree(leftover, ignore_errors=True)


def download_media(job: DownloadJob, on_progress: Callable[[dict], None],
                   cancel: threading.Event) -> Path:
    """Descarga en una carpeta temporal y solo al terminar coloca el archivo en su destino.

    Cancelar o fallar no toca ningún archivo existente. Lanza DownloadCancelled al cancelar.
    """
    def raise_if_cancelled(_status: dict | None = None) -> None:
        if cancel.is_set():
            raise DownloadCancelled

    def progress_hook(status: dict) -> None:
        raise_if_cancelled()
        on_progress(status)

    _discard_stale_workdirs(job.out_dir)
    workdir = Path(tempfile.mkdtemp(prefix=_WORKDIR_PREFIX, dir=job.out_dir))
    options = {
        **_BASE_OPTIONS,
        'paths': {'home': _literal_path(workdir)},
        'outtmpl': '%(title)s.%(ext)s',
        'format': _format_selector(job),
        'noprogress': True,
        'progress_hooks': [progress_hook],
        'postprocessor_hooks': [raise_if_cancelled],
        'retries': 3,
    }
    if job.is_audio:
        options['postprocessors'] = [{
            'key': 'FFmpegExtractAudio',
            'preferredcodec': 'mp3',
            'preferredquality': '192',
        }]
    else:
        options['merge_output_format'] = 'mp4'

    try:
        with yt_dlp.YoutubeDL(options) as ydl:
            info = ydl.extract_info(job.url, download=False)
            require_video(info)
            raise_if_cancelled()
            # El nombre va como campo porque yt-dlp expande %VAR% y $VAR de la plantilla, no de los campos.
            info['title'] = job.filename
            completed: dict = {}
            ydl.add_post_hook(lambda filepath: completed.update(filepath=filepath))
            ydl.process_info(info)
        raise_if_cancelled()
        produced = Path(completed.get('filepath') or '')
        if not produced.is_file():
            raise ValueError('No se encontró el archivo descargado.')
        target = job.out_dir / produced.name
        os.replace(produced, target)
        return target
    finally:
        shutil.rmtree(workdir, ignore_errors=True)
