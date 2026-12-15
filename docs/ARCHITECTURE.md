# Guía de arquitectura

Este proyecto utiliza una arquitectura por capas. La UI conoce casos de uso;
los casos de uso conocen contratos de repositorio; los repositorios conocen el
proveedor de persistencia. Ninguna pantalla debe depender directamente de
Supabase, `fetch` o nombres de columnas de PostgreSQL.

## Estructura

### Separación del visor público (2026-12-14)

El visor se migró al proyecto hermano `../design-app-liveapp`, Vite independiente
en el puerto fijo `5174`, ruta `/{slug}/{code}`. La PWA ya no registra `/v/:code`
ni contiene `PublicDesignPage`. Las menciones históricas a `/v/` más abajo
describen ahora el flujo migrado, no una ruta disponible en esta aplicación.
Se conservan pedidos, pagos, marca, inventario, métricas y tasa con cliente
anónimo sin sesión; el visor no importa código de la PWA en runtime.

`Negocios.slug` lo asigna PostgreSQL mediante
`20261214200000_business_live_slugs.sql`: normalización alfanumérica ASCII,
backfill determinista, constraint único y trigger serializado para altas
concurrentes (`crispapas`, `crispapas02`, etc.). Se ignoran slugs del cliente;
renombrar conserva el slug para no romper enlaces/QR. El mapper expone `slug`
en el perfil y `businessSlug` en diseños a través del join de metadatos `Negocios`.

Preview, compartir y QR usan `VITE_LIVE_PUBLIC_APP_URL` en la PWA
(`https://live.luceloo.com`). El visor configura su propio `VITE_PUBLIC_APP_URL`
(`http://localhost:5174` local); nunca recibe `SUPABASE_ACCESS_TOKEN`.
Vista previa reserva una pestaña `_blank` dentro del gesto, vacía la cola de
guardado antes de cargar la URL y desconecta `opener`. Un error cierra la
pestaña vacía sin bloquear el editor; un popup bloqueado muestra aviso.
No se cambia publicación ni modalidad. Los enlaces `/v/` impresos anteriormente
necesitan redirección en infraestructura si se desea conservar compatibilidad.

#### Métricas por origen

Copiar/compartir genera `shared=app`; QR de pantalla y QR exportado/impreso generan
`shared=qr`. `helpers/publicDesignSource.ts` comparte ese contrato con el visor:
`APP`, `QR`, `DIRECT` (sin marcador conocido), con `shared=true` leído como `APP`
por compatibilidad. Preview conserva el enlace directo. Los QR antiguos requieren
regenerarse para llevar el nuevo marcador.

`20261214210000_public_design_visit_sources.sql` añade los contadores
`visualizacionesApp`, `visualizacionesQR`, `visualizacionesDirectas` y
`EventosDisenos.origen`. El mapper expone `appViews`, `qrViews`, `directViews`;
el detalle privado muestra solo QR y directo; el contador APP se conserva para
agregación pero no se muestra en UI. Los totales históricos no se reclasifican:
eventos anteriores `UNKNOWN`, nuevos contadores inicialmente cero.

`recordPublicEvent` inserta únicamente un evento con tipo, origen e ID opcional.
El trigger `acumularEventoDiseno` incrementa los agregados atómicamente en esa
transacción, sin RMW en JS. Se revoca UPDATE de estadísticas a los clientes;
no se amplían las RLS ni el permiso de insertar eventos de diseños no públicos.
El visor registra `VIEW` por origen, y `SHARE` adicional solo para `APP`,
conservando el contador histórico Compartidos como llegadas por enlaces compartidos.
`CTA_CLICK` de pagos no incrementa visitas. El guard de apertura y un UUID estable
por evento evitan duplicación de StrictMode y reintentos tras respuesta perdida.
La marca mide aperturas de enlaces, no personas únicas ni prueba de escaneo físico.

```text
src/
├── data/
│   ├── config/supabase/       # creación singleton del cliente Supabase
│   ├── entities/              # modelos internos de la aplicación
│   ├── enums/                 # enums de dominio y valores presentados en UI
│   ├── http/                  # HttpClient y errores HTTP
│   ├── mappers/
│   │   ├── api/               # API externa -> entidad
│   │   └── supabase/          # fila Supabase -> entidad
│   ├── repositories/
│   │   ├── api/               # implementaciones HTTP
│   │   ├── supabase/          # implementaciones Supabase
│   │   └── *.ts               # contratos provider-agnostic
│   ├── routes/                # rutas del backend API
│   └── useCases/              # acciones de aplicación
├── helpers/                   # utilidades compartidas sin UI
└── ui/
    ├── components/            # componentes reutilizables
    ├── pages/                 # pantallas y componentes exclusivos
    └── routers/               # rutas del navegador

supabase/
└── migrations/                # SQL versionado del esquema PostgreSQL
```

## Flujo de una operación

Una operación nueva debe seguir este flujo:

```text
UI -> UseCase -> Repository contract -> Provider repository -> Mapper -> Entity
```

Ejemplo:

```ts
// data/repositories/ItemRepository.ts
export interface ItemRepository {
  create(input: CreateItemInput): Promise<Item>
}

// data/useCases/CreateItem.ts
export class CreateItem {
  constructor(private readonly repository: ItemRepository) {}

  execute(input: CreateItemInput): Promise<Item> {
    return this.repository.create(input)
  }
}

// Composition root
const createItem = new CreateItem(new SupabaseItemRepository())
```

La pantalla solo llama `createItem.execute(input)`. Para cambiar a una API
REST se cambia la implementación inyectada:

```ts
const createItem = new CreateItem(new ApiItemRepository())
```

No se deben crear llamadas a Supabase dentro de `src/ui`.

## Repositorios y mappers

### Escaneo de inventario

`/manage/inventory/add` monta `InventoryAddFlow`: elección de método, alta manual
existente o cámara → revisión → confirmación. El negocio siempre procede del
perfil autenticado en `App.tsx`, nunca de un ID fijo de diagnóstico. La
fotografía se mantiene en memoria y se libera la cámara al salir,
revisar o desmontar, incluyendo peticiones de permisos resueltas tras desmontar.

Flujo de extracción: UI → `ScanCatalog` → `CatalogScanRepository` →
`SupabaseCatalogScanRepository` → `ScannedCatalogMapper`. Se invoca únicamente
`structure-catalog` con `{ businessId, imageDataUrl }`; no se despliega ni modifica
la función. Contrato de respuesta 3.3: `schemaVersion: "3.3"`,
`requiresConfirmation: true`, `items`, `inventorySummary`, `warnings`,
`currencyReview`, `model`.
Cada elemento contiene `type`, `name`, `category`, `price`, `currency`,
`characteristics`, `sourceDescription`, `evidence`, `priceEvidence`,
`requiresReview`, `issues`, `inventoryMatch` (`action: CREATE|UPDATE`,
`existingItemId`, `existingCategoryId`, `existingPrice`, `existingCurrency`).
El mapper valida la respuesta, traduce avisos y
conserva los `null`; una respuesta vacía o inválida vuelve al error de cámara.
No se acepta 3.2 ni se asume CREATE si falta una coincidencia válida. Si
`category` es `null`, el mapper usa el nombre del artículo como categoría
editable para que la confirmación no quede bloqueada. UPDATE
exige el UUID existente; CREATE exige `existingItemId: null`. El ID local de
la fila sigue separado del ID persistido para no perder la selección al editar.
La captura JPEG usa el área visible de la cámara, máximo 2400 px y 4 MiB.

Flujo de guardado: UI → `ImportInventory` → `InventoryImportRepository` →
`SupabaseItemRepository.importItems`. Solo se envían elementos seleccionados,
con nombre, categoría y moneda confirmados; el precio puede ser `null`.
No se convierte VES a USD ni se inventa una categoría. El mapper asigna UUID
estables a filas locales y características. CREATE usa ese UUID como PK y
`ON CONFLICT(id) DO NOTHING` para reintentos. UPDATE usa exclusivamente
`existingItemId`: verifica primero que todos los destinos estén ACTIVE y
pertenezcan al negocio, después hace PATCH filtrado por ID/negocio/estado y
exige un registro devuelto. Un destino inexistente/inaccesible nunca se inserta
como reemplazo. No se pueden confirmar dos filas con el mismo destino.

UPDATE guarda nombre, tipo, categoría, precio, moneda y características
confirmados; conserva PK, imágenes, referencias desde diseños y fecha de creación.
Las categorías se resuelven por nombre/tipo/negocio, no se confía ciegamente en
`existingCategoryId` si el usuario cambió el dato. Las características nuevas
usan IDs estables y se instalan sin duplicados; después se eliminan lógicamente
solo las antiguas del destino, sin retirar las ya guardadas por el mismo intento.
Una lista nueva vacía retira todas las características anteriores. Todo sigue
bajo las RLS existentes, sin nuevas migraciones ni permisos.

**Límite transaccional:** altas, actualizaciones y características usan varias
peticiones REST; no constituyen una transacción única. Un fallo puede dejar
productos creados/actualizados o características pendientes de reconciliar.
La UI lo informa, congela
la selección/datos y reintenta con los mismos IDs para completarlos sin duplicar;
solo muestra éxito cuando todas las escrituras terminan. Salir o recargar abandona
ese reintento en memoria, no revierte elementos ya guardados. Se refrescan
inventario y categorías tras cada intento. No requiere migraciones nuevas.

Pruebas: `npm run test:catalog-scan` y `/tests/browser/catalogScan.html`
(cámara simulada, StrictMode, errores/reintentos, selección CREATE/UPDATE,
rechazo de destinos ausentes/inaccesibles, características y éxito con totales
separados, sin llamadas ni escrituras remotas).

### Precios opcionales de inventario

`Item.price`, `TemplateInventoryItem.price` y `ProductosServicios.precio` /
`DisenosPlantillasInventario.precio` admiten `null`: significa sin precio, no gratis.
`20261215120000_nullable_inventory_prices.sql` convierte ceros del catálogo a
`null`, elimina el default cero y exige importes positivos finitos si hay precio.
No modifica snapshots ni totales históricos de pedidos. Los mappers conservan
`null` sin convertirlo mediante `Number(null)` ni usar un fallback cero.
Alta/edición usan `inventoryPrice`: vacío guarda `null`, un importe debe ser
al menos 0,01; las actualizaciones parciales distinguen `undefined` de `null`.
Los casos de uso validan antes de persistir y PostgreSQL protege escrituras directas.
Arte, miniaturas y exportaciones resuelven ambos precios a texto vacío; sin
precio tampoco existe equivalente en Bs. El visor live conserva el mismo contrato.
Los artículos siguen visibles, pero no seleccionables en pedidos sin precio;
el trigger REST rechaza explícitamente esos artículos sin crear datos parciales.
Pruebas: `npm run test:prices`, `nullablePrices.integration.sql` y
`tests/browser/inventoryEditing.html`.

