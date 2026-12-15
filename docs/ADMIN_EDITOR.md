# AdminEditor (MVP interno)

Ruta: `/admin/editor`, **sin autenticación**. La carga de React Konva es diferida
para no añadir su peso a las pantallas habituales. El módulo de UI está empaquetado
en `src/ui/pages/AdminEditor/`; documentos y resolución de variables son contratos
independientes de ese editor para poder reutilizarlos en futuros editores.

## Activación

Aplicar las migraciones del editor hasta
`supabase/migrations/20261210000000_initial_schema.sql` (solo en una base vacía) siguiendo
`SUPABASE_MIGRATIONS.md`. El frontend no ejecuta SQL ni usa claves administrativas.
Mientras falta la migración se puede editar, importar/exportar JSON y descargar PNG.

**Decisión temporal del MVP:** `DisenosPlantillas` no tiene RLS y permite a `anon`
y `authenticated` SELECT, INSERT y UPDATE. No se ofrece borrado anónimo. La
interfaz advierte que el entorno no debe exponerse a Internet. Cualquiera con
acceso a la API puede leer o modificar las plantillas; una ruta poco conocida no
las protege. No guardar datos reales sensibles de prospectos en `datosPrueba`.
`CategoriasDisenos` conserva sus políticas, añadiendo únicamente lectura anónima
de categorías activas.
`DisenosPlantillasExportacionConfiguracion` conserva el acceso público del MVP
por decisión explícita, con RLS limitada a plantillas activas y sin DELETE.
Esto **no** constituye autorización administrativa.

## Flujo

### Kits de plantillas

Aplicar `20261213120000_design_template_kits.sql` según
`SUPABASE_MIGRATIONS.md`. En `/admin/editor`, abrir **Kits** (o **Administrar
kits** desde el diálogo JSON inicial):

1. Pulsar **Crear plantilla de kit**.
2. Escribir nombre y, opcionalmente, descripción.
3. Buscar/marcar entre 2 y 100 plantillas guardadas de cualquier categoría.
   Se admiten borradores y publicadas, sin repetir plantillas dentro del kit.
4. Pulsar **Guardar kit**. El kit aparecerá en **Kits guardados**; abrirlo permite
   modificar su nombre, descripción y selección.

Un kit es una agrupación de referencias: no copia, modifica ni publica las
plantillas originales y no crea kits/diseños de negocio. No requiere JSON propio
ni lienzo. Los cambios se conservan al alternar pestañas, pero solo **Guardar
kit** los persiste. Se advierte antes de reemplazar cambios pendientes o cerrar
la página. Si una plantilla fue eliminada, se indica su referencia no disponible
y debe retirarse/reemplazarse antes de guardar. No se ofrece borrado de kits.

Las tablas nuevas tienen RLS y lectura pública explícita. La única escritura
para clientes es una RPC transaccional validada, sin INSERT/UPDATE/DELETE
directos sobre las tablas. **Sigue siendo un MVP sin autenticación:** la API
permite leer/guardar kits a cualquiera con acceso; no exponerlo en producción
sin autorización administrativa real. No se modifican las RLS de negocio.

Pruebas: `npm run test:kits`, `npm run test:db` y, con Vite,
`/tests/browser/templateKits.html` (persistencia simulada, sin acceso remoto).

### Plantillas individuales

#### Habladores de mesa y QR

No se añade ninguna plantilla ni JSON de diseño de ejemplo al catálogo real.
Importa tu documento de **una cara**, selecciona la categoría de habladores y
modalidad física (o ambas, si corresponde). Para el QR se admite una capa
`qrCode` con `src: "{{design.qrCode}}"`, ancho/alto iguales y escala uniforme.
El mismo metatag en una capa `image` se convierte automáticamente al importar.
El botón **QR** agrega una capa, no un destino fijo. En edición se ve el binding;
Vista previa genera un QR de ejemplo. La posición/tamaño siguen siendo editables.

En Exportación activa **Hablador triangular · editar una sola cara**. Sus
valores iniciales son cara 100 × 140 mm, base 65 mm, pestaña 15 mm, sangrado
3 mm, zona segura 5 mm y Tabloide. Todos son configuración, no condiciones por
categoría. Puedes añadir formatos de cara/papel, limitar tamaños personalizados
y decidir si el negocio cambia base/pestaña. La pega queda sin impresión.

