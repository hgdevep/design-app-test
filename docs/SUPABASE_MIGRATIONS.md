# Supabase migrations

## Estado consolidado — 2026-12-15

El directorio `supabase/migrations/` contiene ahora una única migración:
`20261210000000_initial_schema.sql`. Incluye el esquema base y todos los cambios
posteriores de esquema, funciones, RLS, permisos e índices. Se excluyen
intencionalmente las modificaciones puntuales de un negocio específico.

Producción (`nfvxkdrenrbdyyvvcgfb`) ya tenía aplicada la baseline con una base
vacía de negocios y diseños. Se aplicaron allí, dentro de una transacción, solo
los cambios posteriores contenidos en esta inicial consolidada; el registro
remoto conserva la versión `20261210000000`. No se ejecutó una reinstalación ni
se modificaron datos de negocio.

## Piezas planas — 2026-12-14

`20261214220000_flat_artwork_print.sql` amplía el validador JSON de exportación
para la capacidad opcional `print.flatArtwork`. Conserva el validador anterior y
los constraints que lo referencian; no crea tablas/columnas, modifica datos ni
amplía RLS. Aplicar después de `20261213130000_table_tents_and_linked_qr.sql`
y del resto del historial previo, nunca ejecutar la baseline sobre una base existente.
Prueba aislada: `tests/stickers.integration.sql`.

## Inicial consolidada — 2026-12-10

`supabase/migrations/20261210000000_initial_schema.sql` sustituye las 45
migraciones anteriores y crea directamente el esquema final: 36 tablas,
constraints, índices, RLS, permisos explícitos, RPC, triggers de Auth y buckets
con sus políticas de Storage. El historial anterior sigue disponible en Git.

**Es una baseline para un esquema de aplicación vacío, no una migración de
actualización ni un script de limpieza.** Rechaza un `public` que tenga tablas.
No ejecutarla con `db push` sobre el desarrollo existente ni marcarla como
aplicada sin haber construido realmente el nuevo esquema.

La preparación solo leyó el remoto de desarrollo `retgmcesiglnprzkildb`; no
limpió datos, modificó el historial remoto ni aplicó cambios de esquema.

### Datos incluidos

Los datos se congelaron desde desarrollo, conservando IDs, fechas, documentos,
revisión, publicación y configuración de exportación:

| Tabla | Filas conservadas |
| --- | ---: |
| `DisenosPlantillas` | 1: `01a25699-75a0-7592-b78e-970f28857b7f` |
| `DisenosPlantillasExportacionConfiguracion` | 1, la configuración de esa plantilla |
| `CategoriasDisenos` | 3: `menus`, `habladores`, `etiquetas` |
| `TiposNegocios` | 5: Comida rápida, Restaurante, Cafetería, Panadería y repostería, Bar y bebidas |
| `Bancos` | 28 |
| `FormatosPapel` | 5 |
| `PerfilesExportacion` | 10 |
| `PlantillasHojasEtiquetas` | 4 |
| `FuentesTipograficas` | 1.961 familias globales |
| `VariantesFuentes` | 7.941 variantes únicas |

**Todas las demás tablas se crean vacías.** No se importan usuarios, miembros,
negocios, diseños de cuenta, inventario de negocio, categorías de
productos/servicios ni el catálogo dummy compartido. Los datos de prueba y el
snapshot publicados contenidos en la plantilla sí se conservan íntegros.

La exportación se comprobó fila por fila tras restaurarla en PostgreSQL local.
Los tests verifican además hashes del documento, datos de prueba y snapshot de
la plantilla, así como su revisión 161.

### Catálogo global de fuentes

`FuentesTipograficas` ya no tiene `negocioId`. Las 2.006 filas originales de
cuatro negocios se consolidaron por `(proveedor, claveProveedor)` en 1.961
familias. Se mantiene de forma determinista el menor UUID original de cada familia; las variantes
de todas las copias se unen por `(fuenteId, peso, estilo)`, conservando un ID
original por variante. Las 8.204 filas originales equivalen a 7.941 variantes
únicas, sin conflictos de archivo/formato.

No se recrean negocios ficticios para sostener el catálogo. El alta de negocio
solo referencia las fuentes globales `Space Grotesk` e `Inter`; no inserta
familias ni variantes. El borrado de un negocio no elimina fuentes.

Las consultas de perfil, editor y diseño público ya no seleccionan ni filtran
`negocioId` en fuentes. La escritura de fuentes/variantes es administrativa;
`anon` y `authenticated` solo pueden leer el catálogo permitido por RLS.
`npm run sync:google-fonts` sincroniza ahora el catálogo global una sola vez,
incluso cuando no hay negocios. No usarlo contra el esquema anterior.

