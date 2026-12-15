# Design System Guide

This document is the implementation guide for the provisional corporate visual identity in `DESIGN_SYSTEM.md`. Read it before creating or modifying UI.

## Direction

The interface should feel creative, editorial, contemporary, and commercial. Use clean composition, strong contrast, generous whitespace, simple geometry, rounded corners, and consistent alignment. Avoid gradients, heavy shadows, excessive decoration, color overload, and invented brand elements.

## Tailwind tokens

The tokens are declared in `src/index.css` using Tailwind CSS v4's `@theme` directive:

| Token | Hex | Use |
|---|---|---|
| `acid-green` | `#A3F52B` | Primary brand emphasis and highlights |
| `creative-purple` | `#9361E8` | Secondary accent and interactive focus |
| `ink` | `#111111` | Text, structure, and high contrast surfaces |
| `paper` | `#FFFFFF` | Main background and contrast |
| `neutral` | `#F5F5F3` | Secondary backgrounds |
| `border` | `#E5E5E5` | Lines and borders |
| `muted` | `#666666` | Supporting text on light surfaces |
| `purple-soft` | `#EDE3FF` | Soft purple accent surfaces |

Use semantic classes such as `bg-ink`, `text-muted`, `border-border`, and `bg-acid-green`; do not introduce arbitrary color values in components unless the identity is intentionally updated.

## Typography

- Use `font-display` (`Space Grotesk`) for headlines and display text. Available weights: 500, 600, 700.
- Use `font-body` (`Inter`) for body copy, labels, and supporting text. Available weights: 400, 500, 600.
- Keep headings left-aligned, use a clear hierarchy, and avoid extended all-caps text.
- Display headings use tight tracking and approximately `1.05` line height; body copy uses approximately `1.5` line height.

## Composition and accessibility

El alta `/manage/inventory/add` empieza con **¿Cómo deseas agregar?** y dos
tarjetas del estilo existente: **Escanear inventario** y **Agregar de cero**.
La segunda conserva los pasos Producto/Servicio, datos, fotos y revisión.
El escaneo muestra la cámara trasera a pantalla completa, Volver y disparador
circular con área táctil amplia, sobre superficies ink/paper. No usa QR ni
decoración nueva. Reutiliza `LoadingBackdrop`: **Escaneando inventario** y,
al confirmar, **Agregando inventario**. Ante un fallo muestra en la cámara
**No hemos podido escanear tu inventario. Vuelve a intentarlo** y permite otra
foto. Los fallos de permisos ofrecen **Reintentar cámara**.

**Confirma tu inventario** usa las categorías, filas e iconos Producto/Servicio
existentes, con switches púrpura activados por defecto y contador de selección.
Cada fila muestra **Nuevo** (CREATE) o **Se actualizará** (UPDATE), y el resumen
separa nuevos de elementos por actualizar según los switches, no según los
totales sin filtrar de la respuesta. UPDATE conserva el mismo registro, no crea
otro. Su revisión explica esta acción y muestra el precio/moneda anteriores.
**Revisar información** despliega datos editables, características y evidencia
detectada; marca las incertidumbres sin inventar precios, categorías o moneda.
Si faltan datos obligatorios, explica qué completar o permite excluir la fila.
Si la función no detecta categoría, la revisión usa inicialmente el nombre del
producto/servicio como categoría para que el flujo no se bloquee. La tarjeta
morada indica: **Completa o corrige la información de tu inventario. Aveces se
pueden cometer errores en el escaneo.** **Revisar información** es una card
táctil con borde redondeado. **Agregar inventario** queda fijo abajo, permanece
activo durante la revisión y muestra el mismo icono verde de **Agregar** que el
listado de productos y servicios; solo se bloquea mientras guarda.
Durante el guardado se bloquean reenvíos/ediciones; ante un fallo se conserva la
misma selección y se explica el posible guardado parcial, con reintento seguro.
El éxito reutiliza `InventoryCreatedScreen` con cantidades creadas y actualizadas,
usando **¡Inventario actualizado!** si se actualizó algún elemento,
**Agregar más inventario** e **Ir a productos y servicios**.

