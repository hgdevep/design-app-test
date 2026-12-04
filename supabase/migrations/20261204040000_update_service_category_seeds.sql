delete from public."CategoriasProductosServicios" categoria
where categoria."negocioId" is null
  and categoria."tipo" = 'SERVICE'
  and lower(categoria."nombre") in ('servicio', 'servicios')
  and not exists (
    select 1
    from public."ProductosServicios" producto
    where producto."categoriaId" = categoria."id"
  );

insert into public."CategoriasProductosServicios" ("tipo", "nombre")
select seed."tipo", seed."nombre"
from (
  values
    ('SERVICE', 'Delivery'),
    ('SERVICE', 'Masaje'),
    ('SERVICE', 'Manicure'),
    ('SERVICE', 'Pedicure'),
    ('SERVICE', 'Limpieza'),
    ('SERVICE', 'Consultoría'),
    ('SERVICE', 'Fotografía')
) as seed("tipo", "nombre")
where not exists (
  select 1
  from public."CategoriasProductosServicios" categoria
  where categoria."negocioId" is null
    and categoria."tipo" = seed."tipo"
    and lower(categoria."nombre") = lower(seed."nombre")
);
