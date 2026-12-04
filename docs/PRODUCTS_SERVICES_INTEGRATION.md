# Integración de productos y servicios

## Alcance

Conectar las pantallas existentes de inventario con Supabase sin introducir una
arquitectura nueva:

```text
UI -> UseCase -> Repository -> Supabase -> Mapper -> Entity
```

El módulo trabaja con `ProductosServicios` como entidad principal y con
`CategoriasProductosServicios`, `CaracteristicasProductosServicios` e
`ImagenesProductosServicios` como relaciones.

## Operaciones

### Productos y servicios

- `GET`: listar los registros activos de un negocio.
- `GET /:id`: recuperar un registro activo con categoría, características e
  imágenes.
- `POST`: crear el registro principal y sus características.
- `PUT`: actualizar información general y reemplazar las características
  activas.
- `DELETE`: eliminación lógica con `estado = DELETED` y
  `fechaEliminacion`.

### Categorías

- `GET`: obtener categorías globales y las propias del negocio filtradas por
  `PRODUCT` o `SERVICE`.
- Las categorías iniciales son globales y vienen de los seeds de la migración.

### Imágenes

El selector permite múltiples archivos PNG, JPG o SVG de hasta 5 MB cada uno.
Se suben al bucket `business-assets`, usando una ruta bajo el negocio y el
producto o servicio, y se guarda la URL pública en
`ImagenesProductosServicios`.

## Decisiones de UI

- El negocio activo se obtiene desde `BusinessProfile`.
- El listado filtra localmente por texto y por `tipo`, después de obtener los
  datos activos.
- Las categorías son los grupos visuales del listado.
- La pantalla de detalle recibe el `id` de la ruta, no usa un producto fijo.
- Crear y editar utilizan las mismas entidades y casos de uso.
- La pantalla mantiene sus estados de carga/error con `useFetch` y un
  skeleton específico del inventario.

## Modelo interno

La UI usa nombres en inglés (`type`, `category`, `name`, `price`,
`characteristics`, `images`). El mapper traduce las columnas CamelCase y los
valores persistidos (`PRODUCT`/`SERVICE`, `ACTIVE`/`DELETED`).

## Persistencia

La creación, actualización y eliminación lógica utilizan las operaciones
directas de Supabase (`select`, `insert` y `update`) desde el repositorio. La
subida de archivos utiliza el mismo patrón de repositorio que los logotipos del
negocio.