- El contrato del repositorio vive en `data/repositories/<Name>Repository.ts`.
- La implementación de Supabase vive en `data/repositories/supabase/`.
- La implementación HTTP futura vive en `data/repositories/api/`.
- Los mappers convierten datos externos a entidades internas.
- Los nombres propios del proveedor (`created_at`, columnas CamelCase,
  respuestas de Auth, etc.) no deben propagarse a la UI.
- Los errores del proveedor se traducen a errores útiles para casos de uso o
  mensajes seguros para el usuario.
- No usar `any` para evitar definir un contrato.

### Fuentes de diseños

Las fuentes tipográficas forman un **catálogo global compartido**, independiente
del negocio y del proveedor. `FuentesTipograficas` representa la familia (sin
`negocioId`), `VariantesFuentes` sus pesos y estilos, e
`IdentidadesVisualesNegocios` guarda la selección para
`Títulos`, `Subtítulos` y `Textos`. Los diseños reciben por defecto la identidad
tipográfica del negocio y pueden personalizar familia/variante por rol dentro
de su propio documento, sin alterar esa identidad. `DisenosFuentes`
se conserva como relación histórica del catálogo anterior y no participa en el
renderizado actual.

Familias y variantes solo se escriben desde un entorno administrativo; los
clientes únicamente leen fuentes activas. Un negocio nuevo referencia `Space
Grotesk` e `Inter` del catálogo existente, sin duplicar fuentes ni variantes.
Las validaciones de identidad y `DisenosFuentes` verifican fuentes globales
activas, no pertenencia al negocio. El borrado de un negocio no elimina fuentes.
El parámetro de negocio de `FontRepository.getPage` se conserva por compatibilidad
del contrato, pero el proveedor ya no filtra el catálogo por negocio.

El proveedor se guarda como un valor estable (`GOOGLE` o `STORAGE`). El
renderizador recibe un manifiesto común y cada proveedor resuelve su fuente:
Google Fonts genera una hoja CSS externa y Storage generará URLs firmadas para
archivos WOFF2/WOFF. Las URLs resueltas no se persisten en la base de datos.

## Supabase

El cliente se inicializa únicamente en:

```text
src/data/config/supabase/SupabaseConfig.ts
```

Las variables del navegador usan el prefijo `VITE_`:

```text
VITE_SUPABASE_URL
VITE_SUPABASE_PUBLISHABLE_KEY
```

`.env` es local y está ignorado por git. `.env.example` documenta las variables
necesarias. Nunca se debe incluir en el frontend una `service_role key`, secret
key, contraseña de base de datos o Personal Access Token.

La publishable key solo permite operaciones autorizadas por las políticas RLS.
No concede permisos administrativos.

### Excepción temporal: AdminEditor interno

`/admin/editor` es una ruta pública explícita, fuera del guard de sesión. Su UI
vive en `src/ui/pages/AdminEditor/` y React Konva se importa de forma diferida.
Sigue el flujo `UI -> ManageDesignTemplates -> DesignTemplateRepository ->
SupabaseDesignTemplateRepository -> DesignTemplateMapper`. El composition root
permanece en `App.tsx`.

`DisenosPlantillas` guarda un documento JSON declarativo versionado, datos de
prueba separados, categoría y opciones de inventario. No se persiste el árbol
interno de Konva ni se sobrescriben los metatags con los valores de prueba.
`helpers/templateDocument.ts` es el contrato reutilizable para editores
y adaptadores de cuenta. Los slots de imagen del editor se derivan de los
metatags `src` reales del documento, no de una lista fija de assets. `tint` es
un color/metatag declarativo aplicado al alfa tanto en Konva como en el renderer SVG.
`collectTemplateTextBindings` detecta en capas de texto (también grupos/listas)
`text.title`, `text.subtitle` y `text.paragraphN` (N desde 0). Solo las variables
presentes generan campos en la sección **Textos** de vista previa, sin duplicados
y con párrafos en orden numérico. Se editan datos de ejemplo en `sampleData`,
respetando claves planas/anidadas; no se resuelven ni sustituyen los bindings en
el documento. Reemplazar una variable por texto fijo retira su campo de prueba.
Los campos antiguos de contacto/subtítulos de marca dejan de mostrarse en
**Marca y colores**, sin eliminar los datos ya existentes.
Los máximos opcionales de productos/servicios viven en
`document.inventoryLimits`, no en columnas nuevas ni en los datos dummy.
La normalización comparte los alias `service.serviceList`/`service.serviceLists`;
los máximos se aplican al contexto de renderizado antes de expandir listas,
conservando todos los registros en el borrador y los datos de prueba publicados.
La revisión es informativa: por decisión explícita,
el último guardado sobrescribe el borrador remoto. No reemplaza un historial
inmutable.

El inventario dummy de `DisenosPlantillasInventario` pertenece a la categoría
de diseño mediante `disenoCategoriaId`, no a cada plantilla. El editor solo
consulta ese catálogo y trabaja con una copia de prueba. Autoguardar no modifica
el catálogo ni el snapshot publicado. **Publicar plantilla** sube las imágenes
locales de preview a Storage y congela configuración y composición en
`documentoVistaPrevia`, marcando `publicada = true`.
El JSON del borrador se persiste **solo en Supabase**. AdminEditor no lee ni
escribe copias de recuperación en localStorage/sessionStorage/IndexedDB; al
montar intenta retirar exclusivamente su antigua clave de recuperación, sin
tocar sesión, preferencias u otros módulos. Un storage bloqueado no impide editar.
Las imágenes inline de preview permanecen únicamente en memoria React hasta
publicar. `createTemplateDraft` las excluye de la persistencia del borrador
(conserva bindings y la URL previamente guardada de cada imagen reemplazada);
`ManageDesignTemplates.save` aplica esta regla con la base persistida enviada por
el editor. Se comparan capas por ID, incluso al reordenarlas. Sus bytes no forman
parte de la huella de autoguardado ni causan avisos de pérdida al salir/reemplazar.
Los avisos de cambios pendientes solo consideran cambios reales del borrador.
Al abrir se usan las URLs guardadas. Si faltan imágenes en `datosPrueba` (campo
ausente, vacío o bytes inline antiguos), `restorePublishedTemplateAssets`
recupera las URLs de `documentoVistaPrevia.sampleData` solo para los bindings de
imagen usados por el documento actual. Respeta claves planas/anidadas y alias
de logo, sin reemplazar geometría, textos, marca ni inventario del borrador.
Las URLs ya editadas prevalecen. **Quitar** guarda `null` como eliminación
explícita, diferenciándola de los vacíos antiguos para no resucitar esa imagen.
Publicar sube las imágenes y guarda las URLs tanto en el borrador como en el
snapshot. El editor promueve solo los bytes publicados a esas URLs, sin borrar
ediciones o imágenes más recientes introducidas durante la subida.

Por solicitud explícita, esta tabla **no tiene RLS** y admite SELECT/INSERT/UPDATE
anónimos. Por decisión explícita se extiende el MVP a su configuración de
exportación 1:1, con RLS y políticas públicas de lectura/alta/actualización solo
para plantillas activas. No es un patrón para otras tablas ni una configuración
apta para producción. `CategoriasDisenos` mantiene
RLS y añade lectura anónima de categorías activas. Véase
[`ADMIN_EDITOR.md`](ADMIN_EDITOR.md) para contrato, riesgos y límites.

### Kits de plantillas del AdminEditor

`KitsDisenosPlantillas` es el catálogo global de agrupaciones con nombre y
descripción. No es `KitsDisenos`, que pertenece a un negocio y agrupa diseños
ya creados. `ElementosKitsDisenosPlantillas` relaciona cada kit con
`DisenosPlantillas`, sin duplicar documentos, admite reutilización entre kits y
conserva el orden de selección. Ambas tablas usan PK UUIDv7; la relación impide
duplicados y restringe el borrado físico de una plantilla referenciada.

Flujo: `TemplateKitsPanel -> ManageDesignTemplateKits ->
DesignTemplateKitRepository -> SupabaseDesignTemplateKitRepository ->
DesignTemplateKitMapper`. `App.tsx` inyecta el cliente y el caso de uso. La RPC
`guardarKitDisenosPlantillas` crea/actualiza cabecera y miembros atómicamente,
valida 2–100 plantillas distintas `ACTIVE` (publicadas o borradores) y serializa
ediciones del mismo kit. Guardar no publica plantillas ni crea diseños de negocio.
La selección referencia plantillas actuales, no snapshots de sus documentos.

**Extensión acotada de la excepción MVP del editor público:** ambas tablas
tienen RLS con lectura explícita para `anon`/`authenticated`, sin permisos DML
directos para clientes. La RPC es `SECURITY DEFINER`, con search path fijo y
tablas cualificadas; permite guardar kits sin sesión, como la ruta actual.
No constituye autorización administrativa: cualquiera con acceso a la API puede
leer y guardar kits. No desplegar abierto a Internet sin añadir autorización
servidor. Esta excepción no amplía acceso a `Disenos` ni a los kits de negocio.

El panel conserva cambios al alternar pestañas y avisa antes de reemplazarlos
o cerrar la página. Las referencias a plantillas eliminadas lógicamente se
conservan; se muestran como no disponibles y deben retirarse antes del siguiente
guardado. No hay borrado ni publicación de kits en esta etapa.
Pruebas: `npm run test:kits`, `designTemplateKits.integration.sql` con `test:db`
y `/tests/browser/templateKits.html` con Vite, sin escrituras remotas.

### Habladores, QR vinculados y creación de kits

Las piezas planas (stickers, etiquetas, tarjetas) añaden la capacidad genérica
`print.flatArtwork`, sin tablas ni detección por categoría. Reutilizan
`SINGLE_PAGE`/`REPEATED_GRID`, publicación y copias de diseños existentes.
`flatPrintGeometry` calcula corte/sangrado/seguridad y cuadrícula en mm;
`flatArtworkExport` construye las hojas exactas y sus cajas PDF individuales;
`flatPrintPreflight` mide texto/logo/QR con fuentes congeladas y transformaciones
SVG reales. `directPdfExport` conserva QR/marcas vectoriales y escribe cajas
en puntos. Las guías administrativas son un overlay separado del Stage exportable.
No se desactiva el bloqueo de sangrado de otros modos no implementados.
Los moldes y medidas se declaran en el JSON de la plantilla, no en catálogos
de código importados por AdminEditor. El editor importa/conserva esas capacidades
y permite editarlas mediante el campo JSON genérico de exportación. Los ejemplos
de producto viven en documentación y las combinaciones de prueba en fixtures,
fuera del código de la aplicación.
Ver [`STICKERS.md`](STICKERS.md) para contratos y límites.