En Kits, el campo **QR de [plantilla]** permite elegir el elemento digital
destino inicial, editable por el negocio. Deben estar seleccionados ambos en el mismo kit; publicar
las plantillas es independiente de guardar el kit. El catálogo del negocio solo
ofrece kits con todas las plantillas publicadas y reglas resolubles en esas
publicaciones. Las copias ya creadas conservan sus reglas aunque luego cambies
el catálogo.

Configurar `VITE_LIVE_PUBLIC_APP_URL=https://live.luceloo.com` antes de imprimir.
Para pruebas con `VITE_ENVIRONMENT=development` se admite, por ejemplo,
`VITE_LIVE_PUBLIC_APP_URL=http://localhost:5174`; producción sigue rechazando HTTP y
loopback. Un QR localhost solo abre el servidor del dispositivo que lo escanea
(en un teléfono requiere una conexión local apropiada, como ADB reverse).
El negocio puede usar **Diseños → Crear diseño** para una pieza independiente,
o **Kits → Crear kit** para obtener todas las copias y sus vínculos iniciales.
El negocio toca el QR para elegir un diseño digital público propio o un enlace
externo HTTP(S), con `https://` inicial. Puede cambiar también el destino del kit.
El arte codifica `/q/{codigoQr}`; cambiar destino crea un código nuevo, conserva
el anterior como DELETED y exige regenerar/reimprimir. No se imprime sin
vinculación válida. La migración de historial conserva el menú del hablador existente.
El PDF duplica la cara a 180°/0° al exportar, no al editar. Conserva QR y marcas
vectoriales y el resto del arte a los ppp configurados; es RGB híbrido, no
PDF/X/CMYK certificado. Confirmar con la imprenta cualquier requisito adicional.

Regresión local: `npm run test:table-tents` y
`/tests/browser/tableTents.html`, que permite descargar un PDF **de prueba**.

1. Pegar el JSON inicial, abrir un archivo `.json`, usar el ejemplo o abrir una
   plantilla remota. No se guarda ni recupera el JSON en almacenamiento local.
2. Seleccionar categoría y formato (Física, Digital o ambas). Si usa inventario,
   elegir Productos, Servicios o ambos y listado, Producto único o Servicio único.
3. Editar capas y propiedades, mover/redimensionar/rotar en el lienzo, duplicar,
   ordenar, bloquear, ocultar y alinear al lienzo.
4. El inventario dummy se carga desde la categoría de diseño seleccionada.
   Completar datos de prueba en **Variables** y comprobar **Vista previa**.
5. El borrador se autoguarda en Supabase después de 900 ms sin cambios,
   incluso si es nuevo, cuando tiene nombre y categoría. JSON/PNG siguen
   disponibles para descarga; JSON conserva las expresiones sin resolver.
6. **Publicar plantilla** congela la vista previa configurada para los usuarios.
   Requiere habilitar al menos una salida en **Exportación de la plantilla**.
   El borrador puede guardarse sin salidas mientras se configura.

Al activar **Vista previa**, el panel derecho incluye **Datos de prueba**. Desde
allí se pueden modificar nombre de marca, los tres colores, logo y
assets, tipografías de Títulos/Subtítulos/Textos y cargar/restablecer una copia
del inventario dummy compartido por categoría. Las imágenes subidas se guardan como
data URLs **solo en memoria** dentro de `sampleData`; no viajan en el borrador
autoguardado, no se suben a Storage ni cambian el inventario del negocio.
Al abrir una plantilla guardada se usan sus URLs existentes (también SVG).
Si el borrador tiene slots de imagen vacíos o ausentes, se recuperan de
`documentoVistaPrevia.sampleData` sin cargar encima los textos, geometría ni
inventario publicados. Se respetan las URLs posteriores del borrador.
**Quitar** marca una eliminación explícita (`null`), que no se recupera del snapshot.
Elegir un archivo sustituye solo la vista previa en memoria; el autoguardado
conserva la URL anterior hasta publicar. No se muestran alertas de pérdida por
imágenes locales; recargar antes de publicar vuelve a la URL guardada.
El catálogo de fuentes se carga de `FuentesTipograficas`; si todavía
no se aplicó la migración de acceso del editor, se muestran familias de respaldo.

