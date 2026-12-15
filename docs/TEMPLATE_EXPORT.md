# Exportación configurable por plantilla

## Modelo y decisiones

No se identifica «menú», «sticker» u otra categoría para decidir cómo exportar.
La categoría clasifica; `PHYSICAL`/`DIGITAL`/`BOTH` describe uso; las capacidades
determinan los archivos disponibles. Una pieza física también puede ofrecer
una imagen para compartir sin cambiar su modalidad.

| Concepto | Configuración |
|---|---|
| Imprimible | Habilitado o no; descarga directa de PDF con hojas de tamaño fijo |
| Composición | Pieza única, Documento paginado y/o Hoja repetible |
| Tamaño terminado | Presets arbitrarios con nombre, ancho y alto en **mm** |
| Personalizado | Permiso explícito y límites mínimo/máximo por dimensión |
| Hoja de repetición | Otros presets en mm, margen y separación |
| Orientación | Conservar medidas, vertical, horizontal; opciones permitidas |
| Forma | Rectangular, cuadrada, circular o redondeada |
| Marcas de corte | No incluir, opcional o siempre |
| Requisitos de imprenta | Sangrado por lado, zona segura y resolución raster objetivo |
| Imagen | Tipos PNG/JPG/WebP permitidos y lienzos en **px**, personalizados opcionales |
| Historia/publicación | Dos permisos; dimensiones centrales por red, no por plantilla |

El primer valor permitido es el predeterminado. Un único valor fija la opción;
no hace falta mostrar controles de forma/orientación si no hay alternativas.
Circular y cuadrada exigen dimensiones iguales. «Conservar medidas» respeta
50×30 mm sin transformarlo implícitamente en 30×50 mm.

La grilla reserva margen, separación y, por pieza, espacio de sangrado/marcas.
Si no cabe ninguna pieza se rechaza; hay un límite de 1.000 copias por hoja para
proteger al navegador. Repetible es una hoja completa del mismo diseño, salvo
`print.flatArtwork`, que permite cantidad exacta y varias hojas. No es una
colección de productos distintos.

### Ejemplos sin reglas por categoría

- Una plantilla puede permitir 30×30, 40×40 y 50×50 mm, personalizado, forma
  circular/cuadrada y repetición en A4/Carta. El usuario nunca elige tamaños
  terminados de papel si no están en sus presets.
- Otra puede permitir Carta (215,9×279,4 mm) y Tabloide (279,4×431,8 mm),
  vertical/horizontal, forma rectangular fija y únicamente composición única.
- La misma estructura sirve para tarjetas, carteles o formatos futuros.

## Persistencia y publicación

`DisenosPlantillasExportacionConfiguracion` tiene una fila por plantilla:
`id` UUIDv7 propio como primary key, `disenoPlantillaId` como FK `UNIQUE` 1:1,
`configuracion` JSONB validado, fechas de creación y actualización. Es el
borrador. Se guarda en la misma transacción que la plantilla.

`documentoVistaPrevia.configuration.exportConfiguration` congela lo publicado.
Crear un diseño copia el snapshot y el documento **publicados**, nunca lo
autoguardado después. El borrador, la publicación y el diseño son independientes.
Importar/exportar JSON y copiar plantillas conserva la configuración.

Las plantillas antiguas no reciben reglas inventadas durante la migración.
Se deben configurar y publicar, y volver a entrar a la exportación. La consulta
actualiza la vista de capacidades sin borrar personalización, contenido ni
inventario. La RPC histórica de actualización de snapshots permanece separada y
respeta RLS de negocio; no es anónima.

La pantalla de exportación también consulta directamente la fila actual de
`DisenosPlantillasExportacionConfiguracion`. Esa fila tiene prioridad en la vista
de exportación sobre una copia antigua, incluso si la copia válida tenía todas
las salidas desactivadas. `withTemplateExportConfiguration` construye una vista
de lectura sin alterar el snapshot ni el contenido persistidos. Esa misma vista
se utiliza en tarjetas, formulario, validación, vista previa y descarga. La
actualización explícita del snapshot publicado sigue siendo una acción separada.

