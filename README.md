# ScriptTube

Aplicación de escritorio independiente para YouTube (incluidos Shorts), TikTok e Instagram (videos y Reels). Interfaz propia en **React + Electron** y motor en **Python** (Flask + yt-dlp). No depende de archivos, servicios ni instalaciones de Tradezy.

Pega el enlace de un video individual, incluidos enlaces compartidos de TikTok. No se admiten perfiles ni colecciones. El contenido debe ser público y accesible: algunas plataformas pueden exigir sesión o restringir el acceso. El formato de video prioriza MP4 y usa el formato disponible como alternativa.

## Características

- Interfaz «Videoclub»: carcasa negra, etiquetas blancas y franjas de color que hacen de barra de progreso.
- Cola de descargas: puedes añadir enlaces mientras otro se descarga; se lanzan por turno.
- Inicio y cierre automático del motor Python, selector nativo de carpetas e historial local de las últimas 30 descargas.
- Análisis previo del video: título, canal, duración y miniatura.
- Descarga de video en MP4 con selector de calidad (Mejor / 1080p / 720p / 480p).
- Extracción de audio a MP3 (192 kbps, requiere FFmpeg).
- Progreso en tiempo real con porcentaje, velocidad y tiempo restante; descargas cancelables.
- Nombres de archivo saneados automáticamente y confirmación antes de sobrescribir.
- API local (solo `127.0.0.1`): el backend nunca se expone a la red.

## Estructura

| Archivo | Descripción |
|---|---|
| `downloader.py` | Motor de descarga común a todas las interfaces (yt-dlp) |
| `app.py` | Backend Flask: API local, progreso, apertura de archivos |
| `tests/` | Pruebas del motor y de la API, sin red |
| `electron/` | Ventana, puente IPC e inicio del motor |
| `src/` | Interfaz React y estilos propios |
| `PRODUCT.md` | A quién va dirigida la aplicación y qué debe cumplir |

## Requisitos

- Python 3.11 o superior
- Node.js 22 o superior para desarrollar y compilar
- [FFmpeg](https://ffmpeg.org/download.html) en el PATH (para MP3 y fusiones de alta calidad)

## Instalación

```powershell
python -m venv .venv
.venv\Scripts\pip install -r requirements.txt
npm install
```

## Uso

`npm run dev` compila la interfaz y abre la ventana de escritorio. Tras cambiar React o CSS, vuelve a ejecutarlo; no hay recarga automática. `npm start` abre la última compilación. Electron arranca y detiene Python sin una terminal adicional.

```powershell
npm run dev
```

En la ventana de ScriptTube:

1. Pega la URL del video y pulsa **Analizar** (o Enter).
2. Ajusta el nombre de archivo, el formato, la calidad y la carpeta si lo deseas.
3. Pulsa **Descargar**.

## Instalador Windows

```powershell
.venv\Scripts\python.exe -m pip install -r requirements-build.txt
npm run dist
```

El instalador se genera en `release/` e incluye Python, Flask y yt-dlp. El equipo de destino no necesita Python ni Node.js. Permite elegir carpeta de instalación y crear un acceso directo; no está firmado digitalmente. FFmpeg se instala aparte: sin él se desactiva MP3 y se eligen videos que ya incluyen audio.

El backend de escritorio usa un puerto local automático y un token aleatorio por sesión. La interfaz utiliza aislamiento de contexto, sin acceso a Node.js; las peticiones pasan por un puente limitado. El historial permanece en el perfil local de ScriptTube.

Cada descarga trabaja en una carpeta temporal `.scripttube-*` dentro del destino y el archivo solo se coloca allí al terminar, así que cancelar o fallar no toca lo que ya existía. Si la aplicación se cierra a mitad, esa carpeta se elimina al iniciar la siguiente descarga en el mismo destino. La cancelación se aplica durante la transferencia y entre pasos de procesado, sin interrumpir un FFmpeg ya en marcha: en ese caso el resultado se descarta al terminar. Para diseñar la interfaz sin el motor, `npm run ui` la abre en <http://localhost:5173> con un motor simulado.

## Verificación

`npm run test:desktop` comprueba el arranque de Electron, la comunicación con Python, el renderizado de React y el aislamiento de Node.js. Guarda una captura en `artifacts/desktop.png`. No realiza descargas reales.

`npm run test:python` comprueba sin red el saneado de nombres, la validación de enlaces, la confirmación de sobrescritura, la protección de la API y que cancelar conserva los archivos existentes.

El 13 de noviembre de 2026, `npm audit` reportó 7 vulnerabilidades de gravedad moderada, entre ellas una de Vite (`server.fs.deny`) que solo afecta al servidor de desarrollo. Están pendientes de revisar; ejecuta `npm audit` para ver el estado actual.