**Marca y colores** contiene solo nombre y colores. La sección **Textos** detecta
`{{text.title}}`, `{{text.subtitle}}` y `{{text.paragraph0}}`,
`{{text.paragraph1}}`, etc. en las capas de texto, incluso anidadas en grupos o
listados. Solo ofrece los campos presentes; no duplica variables y ordena
párrafos numéricamente. Los párrafos admiten varias líneas. Son textos de ejemplo
en `sampleData`, sin reemplazar las variables del documento. En modo edición se
puede sustituir una variable por texto fijo; entonces deja de ofrecer su campo
de prueba. No se borran automáticamente los datos antiguos al ocultar controles.
Regresión: `/tests/browser/previewTexts.html`.

Al seleccionar un QR, **Fondo del QR** permite activar un fondo sólido y elegir
su color. **Fondo transparente** vuelve al comportamiento predeterminado.
Se guarda como `qrBackgroundColor` en la capa y se conserva en vista previa,
JSON, PNG/SVG y PDF. No agrega margen ni cambia el negro de los módulos.

La vista previa permite seleccionar, mover, transformar y editar capas igual que
el modo edición, incluidos atajos, deshacer/rehacer y el inspector. Estos cambios
de geometría sí modifican el borrador; los valores de prueba permanecen separados.
Un listado/grupo seleccionado desde **Capas** se arrastra como bloque, incluso al
iniciar el gesto sobre sus textos; no cambia las posiciones internas ni sus
metatags. Seleccionar una hija desde el árbol vuelve a habilitar su edición
individual. Las filas generadas no son capas editables y los bloqueos se heredan.
Regresión con eventos sobre el lienzo: `/tests/browser/editorContainerDrag.html`.
En edición, las imágenes con metatags muestran siempre su tag sobre un recuadro
morado, aunque tengan una imagen cargada en los datos de prueba.

**Imágenes y assets** detecta los campos `src` de las capas de imagen, incluidos
grupos y plantillas de listados. Solo ofrece los `assets.*` y `brand.logo`/`brand.logoUrl`
utilizados; no agrega slots fijos ni crea capas inexistentes. Admite assets
anidados y datos con claves planas. Los logos comparten ambos alias.

El inspector de imagen ofrece `tint`: selector de color fijo, texto/metatag,
vínculo a los colores de marca y restauración del color original. Se aplica al
alfa de la imagen sin modificar el SVG remoto, conservando transparencias y
opacidad, tanto en Konva/PNG como en el SVG final/exportaciones.

La inicial consolidada incluye **Cinzel Decorative** en el catálogo global,
con sus pesos Google Fonts 400/700/900.
El editor pide los pesos disponibles de cada familia, no variantes inexistentes.

Regresión local sin Supabase: `npm run test:editor` y, con Vite activo,
`/tests/browser/adminEditor.html` (slots/subidas, placeholders, arrastre y
transformación en preview, selector tint y comprobación de píxeles/transparencia).

Los campos tipográficos de vista previa son autocompletados. Al abrirlos,
consultan las primeras 20 filas activas de `FuentesTipograficas`, ordenadas
por nombre. La búsqueda usa `ilike('nombre', '%texto%')` con debounce de
300 ms; las respuestas obsoletas se ignoran. No se descarga el catálogo
completo ni se cargan las fuentes de los resultados: solo las elegidas.
Permiten usar flechas, Enter y Escape y muestran errores de consulta.

En **edición**, «Subir imagen fija a Storage» carga el archivo al bucket público
`design-template-assets` y guarda su URL en `src`. El bucket y sus políticas
forman parte de la inicial consolidada. El bucket acepta PNG,
JPEG, WebP y SVG hasta 5 MB; por tratarse de un editor sin autenticación,
permite inserciones anónimas únicamente en ese bucket. No concede borrado ni
sobrescritura. En **vista previa** las imágenes siguen siendo data URLs locales
en `sampleData`, sin subir archivos a Storage.

## Configuración y publicación

El esquema de configuración, publicación, catálogo compartido y Storage está
incluido en `20261210000000_initial_schema.sql`. Es una baseline para una base
vacía: para un desarrollo existente, seguir `SUPABASE_MIGRATIONS.md`.