El hablador es un `Disenos` normal con documento de **una cara**. Su categoría
no activa comportamiento por ID ni slug. La capacidad opcional
`print.tableTent` y la composición `TABLE_TENT` declaran la salida triangular.
`usesReferenceArtwork` conserva la tipografía/geometría de referencia para
diseños físicos y perfiles de hablador, también en móvil y exportación digital.
El lienzo de estas piezas muestra una cara; los diseños exclusivamente físicos
no ofrecen la acción Vista previa ni abren `/v/`. El molde se ve al exportar.

El listado de diseños individuales ofrece **Crear diseño**, usando el caso de
uso existente y el catálogo publicado, sin crear plantillas. La solicitud UUID
opcional de `CreateDesignFromTemplate` usa
`crearDisenoDesdePlantillaConSolicitud`/`Disenos.solicitudPlantillaId` para que un
reintento después de un fallo al cargar miniaturas no duplique la copia. La firma
anterior sin solicitud sigue disponible para clientes existentes.

`qrCode` es una capa declarativa reservada, cuadrada y sin tinte/reemplazo.
Una imagen con `src: "{{design.qrCode}}"` se normaliza a este tipo al importar,
por compatibilidad con JSON ya preparado. Konva y SVG comparten la matriz local
de `qrcode`, con corrección M, sin fondo ni margen incorporado: solo se dibujan
los módulos negros; los huecos dejan ver el diseño. Opcionalmente la capa guarda
`qrBackgroundColor` (hexadecimal de seis dígitos; ausente/vacío = transparente),
configurable en el inspector. SVG, Konva y PDF vectorial dibujan ese fondo antes
de los módulos, dentro de las mismas medidas y sin añadir margen. El diseñador
debe reservar contraste y espacio libre alrededor para permitir el escaneo. El builder
sobrescribe el contexto `design` y sus alias planos: datos dummy u
`imageOverrides` nunca deciden el destino real. El QR no aparece en Imágenes.
Solo la preview administrativa utiliza un enlace de ejemplo.

`20261215100000_qr_redirect_history.sql` convierte `DisenosCodigosQR` en historial:
UUIDv7, `negocioId`, `disenoId`, `estado` (`ACTIVE`/`DELETED`), `codigoQr` único y
`enlaceRedireccion`. Conserva `destinoDisenoId` nullable para distinguir destinos
digitales y validar su disponibilidad, así como procedencia de kit y fechas.
Un índice parcial permite solo un registro activo por diseño; el mapper escoge
ese registro entre las relaciones embebidas. Un cambio marca el anterior como
DELETED e inserta uno nuevo atómicamente, sin sobrescribir código/destino histórico.
Repetir el mismo destino es idempotente. Los códigos DELETED dejan de resolver.
`ManageDesignQr -> DesignQrRepository -> SupabaseDesignQrRepository ->
DesignQrMapper` consulta metadatos digitales con búsqueda/paginación de 20.
`guardarQRDisenoConEnlace` verifica acceso, capa QR, negocio, modalidad/publicación
o enlace externo HTTP(S), sin espacios, credenciales ni protocolos ejecutables.
El endpoint digital anterior delega al nuevo. No hay DML directo de clientes;
RLS permite al dueño leer historial, y a anon solo el QR activo de orígenes públicos.
`obtenerOCrearQRDiseno` atiende la acción QR de pantalla: reutiliza la vinculación
activa; si no hay capa QR ni vinculación, crea una referencia al propio diseño
digital público. Nunca reemplaza un destino configurado ni fabrica códigos en JS.
No modifica la acción Compartir, que conserva el enlace directo con `shared=app`.

`Negocios.codigoNegocio` es un serial inmutable asignado en PostgreSQL: existentes
por fechaRegistro/ID (`01`, `02`…), nuevas altas mediante secuencia, no COUNT+1.
Tiene mínimo dos dígitos y crece desde 100, sin reciclar seriales al borrar.
`codigoQr` concatena fecha UTC `YYMMDDHHmmss`, dos dígitos de centésimas y serial.
La generación usa bloqueo por negocio y avanza una centésima si colisiona;
la restricción única es la salvaguarda final. Dos dígitos no representan la
precisión completa de microsegundos. No contiene bitmap ni data URL.
Los registros existentes, incluido el hablador vinculado al menú, conservan su
destino y reciben código generado; se retira `bloqueadoPorKit`.
Durante el despliegue, una relación QR ausente en el schema cache permite repetir
solo la lectura de diseños con la selección histórica. Conserva filtros/cliente;
no oculta errores de permisos ni fallos al guardar QR, ni habilita su impresión
sin una relación válida.

`VITE_LIVE_PUBLIC_APP_URL` debe ser el origen HTTPS público estable del visor en producción.
Con `VITE_ENVIRONMENT=development` se permiten también orígenes de loopback
HTTP/HTTPS (`localhost`, `127.0.0.1`, `::1`) para pruebas, sin derivar el host
actual. Generación, SVG, Konva y validación de exportación comparten esta regla.
Un entorno ausente/desconocido mantiene las restricciones de producción. Sin un
origen válido, o con un destino no disponible/público, no se imprime el QR.
Todos los QR nuevos (pantalla y arte) codifican `https://live.luceloo.com/q/{codigoQr}`;
el enlace digital de redirección añade `shared=qr` para conservar las métricas.
El visor resuelve vía `ResolveQrRedirect -> QrRedirectRepository ->
SupabaseQrRedirectRepository -> resolverCodigoQR`: solo devuelve la URL activa,
también si el origen es físico, sin exponer metadatos privados ni historial.
La UI vuelve a validar HTTP(S) antes de `location.replace`; carga/error/reintento
son independientes del visor de diseños. El hosting debe servir index.html en `/q/*`.
Reasignar exige regenerar/reimprimir: el código anterior queda inactivo.
Las referencias restringen borrar físicamente el destino; el trigger impide
eliminarlo lógicamente o cambiar su código público mientras otro QR activo lo referencia.
Inactivarlo no reasigna el QR y bloquea nuevas exportaciones.

El catálogo de kits admite `qrTargets` (plantilla origen → plantilla digital
destino del mismo kit), persistido en `qrDestinoPlantillaId`. El nuevo guardado
MVP público `guardarKitDisenosPlantillasConQR` valida las reglas atómicamente.
**Por decisión explícita del usuario, no se añade autenticación administrativa.**
Se conserva la excepción interna pública y sus riesgos, no se amplían permisos
de los negocios.

`CreateDesignKitFromTemplate -> DesignKitRepository ->
SupabaseDesignKitRepository -> crearKitDisenosDesdePlantilla` es una transacción
autenticada con comprobación explícita de negocio e idempotencia por solicitud.
`obtenerKitsPlantillasDisponibles` ofrece solo kits cuyas plantillas están
activas/publicadas y cuyas reglas pueden resolverse en sus snapshots publicados.
Se crean primero todas las copias mediante la RPC existente y luego los enlaces
QR **entre copias de esa instancia**, nunca buscando “el primer menú” por tipo.
`KitsDisenos.origenSnapshot`, `kitDisenoPlantillaId` y
`ElementosKitsDisenos.elementoKitPlantillaId` conservan procedencia. Las reglas
se conservan como destino inicial, editable por el negocio. El inicializador
de registros QR ignora el antiguo flag obligatorio, genera código y URL también
para nuevas instancias del kit. Editar el catálogo no altera copias existentes.

La ruta de detalle de kit activa la consulta de diseños también al entrar por
URL directa o recargar, sin depender de haber abierto Individuales. Espera su
skeleton/estado de error antes de mostrar las filas compartidas `DesignListRow`
con miniaturas, modalidad, estado y métricas. No activa la descarga de productos
del negocio para esas miniaturas.

`tableTentGeometry` calcula cara, base, pestaña, sangrado, marcas y papel en mm
independientes del DPI. `tableTentExport` compone trasera a 180° y frontal a 0°,
extiende el fondo real al sangrado, reserva la pega en blanco y añade marcas
exteriores, contorno continuo de corte y líneas discontinuas de doblez a todo
lo ancho, prolongadas a través del sangrado hasta el margen blanco. Las partes
sobre papel blanco son negras, continuas para corte y discontinuas para doblez.
Las guías finas son blancas sobre fondos oscuros y negras sobre claros;
la pestaña blanca conserva sus guías negras. Respetan las opciones de corte/hendido.
No imprime textos guía. No se reduce para que quepa en otro papel.
La repetición opcional llena la hoja con moldes completos, nunca con caras sueltas.
Los atributos técnicos/slots solo transportan SVG escapado; no scripts.

El PDF del molde es **híbrido RGB**: arte a la resolución configurada y QR/marcas
como operaciones vectoriales de jsPDF, excluidos del JPEG. `pdfPrintVectors`
conserva el color y grosor físico de cada guía (0,0882 mm), sin forzar negro al
pasar de la vista previa al PDF. También
mide las transformaciones SVG reales y rechaza QR con módulos inferiores a
0,35 mm, deformación, transparencia, recorte o invasión de la zona segura de
cada cara. Usa el viewport de corte, no el bounding box que incluye sangrado.
Esto no certifica PDF/X, CMYK ni tintas técnicas. Las otras composiciones siguen
bloqueando sangrado no implementado; no se quita la protección global.

Pruebas: `npm run test:qr`, `qrRedirect.integration.sql` (historial, backfill,
120 cambios rápidos sin colisiones, aislamiento, validación y QR de pantalla)
y `npm run test:table-tents`, `tableTents.integration.sql` con `test:db`,
y `/tests/browser/tableTents.html` con Vite. El navegador comprueba selector,
reintento, bloqueo, autoguardado posterior y un PDF real Tabloide a 300 ppp,
incluidos sus comandos vectoriales. Todo usa fixtures locales, sin crear una
plantilla real ni escribir en Supabase.

### Diseños de negocio basados en JSON

`Disenos` utiliza `documento`, `documentoVistaPrevia` y `disenoPlantillaId`
(FK a `DisenosPlantillas`, borrado restringido), sin columnas HTML/CSS.
`Design.document`, `previewDocument` y `templateId` son sus equivalentes internos.
La RPC `crearDisenoDesdePlantilla` copia ambos JSON y la configuración de una
plantilla activa/publicada en una transacción, registra su versión inicial y
selecciona únicamente inventario real del negocio compatible con su configuración.
Es `SECURITY INVOKER`, solo ejecutable por `authenticated`, y conserva las RLS
existentes de negocio; no se amplía el acceso anónimo a `Disenos`.

El flujo reutilizable es `CreateDesignFromTemplate -> DesignRepository ->
SupabaseDesignRepository`. Los documentos son copias independientes: editar una
plantilla después no cambia diseños existentes. La inicial consolidada crea
directamente el esquema JSON, sin convertir HTML/CSS ni importar diseños
históricos. `VersionesDisenos` conserva las columnas históricas para
compatibilidad del contrato de versiones.

