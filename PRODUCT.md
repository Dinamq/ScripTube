# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Público general en Windows: personas sin perfil técnico que quieren guardar en su equipo videos y audios de YouTube (incluidos Shorts), TikTok e Instagram (videos y Reels). Confirmado por el propietario el 2026-11-13.

La sesión típica no es un enlace suelto: se descargan varios videos y varios audios seguidos, mezclando ambos formatos (confirmado).

## Product Purpose

Convertir el enlace de un video público en un archivo local (video MP4 o audio MP3) con el menor número de pasos posible: pegar enlace, revisar, descargar. El éxito es que alguien que abre la aplicación por primera vez complete una descarga sin instrucciones y que encadenar la siguiente sea inmediato.

## Positioning

Aplicación de escritorio que hace todo el trabajo en el equipo del usuario: el motor (Rust + yt-dlp) se instala con la aplicación y no abre ningún puerto. No hay cuentas, servidor propio ni servicio web intermedio. (Derivado del código y del README; no es un mensaje comercial confirmado.)

## Operating Context

- Ventana de escritorio Tauri (WebView2) en Windows, 1280×900 por defecto y 920×720 como mínimo.
- El usuario llega con un enlace copiado desde el navegador o desde la opción de compartir de la plataforma.
- Los archivos acaban en una carpeta local, por defecto `Descargas`, que el usuario abre después desde el Explorador.
- FFmpeg se instala aparte. Sin él no hay MP3 y los videos se eligen entre los que ya incluyen audio.
- Se distribuye con un instalador NSIS sin firma digital.

## Capabilities and Constraints

- Solo enlaces de un video individual. Perfiles, canales, listas y colecciones se rechazan.
- El contenido debe ser público; la plataforma puede exigir sesión o restringir el acceso.
- Análisis previo: título, canal, duración, miniatura y plataforma.
- Video en MP4 con calidad Mejor / 1080p / 720p / 480p. Audio en MP3 a 192 kbps (requiere FFmpeg).
- El motor procesa una descarga a la vez. Informa de porcentaje, velocidad y tiempo restante.
- Cancelación durante la transferencia y entre pasos de procesado; cancelar o fallar no altera archivos existentes.
- Nombre de archivo editable y saneado; confirmación antes de reemplazar un archivo existente.
- Selector nativo de carpeta. Historial local de las últimas 30 descargas.
- Interfaz en español.
- La política de seguridad de contenido solo admite recursos propios: las tipografías y los iconos se empaquetan con la aplicación. Las miniaturas remotas por `https` sí se permiten.
- Arquitectura (desde 2026-12-12): Tauri. El motor es Rust y ejecuta yt-dlp.exe oficial, que se actualiza solo; la interfaz React habla con Rust por IPC, sin servidor ni puerto local.

Icono y logotipo propios en `src/assets/logo.svg`; `npm run icons` genera los iconos de la ventana y del instalador.

## Brand Commitments

- Nombre: ScripTube.
- Colores de YouTube (negro, blanco y rojo), pedidos por el propietario el 2026-12-10. No se usa el símbolo de YouTube ni nada que haga pasar la aplicación por un producto de YouTube.
- La aplicación no debe parecerse a Tradezy ni conservar el grafito y menta anteriores.

## Evidence on Hand

- No hay testimonios, cifras de uso, prensa ni capturas de marketing. No deben inventarse.
- Logotipo propio: flecha de descarga sobre una barra de progreso roja (`src/assets/logo.svg`). No hay ilustraciones propias.
- Contenido real disponible: los metadatos y miniaturas que devuelve el análisis de cada enlace.

## Product Principles

1. El enlace es el punto de partida de todo: la aplicación siempre está lista para recibir el siguiente.
2. La sesión es una serie, no un acto único: cada descarga terminada deja el camino libre para la próxima.
3. Decir la verdad sobre el estado: qué se está descargando, cuánto falta, qué falló y por qué.
4. Nunca sorprender con los archivos del usuario: nada se reemplaza ni se pierde sin confirmación.
5. Lenguaje llano para quien no sabe qué es un contenedor o un códec.