- `DisenosPlantillas.modalidad` y `Disenos.modalidad`: `PHYSICAL`, `DIGITAL`, `BOTH`.
  `Disenos` ya tenía esta columna; se reutiliza.
- En ambas tablas, `tipoInventario`: `PRODUCTS`, `SERVICES`, `BOTH` o `null`
  si no usa inventario.
- En ambas, `tipoElementoUnico`: `PRODUCT`, `SERVICE` o `null` para listado.
  Se mantiene el booleano existente `unicoProductoServicio` por compatibilidad.
- Un trigger normaliza clientes antiguos y rechaza combinaciones incompatibles.
  El dummy y la previsualización respetan estas opciones.
- Los borradores se guardan mediante `guardarBorradorPlantillaDiseno`, que
  guarda documento, configuración y copia de datos de prueba, pero nunca
  modifica el catálogo compartido. La firma anterior de tres argumentos se
  mantiene por compatibilidad y ya no utiliza `p_inventario`.

`DisenosPlantillas.publicada` inicia en `false`. Publicar primero sube a
`design-template-assets` las imágenes data URL (sin volver a subir URLs remotas),
guarda el borrador y finalmente actualiza `publicada = true` junto con
`documentoVistaPrevia`. Si falla una subida no se reemplaza la publicación anterior.
La publicación queda separada del borrador: el autoguardado no modifica el
snapshot ni despublica la versión anterior.

`documentoVistaPrevia` contiene:

- `version: 1`.
- `templateDocument`: copia editable con metatags, congelada al publicar.
- `document`: composición expandida con fuentes, colores, textos e imágenes
  resueltos para mostrar la vista previa.
- `sampleData`: datos de prueba con URLs públicas de Storage en vez de data URLs.
- `configuration`: nombre, descripción, categoría, modalidad, opciones de inventario
  y `exportConfiguration` (capacidades y valores predeterminados de salida).

Al publicar, las imágenes locales se sustituyen por sus URLs subidas, también
en el borrador, para poder reabrirlas desde Supabase. Se conservan las demás
ediciones y cualquier imagen más reciente cambiada durante la subida. `getPublished()`
consulta solo plantillas `ACTIVE`, publicadas y con snapshot; devuelve la
configuración y la plantilla congeladas, no los cambios posteriores del borrador.
El consumidor de la vista previa puede utilizar `previewDocument.document`;
para crear un diseño del cliente utiliza `document`, que conserva los metatags.
El selector de plantillas para clientes sigue pendiente. Los diseños de negocio
ya copian `documento` y
`documentoVistaPrevia` mediante `crearDisenoDesdePlantilla`, conservando la FK
`disenoPlantillaId`; véase `ARCHITECTURE.md`. El botón «Editar diseño» abre
`/designs/:id/editor`, un `BasicEditor` autenticado independiente. Su panel de
marca guarda colores y logo en `documento.brandOverrides`, no en el snapshot
publicado ni en la plantilla global. El AdminEditor conserva su ruta y edición
de capas; las demás herramientas del BasicEditor se implementarán por etapas.

La configuración de exportación es independiente de la categoría y la modalidad.
Define tamaños terminados arbitrarios en mm (incluye Carta exacta y Tabloide),
opción de medidas personalizadas, Único/Repetible, formas, orientación y marcas
de corte. La hoja para repetición se configura aparte de la pieza. Imágenes usan
sus propios tipos y lienzos en px; historias/publicaciones usan presets centrales.
JSON exportado, importación, copias y borradores remotos conservan estas opciones.
El primer valor de cada lista es el predeterminado. Una única forma/orientación
no presenta un selector innecesario al cliente. **Conservar medidas** evita
intercambiar ancho/alto en piezas sin orientación.

Las plantillas antiguas empiezan sin salidas: configurar y volver a publicar.
En `/designs/:id/export`, **Actualizar configuración desde la plantilla
publicada** actualiza solo las capacidades de la copia existente, tras confirmar.
No sustituye diseño, identidad ni inventario. La descarga con sangrado real
requiere un renderer profesional todavía no implementado; no se entrega
un borde vacío como si fuera sangrado. Véase [`TEMPLATE_EXPORT.md`](TEMPLATE_EXPORT.md).

