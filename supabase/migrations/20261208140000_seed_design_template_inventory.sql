-- Seed the dummy inventory for templates that already existed before the
-- preview inventory flow was enabled. It never touches business inventory.
insert into public."DisenosPlantillasInventario" (
  "plantillaId",
  "tipo",
  "categoria",
  "nombre",
  "precio",
  "moneda",
  "caracteristicas",
  "imagenes",
  "orden",
  "estado"
)
select
  plantilla."id",
  dummy."tipo",
  dummy."categoria",
  dummy."nombre",
  dummy."precio",
  'USD',
  dummy."caracteristicas",
  '[]'::jsonb,
  dummy."orden",
  'ACTIVE'
from public."DisenosPlantillas" plantilla
cross join (
  values
    (
      'PRODUCTO'::text,
      'Hamburguesas'::text,
      'Hamburguesa clásica'::text,
      8.50::numeric,
      '["Pan grande artesanal redondo", "150 g de carne de res", "Queso cheddar y vegetales frescos"]'::jsonb,
      0::smallint
    ),
    (
      'PRODUCTO'::text,
      'Hamburguesas'::text,
      'Hamburguesa BBQ'::text,
      10.00::numeric,
      '["Pan brioche tostado", "150 g de carne de res", "Tocineta y salsa BBQ ahumada"]'::jsonb,
      1::smallint
    ),
    (
      'SERVICIO'::text,
      'Servicios'::text,
      'Catering para eventos'::text,
      35.00::numeric,
      '["Atención personalizada", "Menú configurable", "Mínimo 10 personas"]'::jsonb,
      2::smallint
    )
) as dummy("tipo", "categoria", "nombre", "precio", "caracteristicas", "orden")
where plantilla."estado" = 'ACTIVE'
  and not exists (
    select 1
    from public."DisenosPlantillasInventario" existente
    where existente."plantillaId" = plantilla."id"
      and existente."estado" = 'ACTIVE'
  );