### Correcciones incorporadas

- PK UUIDv7 de configuración de exportación creada una única vez; se elimina el
  conflicto entre las antiguas migraciones `20261208220000` y `20261208221000`.
- `DisenosInventario`, sus FK, índices y políticas se incorporan al historial
  reproducible: existía en remoto, pero ninguna migración la creaba.
- Estado `DELETED` de diseños y políticas públicas presentes solo en remoto
  (marca, inventario, bancos, pagos, eventos y estadísticas).
- RPC de productos existentes en el remoto y validación local
  de exportación paginada/`headerInset`.
- Se omiten conversiones históricas y la creación puntual de un diseño para un
  negocio concreto.
- Se reemplazan los privilegios de tabla por permisos explícitos, sin heredar
  `TRUNCATE` de los defaults de Supabase.

El editor interno mantiene su excepción MVP: `DisenosPlantillas` sin RLS y
escritura pública de borradores; `DisenosPlantillasInventario` sin RLS, pero de
solo lectura para clientes; configuración de exportación con RLS y escritura
pública limitada a plantillas activas. **No equivale a autorización de admin
ni es una configuración apta para producción.**

### Imágenes de la plantilla

SQL no contiene los binarios de Storage. Las tres imágenes WebP referenciadas
por el documento, datos de prueba y snapshot están respaldadas en
`supabase/assets/`, con bucket, ruta, tamaño y SHA-256 en `manifest.json`.

Se conservan las URLs públicas del proyecto de desarrollo. No eliminar los
objetos de ese bucket durante un corte de base de datos. Para verificar los
archivos locales, sin llamadas de red:

```bash
node scripts/restoreBaselineAssets.mjs
```

Si se recreó Storage, restaurar los objetos después de aplicar la inicial:

```bash
# Proveer SUPABASE_SERVICE_ROLE_KEY desde el entorno, nunca desde VITE_* ni Git.
node --env-file=.env scripts/restoreBaselineAssets.mjs \
  --apply --project-ref retgmcesiglnprzkildb
```

El script exige confirmación de proyecto, valida hashes, sube solo objetos
ausentes y rechaza sobrescribir archivos distintos. No elimina otros objetos.
Para migrar a otro proyecto, primero hay que adaptar explícitamente las URLs
del SQL y el manifiesto; no basta con cambiar `.env`.

## Migración incremental — Punto de venta (2026-12-12)

`20261212000000_payment_point_of_sale.sql` añade `PUNTO_VENTA` a
`MetodosPagoNegocios`. Permite `bancoId`, `tipoIdentificacion` e `identificacion`
nulos solo para esa modalidad, sin datos financieros, y conserva los requisitos
de Pago móvil/Transferencia. Añade unicidad parcial por negocio y no cambia RLS,
permisos ni filas existentes.

Es una actualización del esquema existente, no una ejecución de la baseline.
Aplicar únicamente esta migración mediante el entorno administrativo/runner de
migraciones, en una transacción, tras reconciliar el historial del proyecto.
No ejecutar la inicial ni un `db push` indiscriminado contra desarrollo.

Aplicada el 2026-12-12 en desarrollo (`retgmcesiglnprzkildb`) mediante una
transacción administrativa y registrada como versión `20261212000000`. No se
ejecutó la baseline ni se reparó su historial. Se verificó POS sin banco,
rechazo de duplicados y requisitos bancarios mediante escrituras de prueba
revertidas; los tres métodos existentes, sus datos y las ACL/RLS quedaron intactos.

## Migración incremental — Clientes y pedidos (2026-12-12)

`20261212120000_customer_orders.sql` añade `Disenos.solicitarPedidos`, desactivado
por defecto, y las tablas `Clientes`, `ClientesNegocios`, `Pedidos` y
`PedidosDetalle`, con PK UUIDv7, índices, constraints, FK, RLS y permisos
explícitos. Las RPC públicas verifican existencia de cliente sin revelar datos
personales y crean toda la solicitud atómicamente, calculando precios en SQL.
No se permiten lecturas ni escrituras públicas directas en esas tablas.

Aplicada en desarrollo `retgmcesiglnprzkildb` el 2026-12-12 mediante una
transacción administrativa y registrada como `20261212120000`, sin ejecutar
la baseline ni reparar el historial anterior. No se activaron pedidos en diseños
existentes. Se verificaron RLS de las cuatro tablas y ausencia de SELECT anónimo.
Una prueba transaccional sobre el diseño solicitado comprobó alta de cliente,
solicitud, detalle y reintento idempotente con rol anon; terminó en ROLLBACK,
sin conservar clientes ni pedidos ficticios.