El historial (hasta 60 pasos) cubre el documento, no los metadatos ni los datos de
prueba. No hay borrador JSON local: el único guardado persistente es remoto.
Las imágenes pendientes permanecen en memoria sin avisos al cerrar/reemplazar;
solo los cambios reales del borrador sin guardar requieren confirmación.
Solo se limpia la clave obsoleta `design-app:admin-editor:recovery:v1`,
nunca las claves de sesión ni preferencias. El guardado remoto usa
sobrescritura por ID: el último guardado prevalece, incluso si otra ventana
modificó la plantilla. Las plantillas eliminadas no se pueden sobrescribir.

Eliminar una plantilla es un borrado lógico: la acción actualiza
`DisenosPlantillas.estado` a `DELETED`, no borra la fila. El catálogo consulta
solo `ACTIVE`, por lo que una plantilla eliminada deja de mostrarse y no puede
abrirse desde el editor.

## Inventario dummy compartido por categoría

### Máximos por plantilla y servicios

**Configuración → Usa inventario → Listado** ofrece máximos independientes de
productos y servicios. Vacío/null significa sin máximo; un entero de 1 a 1000
muestra los primeros N registros de ese tipo, en el orden añadido. Un elemento
único sigue mostrando solo uno. Se conserva la configuración al cambiar de tipo.

Se persisten en el JSON portable, sin migración ni columnas nuevas:

```json
{ "inventoryLimits": { "products": null, "services": 3 } }
```

El límite se aplica antes de agrupar categorías/expandir listas en Konva, preview
publicada, diseños de negocio y exportaciones (incluida paginación). No se
recortan los arrays guardados: aumentar o quitar el máximo recupera los registros
restantes y sus ediciones. En Datos de prueba se siguen mostrando todos.
El documento y la configuración se copian al crear un diseño; modificar la
plantilla no cambia automáticamente diseños ya creados.

`service.serviceList` y `service.serviceLists` son alias compatibles, tanto en
datos anidados como con claves planas. Las ediciones del panel sincronizan ambos.
Los listados sin `limit` no tienen el anterior corte implícito de 20/100 registros;
un `limit` explícito de capa sigue siendo independiente y se puede vaciar en el
inspector (`null`). Permanecen los límites técnicos de complejidad del renderer.
Las capas nuevas de listado no incluyen un máximo arbitrario.

Regresión: `npm run test:editor`, `npm run test:designs`, `npm run test:export`
y `/tests/browser/adminInventory.html` con Vite activo.

`DisenosPlantillasInventario.disenoCategoriaId` referencia `CategoriasDisenos.id`.
Ya no existe `plantillaId`. La columna `categoria` sigue siendo la agrupación
comercial del producto/servicio (por ejemplo, Hamburguesas o Perros calientes),
no la categoría de diseño.

La inicial consolidada crea directamente la relación e índices por categoría.
Por selección explícita de los datos a conservar, este catálogo compartido
inicia **vacío**: no genera productos dummy nuevos ni importa los históricos.
Los datos de prueba y el snapshot de la plantilla conservada permanecen dentro
de esa plantilla. Cargar ejemplos al catálogo compartido es una operación
administrativa posterior, no parte del autoguardado.

El editor mantiene acceso de lectura al catálogo, sin permitir que los cambios
de preview lo alteren.

El editor consulta automáticamente al abrir una plantilla, cambiar categoría o
modificar el tipo de inventario/elemento único. Filtra productos, servicios o
ambos en Supabase, con un solo registro si es un diseño de elemento único.
Las respuestas antiguas se ignoran. Cambiar colores, texto o tipografías no
repite la consulta del catálogo. Un error bloquea publicar/guardar datos de
otra categoría y ofrece reintentar.

**Restablecer desde categoría** vuelve a copiar los registros compartidos a
`sampleData`. **Limpiar vista previa** y editar los nombres/precios solo afectan
la copia de prueba, nunca `DisenosPlantillasInventario` ni `ProductosServicios`.
Guardar, publicar, copiar o eliminar una plantilla no crea/elimina artículos
del catálogo. Las publicaciones anteriores conservan su snapshot.

## Documento portable

### Banners adaptables al texto

