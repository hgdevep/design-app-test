-- The dummy catalog belongs to design categories, never individual templates.
alter table public."DisenosPlantillasInventario"
  add column if not exists "disenoCategoriaId" uuid
    references public."CategoriasDisenos"(id) on delete restrict;

do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'DisenosPlantillasInventario' and column_name = 'plantillaId'
  ) then
    execute 'update public."DisenosPlantillasInventario" inventario
      set "disenoCategoriaId" = plantilla."categoriaId"
      from public."DisenosPlantillas" plantilla
      where inventario."plantillaId" = plantilla.id and inventario."disenoCategoriaId" is null';
  end if;
end;
$$;
alter table public."DisenosPlantillasInventario"
  alter column "disenoCategoriaId" set not null;

-- Keep historical rows, but only the newest active duplicate per category.
with duplicates as (
  select id, row_number() over (
    partition by "disenoCategoriaId", tipo, lower(btrim(categoria)), lower(btrim(nombre))
    order by "fechaCreacion" desc, id desc
  ) as position
  from public."DisenosPlantillasInventario"
  where estado = 'ACTIVE'
)
update public."DisenosPlantillasInventario" inventory set estado = 'DELETED'
from duplicates where inventory.id = duplicates.id and duplicates.position > 1;

alter table public."DisenosPlantillasInventario" drop column if exists "plantillaId";
create unique index if not exists "DisenosPlantillasInventario_categoria_nombre_active_idx"
  on public."DisenosPlantillasInventario" (
    "disenoCategoriaId", tipo, lower(btrim(categoria)), lower(btrim(nombre))
  ) where estado = 'ACTIVE';
create index if not exists "DisenosPlantillasInventario_categoria_tipo_orden_idx"
  on public."DisenosPlantillasInventario" ("disenoCategoriaId", estado, tipo, orden);

-- Editing preview copies must never modify the shared category catalog.
revoke insert, update, delete on public."DisenosPlantillasInventario" from anon, authenticated;
grant select on public."DisenosPlantillasInventario" to anon, authenticated;

-- Autosave now touches only the draft. Publication remains a separate snapshot.
create or replace function public."guardarBorradorPlantillaDiseno"(p_id uuid, p_input jsonb)
returns setof public."DisenosPlantillas"
language plpgsql security invoker set search_path = public as $$
declare
  v_input public."DisenosPlantillas"%rowtype;
  v_saved public."DisenosPlantillas"%rowtype;
begin
  v_input := jsonb_populate_record(null::public."DisenosPlantillas", p_input);
  if p_id is null then
    insert into public."DisenosPlantillas" (
      nombre, descripcion, "categoriaId", modalidad, "tieneInventario",
      "unicoProductoServicio", "tipoInventario", "tipoElementoUnico", documento, "datosPrueba"
    ) values (
      v_input.nombre, v_input.descripcion, v_input."categoriaId", v_input.modalidad,
      v_input."tieneInventario", v_input."unicoProductoServicio", v_input."tipoInventario",
      v_input."tipoElementoUnico", v_input.documento, v_input."datosPrueba"
    ) returning * into v_saved;
  else
    update public."DisenosPlantillas" set
      nombre = v_input.nombre, descripcion = v_input.descripcion,
      "categoriaId" = v_input."categoriaId", modalidad = v_input.modalidad,
      "tieneInventario" = v_input."tieneInventario",
      "unicoProductoServicio" = v_input."unicoProductoServicio",
      "tipoInventario" = v_input."tipoInventario",
      "tipoElementoUnico" = v_input."tipoElementoUnico",
      documento = v_input.documento, "datosPrueba" = v_input."datosPrueba"
    where id = p_id and estado = 'ACTIVE'
    returning * into v_saved;
    if not found then raise exception 'La plantilla no existe o fue eliminada.'; end if;
  end if;
  return next v_saved;
end;
$$;
revoke all on function public."guardarBorradorPlantillaDiseno"(uuid, jsonb) from public;
grant execute on function public."guardarBorradorPlantillaDiseno"(uuid, jsonb) to anon, authenticated;