El precio de productos/servicios es opcional: alta y edición muestran
**Precio (USD) · opcional**, placeholder **Sin precio**, sin requisito obligatorio.
Vacío es válido; cero/negativos no se guardan y muestran validación. En listados,
detalle, revisión y diseños un precio `null` queda vacío, sin `0`, moneda ni
equivalente Bs. Los artículos sin precio siguen en el arte; en Mi pedido no
muestran importe y sus controles de cantidad están deshabilitados.

- Aim for the visual balance of approximately 65% white/neutral, 20% black, 10% green, and 5% purple.
- Use black text on green and purple surfaces, and white text on black surfaces.
- Do not use small green or purple text on white backgrounds.
- Maintain at least 4.5:1 contrast for normal text and 3:1 for large text.
- Never communicate meaning through color alone; pair color with text, shape, or an icon.
- Prefer simple monochromatic, stroke-based icons.

## Agent rules

1. Check this document before adding UI.
2. Reuse the existing Tailwind tokens and shared components.
3. Do not add gradients, unapproved colors, fonts, logos, or brand names.
4. Keep page-specific styling in the page folder and reusable styling in shared components.
5. If the design system changes, update both `DESIGN_SYSTEM.md` and this implementation guide.

## Internal AdminEditor workspace

`src/ui/pages/AdminEditor/AdminEditor.css` scopes the desktop editing workspace.
Its persistent white side panels use the existing field/border/typography tokens;
the artwork is separated from application controls with borders and shadows.
Acid green marks the primary publish action; creative purple marks selection.
Drafts autosave separately from publication. The canvas artwork may use arbitrary user-defined
colors and typefaces; those are document data, not application design tokens.
On narrow screens panels stack instead of reducing the canvas to an unusable
column. Other customer-facing pages retain the original light composition.
The editor does not persist/restore a local JSON recovery copy. Drafts save only
to Supabase. Preview uploads remain in memory until publication and are excluded
from remote autosave. Saved previews use their existing URLs; choosing a local
file changes the in-memory preview only and preserves the saved URL until publish.
Do not show loss alerts or mark the draft dirty for local preview images alone;
leaving/replacing warnings cover only real unsaved draft edits.
After publishing, use the uploaded URLs without discarding newer in-flight edits.
Keep the explicit JSON download/import actions; no automatic browser persistence.
In preview, **Marca y colores** contains only the brand name and three colors.
The separate **Textos** section shows **Título** / **Subtítulo** only when their
`text.title` / `text.subtitle` bindings are used. Render multiline **Párrafo N**
fields only for detected `text.paragraphN` variables, starting at 0 and ordered
numerically. Show each binding beside its sample field, using existing hints.
Changing a layer to literal text removes its sample field, not its saved data.

Image bindings in the authoring canvas use purple-soft placeholders with a
creative-purple outline and the literal metatag, even after preview uploads.
Preview artwork remains editable with the same purple selection controls.
Selecting a group/list in the layer tree makes the entire container the drag
target, including gestures starting over its text; select a child in the tree
to edit that child individually. Locked ancestors disable those interactions.
Artwork image tint uses the existing inspector fields and a native color picker;
fixed colors and brand-color bindings remain separate choices.
Dragging a text inside a flow group keeps a saved translation on top of automatic
layout, so independent price/local-price placement survives reflow and preview.
AdminEditor preview resolves local-price text from the loaded dummy inventory
and available exchange rate; authoring keeps the literal editable variable.

Template inventory maxima use the existing numeric inspector fields under
Configuration, labelled “vacío = sin límite”. Product and service maxima are
independent; preview data retains all entries and explains that only the first
N are drawn when a maximum is set.

The AdminEditor adds a fourth **Kits** tab, using the same paper/border fields,
checkbox cards, saved-catalog rows and acid-green primary action. **Crear plantilla
de kit** starts a named group with an optional description. **Plantillas que
aplican** offers search, category/publication labels, a selection count and
**Guardar kit** (2–100 templates). Saving is explicit, not automatic; switching
editor tabs preserves the form. Empty/loading/error states and unavailable
template references remain visible, with refresh/removal actions. The initial
JSON dialog offers **Administrar kits**, so grouping does not require opening
an artwork document. No new visual tokens or kit artwork are introduced.

## Mobile business artwork