Para otros entornos aplicar solo esta incremental después de verificar el
historial, no ejecutar un `db push` indiscriminado sobre la base de desarrollo.

## Migración incremental — Consulta pública de pedidos (2026-12-12)

`20261212150000_customer_order_history.sql` añade la RPC
`obtenerPedidosCliente(codigo, cedula)`. La función devuelve únicamente los
pedidos del cliente para el negocio y diseño del enlace público, incluyendo
líneas y totales almacenados; no concede SELECT anónimo sobre tablas. La
migración fue aplicada en desarrollo y verificada con RLS y permisos.

`20261212153000_customer_lookup.sql` añade `obtenerClientePedido(codigo,
cedula)`, que devuelve únicamente si existe el cliente y su nombre para la
confirmación pública. No expone SELECT anónimo sobre `Clientes`.

## Pedidos sin RPC — incremental preparada

`20261212160000_orders_rest.sql` sustituye las cuatro RPC de pedidos por GET a
`Clientes`/`Pedidos`/`PedidosDetalle` y POST a `Pedidos` de PostgREST.
**No crea tablas ni vistas nuevas.** Los triggers BEFORE/AFTER INSERT registran
cliente, relación en `ClientesNegocios`, cabecera y detalle atómicamente,
con validaciones, precios de servidor y numeración por negocio.
Añade `Pedidos.solicitudItems` (JSONB nullable de transporte, vaciado al terminar
el POST) y un índice de historial por diseño/cédula/fecha; conserva datos y RLS
privadas existentes.

El acceso anónimo usa permisos mínimos de columna y políticas RLS con contexto
obligatorio en el header individual `x-order-context`; no permite listar clientes
globalmente, escribir precios ni modificar/borrar pedidos.
Los triggers no tienen EXECUTE público. Un UUID repetido se omite y se consulta
su recibo por GET sin duplicar ni actualizar. Las RPC históricas se eliminan;
las actualizaciones privadas existentes siguen usando el SDK normal, sin RPC.

**Esta incremental está preparada y probada localmente, no aplicada al remoto.**
Aplicarla mediante el runner administrativo tras verificar las tres incrementales
de pedidos anteriores. Coordinarla con el despliegue del frontend: la nueva
versión requiere las nuevas políticas/triggers y el campo `solicitudItems`;
la anterior dependía de las RPC eliminadas.
No ejecutar la baseline ni un `db push` indiscriminado. Las pruebas SQL son
transaccionales y nunca se ejecutan contra Supabase real.

## Precio local del menú — 2026-12-13

`20261213000000_menu_local_price.sql` añade `{{product.priceLocal}}` como texto
independiente debajo del precio en la plantilla Menú de comida rápida
`01a25699-75a0-7592-b78e-970f28857b7f` y sus copias de negocio. Solo transforma la
capa `product-price` en una columna de dos textos; conserva personalizaciones,
marca, inventario, switch, snapshots resueltos, datos de prueba y versiones.
Un documento que ya tenga la variable se respeta sin modificarlo. No cambia RLS,
permisos ni funciones públicas; los helpers temporales se eliminan al terminar.

Aplicada en desarrollo `retgmcesiglnprzkildb`, registrada como `20261213000000`,
tras una simulación con ROLLBACK y verificaciones dentro de la transacción real.
La plantilla pasó de revisión 172 a 173; se actualizaron sus dos diseños
derivados, incluido `01a25776-e83f-7a29-b623-4855427b7dab`. No se aplicaron la
baseline ni otras incrementales pendientes. Se comprobó el enlace público real
con los equivalentes calculados usando la tasa local disponible.

`menuLocalPrice.integration.sql` verifica conservación, idempotencia y herencia
en diseños nuevos sobre PostgreSQL descartable.

## Kits de plantillas — incremental preparada (2026-12-13)

`20261213120000_design_template_kits.sql` crea `KitsDisenosPlantillas` y
`ElementosKitsDisenosPlantillas`, con PK UUIDv7, FK a plantillas, orden único
y sin duplicados por kit. No altera tablas ni datos existentes. La RPC
`guardarKitDisenosPlantillas` guarda cabecera y miembros en una transacción,
rechazando menos de 2/más de 100 miembros, duplicados y plantillas inexistentes
o eliminadas. Bloquea el kit al reemplazar su selección.