`helpers/designDocument.ts` adapta identidad e inventario a metatags; los datos
dummy se usan solo cuando no se entrega inventario real (miniaturas). Una lista
real vacía nunca recupera productos dummy. `helpers/templateRenderer.ts` convierte
las capas declarativas en SVG sin scripts, con texto/atributos escapados,
fuentes de imagen restringidas, grupos, listas, formas, recortes y transformaciones.
Dispositivo, enlace público y vistas de exportación comparten este renderer.
El SVG declara `font-synthesis: none` y `text-rendering: optimizeLegibility`
en su propia raíz, no solo en el CSS de la app. Así el iframe público no fabrica
negrita/cursiva para fuentes sin esa variante (por ejemplo, Anton solo 400),
mientras el SVG inline del BasicEditor usa los mismos glifos. Se conservan los
pesos/estilos del documento y sus variantes reales; no se cambia el catálogo ni
el JSON para compensar diferencias del host. `tests/browser/typographyParity.html`
compara ambos contextos con Anton y una fuente con negrita real.
En dispositivo el SVG crece verticalmente; las exportaciones pueden usar
`pagination` de las capacidades de plantilla para componer páginas independientes.
La paginación se aplica después de resolver marca, overrides y listas, sin
modificar el documento web. El ajuste de líneas sigue la estimación del
contrato de plantillas; no garantiza paridad tipográfica exacta con Konva.

En listas/repetidores, `rowHeight` es una altura mínima: cada fila reserva al
menos la altura de su contenido expandido, y la siguiente comienza después
de esa altura más un `gap` no negativo. El SVG mide las líneas con su mismo
algoritmo de ajuste y el ancho del contenedor, también a tamaño de referencia,
para que los textos y grupos sin recorte crezcan antes de distribuir las filas.
Reserva además `0.35em` tras las líneas de texto para el desborde óptico de
ascendentes/descendentes de fuentes display, incluso con separación cero.
La regla es común a listas de productos, servicios e inventario, sin modificar
el JSON almacenado.

El BasicEditor y las vistas pública/dispositivo activan explícitamente
`fitInventoryToContainer` en el builder compartido. Después de escalar textos,
expandir listas y reservar el encabezado móvil, el renderer conserva solo el
prefijo de filas completas que cabe en la altura original del listado y en el
espacio restante de sus ancestros/lienzo. `containerHeight` es metadato efímero
del árbol expandido, no del documento guardado. Respeta escalas, filas de grilla,
`contentPaddingY` inferior, `limit` y máximos por tipo. `height: auto` usa el
espacio restante del contenedor. Los alias singular/plural de
`product.productList`, `service.serviceList` e `inventory.inventoryList` comparten
la regla. No modifica las selecciones de inventario ni aplica recorte geométrico
a la exportación paginada: esa salida distribuye todo el contenido en páginas.

Las vistas de dispositivo activan `mobileTypography`: `buildDesignDocument`
incluye variantes de referencia y móvil sin scripts, seleccionadas con
`@media screen and (max-width:640px)`. La variante móvil aplica `fontScale: 1.5`
y `logoScale: 1.1` (solo logos centrados; imágenes y fondo no se amplían)
a una copia parseada antes de expandir las capas, recalculando el flujo y las
alturas automáticas sin mutar el JSON. El BasicEditor y la exportación digital
de pieza única comparten esa variante móvil; las miniaturas, la impresión y la
composición paginada conservan la variante de referencia.
Antes de expandir inventario móvil, el renderer calcula el ancho local disponible
dividiendo por `scaleX`; redimensiona coordenadas, anchos y gaps horizontales
juntos, sin ampliar dos veces el listado ni cambiar la altura tipográfica.
Las líneas que exceden el ancho estimado de su caja usan `textLength` /
`lengthAdjust="spacingAndGlyphs"` solo en la variante móvil, conservando todos
los dígitos de precios `nowrap` sin recorte. No se altera el JSON persistido.
Cada variante utiliza un prefijo SVG distinto para sus máscaras `clipPath`.
Los IDs de SVG comparten el documento HTML: nunca deben repetirse entre las
variantes visible y oculta, o el recorte puede apuntar a una máscara oculta.

Las rutas `/designs/:id/editor`, `/designs/:id/export`, su preview y `/v/:codigo` cargan primero los metadatos del
diseño **sin embeber inventario**. La vista privada consulta su diseño por ID,
no la lista completa de diseños. `GetDesignInventory` no llama al repositorio si
`hasInventory` es falso. Cuando es verdadero, consulta `DisenosInventario` por
diseño/estado activo y une únicamente productos/servicios activos del mismo
negocio con sus características, imágenes y categoría. El modo único filtra el
tipo y aplica `limit(1)` en la petición; el múltiple pagina todos los registros
habilitados en orden `orden, productoServicioId`. No se descarga el catálogo del
negocio para filtrarlo en React. La pantalla de selección de inventario mantiene
su consulta de catálogo completo, porque permite habilitar nuevos elementos.

Ambas vistas usan `useBusinessBranding` para resolver `brand.colorN`,
`primaryColor`, `secondaryColor`, `textColor`, `logo`/`logoUrl` y las tres familias
`titleFont`, `subtitleFont`, `bodyFont`. La identidad real reemplaza la de
prueba, incluso cuando falta un campo: no reaparecen logos, colores ni fuentes
dummy. Los valores literales y las fuentes personalizadas sin metatags se
respetan. El logo es el activo principal o el primer activo por orden.
Para visitantes anónimos, RLS permite leer solo logos activos de negocios con
un diseño `ACTIVE` de modalidad `DIGITAL` o `BOTH`, sin ampliar escritura ni
exponer fotos/logos eliminados. `useFetch` oculta datos de otra clave durante
una recarga para no mezclar identidad ni inventario entre diseños.

La ruta pública `/v/:codigo` usa `publicSupabase`, un cliente anónimo separado
sin persistencia, refresco de sesión ni detección de credenciales en la URL.
Diseño, inventario, marca, pagos y métricas usan ese mismo cliente. No heredan
la sesión privada del visitante: las políticas de cuentas autenticadas de otro
negocio pueden ocultar un diseño que sí es público para `anon`. El cliente
privado y su sesión permanecen intactos. Esto no amplía RLS ni publica diseños
inactivos, eliminados o de modalidad exclusivamente impresa.
`tests/publicDesignAccess.test.mjs` reproduce el caso con el SDK real y comprueba
que ninguna consulta pública envía el token privado.

### BasicEditor de cuenta

#### Orden de inventario por diseño

`getInventoryListLayout` descubre bindings reales en listas/repetidores visibles:
`product.productList(s)`, `service.serviceList(s)`, `inventory.inventoryList(s)` y
sus variantes `*WithCategories`. Inventario no aparece para elementos únicos ni
para un documento sin colecciones, aunque tenga artículos asignados. La detección
no depende del slug de la categoría ni de la existencia de artículos seleccionados.

`InventorySheet` mantiene selección y orden independientes del catálogo. Con
categorías, cada categoría es un bloque y los artículos solo se mueven dentro de
su categoría; sin categorías se ordenan las filas directamente. Las listas de
inventario permiten intercalar productos/servicios; las listas por tipo mantienen
las posiciones del otro tipo. La búsqueda deshabilita ordenar. `useInventorySort`
usa Pointer Events, captura en el agarrador, auto-scroll limitado al panel y una
sola sesión para ambos niveles; cancelar/Escape restaura el snapshot sin escribir.
El teclado usa flechas. No utiliza drag-and-drop HTML nativo ni nuevas dependencias.

La vista previa optimista llega al lienzo de BasicEditor, pero se persiste solo al
soltar o cambiar selección. Durante la escritura se bloquea cerrar/cambiar de panel;
un error restaura el último estado confirmado y permite reintentar. Vacío es una
selección válida: no reactiva automáticamente el catálogo. No cambia categorías,
productos, plantillas ni otros diseños.

Flujo: UI → `SaveDesignInventory` → `DesignRepository.saveInventory` →
`guardarInventarioDiseno`, añadida por
`20261215130000_atomic_design_inventory.sql`. Una sola transacción autenticada,
`SECURITY INVOKER`, con RLS y comprobación explícita de acceso, bloquea el diseño,
valida IDs distintos/activos del negocio/tipo y actualiza selección y `orden`.
No añade tablas/columnas ni backfill. Recupera la configuración congelada al
reactivar una selección vacía, porque el trigger existente limpia sus flags.
Los consumidores de `useFetch.setData` pueden usar actualizaciones funcionales
para que respuestas de documento/inventario no sobrescriban campos ajenos.

El renderer compartido conserva el orden canónico de `inventory.inventoryList(s)`,
sin volver a separar productos de servicios. Las categorías siguen la primera
aparición y los artículos su orden interno. `service.serviceWithCategories` e
`inventory.inventoryWithCategories` usan el mismo contrato que productos:
encabezado `category.name`, hijos mediante `item.products`. Los alias, límites y
selecciones no modifican los documentos almacenados.

Pruebas: `npm run test:inventory-order`, `designInventoryOrder.integration.sql`
(PostgreSQL descartable, aislamiento y rollback de fallo parcial) y
`tests/browser/inventoryOrder.html` (BasicEditor real, sin escrituras remotas).

`DisenosCategoriasConfiguraciones` declara los controles habilitados por categoría
(`PAYMENT_METHODS`, `ORDER_REQUESTS`, `EXCHANGE_RATE`), con PK UUIDv7, FK a
`CategoriasDisenos`, orden y unicidad categoría/control. Solo administración
escribe; RLS permite GET autenticado de categorías activas. No hay controles de
configuración de categorías en `/admin/editor`. La incremental habilita las tres
opciones en Menús y deja Habladores sin filas.

Al abrir Configuración: `SettingsSheet -> GetDesignCategorySettings ->
DesignCategorySettingsRepository -> SupabaseDesignCategorySettingsRepository ->
DesignCategorySettingMapper`. Se consulta por `categoriaId`, sin RPC ni descarga
de inventario. La UI no infiere opciones por slug, modalidad o JSON de plantilla.
Una lista vacía muestra «Este diseño no tiene configuraciones»; carga/error con
reintento son estados distintos. Esto declara disponibilidad de controles, no
reemplaza las RLS ni cambia las opciones ya guardadas en cada diseño.

Posición está disponible también sin inventario. `designBackgroundColor` resuelve
el fondo real (capa, bindings de marca y overrides, incluidos HEX abreviados) para
el body HTML y el área libre bajo el lienzo, sin cambiar su tamaño. La barra y los
sheets conservan los colores de la aplicación; salir del editor restaura el body.

Vinculación QR carga solo el diseño destino por ID/negocio mediante `GetDesign`,
sin inventario, para mostrar categoría, nombre, preview, modalidad y estado.
Usa `BottomSheetMenu` con altura según contenido hasta 85dvh, skeletons y Volver a Más, sin botón de
detalle ni los antiguos párrafos explicativos. Ofrece **Diseño digital** con
selector/paginación o **Enlace externo**, con input inicial `https://`, validación
y guardado explícito. Los destinos iniciales de kit no bloquean el selector.
Las previews de vinculación no descargan productos.