Un grupo con un texto y un fondo `rect`/`polygon` admite `fitText: true`.
El fondo mantiene como mínimo su tamaño original, crece horizontalmente hasta
el ancho disponible del grupo y, si el título debe envolver, crece en alto.
Se redimensionan también los puntos del polígono; no basta con cambiar `width`
o `height`. El texto permanece centrado en el banner y los grupos/listados
`flow` reservan el nuevo alto antes de colocar los productos siguientes.
En estos casos un `rowHeight` explícito se considera un mínimo.

Los grupos heredados `category-header` y los que contienen un único texto de
categoría (`{{category.title}}`/`{{category.name}}`) y su fondo activan esta
protección automáticamente, incluso en diseños de clientes generados antes
del cambio. `fitText: false` la desactiva de forma explícita.

En el inspector del grupo, **Fondo adaptable al texto** permite activar el
ajuste y configurar `contentPaddingX` y `contentPaddingY`. El margen vertical
es un mínimo que también contempla el tamaño de la fuente, incluidas fuentes
display y la ampliación móvil. El editor mide con Konva y vuelve a calcular
tras cargar fuentes; el render SVG sin scripts usa su cálculo de líneas para
reservar el fondo. El documento original no se modifica con cada dato del cliente.

En **Capas** se puede arrastrar una fila encima/debajo de otra del mismo padre,
o usar **↑ / ↓**, incluso en grupos y listados anidados. En composición
absoluta el panel muestra frente → fondo; los hijos de contenedores `flow`
se muestran en su orden de contenido, y reordenarlos cambia su distribución.
No se permite reparentar mediante arrastre, mover capas bloqueadas ni colocar
capas detrás del fondo automático. Estos cambios usan historial y autoguardado.

Compatible con los objetos de plantilla de `home.html`:

```json
{
  "version": 1,
  "width": 1080,
  "height": 1350,
  "background": "{{brand.color0}}",
  "layers": [
    {
      "id": "price",
      "type": "text",
      "x": 80,
      "y": 120,
      "width": 600,
      "text": "Desde {{product.price}}",
      "fontSize": 72,
      "fontRole": "title",
      "fontFamily": "Inter",
      "fill": "{{brand.color1}}"
    }
  ]
}
```

- `version` es opcional al importar el formato anterior; se normaliza a `1`.
- Tipos: `text`, `rect`, `circle`, `image`, `group`, `repeat`, `list`, `polygon`,
  `line`. `repeat` y `list` se normalizan a grupos renderizables sin modificar
  el JSON original.
- IDs únicos en todo el documento, incluyendo hijos.
- Coordenadas/píxeles independientes del zoom. Los círculos usan centro y radio.
- Transformación: `rotation`, `scaleX`, `scaleY`, `opacity`.
- `locked` bloquea manipulación; `visible: false` excluye la capa de la salida.
- `image`: `src`, `fit` (`contain`, `cover`, `stretch`), `cornerRadius`.
  También acepta el alias `objectFit` (`contain`, `cover`, `fill`, `stretch`) y
  `clipPath.type = "ellipse"` con `cx`, `cy`, `rx`, `ry`. Si falta la imagen o
  el metatag no resuelve, se muestra un placeholder en vez de romper el editor.
  Una imagen con `isLogo: true` conserva `src` como metatag en el lienzo del
  editor (por ejemplo `{{brand.logoUrl}}`); no muestra un logo demo implícito.
  Las imágenes deben usar HTTPS/HTTP, rutas relativas o data URLs de imagen.
  URLs remotas requieren CORS; subir un archivo local lo incrusta como data URL
  (máximo 5 MB). No se crea un bucket público de cargas.
- `fontRole`: `title`, `subtitle`, `body` o `custom`. Los tres primeros reciben
  `brand.titleFont`, `brand.subtitleFont`, `brand.bodyFont`; `fontFamily` sirve
  de respaldo. El editor carga Inter y Space Grotesk de la aplicación. Otras
  familias deben estar disponibles/cargadas; no basta con escribir su nombre.
- Campos antiguos adicionales se conservan, pero no se ejecutan callbacks ni JS.
  `productSlot`, `isLogo`, `listening` y los sliders de escala del prototipo no
  activan lógica especial: en el editor todas las capas se manipulan con las
  mismas herramientas.
- Límites: 8192 px por eje, 500 capas declaradas, 8 niveles y 2000 nodos expandidos.