Ambas tablas tienen RLS y SELECT explícito para `anon`/`authenticated`; se
revocan también los permisos DML heredados de los defaults de Supabase. La
escritura pública del editor se limita a esa RPC `SECURITY DEFINER`, con search
path fijo y EXECUTE revocado a PUBLIC. **No autentica administradores:** es una
extensión del MVP interno y no debe exponerse a Internet sin autorización real.
No concede acceso adicional a diseños ni kits de negocios.

Preparada y probada en PostgreSQL descartable; **no aplicada al remoto**.
Aplicar solo esta incremental mediante el runner administrativo después de
revisar el historial del entorno. No ejecutar la baseline ni `db push`
indiscriminadamente. Desplegarla antes del frontend con Kits.

`designTemplateKits.integration.sql` cubre roles anon/authenticated, RLS/ACL,
alta/edición, orden, reutilización, errores sin datos parciales y conservación
de las plantillas originales.

## Habladores y QR vinculados — incremental preparada (2026-12-13)

`20261213130000_table_tents_and_linked_qr.sql` requiere primero
`20261213120000_design_template_kits.sql`. Añade `DisenosCodigosQR` con RLS/FK,
procedencia/snapshot/solicitud idempotente en los kits del negocio y la regla
QR entre miembros del kit de plantillas. No crea plantillas de habladores ni
modifica documentos de diseños existentes.
`Disenos.solicitudPlantillaId` y la RPC opcional
`crearDisenoDesdePlantillaConSolicitud` dan idempotencia también a la creación
individual desde el nuevo selector, sin reemplazar la RPC anterior.

Las RPC de negocios verifican acceso explícito y solo son ejecutables por
`authenticated`: guardar el destino manual, consultar kits disponibles y crear
un kit completo con sus copias y QR en una transacción. No hay DML de cliente
directo sobre QR. La RPC de configuración administrativa conserva el acceso
anónimo del MVP por autorización explícita del usuario; **no se añade login de
administración**. No se amplían las RLS de diseños de otros negocios.

La configuración JSON añade `print.tableTent`/`TABLE_TENT`, opcionales y
compatibles con configuraciones anteriores. Se mantiene la función validadora
original y sus constraints dependientes, delegando sus reglas previas a una
copia V1 y validando primero los nuevos campos.

**Preparada y probada localmente; no aplicada al remoto.** Desplegar ambas
incrementales de kits/habladores antes del frontend, tras revisar el historial
del entorno. No ejecutar la inicial ni un `db push` indiscriminado.
Configurar también el origen HTTPS `VITE_PUBLIC_APP_URL`; no basta con aplicar
la migración para imprimir enlaces públicos correctos.

`tableTents.integration.sql` verifica aislamiento de negocio, reglas obligatorias,
idempotencia, copia independiente por instancia, rollback tras un fallo final,
conservación de reglas tras editar el catálogo y validación de exportación.

## Configuraciones por categoría — 2026-12-14

`20261214180000_design_category_settings.sql` crea
`DisenosCategoriasConfiguraciones`, con PK UUIDv7, FK a `CategoriasDisenos`,
unicidad por categoría/control, orden y lista cerrada de controles. Habilita
Métodos de pago, Solicitar pedidos y Mostrar tasa de cambio solo en Menús.
Habladores y las demás categorías empiezan sin configuraciones. No modifica
diseños, plantillas, opciones guardadas ni el AdminEditor.

RLS permite SELECT a `authenticated` sobre categorías activas; se revocan DML y
privilegios heredados, incluido TRUNCATE. Solo administración escribe.
El cliente consulta por GET al abrir el panel, nunca por RPC.

Aplicada en desarrollo `retgmcesiglnprzkildb` y registrada como `20261214180000`,
tras una simulación con ROLLBACK y comprobaciones en la transacción de aplicación.
Se verificaron las tres filas de Menús, la ausencia de filas para Habladores y
los permisos de lectura sin escritura de clientes. No se ejecutaron la baseline
ni otras incrementales ni se reparó el historial previo.

Pruebas: `designCategorySettings.integration.sql`, `npm run
test:category-settings` y `/tests/browser/editorCategorySettings.html`.

## Pruebas sin acceso remoto

```bash
npm run test:db
npm run test:orders
npm run test:kits
npm run test:table-tents
node --test tests/baselineAssets.test.mjs
npm run build
npm run lint
```

`test:db` requiere Python 3 y los binarios de servidor de PostgreSQL; `PGBIN`
permite indicar su carpeta. Crea un clúster temporal privado por socket Unix,
sin TCP ni lectura de `.env`, y lo destruye al terminar. Cada suite aplica la
inicial completa con fixtures mínimas de Auth/Storage y revierte su transacción.
No ejecutar las fixtures sobre una base real; rechazan schemas Auth/Storage
existentes. Estas pruebas no sustituyen una validación final en Supabase.