`src/ui/pages/BasicEditor/BasicEditor.tsx` es el editor básico móvil, autenticado,
separado del AdminEditor de plantillas. La ruta es `/designs/:id/editor`.
Los enlaces antiguos `/designs/:id/view` se sustituyen en el historial por
`/editor`, conservando query/hash. El guard de sesión no cambia.

El sheet de «Marca y color» ocupa 50dvh sobre la barra
inferior, sin backdrop, sin `aria-modal` bloqueante ni trampa de foco. El lienzo
continúa recibiendo puntero/scroll; se amplía su espacio desplazable al abrir el
panel. Los logos proceden exclusivamente de recursos `LOGO`/`ACTIVE` ya cargados
en el perfil de negocio. «Inventario» solo aparece si el documento tiene un listado
visible de inventario y no es de elemento único. «Más» muestra las opciones futuras; «Vista previa»
guarda antes de abrir `VITE_LIVE_PUBLIC_APP_URL/{slug}/{codigo}` en `_blank`,
sin publicar ni cambiar la modalidad y manteniendo el editor operativo.

La personalización se persiste en `documento.brandOverrides`:

**Textos → Editar textos** aparece primero y descubre con `designTextContent`
solo bindings `{{text.*}}` de capas de texto, incluidos hijos de grupos/listas,
sin duplicados ni campos fijos de marca/inventario. La lista usa el valor actual
(`brandOverrides.textValues[path]` o el dato publicado, plano/anidado). Al tocar
una fila se enfoca el campo, multilínea para párrafos, sin sustituir el binding.
`textValues` guarda cadenas por ruta completa, incluidos vacíos intencionales.
El parser rechaza otros namespaces, valores no string y rutas peligrosas.
El builder aplica estas claves antes de resolver el SVG en editor, miniaturas,
exportación y visor live; la preview congelada no cambia. Se reutiliza el
autoguardado existente, sin columnas/tablas ni migraciones.

```json
{ "colors": ["#E66321", "#2B2A2A", "#FFFFFF"], "logoUrl": "https://.../logo.png" }
```

Ambas propiedades son opcionales. `helpers/designBranding.ts` crea copias
inmutables, y `parseTemplateDocument` valida/conserva el contrato. Los metatags
originales no se reemplazan por literales. El renderer aplica los overrides
después de la identidad del negocio, excepto al mostrar la vista previa
congelada. No se escriben `documentoVistaPrevia`, plantillas, recursos, colores
ni identidad visual del negocio.

El flujo de guardado es `BasicEditor -> SaveDesignDocument -> DesignRepository
-> SupabaseDesignRepository`. El proveedor actualiza únicamente `documento` y
`fechaActualizacion`, filtra por negocio/ID y exige que exista una fila accesible
con las RLS actuales. `useBasicEditorDocument` usa `useDebounce(600ms)` para
persistencia y una cola serial para que una petición antigua lenta no sobrescriba
una nueva. El cambio visual es inmediato. Salir/abrir preview espera el último
guardado; hay aviso de cambios pendientes, error y reintento. Navegar hacia atrás
en el navegador intenta vaciar la cola al desmontar, y cerrar la pestaña con
cambios pendientes muestra el aviso nativo. No se promete persistencia offline.

El lienzo usa el SVG seguro compartido, inline en un contenedor desplazable
estable en lugar de recargar un iframe al cambiar un color, conservando su
posición de scroll. Sus variantes usan IDs de máscara distintos y una container
query de 640px. Mantiene texto +50% y logo +10% en móvil; las imágenes no crecen.
Pruebas de contrato, cola y rutas: `npm run test:basic`.

«Textos» conserva los ajustes por rol `title`/`subtitle`/`body` en
`brandOverrides.typography` (ID de familia), `brandOverrides.textVariants`
(ID de `VariantesFuentes`) y `brandOverrides.textLineHeights`
(multiplicador absoluto de 0,8 a 3). Las opciones de variante proceden únicamente
de `BusinessFont.variants`, cargadas con la familia. El renderer resuelve el ID
solo dentro de la familia efectiva y aplica su peso y estilo. El ajuste histórico
`textWeights` (400/500/700) sigue siendo legible, pero la UI no genera pesos
ficticios. Son opcionales: ausentes conservan el estilo/interlineado de cada capa.
`helpers/designText.ts` comparte la
resolución semántica de roles entre controles y renderer. Los ajustes se aplican
en una copia antes de medir/expandir flujo e inventario, también en exportaciones
y enlace público; no cambian tamaños de letra, offsets ni snapshots congelados.
Restablecer Tipografías elimina familia, variante y grosor histórico; Restablecer Interlineado elimina
solo los interlineados. Usa la misma cola de guardado del documento, sin nuevas
tablas ni modificaciones de la identidad del negocio.
`FontSelectionSheet` es compartido con el perfil visual: búsqueda/paginación con
el caso de uso existente `GetBusinessFontPage`, muestras de familia, selección
actual y reintento. La variante usa un `FullSheetMenu` propio, con muestras de
peso y estilo. Cambiar familia escoge una variante regular disponible y descarta
la variante de la familia anterior. El catálogo no se persiste en el documento.
`SupabaseDesignRepository` enriquece sus resultados con `Design.fonts`, metadatos
efímeros de las familias personalizadas consultadas por ID en una sola petición,
usando el mismo cliente privado/anónimo del diseño. Así se conserva la elección
al recargar, en listados, enlace público y exportaciones, sin descargar el catálogo
completo. Durante la edición el guardado recibe también el manifiesto de fuentes
ya cargado, para mantener las miniaturas y la navegación inmediata a exportación.
`tests/browser/basicText.html` verifica búsqueda/paginación, variantes reales, controles, autoguardado/reapertura,
límites y restablecimientos con el BasicEditor real, sin escrituras remotas.

«Posición» usa `PositionArtwork` sobre esos mismos SVG montados, no un
`EditorCanvas` alternativo. Solo el editor solicita `includeLayerMetadata`:
IDs de instancia/origen escapados y la conversión horizontal móvil; no se añaden
al arte público/exportado. Los gestos convierten píxeles mediante la inversa de
`getScreenCTM()` del padre. `positionOffsetX/Y` son desplazamientos opcionales,
validados y guardados en la capa fuente, independientes de `x/y`, escala,
tipografía y bindings. Se aplican una sola vez después del flow y de las reglas
móviles de encabezado/ajuste; un snapshot materializado no los reaplica.
Los repetidores conservan su fuente (mover una característica mueve su binding,
no crea una capa de inventario resuelta). Abrir/seleccionar/cancelar no guarda;
Restablecer recupera también los desplazamientos de la plantilla. Regresión
React/browser local sin sesión ni escrituras remotas: `tests/browser/basicPosition.html`.

El host HTML de Posición desactiva el panning nativo durante el gesto
(`touch-action: none`); aplicarlo solo a los grupos SVG no evita `pointercancel`
en móviles. El sheet no muestra «Elemento a mover» ni un selector: las capas se
seleccionan directamente en el arte, excluyendo fondos y ancestros
bloqueados/ocultos. La selección del contenedor tiene prioridad al iniciar sobre
una de sus capas, y la selección explícita sigue accesible aunque un hit-area
transparente quede por delante. No hay límites de cabecera ni snapping.

### Assets del BasicEditor

Las muestras de Imágenes usan `useImageTone`/`detectImageTone` (caché acotada por
fuente, análisis de píxeles visibles) en lista y detalle. Blancas: fondo ink;
negras: paper; a color/mixtas o con errores de carga/CORS: neutral. El tinte SVG
efectivo tiene prioridad sobre los colores de la fuente. Solo cambia la muestra,
no la imagen ni el documento persistido.

`helpers/designImages.ts` descubre recursivamente todas las capas de imagen,
incluidas las estáticas y fondos de imagen; los logos siguen en Marca y color.
No depende de nombres como `headerLeft`. Solo un `src` con metatags admite
reemplazo; el helper también ignora URLs de reemplazo para fuentes estáticas.
Las SVG se reconocen por extensión (incluyendo query/hash) o MIME de data URI,
y admiten tinte uniforme mediante el filtro alfa seguro del renderer, nunca
inyectando su XML. La UI previsualiza ese tinte con una máscara de imagen.

`brandOverrides.imageOverrides[layerId]` conserva `url`, `scale` y `tint`
opcionales. Cambiar solo tamaño/color no congela la URL ni resuelve el binding
original. `parseTemplateBrandOverrides` valida URLs, escala y HEX; los overrides
históricos `{url, scale}` siguen siendo válidos. SVG estáticas y vinculadas
comparten el control de color; imágenes raster no lo muestran. El helper
`applyDesignImageOverrides` se comparte entre arte SVG y herramienta Posición.
Restablecer elimina únicamente el override de esa capa. Tanto el listado de
assets como el detalle de imagen tienen scroll propio. Prueba React/browser sin
sesión ni escrituras: `tests/browser/basicImages.html`.

## Métodos de pago

`PaymentMethodType` incluye `PAGO_MOVIL`, `TRANSFERENCIA` y `PUNTO_VENTA`.
El punto de venta es disponibilidad de pago presencial en caja, no una cuenta
bancaria: `bank`, identificación, teléfono, beneficiario y cuenta son nulos.
La entidad discrimina los métodos bancarios para que sus vistas sigan recibiendo
un banco y una identificación válidos.

El alta/actualización conserva el flujo UI → caso de uso → repositorio → mapper.
`helpers/paymentMethods.ts` comparte validación, normalización y textos; el mapper
convierte al esquema del proveedor. POS no consulta ni inventa un banco al
guardarse, y no se descarta en listados por falta de banco. La vista pública
solo indica que el cliente puede acercarse a la caja, sin controles Copiar.

La migración incremental `20261212000000_payment_point_of_sale.sql` permite
nulos únicamente para POS y conserva las validaciones bancarias y las RLS.
Un índice único parcial admite un solo POS por negocio; eliminarlo quita esa
disponibilidad. No modifica métodos existentes ni la baseline consolidada.
`paymentPointOfSale.integration.sql` cubre conservación de datos, constraints,
unicidad, aislamiento entre negocios y lectura pública, en PostgreSQL descartable.

## Solicitudes públicas de pedidos

### Referencia USD / Bs.

`App.tsx` inyecta un único `GetExchangeRate` al `ExchangeRateProvider`:
UI → caso de uso → `LocalExchangeRateRepository` → `ApiExchangeRateRepository`
→ `HttpClient` → `ExchangeRateMapper`. La API oficial es
`https://ve.dolarapi.com/v1/dolares/oficial/ultimo`; se valida `moneda`, `fuente`
y `promedio`, truncando la tasa a los primeros dos decimales (no redondeando).
El proveedor consulta al abrir y al volver a primer plano/restaurar la PWA;
no hay polling y una petición pendiente se comparte entre consumidores.