La configuración de una exportación concreta vive temporalmente en sessionStorage
para navegar entre configuración y preview; se vuelve a validar contra el
snapshot publicado. No es una configuración de negocio persistente ni un archivo
reproducible. La arquitectura existente de trabajos/versiones/archivos sigue
reservada para el renderer profesional.

## Lo que piden realmente las imprentas

1. **Tamaño terminado ≠ hoja de impresión.** Normalmente la imprenta hace la
   imposición. Un PDF con una pieza puede ser preferible a una hoja repetida.
   Para impresión doméstica o planchas específicas sí es útil la repetición.
2. **Sangrado ≠ margen blanco.** Es arte adicional *fuera* de la línea de corte.
   3 mm es habitual; algunos proveedores piden 2, 4 mm u otra cantidad. Debe
   configurarse según la imprenta. No estirar/deformar el diseño para inventarlo.
3. **Zona segura** es un margen interior para texto/logos. No debe reducir todo
   el arte al exportar ni sustituye una validación de elementos cercanos al corte.
4. **Marcas de corte** van fuera del acabado y fuera del sangrado. No son siempre
   obligatorias: Gelato, por ejemplo, pide no incluirlas.
5. **Contorno de troquel/plotter** es un trazado vectorial cerrado en una tinta
   plana con nombre/acabado definido por el proveedor. Un borde discontinuo
   impreso o un recorte CSS circular **no** lo sustituye. Kiss-cut y die-cut
   también describen cortes físicos distintos, no solo la forma del arte.
6. **Resolución**: 300 ppp a tamaño final es una referencia habitual para imágenes
   raster; los vectores no dependen de esa cifra. Ampliar una imagen pequeña a
   más píxeles no recupera detalle. El preflight debe revisar resolución efectiva.
7. **Color, fuentes y PDF** dependen del proveedor: perfil ICC/output intent,
   fuentes incrustadas/contorneadas, TrimBox/BleedBox y, cuando se solicita,
   PDF/X-4 o PDF/X-1a. No basta con cambiar la extensión del archivo.

### Fuentes consultadas