El importador acepta el formato extendido del catálogo actual: `layers` como
alias de `children` para grupos, `itemTemplate.layers` para listas,
`height: "auto"`, `layout`, `direction`, `gap`, `overflow`, `textTransform`,
`whiteSpace`, `points` para polígonos/líneas y propiedades antiguas como
`isLogo`/`productSlot`. Los campos visuales que faltan usan defaults seguros:
posición `(0,0)`, fondo transparente, texto Inter de 32 px, opacidad 1 y
geometría según el tipo. Una lista sin `source`, un tipo desconocido, ids
repetidos o un número inválido sí se rechazan con un mensaje explícito. En este
MVP `overflow: "paginate"` limita la expansión al `limit` indicado; todavía no
hay controles de página ni ajuste automático de texto.

La exportación JSON incluye un sobre con `schema`, `name`, `description`,
`categoryId`, `hasInventory`, `uniqueProductService`, `document` y `sampleData`.
Importarlo crea una **nueva** plantilla; no reutiliza el id remoto del origen.

## Metatags y contexto

Se admiten claves planas (`"brand.color0": "#FFFFFF"`) o contexto anidado. No se
evalúan expresiones: solo acceso a propiedades y sustitución de escalares. Los
valores desconocidos permanecen como `{{tag}}`; objetos/listas nunca se convierten
en `[object Object]`. `0`, `false` y cadenas vacías son valores válidos.
Un JSON importado sin `sampleData` usa un contexto vacío: por eso
`{{brand.logoUrl}}` y cualquier otra variable sin datos aparecen literalmente
en la previsualización. El botón **Usar JSON de ejemplo** sí agrega datos de
prueba para mostrar imágenes y textos de demostración.

`{{product.priceLocal}}` es el equivalente opcional en Bs., calculado desde el
precio numérico USD al renderizar inventario real con una tasa válida. Se puede
usar como una capa de texto independiente debajo de `{{product.price}}`, con
color, fuente y posición propios; `hideIfEmpty: true` elimina la línea del flujo
si no hay equivalente. La autoría mantiene el metatag literal y seleccionable.
BasicEditor y `/v/` respetan Mostrar tasa de cambio; no se guarda el monto
convertido en el documento. Los alias `service.priceLocal` e `item.priceLocal`
usan el mismo valor para servicios y repetidores genéricos.
En **Vista previa** del AdminEditor se usa la misma tasa disponible del provider
para calcular los equivalentes del inventario dummy cargado desde la categoría.
Solo se enriquece el contexto del lienzo: volver a editar conserva la variable
literal y ni autoguardar ni publicar guarda esos montos calculados.
Sin tasa válida, o con Mostrar tasa desactivado en el documento, no aparece la
línea en Bs.

Contrato previsto para el adaptador de cuenta (todavía no conectado):

```json
{
  "brand": {
    "name": "Mi negocio",
    "color0": "#FFFFFF",
    "color1": "#A3F52B",
    "color2": "#111111",
    "logo": "https://example.com/logo.png",
    "contactInfo": "+58 412-0000000",
    "titleFont": "Space Grotesk",
    "subtitleFont": "Inter",
    "bodyFont": "Inter"
  },
  "product": {
    "name": "Producto seleccionado",
    "price": "$8.50",
    "image": "https://example.com/producto.png",
    "productLists": [
      { "name": "Clásica", "price": "$8.50", "description": "Descripción" }
    ],
    "productWithCategories": [
      {
        "name": "Burgers",
        "products": [
          { "name": "Clásica", "price": "$8.50", "description": "Descripción" }
        ]
      }
    ]
  },
  "service": {
    "name": "Servicio seleccionado",
    "price": "$25.00",
    "serviceLists": [
      { "name": "Asesoría", "price": "$25.00", "type": "SERVICIO" }
    ]
  },
  "inventory": {
    "inventoryLists": [
      { "name": "Clásica", "price": "$8.50", "type": "PRODUCTO" },
      { "name": "Asesoría", "price": "$25.00", "type": "SERVICIO" }
    ]
  }
}
```

