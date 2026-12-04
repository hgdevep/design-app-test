create table public."CategoriasProductosServicios" (
  "id" uuid primary key default public.generarUuid7(),
  "negocioId" uuid references public."Negocios"("id") on delete cascade,
  "tipo" text not null check ("tipo" in ('PRODUCT', 'SERVICE')),
  "nombre" text not null,
  "estado" text not null default 'ACTIVE'
    check ("estado" in ('ACTIVE', 'DELETED')),
  "fechaCreacion" timestamptz not null default now(),
  "fechaEliminacion" timestamptz
);

create unique index "CategoriasProductosServicios_global_unique"
  on public."CategoriasProductosServicios" ("tipo", lower("nombre"))
  where "negocioId" is null;

create unique index "CategoriasProductosServicios_negocio_unique"
  on public."CategoriasProductosServicios" ("negocioId", "tipo", lower("nombre"))
  where "negocioId" is not null;

insert into public."CategoriasProductosServicios" ("tipo", "nombre")
select seed."tipo", seed."nombre"
from (
  values
    ('PRODUCT', 'Hamburguesas'),
    ('PRODUCT', 'Bebidas'),
    ('PRODUCT', 'Acompañantes'),
    ('PRODUCT', 'Combos'),
    ('SERVICE', 'Servicios')
) as seed("tipo", "nombre")
where not exists (
  select 1
  from public."CategoriasProductosServicios" categoria
  where categoria."negocioId" is null
    and categoria."tipo" = seed."tipo"
    and lower(categoria."nombre") = lower(seed."nombre")
);

alter table public."ProductosServicios"
  add column "categoriaId" uuid;

alter table public."ProductosServicios"
  drop constraint "ProductosServicios_tipo_check";

insert into public."CategoriasProductosServicios" (
  "negocioId",
  "tipo",
  "nombre"
)
with legacy_categories as (
  select
    producto."negocioId",
    case producto."tipo"
      when 'PRODUCTO' then 'PRODUCT'
      when 'SERVICIO' then 'SERVICE'
      else producto."tipo"
    end as "tipo",
    min(trim(producto."categoria")) as "nombre",
    lower(trim(producto."categoria")) as "nombreNormalizado"
  from public."ProductosServicios" producto
  where producto."categoria" is not null
    and trim(producto."categoria") <> ''
    and producto."tipo" in ('PRODUCTO', 'SERVICIO')
  group by
    producto."negocioId",
    case producto."tipo"
      when 'PRODUCTO' then 'PRODUCT'
      when 'SERVICIO' then 'SERVICE'
      else producto."tipo"
    end,
    lower(trim(producto."categoria"))
)
select legacy."negocioId", legacy."tipo", legacy."nombre"
from legacy_categories legacy
where not exists (
  select 1
  from public."CategoriasProductosServicios" categoria
  where categoria."negocioId" = legacy."negocioId"
    and categoria."tipo" = legacy."tipo"
    and lower(categoria."nombre") = legacy."nombreNormalizado"
);

update public."ProductosServicios" producto
set
  "tipo" = case producto."tipo"
    when 'PRODUCTO' then 'PRODUCT'
    when 'SERVICIO' then 'SERVICE'
    else producto."tipo"
  end,
  "categoriaId" = categoria."id"
from public."CategoriasProductosServicios" categoria
where categoria."negocioId" = producto."negocioId"
  and categoria."tipo" = case producto."tipo"
    when 'PRODUCTO' then 'PRODUCT'
    when 'SERVICIO' then 'SERVICE'
    else producto."tipo"
  end
  and lower(categoria."nombre") = lower(trim(producto."categoria"));

alter table public."ProductosServicios"
  add constraint "ProductosServicios_tipo_check"
  check ("tipo" in ('PRODUCT', 'SERVICE'));

alter table public."ProductosServicios"
  alter column "categoriaId" set not null;

alter table public."ProductosServicios"
  add constraint "ProductosServicios_categoriaId_fkey"
  foreign key ("categoriaId")
  references public."CategoriasProductosServicios"("id");

alter table public."ProductosServicios"
  drop column "categoria";

alter table public."ProductosServicios"
  rename column "fechaRegistro" to "fechaCreacion";

alter table public."ProductosServicios"
  add column "estado" text not null default 'ACTIVE'
    check ("estado" in ('ACTIVE', 'DELETED')),
  add column "fechaEliminacion" timestamptz;

alter table public."CaracteristicasProductosServicios"
  add column "estado" text not null default 'ACTIVE'
    check ("estado" in ('ACTIVE', 'DELETED')),
  add column "fechaCreacion" timestamptz not null default now(),
  add column "fechaEliminacion" timestamptz;

alter table public."ImagenesProductosServicios"
  add column "estado" text not null default 'ACTIVE'
    check ("estado" in ('ACTIVE', 'DELETED')),
  add column "fechaCreacion" timestamptz not null default now(),
  add column "fechaEliminacion" timestamptz,
  add column "esPrincipal" boolean not null default false;

create index "CategoriasProductosServicios_negocio_tipo_idx"
  on public."CategoriasProductosServicios" ("negocioId", "tipo");

create index "ProductosServicios_negocio_tipo_idx"
  on public."ProductosServicios" ("negocioId", "tipo");

create index "ProductosServicios_categoria_idx"
  on public."ProductosServicios" ("categoriaId");

create index "CaracteristicasProductosServicios_producto_idx"
  on public."CaracteristicasProductosServicios" ("productoServicioId");

create index "ImagenesProductosServicios_producto_idx"
  on public."ImagenesProductosServicios" ("productoServicioId");

alter table public."CategoriasProductosServicios" enable row level security;

create policy "Categorias globales o del negocio son visibles"
  on public."CategoriasProductosServicios"
  for select
  to authenticated
  using (
    "negocioId" is null
    or public.puedeAccederNegocio("negocioId")
  );

create policy "Categorias del negocio son modificables"
  on public."CategoriasProductosServicios"
  for all
  to authenticated
  using (
    "negocioId" is not null
    and public.puedeAccederNegocio("negocioId")
  )
  with check (
    "negocioId" is not null
    and public.puedeAccederNegocio("negocioId")
  );