En el panel **Textos**, **Editar textos** es la primera opción y usa un icono de
nota distinto al icono tipográfico. El sheet puede crecer hasta `72dvh` para
mostrar el menú completo sin scroll vertical innecesario. Su lista reutiliza
las filas de Imágenes: miniatura tipográfica neutral, etiqueta, extracto del valor
actual y flecha. Solo lista variables `{{text.*}}` reales. Tocar una fila abre un
campo con autofocus y el valor actual; párrafos admiten saltos de línea. Usa tamaño
de fuente de entrada de 16 px para evitar zoom móvil, autoguardado y Volver a la
lista, sin modificar los controles de tipografía/tamaño/interlineado/color.
Una plantilla sin bindings muestra el estado vacío; el contenido largo se
desplaza dentro del panel, sin desbordamiento horizontal.

Las plantillas de piezas planas (`print.flatArtwork`) conservan el arte de
referencia y muestran el contorno acabado en el negocio, sin guías. AdminEditor
permanece genérico: no ofrece moldes, catálogos ni activadores de stickers.
Forma, tamaños y capacidad física se declaran en el JSON importado; el detalle
**Configuración JSON** permite editar el contrato de exportación completo con
el componente compartido, sin valores de producto inyectados. El overlay no interactivo
de autoría distingue corte continuo en creative-purple, seguridad discontinua
en ink y sangrado exterior punteado en muted; no se incluye en el PNG de autoría.
La exportación del negocio ofrece PDF individual por defecto o **Pliegos ·
cantidad exacta**, acabado, papel, cantidad y resumen de tamaño real/sangrado.
Vista previa y PDF de piezas planas llevan arte limpio, sin contornos de corte
negros continuos ni punteados, también en pliegos; solo se conservan las marcas
exteriores cuando están habilitadas. El corte se acuerda con la imprenta.
Indicar imprimir al 100 % sin ajustar, y no presentar el PDF RGB como
CutContour/PDF-X/CMYK. No añade tokens ni modifica el estilo de otras categorías.
En BasicEditor, solo las piezas planas se presentan sobre neutral con espacio
exterior y ancho máximo 560 px, para distinguir su contorno del fondo del arte.
Habladores y menús mantienen el fondo extendido que ya tenían.

Physical designs and templates declaring a triangular table-tent print profile
are the exception to the responsive menu enlargement below. Show a single,
proportionally scaled reference face, with no automatic text/logo growth.
The editor shows one face; exclusively physical designs have no Preview action.
The print preview alone shows the assembled dieline.

### Linked QR and table-tent controls

AdminEditor offers a QR layer bound to `{{design.qrCode}}`, square-size/uniform
scale controls and a sample preview. Do not offer image replacement, tint,
rounded cropping or arbitrary URLs. Render only black modules on a transparent
background by default, with no automatic margin or white rectangle, including PDF output.
Selecting a QR exposes **Fondo del QR** with **Usar color de fondo**, a native
color picker and **Fondo transparente**, using existing inspector field/button
tokens. This opt-in backing fills only the QR's bounds; modules stay black.
The designer supplies scan-safe contrast/clear space
(recommended: at least four modules of clear space around the code).
Each selected QR-bearing template in Kits can choose another digital member as
its initial target, or leave selection to the business. The business can change it.

Touching a QR on the business artwork opens **Vinculación QR**, with
search, current target, paginated digital designs and clear unavailable states.
Inactive/draft targets are shown but disabled. The linked design shows category,
name, rounded artwork preview, modality/status badges and description, without
downloading inventory or offering a detail button. A kit target is editable.
Use two bordered radio options: **Diseño digital** and **Enlace externo**.
The external URL input starts with `https://`, uses 16px type and a
**Guardar enlace** button, disabled while invalid/saving. Keep input on errors.
Show the current `/q/{code}` link and a concise warning that changing destination
generates a new QR and deactivates the old one. **Más** provides the same action for keyboard
access. Errors preserve the selection; saving prevents dismissal/double submit.
Use the shared bottom sheet, sized to content up to 85dvh to avoid unnecessary
scroll (retain scrolling for overflow and small screens), **Volver** to
Más and Close. While the linked design loads, show artwork/text/badge skeletons,
not visible loading text. Do not show mandatory-kit subtitles or locked states.
The standalone QR sheet loads a stored `/q/{code}` before generating its image;
use neutral skeleton, error/retry and disable download until ready.