`color0`, `color1`, etc. representan el orden de la paleta, no un color calculado.
Los precios llegan formateados por el adaptador según moneda e idioma. Los aliases
`primaryColor`, `secondaryColor`, `textColor`, `logoUrl`, `product.imageUrl` del
prototipo también funcionan cuando están presentes en el contexto.

## Listados y categorías

Los listados se asignan a `source` de una capa `repeat`, no a un texto. Cada
fila puede usar `{{item.name}}`, `{{item.price}}`, `{{item.image}}`,
`{{item.description}}` y `{{index}}` (base cero). También están disponibles
`product` y `service` como alias del elemento actual.

Ejemplo agrupado (editable desde **JSON avanzado de la capa**):

```json
{
  "id": "categories",
  "type": "repeat",
  "x": 70,
  "y": 200,
  "width": 940,
  "height": 1050,
  "source": "{{product.productWithCategories}}",
  "rowHeight": 440,
  "gap": 30,
  "limit": 2,
  "children": [
    {
      "id": "category-title",
      "type": "text",
      "x": 0,
      "y": 0,
      "width": 940,
      "text": "{{category.name}}",
      "fontSize": 48
    },
    {
      "id": "category-products",
      "type": "repeat",
      "x": 0,
      "y": 80,
      "width": 940,
      "height": 340,
      "source": "{{item.products}}",
      "rowHeight": 70,
      "gap": 10,
      "limit": 4,
      "children": [
        {
          "id": "category-product-text",
          "type": "text",
          "x": 0,
          "y": 0,
          "width": 940,
          "text": "{{item.name}} — {{item.price}}",
          "fontSize": 30
        }
      ]
    }
  ]
}
```

`columns`, `rowHeight`, `gap`, `limit` configuran la grilla. Ancho/alto del grupo
recortan los resultados. **No hay paginación ni autoajuste a contenido en este
MVP**; seleccionar límite y alto de fila según la composición. Grupos y listados
se seleccionan como una unidad; sus hijos se editan mediante JSON avanzado.

## Siguiente etapa (no incluida)

- Autorización administrativa antes de producción.
- Adaptador de cuenta/negocio/inventario y creación de un `Diseno` a partir de una
  plantilla, sin confundir el catálogo maestro con los diseños de clientes.
- Carga y licencias de fuentes adicionales, miniaturas y versionado histórico
  inmutable (la publicación actual sustituye el snapshot anterior).
- Paginación y validación de desbordamiento; renderizador de impresión.

## Comprobación

```bash
npm run test:editor
npm run build
npm run lint
```

Con Vite activo, abrir `/tests/fontAlignment.browser.html` ejecuta una prueba
de navegador con Poppins cargada después del primer render. Comprueba el
centrado de Hamburguesas, Perros calientes y Pollo asado dentro de grupos,
sin modificar datos del negocio. Requiere acceso a Google Fonts.
El lienzo invalida las métricas de texto de Konva al terminar de cargar
las fuentes; conserva posición y ancho y vuelve a conectar la selección.

`/tests/categoryInventory.browser.html` comprueba con un repositorio en memoria
que cambiar categoría ignora respuestas obsoletas, mantiene imágenes locales y
no consulta de nuevo al cambiar colores. No escribe en Supabase ni en el
borrador real del navegador.

`tests/categoryTemplateInventory.integration.sql` verifica la migración,
deduplicación, semillas de categorías sin plantillas, permisos de lectura y
que el autoguardado/borrado de plantillas no modifica el catálogo. Ejecutar
únicamente en PostgreSQL desechable con `psql -v ON_ERROR_STOP=1 -f ...`.

Las pruebas unitarias de documentos requieren Node con type stripping (22.6+).
## Documento paginado en exportación

La sección de exportación permite activar **Distribución por páginas** sin
cambiar el lienzo web. Selecciona una lista vertical de primer nivel y asigna
las demás capas visibles al encabezado/pie; el fondo `background` se repite.
Configura sus repeticiones, márgenes en mm/px y salidas imagen/redes. PDF permite
`PAGINATED` junto a pieza única y hoja repetible. No se activa automáticamente
por altura ni categoría. Su validación está incluida en la inicial consolidada.
Publicar valida las referencias de capa para evitar omitir arte. Bloques muy
altos o flujos complejos incompatibles se rechazan al componer con el inventario
real. Véase `TEMPLATE_EXPORT.md` para alcance y límites.
