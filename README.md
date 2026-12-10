<p align="center">
  <img src="docs/img/banner.png" alt="ScripTube" width="100%">
</p>

<h1 align="center">ScripTube</h1>

<p align="center">
  <b>Descarga videos y audios de YouTube, TikTok e Instagram en tu equipo. Pegas el enlace, eliges video o audio y sigues con el siguiente.</b>
</p>

<p align="center">
  <a href="https://github.com/Dinamq/ScripTube/releases/latest"><img src="https://img.shields.io/github/v/release/Dinamq/ScripTube?style=flat-square&color=ff0033&label=versión" alt="Versión"></a>
  <a href="https://github.com/Dinamq/ScripTube/releases"><img src="https://img.shields.io/github/downloads/Dinamq/ScripTube/total?style=flat-square&color=ff0033&label=descargas" alt="Descargas"></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/Dinamq/ScripTube?style=flat-square&color=272727&label=licencia" alt="Licencia MIT"></a>
  <img src="https://img.shields.io/badge/Windows-10%20%7C%2011-272727?style=flat-square" alt="Windows 10 y 11">
  <img src="https://img.shields.io/badge/Electron-React-3f3f3f?style=flat-square" alt="Electron y React">
  <img src="https://img.shields.io/badge/Python-yt--dlp-3f3f3f?style=flat-square" alt="Python y yt-dlp">
  <img src="https://img.shields.io/badge/idioma-ES-555?style=flat-square" alt="Español">
</p>

<p align="center">
  <a href="https://github.com/Dinamq/ScripTube/releases/latest/download/ScripTube-Setup.exe"><img src="https://img.shields.io/badge/%E2%AC%87%20Descargar-ScripTube--Setup.exe-d9002b?style=for-the-badge" alt="Descargar ScripTube-Setup.exe"></a>
</p>

<p align="center"><sub>
  No está afiliado a YouTube, TikTok ni Instagram, ni cuenta con su respaldo. Las marcas pertenecen a sus propietarios.<br>
  Descarga solo contenido que tengas derecho a guardar y respeta las condiciones de cada plataforma.
</sub></p>

---

## 🧭 Cómo funciona

1. **Pega el enlace** de un video. Con Ctrl+V en cualquier parte de la ventana basta: ScripTube lo analiza solo y muestra título, canal, duración y miniatura.
2. **Elige qué guardar:** el video en MP4 con la calidad que quieras, o solo el audio en MP3.
3. **Descarga y pega el siguiente sin esperar.** Los enlaces se ponen en cola y se descargan por turno, cada uno con su progreso, su velocidad y el tiempo que falta.

Funciona con videos de YouTube y Shorts, TikTok (también los enlaces de *Compartir*), e Instagram y Reels. Un video por enlace, y tiene que ser público.

<p align="center"><img src="docs/img/app.png" alt="Ventana de ScripTube con una sesión de descargas" width="90%"></p>

## 🚀 Instalación rápida

