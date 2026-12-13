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
  <img src="https://img.shields.io/badge/Rust-Tauri-3f3f3f?style=flat-square" alt="Rust y Tauri">
  <img src="https://img.shields.io/badge/React-yt--dlp-3f3f3f?style=flat-square" alt="React y yt-dlp">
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

1. **Descarga** [`ScripTube-Setup.exe`](https://github.com/Dinamq/ScripTube/releases/latest/download/ScripTube-Setup.exe) (unos 21 MB) y ejecútalo. Se instala para tu usuario, sin pedir permisos de administrador, y crea un acceso directo en el menú Inicio.
2. Si Windows muestra **«Windows protegió su PC»**, pulsa **Más información** y luego **Ejecutar de todas formas**. Aparece porque el instalador no está firmado digitalmente.
3. **Opcional:** instala [FFmpeg](https://ffmpeg.org/download.html) para extraer audio en MP3 y conseguir video en la máxima calidad. La forma más rápida es abrir PowerShell y ejecutar:

   ```powershell
   winget install Gyan.FFmpeg
   ```

   Sin FFmpeg, ScripTube funciona igual, pero desactiva el MP3 y elige videos que ya traen el sonido incluido.

No hace falta instalar nada más: el instalador lleva todo lo necesario. En Windows 10, si falta el componente WebView2 de Microsoft, el instalador lo descarga solo.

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
- **No abre ningún puerto ni servidor.** La interfaz habla con el motor de Rust directamente, dentro de la propia aplicación.
- **La interfaz no tiene acceso al sistema:** solo puede pedir al motor tres órdenes propias de ScripTube.
- **yt-dlp, el programa que descarga,** es la versión oficial. Se comprueba con su SHA-256 al compilar y cada vez que se actualiza.
- **El historial y tus preferencias** se guardan en tu perfil de Windows y no salen de él.

## 🛠️ Compilar desde el código

Requisitos:
- Windows 10 u 11 con el runtime WebView2 (viene de serie en Windows 11).
- [Rust](https://rustup.rs) y Node.js 22 o superior.
- Visual Studio 2022 o sus Build Tools con **Desarrollo para el escritorio con C++** y el **Windows SDK**.
- FFmpeg en el `PATH` (opcional, igual que en la versión instalada).

```powershell
npm install

npm run dev     # abre la aplicación en modo desarrollo
npm run ui      # solo la interfaz, en el navegador, con un motor simulado
npm test        # pruebas del motor en Rust, sin red
npm run icons   # genera los iconos a partir de src/assets/logo.svg
npm run yt-dlp  # vuelve a descargar y verificar yt-dlp
```

Para generar el instalador en `release\ScripTube-Setup.exe`:

```powershell
npm run dist
```

La compilación de Rust se guarda en `%LOCALAPPDATA%\ScripTube-build\cargo-target`, fuera del proyecto, para que OneDrive no la sincronice. Ocupa unos 2 GB para `npm run dev` y otros 2 GB para `npm run dist`; puedes borrarla cuando quieras y se regenera en la siguiente compilación. La primera compilación tarda varios minutos; las siguientes, segundos.

<details>
<summary><b>Estructura del proyecto</b></summary>

| Archivo | Qué hace |
|---|---|
| `src-tauri/src/lib.rs` | Arranque de la app y órdenes que pide la interfaz: análisis, descarga, progreso, cancelación y abrir archivos |
| `src-tauri/src/media.rs` | Reglas: enlaces admitidos, nombres de archivo, formatos y rutas |
| `src-tauri/src/ytdlp.rs` | Ejecuta yt-dlp: análisis y lectura del progreso |
| `src-tauri/src/update.rs` | Actualiza yt-dlp desde GitHub, verificando su SHA-256 |
| `src-tauri/src/downloads.rs` | Una descarga a la vez, en carpeta temporal, con cancelación |
| `src-tauri/tauri.conf.json` | Ventana, seguridad e instalador |
| `src/App.jsx` | Interfaz React: enlace, ficha del video, cola e historial |
| `src/useDownloads.js` | La cola de descargas: turnos, progreso e historial |
| `src/style.css` | El aspecto visual de la aplicación |
| `src/assets/logo.svg` | El logotipo, del que salen el icono de la ventana y del instalador |
| `src/dev/mock-bridge.js` | Motor simulado para `npm run ui`; no entra en el instalador |
| `scripts/tauri.mjs` | Lanza Tauri fuera de OneDrive y deja el instalador en `release/` |
| `scripts/fetch-yt-dlp.mjs` | Descarga yt-dlp oficial y comprueba su SHA-256 antes de empaquetarlo |
| `PRODUCT.md` | Para quién es ScripTube y qué debe cumplir |

</details>

## ⚠️ Limitaciones

- **Solo Windows.**
- **Un video por enlace:** se rechazan perfiles, canales, listas y colecciones.
- **Solo contenido público.** Si la plataforma pide iniciar sesión, la descarga no es posible.
- **Las descargas van de una en una.** Puedes añadir todas las que quieras: esperan su turno en la cola.
- **YouTube pide un intérprete de JavaScript** para algunos formatos. Si tienes [Node.js](https://nodejs.org) o [Deno](https://deno.com) instalado, ScripTube lo usa; sin ellos descarga igual, pero puede ofrecer menos calidades.
- **yt-dlp se actualiza al abrir la app:** ScripTube busca en GitHub la última versión oficial, comprueba su SHA-256 y la instala aparte, sin interrumpir lo que se esté descargando. Si una plataforma cambia algo, suele bastar con cerrar y volver a abrir ScripTube con conexión a internet.
- **La primera vez que se abre** puede tardar unos segundos en analizar el primer enlace, mientras Windows revisa yt-dlp.
- **El instalador no está firmado**, por eso aparece el aviso de Windows al instalarlo.

## ⚖️ Uso responsable

ScripTube es una herramienta para guardar contenido que tienes derecho a guardar: tus propios videos, material con licencia libre o contenido que su autor permite descargar. Muchas plataformas prohíben descargar contenido en sus condiciones de uso, y los derechos de autor siguen aplicando a lo que descargas. La responsabilidad del uso es de quien lo descarga.

## 👤 Autor

Hecho por **Dinamq** (Gonzaliito). Publicado con licencia [MIT](LICENSE).

---

<details>
<summary><b>🇬🇧 English</b></summary>

**ScripTube** is a Windows desktop app that saves videos and audio from YouTube (including Shorts), TikTok and Instagram (including Reels) to your computer. Paste a link, choose MP4 video or MP3 audio, and paste the next one: downloads wait in a queue and run one after another. The interface is in Spanish. Built with Rust and Tauri; downloads are handled by the official yt-dlp, which keeps itself up to date.

1. Download [`ScripTube-Setup.exe`](https://github.com/Dinamq/ScripTube/releases/latest/download/ScripTube-Setup.exe) (about 21 MB) and run it. It installs for the current user without administrator rights. The installer is not code-signed, so Windows SmartScreen asks for confirmation (*More info* → *Run anyway*).
2. Optional: install FFmpeg (`winget install Gyan.FFmpeg`) for MP3 audio and the highest video quality.

Everything runs locally: no accounts, no server, no telemetry. Only public, single-video links are supported. Not affiliated with YouTube, TikTok or Instagram. Only download content you have the right to save.

Made by **Dinamq** (Gonzaliito). MIT License.

</details>