`localStorage["design-app:exchange-rate"]` guarda solo
`{"currency":"usd","amount":939.55}`. La clave separada
`design-app:exchange-rate:cache` guarda `expiresAt` (epoch ms) y `failed`.
Durante una hora no se vuelve a consultar, incluso si el último intento falló.
Al vencer, se intenta actualizar sin eliminar la última tasa válida; un fallo
de red, HTTP, timeout (10 s) o respuesta inválida conserva esa referencia.
Si nunca hubo tasa, no se muestran equivalentes en Bs. Un storage bloqueado/lleno
usa caché en memoria durante esa apertura sin impedir pedidos.

`documento.showExchangeRate` es un booleano opcional por diseño: ausente significa
activado, también en diseños existentes. El switch de Configuración usa la misma
cola/autoguardado de `SaveDesignDocument`; el parser conserva/valida el campo.
No requiere una columna ni migración. `/v/` respeta el switch en historial,
precios de Nuevo pedido y total estimado. Inicio, listado privado y detalle
siempre muestran la referencia disponible. `OrderAmount` comparte presentación:
solo USD se convierte; otras monedas y los snapshots/totales SQL no cambian.
Las referencias usan la tasa actual disponible, no una tasa histórica del pedido.

El mismo provider se inyecta al builder del arte mediante `exchangeRate` desde
BasicEditor y `/v/`, sin leer storage ni consultar la API desde el renderer.
`applyCategoryInventory` calcula `priceLocal` con el precio numérico real y
`formatBolivarEquivalent`, antes de crear listas, categorías y alias de elemento
único. La plantilla debe contener `{{product.priceLocal}}` (también disponible
como `service.priceLocal` / `item.priceLocal`). Sin tasa válida, con el switch
apagado o para monedas distintas de USD, el valor es vacío; no se analiza un
precio ya formateado ni se congela el equivalente en el documento. Las capas
de texto `hideIfEmpty` se omiten antes de medir/maquetar; el modo de autoría
conserva el metatag seleccionable.
En AdminEditor, arrastrar/transformar un hijo de `layout: flow` usa el helper
compartido `designPositionPatch`: guarda offsets en lugar de coordenadas que el
flujo descartaría al volver a medir. Los contenedores absolutos conservan su
comportamiento de edición previo.
AdminEditor consume también ese provider. Conserva los registros numéricos del
catálogo dummy en estado efímero y `applyPreviewExchangeRate` crea únicamente el
contexto del lienzo en Vista previa, enlazando las filas por ID y precio original.
No modifica las ediciones de prueba ni adivina importes desde textos arbitrarios.
Cambiar de tasa o de modo no altera el input de autoguardado o
publicación; los equivalentes no quedan congelados en `sampleData`.

Excepción puntual a la independencia de copias:
`20261213000000_menu_local_price.sql` añade una columna vertical con las capas
`product-price` y `product-price-local` al menú de comida rápida
`01a25699-75a0-7592-b78e-970f28857b7f` y sus diseños derivados. Actualiza el
documento editable y el `templateDocument` publicado, conserva marca, inventario,
switch, transformaciones, snapshots resueltos y versiones históricas. Es
idempotente y respeta una variable local ya personalizada; no introduce
sincronización automática de futuras ediciones de plantilla ni amplía permisos.

Excepción temporal local: `.env` declara `VITE_ENVIRONMENT=development`; producción
debe configurar `VITE_ENVIRONMENT=production` antes del build. Vite la expone
mediante su prefijo estándar como `import.meta.env.VITE_ENVIRONMENT`, sin publicar
variables sin prefijo. Ausente o con otro valor, se usa el comportamiento de
producción. En `development`, `DevelopmentExchangeRateRepository` devuelve
`{"currency":"usd","amount":939.55}` sin consultar la API (evita el bloqueo CORS
local). Se conserva el TTL de una hora en las claves separadas
`design-app:exchange-rate:development` y su sufijo `:cache`, para no usar una tasa
ficticia al pasar a producción ni heredar un fallo de API cacheado antes del cambio.
Producción mantiene la API real y el respaldo de su último valor válido.

Pruebas de caché, errores, API y persistencia: `npm run test:exchange-rate`.
Arte y migración: `npm run test:designs` y `menuLocalPrice.integration.sql`.
`tests/browser/orders.html` comprueba también referencias en todas las pantallas,
switch on/off y autoguardado/reapertura del BasicEditor sin escrituras remotas.

`Disenos.solicitarPedidos` (booleano no nulo, desactivado por defecto) se mapea a
`Design.allowOrderRequests`. `SaveDesignOrderRequests` guarda únicamente esa opción
para el negocio/diseño, con las RLS existentes. No se guarda en el JSON de marca.

El flujo es UI → `ManageOrders` → `OrderRepository` → `SupabaseOrderRepository` →
`OrderMapper`. `App.tsx` inyecta el cliente privado para consultas del negocio y
`publicSupabase` para solicitudes públicas, aunque el visitante tenga sesión.
Las rutas privadas son `/manage/orders` y `/manage/orders/:id`.

- `Clientes`: identidad global, UUIDv7, nombre completo, cédula única normalizada
  (5–12 dígitos), fecha y estado `ACTIVE`.
- `ClientesNegocios`: UUIDv7, negocio, fecha/estado y `clienteNegocioId`, que por
  nomenclatura del dominio referencia **Clientes.id**. La pareja negocio/cliente
  es única; un mismo cliente puede solicitar en varios negocios.
- `Pedidos`: UUIDv7, número correlativo por negocio, diseño de origen, relación
  con ClientesNegocios, token idempotente de solicitud, snapshot de nombre/cédula,
  fecha, estado `NEW` y totales separados por moneda.
- `PedidosDetalle`: snapshot de nombre, tipo, cantidad, precio unitario y moneda,
  subtotal generado y orden. Las FK restringen borrar datos históricos; el
  borrado lógico del inventario no altera pedidos existentes.

El módulo no usa `.rpc()`. Las lecturas del negocio son GET a `Pedidos` con
detalle embebido, filtros por negocio/ID, orden estable y paginación. La opción
Solicitar pedidos utiliza la actualización existente del SDK sobre `Disenos`;
no se añaden acciones de cambio de estado ni permisos de edición de pedidos.

La raíz `/` (Últimos pedidos) y `/manage/orders` activan `useFetch.refreshIntervalMs` a 60.000 ms
(`ORDER_REFRESH_INTERVAL_MS`), sin websockets. Los refrescos no invalidan el dato
ni activan `isLoading`: conservan el snapshot, también ante fallos de red.
Solo se muestran skeletons durante la primera carga. El listado revalida todas
las páginas del prefijo ya cargado, conservando el número de páginas y uniendo por
ID/orden estable para no duplicar pedidos cuando cambian los offsets.
Cambiar callbacks no reinicia el temporizador; no se solapan ciclos de polling.
Al salir de la pantalla, cambiar de negocio/sesión o desmontar, se limpia el
timer y se ignoran respuestas tardías. Las pestañas ocultas no hacen polling;
al volver a primer plano se refresca. Ni `/v/` ni el detalle activan este intervalo.
`tests/browser/ordersPolling.html` verifica ese ciclo con el temporizador de
60 segundos simulado, los componentes reales y cargas diferidas, sin peticiones
remotas ni esperas de un minuto.

Para `/v/`, la migración `20261212160000_orders_rest.sql` permite usar
directamente las tablas existentes, con permisos de columna y RLS:

- GET `Clientes`: solo nombre/cédula del cliente exacto indicado en el contexto.
  Una respuesta vacía representa un cliente no encontrado.
- GET `Pedidos`, con `PedidosDetalle` embebido: solo los pedidos y resúmenes de
  líneas de esa cédula en el diseño/negocio del enlace; el repositorio pagina de
  100 en 100.
- POST `Pedidos`: acepta únicamente `solicitudId`, `clienteCedula`,
  `clienteNombre` opcional y `solicitudItems` (ID/cantidad). Devuelve `id/numero`
  calculados por el servidor. No concede INSERT de precios, totales, negocio,
  correlativo, estado ni claves de cliente/diseño.

Cada petición lleva `x-order-context` (JSON de `code`, `identification` y,
para POST, `requestId`). Se añade con `.setHeader` al builder individual, nunca
a los headers globales del cliente: dos clientes simultáneos no comparten contexto.
Las políticas RLS lo verifican en el servidor, incluso si se omiten/manipulan los
filtros REST. Sin contexto no hay datos. La cédula no se envía en query string.
No hay vistas ni tablas adicionales. `anon` solo puede leer las columnas públicas
necesarias de `Clientes`, `Pedidos` y `PedidosDetalle`, sin listar clientes
globalmente, leer UUIDs globales de clientes ni actualizar/borrar pedidos.
`ClientesNegocios` no recibe acceso anónimo directo.
`authenticated` conserva sus permisos/RLS privadas sin heredar las políticas anon.
El contexto limita la consulta, no autentica a la persona.

El trigger `BEFORE INSERT` `prepararPedidoRest` valida y calcula los snapshots,
registra cliente nuevo/asociación si hace falta y asigna los datos de cabecera.
`AFTER INSERT` `completarPedidoRest` crea `PedidosDetalle`. Ambos ejecutan en
**la misma transacción del POST**, con `SECURITY DEFINER` y search path fijo.
Su EXECUTE está revocado a PUBLIC/anon/authenticated; no son RPC ni endpoints.
`Pedidos.solicitudItems` es un nuevo campo JSONB nullable de transporte: el primer
trigger reemplaza el input por líneas validadas/repreciadas, y el segundo lo
vacía después de guardar el detalle. Los pedidos anteriores permanecen intactos
y el payload no se conserva ni está disponible para SELECT anónimo.
Un reintento del mismo UUID se omite antes de insertar, y el repositorio obtiene
el recibo original por GET a `Pedidos` con el mismo contexto. No requiere upsert
ni permisos UPDATE.
Valida un diseño activo/digital habilitado, inventario seleccionado del mismo
negocio, tipo/elemento único, cantidades enteras de 1–999 y máximo 100 líneas
sin duplicados. Los precios y totales se calculan en SQL, no se aceptan del
navegador. Un bloqueo por negocio serializa correlativos y reintentos; el token
se conserva tras errores y cambia al editar cédula/cantidades.

Las RPC históricas de consulta/creación de pedidos se eliminan en esa incremental,
sin modificar datos ni migraciones ya aplicadas. El índice por diseño/cédula/fecha
soporta el GET público sin recorrer el historial de otros clientes.