The shared full-screen sheet now traps focus, supports Escape, restores focus
and scroll, and respects its caller's saving lock. **Crear kit** on the business
Kits page opens the available catalog and creates independent design copies.
Kit details allow opening each design for editing.
The individual designs list likewise offers **Crear diseño**, with published
template names/modality, search, loading/error states and the existing primary
action. It creates a business copy, never a new catalog template.

Admin print settings expose **Hablador triangular · editar una sola cara**,
face size presets/custom limits, base, unprinted glue tab, paper, bleed, safe zone
and exterior fold marks. Business export distinguishes **face size**, **cut
dieline size** and **paper size**, with optional full-sheet repetition at 1:1.
Use a purple switch (the same pattern as Configuración) for **Llenar el papel con
copias del hablador**, with the hint **Sin reducir su tamaño.** Omit the old
technical paragraph beginning “QR y marcas vectoriales, arte a…”.
Never silently reduce a mold or stretch its QR. The PDF remains hybrid RGB, not
certified PDF/X/CMYK; do not add that technical paragraph back to the form.

Table-tent print guides include a thin, solid cut outline and dashed fold lines
across the full width, meeting the exterior marks through the bleed. Guide
segments on white paper are black and keep the same convention: solid for cuts,
dashed for folds. Use white on dark artwork
backgrounds and black on light ones; guides on the white glue tab stay black.
Keep line width at 0.0882 mm, preserve their color as PDF vectors, respect the
crop/fold options, and never change finished face dimensions or QR geometry.

In `/designs/:id/editor` and `/v/:code`, widths up to 640 px display artwork
with text 50% larger and logos 10% larger than the JSON's reference sizes.
Both views must use the actual font faces without synthetic bold or italic.
The artwork SVG owns `font-synthesis: none` and `text-rendering: optimizeLegibility`,
so standalone iframes match inline artwork even for single-weight display fonts.
Ordinary images and backgrounds keep their original size.
Apply the enlargement
before expanding lists so flow and automatic heights are recalculated. Preserve
the original canvas width, image crops, palette and document data; do not zoom
the whole sheet or introduce horizontal scrolling. Desktop, thumbnails, AdminEditor,
print and explicitly paginated exports retain reference sizes. Single-page
image/social exports reuse the mobile artwork, independent of raster resolution.
After mobile scaling, inventory starts below the visible header artwork with a
24-reference-pixel gap; it must not overlap decorative images or the enlarged
logo. This is computed on a copy and does not move the stored layers.
Mobile inventory widths account for saved horizontal scales before expansion;
resize horizontal geometry and row gaps together, not the font height. Long
nowrap prices fit their text box horizontally with every digit preserved,
instead of clipping content or adding horizontal scrolling.
Paginated decorative headers stay anchored to the page's top edge; body margins
do not inset them unless `headerInset` is explicitly enabled.

Inventory items stay vertically separated even when names wrap, font sizes
change or nested content grows. A configured row height is a minimum, not a
fixed step: place each following item below the full previous item and its gap.
Keep the template's internal horizontal layout (for example, a star beside
the name/price) and any intentionally configured repeater columns.
In BasicEditor and the public device view, respect the configured maximum and
show only complete inventory items that fit the original list/container bounds.
If unlimited, show all that fit; never crop the last item or remove records from
the inventory selection. Recalculate after mobile typography/header placement.
Paginated exports continue distributing all eligible items across pages.

## BasicEditor mobile workspace

The account editor in `src/ui/pages/BasicEditor/` uses a full-height, scrollable
artwork area and a persistent white bottom toolbar, with safe-area padding.
Toolbar labels are Marca y color, Textos, Imágenes, Posición, and Más.
Purple-soft marks the open tool; placeholder tools do not perform edits.
The back action and save status float over the artwork in compact paper surfaces.

**Posición** is available also for table tents without inventory. Inventario
remains in Más when applicable. Keep the artwork's original dimensions and extend
its actual resolved background into the unused space below, including short HEX
fills such as `#111`; do not stretch the canvas. Toolbars and sheets remain paper.

Configuración loads available controls from the design's category only on opening.
Menús initially has Métodos de pago, Solicitar pedidos and Mostrar tasa de cambio;
Habladores initially has none. With no controls show exactly **Este diseño no
tiene configuraciones**, not empty switches. Distinguish loading and errors with
retry. There is no AdminEditor UI for configuring categories.