1. **Descarga** [`ScripTube-Setup.exe`](https://github.com/Dinamq/ScripTube/releases/latest/download/ScripTube-Setup.exe) y ejecútalo. Puedes elegir la carpeta de instalación y crear un acceso directo.
2. Si Windows muestra **«Windows protegió su PC»**, pulsa **Más información** y luego **Ejecutar de todas formas**. Aparece porque el instalador no está firmado digitalmente.
3. **Opcional:** instala [FFmpeg](https://ffmpeg.org/download.html) para extraer audio en MP3 y conseguir video en la máxima calidad. La forma más rápida es abrir PowerShell y ejecutar:

   ```powershell
   winget install Gyan.FFmpeg
   ```

   Sin FFmpeg, ScripTube funciona igual, pero desactiva el MP3 y elige videos que ya traen el sonido incluido.

No hace falta instalar Python ni nada más: el instalador lleva todo lo necesario.

## ✨ Funciones

| | |
|---|---|
| 📋 **Pegar y listo** | Ctrl+V en cualquier parte de la ventana, o el botón *Pegar*, analiza el enlace al momento. |
| 🎞️ **Video o audio** | Video MP4 con calidad *La mejor*, 1080p, 720p o 480p. Audio MP3 a 192 kbps. |
| 🧾 **Cola de descargas** | Añade enlaces mientras otro se descarga. Cada fila muestra si está en cola, descargando, lista o con un problema. |
| 📈 **Progreso real** | Porcentaje, velocidad y tiempo restante. La franja roja de cada fila es su barra de progreso. |
| 🛡️ **Tus archivos, a salvo** | Si un archivo ya existe, ScripTube pregunta antes de reemplazarlo. Cancelar o un fallo nunca tocan lo que ya tenías. |
| 🗂️ **Historial** | Las últimas 30 descargas, para abrirlas otro día o ver en qué carpeta están. |
| 💬 **Errores claros** | «El video es privado», «La plataforma pide iniciar sesión»… en lugar de mensajes técnicos. |
| 📁 **Tu carpeta** | Por defecto *Descargas*; se cambia con el selector de carpetas de Windows y se recuerda. |

### 🗂️ Historial

<p align="center"><img src="docs/img/history.png" alt="Historial de descargas" width="90%"></p>

<sub>Las capturas usan contenido de ejemplo inventado.</sub>

## 🔒 Privacidad y seguridad

- **Todo ocurre en tu equipo.** No hay cuentas, ni servidor propio, ni estadísticas de uso. ScripTube solo se conecta a la plataforma del video que descargas.
- **El motor de descarga solo escucha en tu propio equipo** (`127.0.0.1`), en un puerto que cambia en cada sesión y con una clave aleatoria que solo conoce la ventana de ScripTube.
- **La interfaz no tiene acceso al sistema:** se comunica con el motor por un canal limitado a seis operaciones.
- **El historial y tus preferencias** se guardan en tu perfil de Windows y no salen de él.

## 🛠️ Compilar desde el código

Requisitos:
- Windows 10 u 11.
- Python 3.11 o superior y Node.js 22 o superior.
- FFmpeg en el `PATH` (opcional, igual que en la versión instalada).

```powershell
python -m venv .venv
.venv\Scripts\pip install -r requirements.txt
npm install

npm run dev           # compila la interfaz y abre la ventana de escritorio
npm run ui            # solo la interfaz, en el navegador, con un motor simulado
npm run test:python   # pruebas del motor y de la API, sin red
npm run test:desktop  # arranque de Electron, comunicación con Python y aislamiento
npm run docs:images   # regenera el banner y las capturas de este README
npm run icons         # genera los iconos de la app a partir de src/assets/logo.svg
```

Para generar el instalador en `release/`:

```powershell
.venv\Scripts\pip install -r requirements-build.txt
npm run dist
```

<details>
<summary><b>Estructura del proyecto</b></summary>

| Archivo | Qué hace |
|---|---|
| `downloader.py` | Motor de descarga sobre yt-dlp: valida enlaces, elige formatos y descarga en una carpeta temporal |
| `app.py` | API local Flask: análisis, cola, progreso, cancelación y apertura de archivos |
| `electron/main.cjs` | Ventana, arranque y cierre del motor, puente seguro entre interfaz y motor |
| `src/App.jsx` | Interfaz React: enlace, ficha del video, cola e historial |
| `src/useDownloads.js` | La cola de descargas: turnos, progreso e historial |
| `src/style.css` | El aspecto visual de la aplicación |
| `src/assets/logo.svg` | El logotipo, del que salen el icono de la ventana y del instalador |
| `src/dev/mock-bridge.js` | Motor simulado para `npm run ui`; no entra en el instalador |
| `tests/` | Pruebas de Python sin conexión |
| `PRODUCT.md` | Para quién es ScripTube y qué debe cumplir |

</details>

## ⚠️ Limitaciones

- **Solo Windows.**
- **Un video por enlace:** se rechazan perfiles, canales, listas y colecciones.
- **Solo contenido público.** Si la plataforma pide iniciar sesión, la descarga no es posible.
- **Las descargas van de una en una.** Puedes añadir todas las que quieras: esperan su turno en la cola.
- **Cancelar durante el procesado final** no detiene FFmpeg al instante: el resultado se descarta al terminar.
- **Cada versión incluye la versión de yt-dlp con la que se compiló.** Cuando YouTube, TikTok o Instagram cambian algo, puede dejar de funcionar hasta que salga una versión nueva de ScripTube.
- **El instalador no está firmado**, por eso aparece el aviso de Windows al instalarlo.

## ⚖️ Uso responsable

ScripTube es una herramienta para guardar contenido que tienes derecho a guardar: tus propios videos, material con licencia libre o contenido que su autor permite descargar. Muchas plataformas prohíben descargar contenido en sus condiciones de uso, y los derechos de autor siguen aplicando a lo que descargas. La responsabilidad del uso es de quien lo descarga.

## 👤 Autor

Hecho por **Dinamq** (Gonzaliito). Publicado con licencia [MIT](LICENSE).

---

<details>
<summary><b>🇬🇧 English</b></summary>

**ScripTube** is a Windows desktop app that saves videos and audio from YouTube (including Shorts), TikTok and Instagram (including Reels) to your computer. Paste a link, choose MP4 video or MP3 audio, and paste the next one: downloads wait in a queue and run one after another. The interface is in Spanish.

1. Download [`ScripTube-Setup.exe`](https://github.com/Dinamq/ScripTube/releases/latest/download/ScripTube-Setup.exe) and run it. The installer is not code-signed, so Windows SmartScreen asks for confirmation (*More info* → *Run anyway*).
2. Optional: install FFmpeg (`winget install Gyan.FFmpeg`) for MP3 audio and the highest video quality.

Everything runs locally: no accounts, no server, no telemetry. Only public, single-video links are supported. Not affiliated with YouTube, TikTok or Instagram. Only download content you have the right to save.

Made by **Dinamq** (Gonzaliito). MIT License.

</details>
