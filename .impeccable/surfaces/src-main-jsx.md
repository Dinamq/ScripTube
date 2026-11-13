---
version: 1
slug: "src-main-jsx"
primary_target: "src/main.jsx"
related_targets: ["src/App.jsx","src/style.css"]
---

# Ventana principal de ScriptTube

Alcance: la única ventana de la aplicación de escritorio (Electron, 920×720 mínimo, 1280×900 por defecto). Modo: Operate.

Público y tarea: público general que encadena varias descargas de video y audio en una sesión. Pega un enlace, revisa la ficha, elige formato y calidad, y lo manda a la cola; mientras baja, pega el siguiente.

Contenido real: metadatos y miniatura de cada enlace analizado. No hay recursos de marca ni cifras que mostrar.

Restricciones: el motor descarga de una en una; la interfaz pone en cola y lanza por turno. Tipografía e iconos empaquetados (la política de contenido solo admite recursos propios).

Momento memorable: la franja de color de cada cinta es su barra de progreso y se completa al terminar.

Sin resolver: icono y logotipo de la aplicación.

## Direction contract

THESIS: Cada descarga es una cinta etiquetada que entra en tu estantería. Rechaza el descargador gris de barra de herramientas y lista con una barra azul.

OWN-WORLD: Etiquetas de lomo VHS y pegatinas de videoclub. Carcasa negro violáceo como chasis; superficies de trabajo en blanco de etiqueta; franjas impresas de tres tonos (rojo, naranja, amarillo para video; verde azulado en tres pasos para audio). Archivo en dos voces: condensada, negra y en mayúsculas para rótulos, códigos de formato y estados; ancho normal para leer. Esquinas casi rectas, sin sombras, sin degradados suaves: tinta plana.

STORY: Quien abre la aplicación ve dónde pegar el enlace, entiende que puede seguir añadiendo mientras algo baja, y sabe en todo momento qué está listo, qué espera y qué falló.

FIRST VIEWPORT: Barra superior negra de 76 px con la marca, el campo de enlace ocupando el centro con el botón rojo «Analizar», y a la derecha la carpeta de destino. Debajo, dos columnas: a la izquierda (hasta 500 px) la ficha sobre una etiqueta blanca con banda de franjas, miniatura, título, formato, calidad, nombre y el botón rojo «Descargar»; a la derecha la estantería de la sesión, una fila compacta por descarga con bloque negro de formato, miniatura, título, estado a la derecha y la franja de progreso en el borde inferior.

RAISES: De «Edición de referencia»: cada estado lleva su propia marca impresa además del color. De «Catálogo de convención»: filas compactas con miniatura para ver muchas cintas a la vez. De «Espécimen variable»: un solo valor en vivo, el progreso, mueve la franja y el peso del porcentaje de su fila.

FORM: Dirección propia «Videoclub», quinta de siete en la lista ordenada. seed:c7c4a620fcf999ae. Movimiento firma: la franja de la etiqueta es la barra de progreso.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