Posición adds selection and dragging directly to the existing SVG. Opening or
closing it must not replace the artwork, resize typography, move headers, change
logo anchors, or write a document. Convert pointer deltas through the actual
parent SVG matrix, including mobile geometry and nested scales/rotation. Persist
manual translations separately from automatic flow geometry; the same renderer
must reproduce them after saving, closing the panel, and reopening the editor.
Locked ancestors and the background are not draggable. A cancelled gesture
restores the original position; Reestablecer restores template translations.
Set `touch-action: none` on the HTML artwork host during position mode, not only
on SVG groups, so touch drags are not cancelled by native scrolling. Keep native
gestures enabled on the sheet controls. Select layers directly on the artwork;
do not show an “Elemento a mover” label or a layer selector in the sheet.
The selected container owns gestures over its descendants; a selected layer can
still be grabbed when another layer's transparent hit area covers it. Allow free
positive/negative translations, without snapping to headers or a grid.
The purple selection frame has four transparent, 24px-wide grab edges. Dragging
any edge moves the selected source/container, including touches slightly outside
the visible line; it must not select the layer underneath. Keep the center
uncovered and the frame below editor chrome/sheets. Focused edges support arrow
keys (1px, or 10px with Shift). Cancelling restores the previous position.
Thin artwork lines/separators have a transparent 24px stroke hit target, active
only in Position mode and fixed in screen pixels regardless of artwork scale.
A direct touch on a separator selects the line even when its inventory/list
parent was selected; it must not move the products. The painted stroke is
unchanged, and public/export artwork contains no extra hit targets. Horizontal
and vertical lines retain a minimum 1px selection frame without changing SVG
geometry. Repeated separators keep their shared source-layer offsets.

Marca y color opens a white, bordered, rounded-top sheet of 50dvh immediately
above the toolbar. There is no backdrop and the artwork remains interactive.
The sheet scrolls independently and contains active business logo thumbnails,
palette swatches and the existing `react-colorful` picker. These colors are
artwork data, not additions to application tokens. The panel explicitly explains
that changes affect only this design. Más uses a smaller non-modal sheet.

### Orden del inventario en el diseño

Mostrar Inventario solo si el documento tiene un listado visible de
productos/servicios/inventario y no es de elemento único. Con categorías, mostrar
un agarrador de seis puntos en la cabecera y otro en cada artículo; sin categorías,
mostrar directamente las filas ordenables. El agarrador tiene área táctil de
44 × 44 px y `touch-action: none`; el resto de la lista conserva scroll normal.
No se arrastra desde el interruptor ni desde el nombre del artículo.
El bloque activo usa borde creative-purple y la fila activa purple-soft, sin
sombras ni elementos nuevos. Incluir la ayuda breve para arrastrar o usar ↑/↓.
Auto-scroll al acercar el dedo al borde, y Escape/cancelación sin guardar.

La vista previa cambia mientras se mueve y se guarda al soltar. Mostrar
«Guardando inventario…» sin backdrop; bloquear cierre, pestañas y otras
herramientas hasta terminar. Ante un error restaurar la vista anterior y ofrecer
Reintentar. Con búsqueda activa deshabilitar los agarradores y mostrar
«Borra la búsqueda para ordenar». Una lista general permite mezclar productos y
servicios; solo las plantillas con listas separadas muestran pestañas por tipo.

### Image assets in BasicEditor

White assets use an ink preview tile and black assets a paper tile, in both list
and detail. Colored/mixed assets retain neutral. Classify visible pixels only,
or the effective SVG tint when set. Loading/CORS errors fall back to neutral.
This changes only the preview surface, never the artwork or saved asset.

Imágenes lists every image layer recursively, including fixed decorations and
image backgrounds. Logos remain in Marca y color. Show “Imagen estática” or
“Reemplazable”; only bound sources show Cambiar imagen. Both fixed and bound SVGs
offer a uniform-color picker using the existing HexColorPicker/HEX controls.
Preview the chosen color while preserving transparency. Raster images do not
show the SVG color control. Keep size and per-image Reestablecer actions.
The list and detail scroll independently below the persistent sheet header.

### Text settings in BasicEditor

In Colores, show Precio only when visible text layers actually use a price
binding (`product`/`service`/`item`/`inventory`, `price` or `priceLocal`), including
nested lists. A saved color/default alone does not enable it. If no additional
controls apply, omit the entire Adicionales heading, separator and section.