Las cuatro tablas tienen RLS. Miembros autenticados solo leen datos asociados a
sus negocios; la única escritura pública directa es el POST acotado a `Pedidos`.
Los otros cambios pertenecen a sus triggers transaccionales. Las solicitudes
no confirman pagos ni requieren cuenta Auth del cliente. La cédula identifica,
**no autentica ni demuestra titularidad**. La búsqueda pública de existencia
es un requisito funcional; un despliegue abierto a abuso debe incorporar
rate limiting/CAPTCHA a nivel servidor, no controles solo de UI.

El cliente guarda únicamente nombre y cédula en una clave global de `localStorage`
(`design-app:customer`), compartida por el dispositivo. Es una conveniencia del dispositivo,
no fuente de verdad ni mecanismo de autenticación. Al abrir **Mi pedido**, el
cliente consulta `Pedidos` con `PedidosDetalle` usando esa cédula;
el servidor filtra por negocio y diseño y devuelve los pedidos reales para mostrar el listado y
permitir **Nuevo pedido**. El servidor sigue siendo la única fuente de verdad
del pedido y sus precios.

La consulta pública del historial añade `fechaRegistro >= ahora - 36 horas`
directamente al GET de `Pedidos`. `/v/` solo recibe pedidos de las últimas 36
horas (un día y medio); los pedidos más antiguos no se descargan, no participan
en el total acumulado y no aparecen en la UI. El límite es una regla del
repositorio público, no un filtro visual del navegador.

Tocar un pedido del historial abre `OrderPaymentSheet` con los métodos públicos
ya cargados (solo si el diseño habilita mostrarlos). El total procede de
`CustomerOrderSummary.totals`, nunca del inventario actual ni del carrito.
La selección del método es estado efímero de UI: no actualiza el pedido ni
registra/confirma pagos. `PaymentMethodCard`, en componentes compartidos,
reutiliza el detalle bancario y las acciones de copiar tanto en Pagar como en
el pago de un pedido; un fallo del portapapeles muestra un aviso sin confirmar
éxito. Se mantienen totales separados por moneda y la política de referencia
USD/Bs. del diseño, sin nuevas consultas, permisos ni migraciones.

El perfil público añade actividad, eslogan, descripción y enlaces sociales
validados, reutilizando la lectura pública existente de Negocios. Nunca se
consulta el perfil privado completo desde `/v/`.

Los efectos públicos ignoran respuestas de consultas anteriores al cerrar/reabrir,
cambiar de cédula o de diseño. La búsqueda no aplica el resultado de una cédula
anterior durante el debounce ni repite GET por cambios de identidad de callbacks.
Las cédulas persistidas después de un pedido están normalizadas.

Pruebas: `npm run test:orders` (SDK real/HTTP simulado, endpoints, aislamiento,
errores y mappers), `ordersRest.integration.sql` con `test:db`, y
`tests/browser/orders.html` con Vite (clientes simulados, sin escrituras remotas).

## Autenticación

- Las credenciales y sesiones se gestionan con Supabase Auth.
- La UI debe usar casos de uso/repositorio de autenticación, no importar el
  cliente Supabase directamente.
- La aplicación valida la sesión al arrancar, muestra el Splash mientras carga
  y protege todas las rutas privadas.
- La sesión se escucha con `onAuthStateChange`.
- Las rutas de autenticación no deben ser accesibles cuando existe una sesión.
- Una sesión inválida se limpia localmente y redirige a la entrada de Auth.

El registro de Auth y la creación de datos iniciales relacionados deben ser una
operación atómica. Para operaciones que involucran varias tablas no se debe
encadenar una serie de inserts desde el navegador. Se utiliza un trigger o una
función PostgreSQL/RPC definida en una migración, de forma que un fallo
produzca rollback de toda la operación.

## Base de datos y migraciones

- Todas las tablas de aplicación usan el schema `public`.
- Los nombres de tablas y columnas se escriben en CamelCase y se citan en SQL
  para conservar las mayúsculas: `public."ProductosServicios"`.
- El 2026-12-10 se consolidaron explícitamente las 45 migraciones anteriores en
  `20261210000000_initial_schema.sql`, con datos seleccionados de desarrollo y
  catálogo global de fuentes. Es una **baseline para un esquema vacío**, no una
  actualización de una base existente. La inicial rechaza un `public` con tablas.
  Las bases con historial anterior necesitan un corte controlado y reconciliación
  administrativa; nunca ejecutar `db push` directamente contra ellas.
- Las migraciones son archivos SQL inmutables una vez aplicados en remoto.
- Para cada cambio se crea una migración nueva con timestamp.
- No se deben modificar ni borrar migraciones que ya estén aplicadas en el
  proyecto remoto.
- Las migraciones se ejecutan con Supabase CLI/CI o desde un entorno
  administrativo, nunca desde React ni con la publishable key.
- Después de un cambio de esquema se deben regenerar los tipos si el proyecto
  empieza a usar tipos generados de Supabase.

El procedimiento completo está en
[`SUPABASE_MIGRATIONS.md`](SUPABASE_MIGRATIONS.md).

## RLS y relaciones

Toda tabla nueva debe:

1. Tener una clave primaria.
2. Definir sus claves foráneas y comportamiento `on delete`.
3. Activar Row Level Security.
4. Crear políticas explícitas para `authenticated` y, solo si es imprescindible,
   `anon`.
5. Verificar que un usuario solo pueda leer y modificar sus propios datos o los
   datos de negocios a los que pertenece.

Las políticas RLS son parte de la migración de la tabla. No se debe confiar en
que ocultar botones o rutas proteja los datos.

## Enums y valores externos

Los enums de dominio viven en `src/data/enums/`. La UI utiliza sus valores de
presentación y los mappers/repositorios convierten a los valores persistidos.
Por ejemplo, `BusinessMode.PHYSICAL` puede mostrarse como `Físico`, mientras
la base almacena `PHYSICAL`.

No guardar textos de presentación como valores de negocio si el valor debe ser
estable entre idiomas.

## Reglas para cambios futuros

1. Leer este documento antes de modificar arquitectura.
2. Analizar primero las pantallas y entidades implicadas.
3. Crear o actualizar entidad, contrato, mapper, repositorio y caso de uso en
   ese orden.
4. Mantener las pantallas libres de detalles de Supabase/API.
5. Añadir una migración para cada cambio de esquema y probar RLS.
6. No exponer credenciales administrativas ni secretos en la UI.
7. Ejecutar `npm run build` y `npm run lint`.
8. Actualizar esta guía solo cuando cambie una convención arquitectónica.

## Exportaciones de diseños

Una exportación no es una propiedad aislada del diseño ni debe resolverse con
campos como `pdfWidth`. El flujo conceptual es:

```text
Diseño -> perfil de exportación -> configuración -> composición -> archivo
```

El diseño conserva su contenido y geometría de referencia. Un perfil define el
uso (`PRINT_PDF`, `IMAGE` y futuros destinos sociales), mientras que una
composición define cómo se organiza la salida (`SINGLE_PAGE`,
`REPEATED_GRID`, `COLLECTION_GRID` o `PAGINATED`). El archivo generado debe
referenciar una versión inmutable del diseño y guardar la configuración que
produjo el resultado.

La UI de exportación consulta explícitamente
`DisenosPlantillasExportacionConfiguracion` por `disenoPlantillaId`, también al
entrar directamente a la vista previa. Una fila válida tiene prioridad sobre
`previewDocument.configuration.exportConfiguration`, que sirve como respaldo
histórico si no hay fila. Nunca se infieren capacidades por `categorySlug`.
`App.tsx` crea una sola vista enriquecida con `withTemplateExportConfiguration`:
tarjetas, validación, preview y descarga reciben ese mismo `Design`. No se
entrega la configuración aparte en props, ni se modifica el documento original.
La carga, un error de consulta y una respuesta sin salidas son estados distintos.
El formulario se reinicializa por ID/capacidades al resolver la carga asíncrona;
no queda con la selección `null` del primer render.
`TemplateExportConfiguration` versiona las salidas imprimible, imagen e historia/
publicación. Separa tamaños terminados en mm, hojas de repetición en mm y
lienzos de imagen en px; permite presets arbitrarios, límites personalizados,
formas, orientaciones fijas o elegibles y política de marcas de corte.
La modalidad física/digital es independiente de los formatos de archivo.

`DisenosPlantillasExportacionConfiguracion` guarda el **borrador**, una fila por
plantilla (`id` UUIDv7 como PK y `disenoPlantillaId` como FK única 1:1).
`guardarBorradorPlantillaDiseno` persiste
ambas tablas en una transacción `SECURITY INVOKER`; TypeScript y PostgreSQL
validan el JSON. Publicar congela la configuración en el snapshot existente.
`crearDisenoDesdePlantilla` copia únicamente el documento y metadatos publicados,
no un borrador posterior. No se cambian snapshots históricos ni se adivinan
capacidades durante la migración.

Para diseños existentes, `RefreshDesignExportConfiguration -> DesignRepository
-> SupabaseDesignRepository -> actualizarExportacionDisenoDesdePlantilla` permite
adoptar explícitamente la configuración publicada más reciente con las RLS del
negocio. Solo cambia esa copia de capacidades, no el contenido ni la marca o
el inventario. No actualiza archivos/versiones históricos.

`designExport.ts` valida las elecciones incluso si proceden de sessionStorage.
Este almacenamiento es únicamente una conveniencia de navegación. La fuente
de verdad de las capacidades está en PostgreSQL; no representa un trabajo de
exportación persistido. `designExportDocument.ts` comparte geometría entre
preview y salida (único/repetible/paginado), con IDs SVG únicos, dimensiones físicas
reales y espacio para marcas exteriores. La grilla rechaza piezas que no caben;
no fuerza una columna/fila ficticia.

La vista web puede usar HTML/CSS, pero el renderer de impresión no debe
depender de fuentes remotas ni de la pantalla. La generación futura debe
validar fuentes, imágenes, desbordamientos, cajas PDF, resolución y perfiles
de color antes de entregar el archivo.

El catálogo de perfiles existente reserva:

- Menú en una página, menú paginado, imagen y salida social.
- Etiqueta repetida y colección de etiquetas.
- Grillas automáticas sobre A4/Letter y plantillas de fabricante.
- Formatos sociales 9:16 y cuadrado.
- Versiones de diseño, configuraciones reutilizables, solicitudes asíncronas y
  archivos de salida.

