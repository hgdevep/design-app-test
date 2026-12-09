# Supabase migrations

Las migraciones viven en este mismo repositorio, pero **no se ejecutan desde el
frontend desplegado**. La publishable key (`VITE_SUPABASE_PUBLISHABLE_KEY`) solo
permite operaciones autorizadas por RLS y no tiene permisos para cambiar el
esquema de PostgreSQL.

## Estructura

```text
supabase/
└── migrations/
    └── <timestamp>_<description>.sql
```

Cada archivo se aplica una sola vez y en orden. Supabase registra las
migraciones aplicadas en `supabase_migrations.schema_migrations`.

## Flujo recomendado

Instalar la Supabase CLI siguiendo la documentación oficial y, desde la raíz de
`design-app-pwaapp`:

```bash
supabase login
supabase link --project-ref retgmcesiglnprzkildb
```

Para una nueva migración:

```bash
supabase migration new add_column_to_items
```

Editar el SQL generado, probarlo localmente y revisar el resultado:

```bash
supabase start
supabase db reset
```

Antes de tocar un proyecto remoto que ya tenga tablas creadas desde el
Dashboard, importar primero su estado:

```bash
supabase db pull --remote
```

Después de revisar los archivos resultantes, se puede previsualizar y desplegar:

```bash
supabase db push --dry-run --remote
supabase db push --remote
```

El comando `db push` debe ejecutarse desde desarrollo, CI/CD o un entorno
administrativo, nunca durante `npm run dev`, al cargar React o desde el
navegador. En producción, la alternativa recomendada es que CI/CD ejecute
`supabase db push --yes --remote` tras revisar el cambio.

## Migración inicial

`20261202000000_initial_schema.sql` crea desde cero las tablas CamelCase de
usuarios, miembros, negocios, relaciones, horarios, identidad visual, recursos
e inventario. También habilita RLS para que cada usuario solo pueda acceder a
sus negocios y datos relacionados.

La UI actual se refleja así:

| Pantalla | Tablas |
| --- | --- |
| Registro y cuenta | `Usuarios` |
| Mi negocio | `Negocios`, `MiembrosNegocios`, `RelacionNegociosMiembros` |
| Contacto y ubicación | `Negocios`, `HorariosNegocios` |
| Identidad visual | `IdentidadesVisualesNegocios`, `RecursosVisualesNegocios` |
| Productos y servicios | `CategoriasProductosServicios`, `ProductosServicios`, `CaracteristicasProductosServicios`, `ImagenesProductosServicios` |
| Diseños | `CategoriasDisenos`, `Disenos`, `EstadisticasDisenos`, `EventosDisenos` |
| Documentos JSON de negocio | `Disenos.documento`, `documentoVistaPrevia`, `disenoPlantillaId`, RPC `crearDisenoDesdePlantilla` |
| Logo de diseños públicos | Política SELECT anónima de logos activos en `RecursosVisualesNegocios` |
| Editor interno de plantillas | `DisenosPlantillas`, `CategoriasDisenos` |
| Preview tipográfico del editor interno | `FuentesTipograficas`, `VariantesFuentes` |
| Borrado lógico del editor interno | `DisenosPlantillas.estado` |
| Inventario dummy de plantillas | `DisenosPlantillasInventario` |
| Configuración y publicación de plantillas | `DisenosPlantillas`, `Disenos`, RPC `guardarBorradorPlantillaDiseno` |
| Capacidades de exportación por plantilla | `DisenosPlantillasExportacionConfiguracion`, snapshot publicado, RPC `actualizarExportacionDisenoDesdePlantilla` |
| Inventario dummy compartido por categoría de diseño | `DisenosPlantillasInventario.disenoCategoriaId`, RPC de borradores sin escrituras de inventario |
| Datos dummy iniciales de plantillas existentes | `DisenosPlantillasInventario` |
| Tipografías de marca | `FuentesTipograficas`, `VariantesFuentes`, `IdentidadesVisualesNegocios` |
| Kits de diseños | `KitsDisenos`, `ElementosKitsDisenos` |
| Exportaciones | `VersionesDisenos`, `PerfilesExportacion`, `FormatosPapel`, `PlantillasHojasEtiquetas`, `CapacidadesExportacionDisenos`, `ConfiguracionesExportacionDisenos`, `SolicitudesExportacionDisenos`, `ArchivosExportacionDisenos` |

## Registro atómico

`20261202010000_create_auth_profile_trigger.sql` añade un trigger sobre
`auth.users`. Al registrarse una cuenta crea automáticamente `Usuarios`,
`MiembrosNegocios`, `Negocios` (con nombre `<nombre> Negocio`) y
`RelacionNegociosMiembros`. El trigger forma parte de la transacción de Auth:
si falla cualquiera de esas inserciones, el registro de Auth también falla.

Supabase JS no soporta transacciones multi-operación desde el navegador. Para
este flujo, el trigger PostgreSQL es la alternativa atómica recomendada.