Textos lists Tipografías, Tamaños, Interlineado, then Colores in a non-modal sheet
capped at 50dvh so the artwork remains visible. Use the ParagraphSpacing icon for
Interlineado, distinct from Tipografías. Tipografías follows the visual profile:
Títulos, Subtítulos and Textos have an Aa tile in ink/paper, the current family
name and a right arrow. Each opens the shared full-height font picker with search,
family previews and a check for the current selection. A **Variante** row below
each family opens another full-height sheet with only that font's catalog variants,
labelled by weight/style, an Aa preview, the current selection and
Original de la plantilla. Do not offer synthetic fixed weights or a native select.
Changing font picks an available regular variant; resetting restores the business
family and template styling. Interlineado has independent minus/plus controls for the same three roles,
in 0.1 steps between 0.8× and 3×. Display the current template spacing until a
role is customized. Each section offers Reestablecer, without clearing unrelated
settings. Both sections scroll independently of the artwork and update it live.

## Payment methods

The payment method picker offers Pago móvil, Transferencia and Punto de venta
in the existing bordered option-card style. Use the CardPos icon for POS.
Selecting POS shows a short confirmation with no bank, identification, phone
or account fields, and a Guardar método de pago action. It is available even
when the bank catalog is empty and cannot be added twice to the same business.
The saved card/detail and customer payment sheet explain: “Este negocio tiene
punto de venta. Acércate a la caja para pagar.” Do not show banking details or
copy controls for POS. The owner can remove it through the existing confirmation.

## Pedidos y navegación del diseño público

El detalle privado del diseño conserva los cuatro indicadores de Rendimiento
digital y añade **Origen de las visitas** con tarjetas del mismo estilo:
**Código QR** y **Enlace directo**. El contador técnico de enlaces desde la app
se conserva en la base de datos, pero no se presenta en esta pantalla.
No cambian los controles visuales de Compartir/Copiar/QR; solo sus destinos.

Desde 2026-12-14 esta UI vive exclusivamente en `../design-app-liveapp`,
ruta `/{slug}/{code}`. No cambia el diseño visual; las menciones históricas
a `/v/` se refieren al visor migrado. En BasicEditor, **Vista previa** abre
una pestaña nueva después de guardar y conserva abierta la edición.

`/{slug}/{code}` muestra una barra inferior con la paleta/tipografía del diseño:
Menú, Mi pedido (solo si Solicitar pedidos está habilitado y hay inventario),
Pagar (solo si está habilitado y hay métodos), y Negocio con el icono Shop.
Se reserva espacio inferior en el documento y se respeta el safe area.
La identidad del negocio se limita al arte/barra: los sheets usan paper, ink,
neutral, Space Grotesk e Inter de la aplicación, como el sheet de pagos existente.

Mi pedido agrupa productos/servicios por categoría, con controles −/cantidad/+,
totales estimados separados por moneda y Solicitar pedido. No ofrece limpiar
ni copiar. La identificación se pide después de seleccionar; un cliente nuevo
completa nombre y apellido en un único campo. El guardado bloquea cierre y doble
envío y reutiliza LoadingBackdrop con el texto Guardando pedido. Los errores
conservan la selección; el éxito muestra el número y confirma solo la solicitud.
Al aparecer Nombre y apellido, el campo recibe autofocus y valida al escribir
o perder el foco con el componente compartido de inputs. Requiere nombre y
apellido (dos partes, 3–160 caracteres), admite letras con acentos, guiones y
apóstrofes, y rechaza números. Solicitar pedido permanece deshabilitado mientras
el campo requerido esté vacío o sea inválido; el envío también valida el dato.

Negocio muestra logo principal, nombre, actividad, eslogan, descripción y solo
los iconos de redes disponibles. Los nuevos sheets inferiores bloquean scroll,
permiten Escape/cerrar, contienen el foco y restauran el foco al salir.