`templatePagination.ts` compone filas semánticas completas con escala por ancho,
encabezado/pie configurables y márgenes por destino. Se elige una lista de primer
nivel. El encabezado usa el ancho de página y su borde superior por defecto,
conservando los recortes negativos del arte; `headerInset` permite incluirlo en
el margen del contenido. En móvil, el renderer reserva la altura real de las
capas de encabezado que preceden a una lista, después de aplicar escala y logo,
para que el inventario no las invada. No modifica coordenadas guardadas ni la
vista de referencia de escritorio.
Las exportaciones digitales `SINGLE_PAGE` reutilizan
`mobileDesignArtworkOptions`, compartido por el BasicEditor y la variante móvil
pública: tipografía +50%, logo +10%, overrides, espacio de encabezado y ajuste
de listas al contenedor. No se decide según el ancho de pantalla del iframe
de exportación (que suele ser 1080 px). Impresión y composición paginada
conservan su geometría de referencia explícita.
Editor/exportación/preview usan la misma consulta por ID y el mismo resultado
ordenado de `GetDesignInventory`, nunca el catálogo completo como fallback.
`getDesignItems`, usado en vistas de listado/detalle, también respeta el orden
de los IDs seleccionados en lugar del orden del catálogo.

El resto del arte se asigna explícitamente. Las categorías mantienen su
título con el primer producto; los productos (incluidas características) son
atómicos. Un bloque que no cabe se rechaza, no se corta ni se encoge.
`expandTemplateLayers` utiliza inventario estricto en este modo: no trunca
silenciosamente al límite visual histórico. Se aplican límites de complejidad y
100 páginas. `buildExportPages` es la fuente compartida para miniaturas,
vista previa, PDF y raster; `selectExportPages` preserva orden y numeración.
PDF incluye las páginas seleccionadas en un único documento; imagen/redes preparan
archivos individuales (nunca ZIP), secuencialmente y con límites de memoria. No hay reglas por categoría
ni activación automática por proporciones; pieza única solo muestra advertencia.

Si `hasDesignPositionOffsets` detecta una personalización de posición, el PDF
paginado activa `alignInventoryToHeader` antes de aplicar los offsets y
`paginateTemplate(..., { preservePosition: true })` al componer. La primera
página conserva las coordenadas del lienzo: encabezado/contenido comparten
escala/origen, sin normalizar el primer bloque al alto del encabezado ni sumar
otro inset al cuerpo. Solo las continuaciones se rebasan en su margen; se
conservan las posiciones internas, tamaños tipográficos de impresión y bloques
atómicos. No cambia el comportamiento de documentos sin offsets ni las salidas
digitales. La prueba `tests/browser/positionedPdf.html` verifica la posición en
el JPEG incrustado en un PDF real a 300 ppp, no solo en un SVG de prueba.

El PDF paginado admite la elección efímera `printTextLayout` (`ORIGINAL` por
defecto, también si falta en una selección antigua; conserva el formato de
plantilla). El modo compacto actúa antes de medir/expandir el texto:
solo dentro de la lista de contenido seleccionada, los bindings semánticos
`product`/`service`/`item` de características/descripción se componen en párrafo,
con interlineado máximo de 1,2 y altura recalculada. No cambia tamaño de letra,
fuentes, títulos, precios, imágenes ni datos; no se modifican los documentos
guardados. No afecta imágenes/redes, pieza única ni filas de características
implementadas como sublistas independientes. Cambiar este modo limpia la
selección de páginas; miniaturas, preview y descarga comparten la misma salida.

Para imagen/redes, `exportDesignInBrowser` devuelve `IMAGES_READY` con `File[]`,
sin iniciar descargas ni compartir después del render asíncrono. Un segundo toque
en **Guardar o compartir** llama directamente a Web Share con esos archivos,
conservando la activación transitoria del usuario. `imageExportDelivery.ts`
comprueba contexto seguro y `navigator.canShare({files})` (sin detectar plataforma).
Si no hay soporte para el conjunto/formato, la UI ofrece una descarga individual
por toque y acciones por archivo; nunca dispara varias descargas automáticas.
Cancelar el menú nativo conserva los archivos, no descarga ni navega a éxito.
Un error de permisos ofrece descarga individual, sin fallback automático.
La web/PWA no tiene acceso directo a Fotos/Galería: el destino de guardado y las
acciones disponibles dependen del sistema/aplicaciones; una descarga puede ir a
Descargas. No se debe confirmar guardado en galería. Web Share requiere HTTPS
o localhost (incluido USB con `adb reverse`).
Los archivos se conservan solo en la pantalla, se invalidan al cambiar la
configuración/selección y se liberan al salir. Se mantienen tamaños, formatos,
orden y números originales de página, con límites de 128 MP y 64 MB acumulados.

`printImposition.ts` acomoda páginas lógicas seleccionadas en hojas físicas,
sin remaquetar sus productos. La elección efímera `pagesPerSheet` acepta 1/2/4
solo para PDF paginado; es independiente de `REPEATED_GRID`. El papel conserva
el tamaño elegido y la orientación/grilla se optimiza para encajar páginas
completas sin deformación. No se duplican páginas para rellenar la última hoja.
`getExportOutputPages` aplica selección y distribución tanto al preview como al
PDF; los metadatos `sourcePageIndices` mantienen la numeración original.
La selección trabaja con páginas lógicas; preview muestra las hojas físicas y
el resumen informa reducción/tamaño final. No requiere migraciones ni cambia
el documento o los snapshots persistidos.

`browserDesignExport.ts` descarga el PDF directamente, sin `window.print` ni
popups. Carga `directPdfExport.ts`/jsPDF de forma diferida; cada `ExportPage`
física se convierte en SVG autocontenido reutilizando arte y geometría del
preview, incluidas máscaras, formas, marcas y distribución 1/2/4. El viewport
de preparación es fijo (96 px por pulgada CSS), independiente de pantalla/DPR.
`ExportFontResources.prepare` examina inertemente todas las hojas elegidas antes de
crear iframes. Resuelve únicamente familias/pesos usados, con `text=` limitado
a sus glifos; congela y reutiliza esos archivos para todo el PDF. Nunca descarga
los catálogos CSS completos ni todos sus subconjuntos Unicode. Los iframes PDF
eliminan enlaces de fuentes, `@import` y `@font-face` antes de montarse: no deben
volver a precargar el catálogo por hoja.
Hay límites de 12 familias/24 variantes/1024 glifos por familia, 48 solicitudes,
64 KB por CSS, 2 MB por archivo y 4 MB acumulados de fuentes. Las respuestas se
leen por streaming y se abortan al exceder el límite, antes de decodificarlas.
`ExportFontResources` congela los archivos de fuentes utilizados dentro del SVG;
las imágenes también se resuelven con CORS antes de dibujarlo. Si un recurso
no está disponible se rechaza, sin fallback silencioso ni PDF parcial.
Cada hoja se rasteriza a `rasterDpi` y se incluye en una página PDF cuyo MediaBox
se define explícitamente en mm. No se impone A4 ni orientación desde el dispositivo.
El PDF es RGB y de imágenes: no conserva texto seleccionable ni vectores.
Se procesan hojas secuencialmente y se liberan iframe/canvas/URLs. Se incrusta JPEG
a calidad 0,98 para evitar la decodificación PNG/RGBA y sus copias dentro de jsPDF;
se mantienen los ppp y las dimensiones físicas. Hay límites de
20 MP y 8192 px por lado/hoja, 128 MP acumulados, 100 hojas y 64 MB de imágenes/archivo.
El presupuesto por hoja admite Tabloide/A3 a 300 ppp, incluidas marcas exteriores,
sin reducir resolución; no hay excepciones por nombre de formato. Los errores
identifican el límite de la app y las dimensiones calculadas, no atribuyen una
capacidad de memoria al dispositivo. Un exceso
se rechaza sin bajar los ppp silenciosamente. Recursos y tiempos de espera viven
en `browserExportResources.ts`, compartido con la exportación de imágenes.
La UI confirma que se inició la descarga, no que el sistema haya guardado el archivo.
Solo puede haber un PDF en preparación por contexto. La UI bloquea dobles clics,
muestra progreso por etapa/hoja y permite cancelar mediante `AbortController`;
desmontar la pantalla también aborta. El límite global es de 2 minutos. Cancelar,
un error o el timeout detienen peticiones, liberan recursos y no descargan ni
notifican éxito con un archivo parcial.

La UI actual no implementa colecciones, imposición industrial, plantillas de
fabricante, troquel vectorial ni un worker de producción.
No certifica PDF/X, CMYK, cajas técnicas PDF, incrustación tipográfica ni resolución
efectiva de las imágenes fuente. Una plantilla con sangrado > 0 permite configurar/previsualizar,
pero bloquea la descarga de impresión: añadir un margen sin arte no genera
sangrado válido. Las imágenes no usan miniaturas como fallback silencioso.
La marca real del negocio y los overrides se aplican también a exportaciones.

Las exportaciones digitales `SINGLE_PAGE` (imagen y redes) pasan `canvasSize`
al renderer SVG con las dimensiones del destino. El renderer amplía y centra
el viewport hasta esa proporción y extiende exclusivamente el fondo (color o
imagen en modo cover). Todo el arte conserva coordenadas y escala uniforme,
sin recortar textos ni deformar imágenes. Así el propio SVG cubre el lienzo
completo: no depende de pintar el `body` ni deja franjas blancas/transparencia
cuando la composición tiene otra proporción. `data-artwork-width/height`
conservan la geometría original para el aviso de reducción. No se aplica al
editor, al enlace público, a impresión ni a la composición paginada.
`tests/browser/exportFullBleed.html` verifica los píxeles de los cuatro bordes
de archivos PNG/JPG/WebP generados por el exportador real a 1080×1920.

PNG/JPG/WebP preparan una sola instancia de `ExportFontResources` por selección,
con los mismos límites, validación y subconjuntos de glifos que el PDF. Antes
de rasterizar, cada SVG recibe su propio `<style>` con los `@font-face` y archivos
en data URI: cargar fuentes en el HTML del iframe no basta, porque html2canvas
serializa el SVG como imagen aislada. Los iframes digitales también omiten las
hojas externas completas (`skipFontLoading`). Un fallo de fuente aborta la
preparación sin entregar archivos con una familia sustitutiva. El antiguo
`browserPdfFonts.ts` conserva un alias compatible al recurso compartido.
`tests/browser/exportFidelity.html` compara los píxeles de glifos de un PNG real
con Canvas usando la familia original y verifica el fallo explícito de carga.

Las configuraciones reutilizables elegidas por un usuario siguen perteneciendo a
`ConfiguracionesExportacionDisenos` y las generaciones futuras deberán registrar
`SolicitudesExportacionDisenos`, sin duplicar esos conceptos en la tabla de
capacidades de plantilla. Detalles, ejemplos y fuentes de imprenta:
[`TEMPLATE_EXPORT.md`](TEMPLATE_EXPORT.md).

La regresión de respuesta válida pero tarjetas vacías está cubierta con la
respuesta JSON de prueba en `tests/fixtures/exportConfigurationResponse.json`,
tests de contrato y una suite React/browser en
`tests/browser/designExport.html` (con Vite activo). Comprueba carga asíncrona,
snapshots vacíos antiguos, formularios, preview, reintentos y cambio de diseño,
sin autenticación ni escrituras de negocio.