-- Compatibility for already-open editor tabs: ignore the old inventory payload.
create or replace function public."guardarBorradorPlantillaDiseno"(p_id uuid, p_input jsonb, p_inventario jsonb)
returns setof public."DisenosPlantillas"
language sql security invoker set search_path = public as $$
  select * from public."guardarBorradorPlantillaDiseno"(p_id, p_input);
$$;
revoke all on function public."guardarBorradorPlantillaDiseno"(uuid, jsonb, jsonb) from public;
grant execute on function public."guardarBorradorPlantillaDiseno"(uuid, jsonb, jsonb) to anon, authenticated;

-- Seed every active design category, including categories without templates.
-- Existing catalog items and customized prices/characteristics are preserved.
with seed(perfil, tipo, categoria, nombre, precio, caracteristicas, orden) as (
  values
    ('comida', 'PRODUCTO', 'Hamburguesas', 'Hamburguesa clásica', 8.50, '["Pan artesanal","150 g de carne de res","Queso cheddar y vegetales frescos"]'::jsonb, 0),
    ('comida', 'PRODUCTO', 'Hamburguesas', 'Hamburguesa BBQ', 10.00, '["Pan brioche tostado","150 g de carne de res","Tocineta y salsa BBQ ahumada"]'::jsonb, 1),
    ('comida', 'PRODUCTO', 'Hamburguesas', 'Hamburguesa doble queso', 12.50, '["Dos carnes de res de 150 g","Doble queso cheddar","Pan brioche y salsa de la casa"]'::jsonb, 2),
    ('comida', 'PRODUCTO', 'Hamburguesas', 'Hamburguesa de pollo crispy', 9.50, '["Pechuga de pollo empanizada","Lechuga y tomate fresco","Mayonesa de ajo y pan artesanal"]'::jsonb, 3),
    ('comida', 'PRODUCTO', 'Hamburguesas', 'Hamburguesa vegetariana', 9.00, '["Medallón de garbanzos y vegetales","Aguacate y cebolla morada","Pan integral y salsa de yogur"]'::jsonb, 4),
    ('comida', 'PRODUCTO', 'Perros calientes', 'Perro caliente clásico', 4.50, '["Salchicha a la plancha","Pan suave y papas crujientes","Kétchup, mostaza y mayonesa"]'::jsonb, 5),
    ('comida', 'PRODUCTO', 'Perros calientes', 'Perro caliente especial', 6.50, '["Salchicha jumbo","Tocineta y queso rallado","Cebolla caramelizada y salsa especial"]'::jsonb, 6),
    ('comida', 'PRODUCTO', 'Perros calientes', 'Perro caliente con chili', 7.00, '["Salchicha de res","Chili con carne y queso cheddar","Jalapeños y cebolla picada"]'::jsonb, 7),
    ('comida', 'PRODUCTO', 'Pollo asado', 'Pollo asado entero', 18.00, '["Pollo entero marinado con hierbas","Asado lentamente al carbón","Incluye papas y ensalada"]'::jsonb, 8),
    ('comida', 'PRODUCTO', 'Pollo asado', 'Medio pollo asado', 10.00, '["Medio pollo al carbón","Marinado con ajo y limón","Incluye una guarnición y salsa"]'::jsonb, 9),
    ('comida', 'PRODUCTO', 'Pollo asado', 'Cuarto de pollo asado', 6.00, '["Cuarto de pollo al carbón","Papas doradas y ensalada fresca","Salsa de la casa"]'::jsonb, 10),
    ('comida', 'SERVICIO', 'Servicios', 'Catering para eventos', 35.00, '["Atención personalizada","Menú configurable","Mínimo 10 personas"]'::jsonb, 11),
    ('comida', 'SERVICIO', 'Servicios', 'Entrega a domicilio', 3.00, '["Entrega en la zona","Empaque térmico","Seguimiento del pedido"]'::jsonb, 12),
    ('catalogo', 'PRODUCTO', 'Ropa', 'Camiseta de algodón', 15.00, '["Algodón suave","Tallas S a XL","Varios colores"]'::jsonb, 0),
    ('catalogo', 'PRODUCTO', 'Accesorios', 'Bolso artesanal', 28.00, '["Acabado hecho a mano","Correa ajustable","Bolsillo interior"]'::jsonb, 1),
    ('catalogo', 'PRODUCTO', 'Accesorios', 'Gorra bordada', 12.00, '["Bordado frontal","Talla ajustable","Tela transpirable"]'::jsonb, 2),
    ('catalogo', 'SERVICIO', 'Personalización', 'Bordado personalizado', 8.00, '["Texto o logo","Selección de colores","Asesoría de diseño"]'::jsonb, 3),
    ('catalogo', 'SERVICIO', 'Envíos', 'Envío nacional', 5.00, '["Empaque protegido","Número de seguimiento","Entrega coordinada"]'::jsonb, 4),
    ('corporativo', 'PRODUCTO', 'Material corporativo', 'Kit de bienvenida', 25.00, '["Libreta y bolígrafo","Presentación personalizada","Empaque reciclable"]'::jsonb, 0),
    ('corporativo', 'PRODUCTO', 'Material corporativo', 'Agenda ejecutiva', 18.00, '["Cubierta resistente","Planificador semanal","Marcador de páginas"]'::jsonb, 1),
    ('corporativo', 'SERVICIO', 'Consultoría', 'Asesoría comercial', 45.00, '["Sesión de 60 minutos","Diagnóstico inicial","Plan de acción"]'::jsonb, 2),
    ('corporativo', 'SERVICIO', 'Diseño', 'Diseño de identidad visual', 150.00, '["Propuesta de logotipo","Paleta de colores","Guía de uso básica"]'::jsonb, 3),
    ('promocion', 'PRODUCTO', 'Promociones', 'Camiseta edición especial', 18.00, '["Diseño exclusivo","Algodón premium","Unidades limitadas"]'::jsonb, 0),
    ('promocion', 'PRODUCTO', 'Promociones', 'Pack promocional', 30.00, '["Tres productos seleccionados","Precio especial","Empaque de regalo"]'::jsonb, 1),
    ('promocion', 'SERVICIO', 'Eventos', 'Organización de eventos', 120.00, '["Planificación personalizada","Coordinación de proveedores","Atención durante el evento"]'::jsonb, 2),
    ('promocion', 'SERVICIO', 'Marketing', 'Sesión de fotografía', 60.00, '["Sesión de una hora","Diez fotos editadas","Entrega digital"]'::jsonb, 3),
    ('general', 'PRODUCTO', 'Productos', 'Producto destacado', 12.00, '["Material de calidad","Presentación individual","Garantía de fabricación"]'::jsonb, 0),
    ('general', 'PRODUCTO', 'Productos', 'Producto premium', 24.00, '["Acabado premium","Empaque especial","Variantes disponibles"]'::jsonb, 1),
    ('general', 'SERVICIO', 'Servicios', 'Asesoría personalizada', 35.00, '["Atención individual","Sesión de 60 minutos","Recomendaciones prácticas"]'::jsonb, 2),
    ('general', 'SERVICIO', 'Servicios', 'Instalación y soporte', 50.00, '["Instalación inicial","Configuración básica","Soporte posterior"]'::jsonb, 3)
), perfiles as (
  select id, case
    when slug in ('menus', 'listas-de-precios', 'habladores') then 'comida'
    when slug in ('catalogos', 'etiquetas') then 'catalogo'
    when slug in ('presentaciones', 'tarjetas', 'folletos') then 'corporativo'
    when slug in ('flyers', 'banners', 'redes-sociales') then 'promocion'
    else 'general' end as perfil
  from public."CategoriasDisenos" where estado = 'ACTIVE'
)
insert into public."DisenosPlantillasInventario" (
  "disenoCategoriaId", tipo, categoria, nombre, precio, moneda, caracteristicas, imagenes, orden
)
select perfiles.id, seed.tipo, seed.categoria, seed.nombre, seed.precio,
  'USD', seed.caracteristicas, '[]'::jsonb, seed.orden
from perfiles join seed using (perfil)
on conflict do nothing;
