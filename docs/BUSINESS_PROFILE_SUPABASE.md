# Módulo de negocios: análisis e implementación Supabase

## Alcance estudiado

Se revisaron:

- `/business/profile`: resumen del negocio, identidad visual e información comercial.
- `/business/profile/edit`: asistente de tres pasos.
- `/business/profile/edit/visual`: edición de identidad visual.
- `/business/profile/edit/general`: datos del negocio.
- `/business/profile/edit/contact`: canales de contacto.
- `/business/profile/edit/location`: modo, dirección y horarios.
- `/business/profile/edit/resources`: recursos visuales.
- El flujo de autenticación y el trigger que crea el negocio inicial.
- Las migraciones existentes, las políticas RLS y las abstracciones de repositorio.

## Hallazgos del prototipo

La UI ya tenía la composición visual definida, pero no persistía información:

- Nombre, actividad, eslogan, descripción, contactos y colores estaban hardcodeados o se perdían al desmontar la pantalla.
- Los campos no estaban conectados a un caso de uso ni a un repositorio.
- La lista de horarios tenía estado local y no se enviaba a una API.
- El selector de logo no subía archivos.
- La página de resumen no leía el negocio autenticado.
- El esquema ya incluía `Negocios`, `HorariosNegocios`, `IdentidadesVisualesNegocios` y `RecursosVisualesNegocios`, por lo que no fue necesario crear tablas duplicadas.

## Modelo de datos utilizado

| UI | Tabla/columna Supabase |
|---|---|
| Nombre comercial | `Negocios.nombre` |
| Actividad comercial | `Negocios.actividadComercial` |
| Eslogan | `Negocios.eslogan` |
| Descripción | `Negocios.descripcion` |
| Modo comercial | `Negocios.modoComercial` |
| Redes y contacto | columnas correspondientes de `Negocios` |
| Dirección | `Negocios.direccionComercial` |
| Días y horas | `HorariosNegocios.diaSemana`, `abierto`, `horaApertura`, `horaCierre` |
| Colores | `IdentidadesVisualesNegocios` |
| Logotipo | `RecursosVisualesNegocios` + Storage |

El enum de presentación (`Físico`, `Virtual`, `Físico y virtual`) se convierte a valores estables de base de datos (`PHYSICAL`, `VIRTUAL`, `PHYSICAL_AND_VIRTUAL`) en el repositorio.

## Flujo implementado

```text
Pantalla -> caso de uso -> contrato BusinessProfileRepository
         -> SupabaseBusinessProfileRepository -> mapper -> BusinessProfile
```

Archivos principales:

- `src/data/entities/BusinessProfile.ts`
- `src/data/repositories/BusinessProfileRepository.ts`
- `src/data/repositories/supabase/SupabaseBusinessProfileRepository.ts`
- `src/data/mappers/supabase/BusinessProfileMapper.ts`
- `src/data/useCases/GetBusinessProfile.ts`
- `src/data/useCases/SaveBusinessProfile.ts`

### Lectura

`get()` obtiene el primer negocio accesible por RLS y carga en paralelo:

1. Datos de `Negocios`.
2. Horarios.
3. Identidad visual.
4. Recursos visuales.

El mapper normaliza los siete días de la semana y aplica valores visuales por defecto solo cuando todavía no hay datos guardados.

### Guardado

`save()`:

1. Actualiza el negocio existente o crea uno con el usuario autenticado.
2. Hace `upsert` de colores.
3. Hace `upsert` de los siete horarios con conflicto `negocioId,diaSemana`.
4. Si se seleccionó un logo, lo sube a Storage y actualiza el recurso principal.
5. Vuelve a leer el perfil completo para que la UI quede sincronizada con Supabase.

En Supabase JS, `.update()` usa el verbo REST de actualización del proveedor (`PATCH`). La operación de alta usa `POST` mediante `.insert()` y las lecturas usan `GET` mediante `.select()`. Se usa el SDK oficial para conservar sesión, headers y RLS.

## Storage

Las migraciones `20261202060000_business_storage.sql` y
`20261202070000_business_resource_location.sql`:

- Crea o actualiza el bucket público `business-assets`.
- Limita archivos a 5 MB.
- Acepta PNG, JPEG y SVG.
- Añaden `RecursosVisualesNegocios.ubicacionRecurso` para poder eliminar el recurso anterior. La segunda migración renombra automáticamente el nombre técnico anterior si la primera ya se había aplicado.
- Crea un índice único para un logo principal por negocio.
- Añade políticas de lectura pública y de escritura/actualización/eliminación para miembros del negocio.

La ubicación técnica de un logo es:

```text
business-assets/{negocioId}/logo-{uuid}.{extension}
```

La ubicación se mantiene como un dato técnico del recurso, no como un campo llamado Storage. El cliente nunca usa `service_role`; las políticas verifican la relación del usuario con el negocio.

Los recursos visuales tienen el campo `RecursosVisualesNegocios.estado`, con los valores `ACTIVE`, `INACTIVE`, `ARCHIVED` y `DELETED`. La aplicación solo consulta recursos `ACTIVE`. La eliminación de un logo es lógica: conserva el registro para auditoría y marca el recurso como `DELETED`; si se elimina el logo principal, el siguiente logo activo pasa a ser principal.

## RLS y seguridad

Se reutilizan las funciones existentes `usuarioActualId()` y `puedeAccederNegocio(uuid)`. Los datos de negocio, horarios, colores y recursos solo quedan disponibles para miembros autorizados. El bucket solo permite escritura si el primer segmento de la ruta corresponde a un negocio accesible.

Las variables siguen siendo:

```text
VITE_SUPABASE_URL
VITE_SUPABASE_PUBLISHABLE_KEY
```

Nunca se debe colocar una clave secreta en `.env` expuesto al navegador.

## Mejoras de eficiencia aplicadas

- Una sola carga de perfil desde el flujo de negocio.
- Consultas de datos relacionados en paralelo con `Promise.all`.
- `upsert` para horarios e identidad, evitando consultas por cada campo.
- Actualización optimista de navegación solo después de confirmar el guardado.
- Relectura final del perfil para evitar estado local desactualizado.
- Archivos de Storage con UUID para evitar colisiones y cache incorrecto.
- Conversión de columnas y enums confinada al mapper/repositorio.
- Pantallas sin imports directos de Supabase.

## Aplicación de migraciones

La migración debe ejecutarse con Supabase CLI o CI antes de probar la carga de logos:

```bash
npx supabase db push
```

No se deben modificar migraciones que ya hayan sido aplicadas en remoto. Si el proyecto remoto tiene una versión distinta de las tablas, primero se debe inspeccionar el esquema y crear otra migración incremental.

## Validación recomendada

```bash
npm run lint
npm run build
```

Pruebas manuales mínimas:

1. Registrar o iniciar sesión.
2. Abrir `/business/profile` y verificar que se muestran los datos de la cuenta.
3. Editar datos generales y confirmar que sobreviven a un refresh.
4. Editar redes, dirección, modo y horarios.
5. Subir un PNG, JPG y SVG; verificar que la imagen se muestra después de recargar.
6. Intentar consultar Storage con un usuario sin relación y confirmar que no puede escribir.