Las suites cubren datos seleccionados y ausencia de datos descartados, registro
atómico, fuentes compartidas, inventario real, RLS entre negocios, publicación,
borradores, permisos anónimos y exportación paginada. Ya no dependen de archivos
históricos ni construyen esquemas parciales que oculten dependencias faltantes.

## Aplicación y corte de un desarrollo existente

**La limpieza remota requiere una operación separada, respaldada y autorizada.**
Antes de ejecutarla:

1. Confirmar que `.env`, la CLI y el destino son el proyecto de desarrollo
   correcto. Congelar escrituras y respaldar la base completa, Auth y Storage;
   verificar que la plantilla no cambió desde el snapshot.
2. Definir expresamente qué hacer con las cuentas Auth existentes y sus
   sesiones. La inicial no las borra ni crea perfiles para cuentas antiguas.
3. Preparar un esquema de aplicación vacío y retirar solo el trigger de Auth y
   políticas Storage propios de esta app que deban recrearse. No eliminar los
   schemas gestionados por Supabase ni objetos de Storage sin respaldo.
4. Reconciliar administrativamente el historial de migraciones antiguas después
   del corte; revisar `supabase migration list` y el `db push --dry-run`.
   `migration repair` solo cambia el registro, no transforma el esquema.
5. Aplicar la inicial completa en una transacción, verificar datos/ACL/RLS y
   restaurar las tres imágenes si fuese necesario.
6. Validar registro, edición, publicación y exportación en Supabase antes de
   reabrir el desarrollo. Desplegar el frontend compatible con fuentes globales.

No se proporciona un comando automático que borre datos o marque versiones como
aplicadas: requiere revisar y autorizar el corte real.

## Cambios posteriores

Una vez aplicada esta baseline, vuelve a regir la norma habitual: migraciones
inmutables, una migración nueva con timestamp por cambio. No editar la inicial
para desplegar cambios futuros.

Las migraciones se ejecutan desde Supabase CLI/CI o un entorno administrativo,
nunca desde React ni con la publishable key. Para una instalación nueva vacía,
revisar primero el `db push --dry-run` con una CLI configurada y vinculada.

Referencias: [migraciones de Supabase](https://supabase.com/docs/guides/deployment/database-migrations)
y [desarrollo local](https://supabase.com/docs/guides/local-development/database-migrations).
## Visor público separado y slugs de negocios (2026-12-14)

`20261214200000_business_live_slugs.sql` añade `Negocios.slug` no nulo,
alfanumérico y único. Rellena negocios existentes y asigna nuevas altas desde
un trigger `SECURITY DEFINER` con search path fijo y EXECUTE revocado.
Normaliza acentos, retira símbolos y usa sufijos `02`, `03`, etc. bajo un
advisory lock transaccional. El slug no cambia al renombrar el negocio.
No modifica políticas RLS, diseños ni pedidos.

Aplicada al Supabase configurado y registrada como `20261214200000`.
El visor `design-app-liveapp` usa `/{slug}/{code}` y escucha en 5174.
La PWA genera enlaces mediante `VITE_LIVE_PUBLIC_APP_URL`.
## Origen de visitas públicas (2026-12-14)

`20261214210000_public_design_visit_sources.sql` está aplicada y registrada.
Añade tres contadores bigint no negativos a `EstadisticasDisenos`:
`visualizacionesApp`, `visualizacionesQR`, `visualizacionesDirectas`.
`EventosDisenos.origen` admite `APP`, `QR`, `DIRECT`, `UNKNOWN`: los eventos
históricos quedan `UNKNOWN`, y el default de nuevas inserciones es `DIRECT`.
Los totales anteriores permanecen intactos; no hay backfill inferido por origen.

El trigger AFTER INSERT `acumularEventoDiseno` (`SECURITY DEFINER`, search path
fijo, sin EXECUTE cliente) hace un UPSERT incremental atómico en estadísticas.
Solo `VIEW` incrementa el contador de origen correspondiente; `SHARE`,
`CTA_CLICK`, `DOWNLOAD` mantienen sus agregados sin añadir visitas.
Los clientes ya no tienen UPDATE sobre estadísticas; la INSERT de eventos
conserva sus políticas RLS de diseño activo digital. Se debe desplegar el visor
actualizado junto a esta migración, ya que los clientes antiguos sobrescribían
contadores mediante UPDATE.

Verificación: `publicDesignSources.integration.sql` cubre conservación del
histórico, acumulación, valores válidos, aislamiento de eventos rechazados y
reintento de un mismo ID sin doble incremento, en PostgreSQL descartable.