En el historial de **Mi pedido**, toda la tarjeta es táctil y abre **Métodos de
pago** del negocio, respetando Mostrar métodos de pago. Elegir un método muestra
**Total a pagar**, el número del pedido y sus totales por moneda (con referencia
en Bs. solo si Mostrar tasa de cambio está activo). Pago móvil y Transferencia
reutilizan los datos bancarios y botones Copiar individuales / Copiar datos de
Pagar; la cuenta completa debe poder leerse sin truncar. Punto de venta muestra
el total y la indicación de pagar en caja, sin controles Copiar. Volver permite
cambiar de método y regresar al historial; cerrar/reabrir elimina la selección.
Si no hay métodos disponibles, se explica sin inventar datos. La selección no
confirma ni registra un pago.

En Inicio, Pedidos precede a Productos y servicios en Accesos rápidos.
Cuando hay pedidos, Últimos pedidos y Ver todos sustituyen al texto promocional
y al card verde; sin pedidos se conserva la bienvenida. Las tarjetas de pedidos
usan paper/border, resumen de cantidades y nombres, totales y estado Nuevo en
purple-soft. Toda la tarjeta abre un detalle con nombre y cédula del cliente y
líneas solicitadas. No se ofrece Marcar como recibido.
Últimos pedidos de `/` y el listado `/manage/orders` actualizan pedidos cada 60 segundos mientras están
visibles. El refresco conserva las tarjetas y no muestra skeletons, backdrop ni
indicadores de carga; un fallo conserva el último listado. Los skeletons quedan
reservados a la primera carga, y Cargar más usa un botón deshabilitado con
«Cargando más…» sin ocultar pedidos existentes ni reiniciar la paginación.

Configuración del BasicEditor incluye el switch **Mostrar tasa de cambio**,
activado por defecto por diseño y con el mismo estilo de los switches existentes.
En Mi pedido (historial y Nuevo pedido), los precios y totales USD conservan el
importe original y añaden una referencia en Bs. cuando está disponible.
En el bloque **Total solicitado**, el equivalente añade una segunda línea
`Bs. 9.395,50` destacada, grande, en `creative-purple` y `font-display`.
Los precios de productos, unitarios, subtotales e historial conservan el estilo
secundario original cuando el switch está activo y existe una tasa.
Inicio, listado privado y detalle reutilizan esa presentación, incluidos precio
unitario y subtotal del detalle. Son referencias a la tasa disponible actual;
no sustituyen la moneda del pedido. Sin tasa válida, no añadir líneas vacías ni
montos ficticios. No convertir nuevamente importes VES ni otras monedas.

Las plantillas compatibles muestran `{{product.priceLocal}}` debajo del precio
original como una capa de texto independiente: permite editar posición, color y
tipografía con los controles existentes, sin unir ambas monedas en un solo texto.
El menú de comida rápida usa una columna vertical de precios y el equivalente al
55% del tamaño original. En `/v/` y BasicEditor solo aparece con Mostrar tasa de
cambio activado y una tasa válida; la capa vacía no reserva una línea. No añadir
automáticamente precios locales a plantillas sin ese metatag.

## Export progress

Paginated PDF settings include **Distribución del texto**, with the existing
option-card style: **Compacto · ahorrar papel** (default) and **Original ·
conservar espacios**. Explain that compact joins inventory characteristics into
a paragraph and reduces line spacing without changing font size; products stay
complete on a page. This is separate from **Páginas por hoja**, which reduces
whole pages. Do not describe compact as “one page” or promise a fixed page count.
Show the selected text layout in the export/preview summary.

Long exports reuse `LoadingBackdrop` with a readable stage/page label and an
optional **Cancelar exportación** button in the existing paper/ink tokens.
Cancellation stops the operation without success navigation or a partial download;
do not start a second export while cancellation is finishing.

Images/social exports retain the existing steps, cards and bottom action bar.
For single-page digital output, extend the design's background to every edge
of the destination canvas. Preserve the full artwork's proportions and center
it without cropping or stretching; never introduce white letterboxing when
the template and social profile have different aspect ratios. Only background
images may use cover to fill the added space. Print margins are unchanged.
The digital file must retain the editor's font families, weights, mobile sizes,
per-design color/image choices and selected inventory order. Embed actual font
files in the exported SVG; do not silently rasterize with a fallback family.
After **Preparar imágenes**, show a bordered paper section with file names,
individual download controls, and the primary **Guardar o compartir** action
when file sharing is supported. Otherwise offer one download per tap with a
counter. Keep prepared files after native cancellation. Explain that the web
cannot guarantee saving to Photos/Gallery; never label a share as gallery save.