- [Adobe: preparación de archivos para imprenta](https://www.adobe.com/express/learn/blog/how-to-prepare-print-ready-files)
- [Adobe: configurar sangrado](https://www.adobe.com/learn/indesign/web/set-print-bleed)
- [Gelato: requisitos de PDF, sangrado y ausencia de marcas](https://support.gelato.com/en/articles/8996349-what-are-the-design-requirements-for-pdf-uploads)
- [StickerApp: trazados de corte y tinta plana](https://stickerapp.com/support/artwork-design/templates-guidelines/how-to-make-your-own-cutlines)
- [StickerApp: composición de hojas y separación](https://stickerapp.com/support/stickers/products/sticker-sheet/sticker-sheet-layout-requirements)

## Alcance del motor actual

- Preview y PDF comparten geometría y SVG seguro del JSON. El diseño se
  ajusta completo en pieza única o se compone por filas semánticas en modo
  paginado. No se cortan capturas verticales ni se estira el arte.
- Usa identidad real del negocio y overrides del diseño, no marca dummy.
- Imágenes generan uno o varios archivos al tamaño configurado; un fallo no entrega una
  miniatura antigua ni marca éxito sin archivo. Los recursos raster deben ser
  accesibles con CORS. Las fuentes siguen dependiendo del navegador/proveedor:
  no se garantiza paridad tipográfica exacta con Konva.
- PDF se genera con jsPDF y se descarga directamente, sin impresión del navegador.
  La selección, distribución, tamaño físico y orientación están fijados en el
  archivo: Android no puede sustituir A4 horizontal por Carta vertical al generarlo.
  Cada hoja se rasteriza a los `rasterDpi` configurados (normalmente 300), desde
  SVG con imágenes y fuentes resueltas. No depende del viewport ni del DPR.
  Es un PDF RGB de imágenes: salvo QR/marcas de `TABLE_TENT` y `print.flatArtwork`, no conserva
  vectores ni texto seleccionable.
  Usa JPEG a calidad 0,98 sin reducir los ppp, evitando copias PNG/RGBA en jsPDF.
  Un fallo de fuentes/imágenes bloquea la descarga completa. La pantalla de éxito
  indica que se inició una descarga, no confirma que el sistema la haya guardado.
- Las fuentes se preparan una vez para todas las hojas, solo con los pesos y
  caracteres usados (`text=`), nunca descargando el catálogo completo y sus
  subconjuntos Unicode. Los iframes PDF no cargan hojas CSS remotas.
  Se limita a 48 solicitudes y 4 MB acumulados de fuentes (2 MB por archivo,
  64 KB por CSS); se corta el streaming cuando se excede el presupuesto.
  El progreso indica la etapa/hoja. **Cancelar exportación** aborta las peticiones
  y no descarga archivos parciales. No se permiten PDF simultáneos y el tiempo
  total máximo es de 2 minutos.
- **Sangrado > 0 bloquea la descarga fuera de `TABLE_TENT` o `print.flatArtwork`** hasta implementar arte de
  sangrado y un renderer adecuado. Se permite configurar y previsualizar.
  No se certifica CMYK, PDF/X, fuentes PDF incrustadas o
  resolución efectiva de los recursos originales.
- Las formas recortan visualmente el arte; no generan una capa técnica de troquel.
- Colecciones, hojas de fabricante (pitch exacto), impresión dúplex,
  imposición industrial, preflight y worker de PDF profesional quedan pendientes.

## Piezas planas: stickers, etiquetas y tarjetas

`print.flatArtwork` habilita sangrado real, radio físico, acabados solicitados,
rotación opcional y pliegos con cantidad exacta. PDF individual es el valor inicial.
Se conservan QR vectoriales y se escriben cajas TrimBox/BleedBox individuales.
La categoría no decide el modo. Véase [`STICKERS.md`](STICKERS.md) para autoría,
medidas, adaptación del documento externo, pruebas y límites de preprensa.

## Hablador triangular (`TABLE_TENT`)

Una cara editable se monta al exportar como pestaña sin impresión, cara trasera
girada 180°, base y cara frontal a 0°. Los valores de referencia de la imprenta
(100 × 140 mm por cara, base 65 mm, pestaña 15 mm) producen un corte de
100 × 360 mm y sangrado de 106 × 366 mm a 3 mm por lado. Este último tamaño
**no incluye** la reserva exterior de marcas ni representa el tamaño del papel.
Tabloide sigue siendo 279,4 × 431,8 mm. Todas las medidas son configurables según
las capacidades de la plantilla; no se infieren por categoría.

El perfil opcional `print.tableTent` guarda los valores/límites de base y pestaña
y política de hendido. `sizes` describe una cara; `sheet.sizes` describe el papel.
La selección efímera `tableTent` guarda medidas elegidas, hendido y repetición.
Se rechazan moldes que no caben a 1:1 y bases que no pueden formar el triángulo.
No hay dúplex: ambas caras se imprimen en la misma cara del pliego y se doblan.
Los textos guía, contornos de seguridad y cotas no se imprimen.

Se amplía el viewport y el fondo real al sangrado, respetando proporciones del
arte. Las decoraciones que deban continuar fuera del corte deben tener suficiente
arte en su documento; no se inventan píxeles ni se certifica su resolución.
La pestaña y su reserva exterior quedan blancas. El PDF es híbrido RGB: arte
raster a los ppp declarados y QR/marcas vectoriales. El QR dibuja solo módulos
negros, sin fondo blanco ni margen agregado por defecto; los huecos conservan el arte que
haya debajo. Un `qrBackgroundColor` explícito en la capa agrega un fondo sólido
dentro de sus medidas, también vectorial en PDF; no cambia el tamaño ni los módulos.
El diseñador elige el fondo en el sidebar y deja suficiente contraste y
espacio libre para escanear (recomendado: cuatro módulos alrededor).
Se exige un mínimo de 0,35 mm por módulo; se valida también zona segura,
escala uniforme, opacidad de los módulos y recorte antes de descargar.

El destino procede de `DisenosCodigosQR` y de un origen público HTTPS configurado
en `VITE_PUBLIC_APP_URL`, no de imágenes subidas ni datos dummy. Debe seguir
activo/digital al exportar. Confirmar PDF/X, CMYK o tintas de hendido con la
imprenta: este modo no certifica esos estándares.
Solo en `VITE_ENVIRONMENT=development` se permiten también QR con origen
loopback HTTP/HTTPS, por ejemplo `http://localhost:5173`, para probar el flujo
completo. Producción y entornos desconocidos siguen exigiendo HTTPS público.

Pruebas: `npm run test:table-tents` y `/tests/browser/tableTents.html`.

## Documento paginado

La validación de estas capacidades está incluida en la inicial consolidada
`20261210000000_initial_schema.sql`. No activa paginación por categoría ni cambia
automáticamente los snapshots de los diseños. Para bases existentes, seguir el
procedimiento de corte de `SUPABASE_MIGRATIONS.md`, no aplicar la inicial encima.

En `/admin/editor`, habilitar **Distribución por páginas** y definir:

- Una lista vertical **de primer nivel** como contenido (`contentLayerId`).
- Las otras capas visibles como encabezado o pie (excepto el fondo reservado
  `background`, que cubre cada página). Se rechazan capas sin asignar para no
  perder arte silenciosamente.
- Encabezado en primera/todas las páginas y pie en última/todas; márgenes
  interiores en mm para PDF y px para imágenes/redes.
- El encabezado decorativo se ancla al borde superior a ancho de página, fuera
  del margen del contenido. Se conservan los recortes/coordenadas negativas del
  logo; no se desplaza todo el arte para acomodarlos. Para un membrete con margen,
  activar **Aplicar margen interior también al encabezado** (`headerInset: true`).
  La inicial consolidada valida el tipo de esta opción en borradores y snapshots.
- Destinos digitales paginables y `PAGINATED` entre las composiciones PDF.
  El primer modo PDF sigue siendo el predeterminado; activar la distribución
  lo coloca primero. En imagen/redes se puede elegir también imagen completa.

La lista de categorías puede contener listas de productos: las filas de producto
son atómicas, incluso con sublistas de características. Los títulos de categoría
acompañan al primer producto. No se cambia el contenido del diseño ni su versión
web. Los overrides y la identidad real se resuelven antes de componer.

La escala depende del **ancho disponible**, nunca de la altura total del menú.
Cada formato (A4, Carta, 1080×1350, 1080×1920…) calcula sus propios saltos. No se
promete idéntico número de páginas entre formatos. Las alturas de texto usan las
estimaciones del renderer compartido, no un motor tipográfico profesional.
Un producto/encabezado demasiado alto, listas multicolumna, rotación/recorte de
los contenedores de flujo o márgenes que no dejan área útil producen un error
visible: nunca se recorta un bloque ni se reduce toda la composición a una hoja.
El pie reserva su altura en todas las páginas aunque solo se pinte en la última.

### Posiciones personalizadas

Si el documento tiene desplazamientos manuales `positionOffsetX/Y`, el PDF
paginado conserva el anclaje de la primera página. Antes de aplicarlos se usa
la misma base del encabezado que en el editor; después no se vuelve a colocar
la primera categoría en «alto del encabezado + separación». Encabezado y
contenido comparten la escala del lienzo: no se añade un segundo margen al
contenido que altere sus posiciones relativas. `headerInset` sigue siendo la
opción explícita para colocar el conjunto dentro del margen.

Esto también permite que una categoría se superponga intencionalmente al arte
del encabezado. Las páginas siguientes comienzan en su margen y conservan
productos completos, sin repetir el desplazamiento vertical de la primera.
Se mantienen los tamaños de letra de impresión y la elección Compacto/Original;
no se aplica el aumento tipográfico móvil ni se cambia la resolución. El número
de hojas sigue dependiendo del texto y del papel. Sin posiciones manuales, la
distribución anterior no cambia. Un inicio fuera de la página produce un error,
no un reposicionamiento/recorte silencioso.

`tests/browser/positionedPdf.html` compara editor y preview y mide el banner en
el JPEG realmente incrustado en el PDF Carta a 300 ppp, en ambos modos de texto.

### Distribución del texto para imprimir

El PDF paginado ofrece dos opciones, independientes de **Páginas por hoja**:

- **Compacto · ahorrar papel** (predeterminado): las características en texto
  se unen en un párrafo, con interlineado máximo de 1,2. Se conserva el tamaño
  de letra, la fuente y todos los detalles; se recalculan las alturas **antes**
  de paginar. Por ejemplo, el menú de seis productos usado en la regresión pasa
  de cuatro a dos hojas Carta y «Clase 2» acompaña a «Clase 1» en la primera.
- **Original · conservar espacios**: conserva los saltos de línea y el
  interlineado de la plantilla, aunque necesite más hojas.

Solo se reformatean los bindings de características/descripción dentro de la
lista de contenido; no se reescriben encabezado, inventario, documento web,
personalización ni snapshot. Las sublistas de características conservan su
geometría. No se promete una cantidad fija de hojas para cualquier plantilla.
Los productos siguen siendo atómicos: nunca se corta un producto entre páginas
ni se encoge la letra para hacerlo caber.

La selección temporal `printTextLayout` admite `ORIGINAL`/`COMPACT` (Original es
la opción predeterminada), solo en PDF
paginado; ausente equivale a Original. Cambiarla vuelve
a seleccionar todas las páginas para no reutilizar índices obsoletos. Se
conserva al volver desde preview y aparece en el resumen. No necesita migración
ni modifica capacidades de plantillas; imagen, redes y pieza única no cambian.

En exportación se conservan cards, pasos y barra inferior. Se agregan miniaturas:

- PDF, imagen y redes permiten seleccionar una, varias o todas (por defecto,
  todas al iniciar una exportación nueva). La selección se conserva mientras se
  avanza, retrocede o vuelve de vista previa.
- PDF incluye solo las páginas seleccionadas, en un único documento.
- Cada miniatura completa es seleccionable, con borde negro y check para indicar
  selección y contador. Debe quedar al menos una.
- Una o varias seleccionadas → archivos PNG/JPG/WebP individuales, nunca ZIP, con nombres
  `nombre-01.png`, `nombre-02.png`, etc. Se conservan número y orden originales,
  aunque se seleccione solo un subconjunto.
- Cambiar tamaño/formato/composición limpia la selección; una selección
  almacenada que ya no existe se rechaza. La vista previa usa exactamente
  `buildExportPages`, igual que la descarga.

### Imágenes, historias y publicaciones en móvil

**Preparar imágenes** genera los archivos una sola vez. Después, **Guardar o
compartir** abre el menú nativo con todos los archivos si `navigator.canShare`
lo permite. Es un segundo toque intencional: Web Share exige un gesto directo y
no puede depender de que se conserve durante la rasterización asíncrona.
El usuario elige el destino/acción de guardado que ofrezca su teléfono.

No hay una API web/PWA para escribir directamente en Fotos/Galería. El menú
nativo puede ofrecer guardar en Fotos, aplicaciones de archivos u otros destinos,
según el sistema; no se promete una opción Galería en todos los teléfonos.
Si no se pueden compartir todos los archivos o el formato, se ofrecen botones
por archivo y **Descargar 1 de N**, una imagen por toque. No se dispara una ráfaga
de descargas automáticas ni se genera ZIP. Las descargas pueden ir a Descargas.
Web Share necesita HTTPS o localhost; funciona con localhost por USB/ADB.

Cancelar el menú conserva los archivos listos para reintentar, sin descargar
ni mostrar éxito. Los errores también mantienen la descarga individual como
alternativa explícita. Cambiar configuración/selección descarta los archivos
preparados; salir libera esa memoria. La pantalla final no afirma que estén
guardados en la galería ni publica automáticamente en redes.

### Páginas por hoja en la app

Los documentos PDF paginados ofrecen cards **1, 2 o 4 páginas por hoja**.
Es una elección temporal de exportación (`pagesPerSheet`, ausente = 1), no una
capacidad nueva de plantilla ni un cambio SQL. No se ofrece en imagen/redes,
pieza única o hoja repetible.

El orden es: componer páginas lógicas → seleccionar páginas → acomodar en hojas
físicas. Cambiar 1/2/4 conserva la selección y no repagina productos. El tamaño
de papel es el elegido para las páginas; para 2 por hoja se calcula la mejor
orientación/grilla sin deformación. Para 4 se usa una grilla 2×2. Se centra cada
página, se conserva su proporción y solo se reduce su escala. Los espacios no
utilizados de la última hoja quedan vacíos, sin copias ficticias.

`getExportOutputPages` comparte selección/imposición entre vista previa y PDF.
Las miniaturas de selección siguen representando páginas lógicas. La vista
previa muestra **hojas** con las páginas originales que contienen. El resumen
indica dimensiones finales, cantidad de hojas y porcentaje de reducción.
La distribución se compone primero conservando SVG, fuentes, máscaras y marcas;
la hoja completa se rasteriza una única vez a los ppp configurados al generar
el PDF final, no se amplían miniaturas para imprimir.

Ejemplo: seis páginas seleccionadas generan seis, tres o dos hojas con 1/2/4.
No se abre el diálogo del navegador para descargar. Al imprimir el PDF ya
descargado, usar el papel/orientación del archivo y **1 página por hoja**:
la app ya realiza la distribución. No es imposición industrial, folleto ni dúplex;
el texto y las marcas también se reducen, por lo que debe revisarse la legibilidad.

Límites: 100 páginas, 1.000 filas por lista y 20.000 instancias expandidas (se
rechaza el exceso; no se aplica el límite visual histórico de 20 filas).
Imágenes digitales: 128 millones de píxeles por selección y 64 MB acumulados.
PDF: 20 MP por hoja (admite Tabloide/A3 a 300 ppp con marcas exteriores),
8192 px por lado, 128 MP acumulados y 64 MB de imágenes/archivo; si no cabe
se rechaza sin reducir la resolución silenciosamente.
Se rasteriza secuencialmente y se elimina cada iframe al terminar. No se archivan
las imágenes ni se copian a buffers ZIP; se preparan todos los archivos antes
de ofrecer compartir o descargar.
Las imágenes digitales siguen en RGB; este cambio no implementa CMYK/PDF-X.

En pieza única se advierte si el ajuste de proporciones reduce demasiado el
área aprovechada, pero **no** se activa paginación automáticamente.

## Verificación

```bash
npm run test:export
npm run test:editor
npm run test:designs
npm run test:basic
npm run build
npm run lint
```

`tests/templateExport.integration.sql` comprueba validación SQL, atomicidad,
publicación independiente, copia de documentos publicados, actualización explícita
y RLS en una base descartable, con rollback.

Con Vite activo, abrir `/tests/browser/designExport.html` ejecuta veintinueve regresiones
de UI con React y el hook real de carga. Usa una respuesta local con la estructura
de Supabase y no inicia sesión ni toca registros remotos. Verifica que una
respuesta asíncrona válida muestre las tres tarjetas aun cuando el snapshot del
diseño esté vacío; comprueba Carta/Tabloide, imagen, redes, preview directo,
retorno al formulario, errores/reintentos y respuestas tardías de otro diseño.
El menú de seis productos reproduce las cuatro páginas originales y comprueba
las dos compactas en Carta, la selección al cambiar de modo y un PDF real de
dos hojas de 612 × 792 pt, con imágenes de 2550 × 3300 px (300 ppp).
También comprueba paginación/selección y ejecuta rasterización real: verifica
archivos de imagen independientes, sus nombres, tipos MIME y dimensiones.
Con Web Share simulado verifica preparación sin entrega automática, segundo
toque para compartir archivos, cancelación/reintento sin regenerar, permisos
denegados y descarga individual por toque sin soporte nativo; no abre menús
reales ni comparte/publica contenido durante las pruebas.
Comprueba PDFs reales 1/2/4 por hoja, MediaBox A4/orientación y ausencia de
impresión/popups. Compara las imágenes incrustadas en A4 horizontal a 300 ppp
entre viewports 1280/DPR 1 y 390/DPR 3; deben coincidir. También comprueba
errores de recursos y límites de memoria, sin dejar iframes ni archivos parciales.
Estas pruebas resuelven fuentes desde Google Fonts y requieren conexión/CORS.
Tabloide con 1 página por hoja exporta cinco hojas reales de 279,4 × 431,8 mm;
se verifica MediaBox 792 × 1224 pt e imágenes de 3300 × 5100 px (300 ppp).
Incluyen un catálogo con muchos pesos y una fuente CJK no usada: seis hojas
deben generar una única solicitud CSS y como máximo dos archivos de fuente, sin
cargar el catálogo en iframes. Comprueban corte de streaming, cancelación real
de peticiones, exclusión de exportaciones simultáneas, reintento y botón Cancelar.
`tests/paginatedExport.test.mjs` cubre integridad de inventario, títulos,
descripciones largas, formatos independientes, selección y errores de composición.