`20261202030000_use_members_email_check.sql` configura la comprobación previa
del correo directamente sobre `MiembrosNegocios`. El frontend consulta solo
`id` filtrando por `correo` y muestra un backdrop bloqueante mientras espera la
respuesta.

`20261202040000_fix_uuid7_generator.sql` corrige el formato de UUIDv7 generado
para las claves primarias.

`20261202050000_use_english_business_mode.sql` normaliza `Negocios.modoComercial`
con los valores `PHYSICAL`, `VIRTUAL` y `PHYSICAL_AND_VIRTUAL`. La UI utiliza
`BusinessMode` para mostrar sus equivalentes en español.

No se debe editar una migración que ya se haya aplicado en remoto. Para cambios
posteriores se crea otra migración nueva.

`20261207130000_design_export_architecture.sql` crea el catálogo de perfiles de
salida, tamaños de papel, plantillas de hojas de etiquetas, versiones
reproducibles de diseños, configuraciones guardadas, solicitudes de generación y
archivos resultantes. La aplicación puede configurar una exportación desde el
frontend, pero la generación de PDF/X, conversión de color, preflight y entrega
del archivo deben ejecutarse en un renderer/worker controlado.

`20261208190000_design_json_documents.sql` respalda el HTML/CSS existente en
`VersionesDisenos`, retira esas columnas de `Disenos` e incorpora documentos
JSON y la FK de origen. Actualiza el trigger de versión inicial para guardar el
manifiesto JSON y añade creación atómica desde una plantilla publicada con las
RLS de negocio existentes. Se prueba con
`psql -v ON_ERROR_STOP=1 -f tests/designDocuments.integration.sql` **solo en una
base descartable** (crea fixtures y revierte la transacción).

`20261208191000_create_requested_business_design.sql` crea el diseño solicitado
para el negocio `01a25373-db04-7b61-b053-e778a2823020` desde la plantilla
`01a25699-75a0-7592-b78e-970f28857b7f`. No duplica un diseño vigente de esa pareja
ni genera negocios/plantillas ficticios si no existen en otro entorno.

`20261208200000_public_design_brand_logos.sql` permite resolver los metatags de
logo de los enlaces públicos. Su política permite exclusivamente logos `ACTIVE`
de negocios con un diseño digital publicado (`ACTIVE`, `DIGITAL`/`BOTH`).
No permite fotos, recursos eliminados ni escrituras anónimas. La prueba aislada
está en `tests/publicDesignLogos.integration.sql`.

Fuentes:

- [Supabase: Deploy database migrations](https://supabase.com/docs/guides/deployment/database-migrations)
- [Supabase: Local development migrations](https://supabase.com/docs/guides/local-development/database-migrations)

## Exportación declarativa por plantilla

`20261208220000_template_export_configuration.sql` crea una relación 1:1 con
configuración JSON versionada y validada en PostgreSQL. La migración
`20261208221000_export_configuration_uuid7_primary_key.sql` añade el `id` UUIDv7
propio como primary key y conserva `disenoPlantillaId` como FK única. El guardado de plantilla y
capacidades es atómico; la publicación sigue siendo un snapshot independiente.
Las filas existentes se inicializan sin salidas habilitadas, sin inferir por
categoría y sin reescribir diseños existentes.

Por decisión explícita se mantiene el MVP público: la tabla nueva activa RLS,
permite SELECT/INSERT/UPDATE a `anon`/`authenticated` solo para plantillas activas
y no concede DELETE. **No es apto para producción.** La RPC de adopción para
diseños existentes es `SECURITY INVOKER`, solo `authenticated` y conserva RLS
de negocio. `crearDisenoDesdePlantilla` copia la versión publicada completa.

Prueba aislada (crea tablas/roles y hace rollback; nunca usar en una base real):

```bash
psql -v ON_ERROR_STOP=1 -f tests/templateExport.integration.sql
```

Después de desplegar: configurar las salidas en `/admin/editor`, publicar,
y volver a entrar a la exportación para consultar la configuración publicada
de la plantilla en las copias
existentes que deban adoptar esas capacidades. Ninguna edición se propaga sola.
## Exportación paginada (2026-12-09)

`20261209090000_paginated_template_exports.sql` amplía
`validarConfiguracionExportacionPlantilla` para aceptar `PAGINATED` y la
configuración `pagination` (capas, márgenes, repetición y permisos digitales).
Conserva el JSON anterior, tabla 1:1 y sus RLS; no modifica snapshots ni activa
paginación automáticamente. Aplicar en entorno administrativo antes de guardar
capacidades nuevas desde el editor. La suite SQL descartable aplica este cambio
y comprueba la constraint, validación y atomicidad con rollback.

`20261209120000_paginated_header_inset.sql` añade validación para la opción
booleana `pagination.headerInset` en borradores y snapshots publicados. Es
opcional y aditiva: no cambia coordenadas ni datos existentes. El encabezado al
borde funciona por defecto sin reescribir la plantilla.
