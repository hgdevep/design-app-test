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

Fuentes:

- [Supabase: Deploy database migrations](https://supabase.com/docs/guides/deployment/database-migrations)
- [Supabase: Local development migrations](https://supabase.com/docs/guides/local-development/database-migrations)
