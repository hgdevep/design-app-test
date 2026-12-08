-- Append products to active templates without replacing existing inventory.
with dummy(categoria, nombre, precio, caracteristicas, orden) as (
  values
    ('Hamburguesas', 'Hamburguesa doble queso', 12.50,
      '["Dos carnes de res de 150 g", "Doble queso cheddar", "Pan brioche y salsa de la casa"]'::jsonb, 0),
    ('Hamburguesas', 'Hamburguesa de pollo crispy', 9.50,
      '["Pechuga de pollo empanizada", "Lechuga y tomate fresco", "Mayonesa de ajo y pan artesanal"]'::jsonb, 1),
    ('Hamburguesas', 'Hamburguesa vegetariana', 9.00,
      '["Medallón de garbanzos y vegetales", "Aguacate y cebolla morada", "Pan integral y salsa de yogur"]'::jsonb, 2),
    ('Perros calientes', 'Perro caliente clásico', 4.50,
      '["Salchicha a la plancha", "Pan suave y papas crujientes", "Kétchup, mostaza y mayonesa"]'::jsonb, 3),
    ('Perros calientes', 'Perro caliente especial', 6.50,
      '["Salchicha jumbo", "Tocineta y queso rallado", "Cebolla caramelizada y salsa especial"]'::jsonb, 4),
    ('Perros calientes', 'Perro caliente con chili', 7.00,
      '["Salchicha de res", "Chili con carne y queso cheddar", "Jalapeños y cebolla picada"]'::jsonb, 5),
    ('Pollo asado', 'Pollo asado entero', 18.00,
      '["Pollo entero marinado con hierbas", "Asado lentamente al carbón", "Incluye papas y ensalada"]'::jsonb, 6),
    ('Pollo asado', 'Medio pollo asado', 10.00,
      '["Medio pollo al carbón", "Marinado con ajo y limón", "Incluye una guarnición y salsa"]'::jsonb, 7),
    ('Pollo asado', 'Cuarto de pollo asado', 6.00,
      '["Cuarto de pollo al carbón", "Papas doradas y ensalada fresca", "Salsa de la casa"]'::jsonb, 8)
)
insert into public."DisenosPlantillasInventario" (
  "plantillaId", "tipo", "categoria", "nombre", "precio", "moneda",
  "caracteristicas", "imagenes", "orden", "estado"
)
select plantilla.id, 'PRODUCTO', dummy.categoria, dummy.nombre, dummy.precio,
  'USD', dummy.caracteristicas, '[]'::jsonb,
  (coalesce((
    select max(existente.orden) + 1
    from public."DisenosPlantillasInventario" existente
    where existente."plantillaId" = plantilla.id and existente.estado = 'ACTIVE'
  ), 0) + dummy.orden)::smallint,
  'ACTIVE'
from public."DisenosPlantillas" plantilla
cross join dummy
where plantilla.estado = 'ACTIVE'
  and not exists (
    select 1 from public."DisenosPlantillasInventario" existente
    where existente."plantillaId" = plantilla.id
      and existente.estado = 'ACTIVE'
      and existente.tipo = 'PRODUCTO'
      and existente.categoria = dummy.categoria
      and existente.nombre = dummy.nombre
  );
