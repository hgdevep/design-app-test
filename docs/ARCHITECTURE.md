# Guía de arquitectura

Este proyecto utiliza una arquitectura por capas. La UI conoce casos de uso;
los casos de uso conocen contratos de repositorio; los repositorios conocen el
proveedor de persistencia. Ninguna pantalla debe depender directamente de
Supabase, `fetch` o nombres de columnas de PostgreSQL.

## Estructura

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

Las fuentes tipográficas del negocio se modelan como recursos independientes
del proveedor. `FuentesTipograficas` representa la familia, `VariantesFuentes`
sus pesos y estilos, y `IdentidadesVisualesNegocios` guarda la selección para
`Títulos`, `Subtítulos` y `Textos`. Los diseños no seleccionan tipografías:
reciben la identidad tipográfica del negocio al renderizarse. `DisenosFuentes`
se conserva como relación histórica del catálogo anterior y no participa en el
renderizado actual.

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

La pantalla de exportación permite configurar menús con tamaño terminado,
orientación, sangrado, zona segura y paginación; etiquetas con tamaño final,
forma, cantidad, repetición o colección; y salidas sociales con lienzo y zona
segura por plataforma. El tamaño terminado y el tamaño físico del PDF son
conceptos distintos: el sangrado se calcula al generar la salida. Las hojas de
etiquetas, sus plantillas de fabricante y sus grillas se modelan como
catálogos independientes.

La vista web puede usar HTML/CSS, pero el renderer de impresión no debe
depender de fuentes remotas ni de la pantalla. La generación futura debe
validar fuentes, imágenes, desbordamientos, cajas PDF, resolución y perfiles
de color antes de entregar el archivo.

Los perfiles iniciales cubren:

- Menú en una página, menú paginado, imagen y salida social.
- Etiqueta repetida y colección de etiquetas.
- Grillas automáticas sobre A4/Letter y plantillas de fabricante.
- Formatos sociales 9:16 y cuadrado.
- Versiones de diseño, configuraciones reutilizables, solicitudes asíncronas y
  archivos de salida.

La UI puede ofrecer una configuración local mientras se construye el renderer.
La persistencia definitiva debe utilizar `ConfiguracionesExportacionDisenos` y
las generaciones deben registrar `SolicitudesExportacionDisenos`; no se debe
usar `localStorage` como fuente de verdad del negocio.
