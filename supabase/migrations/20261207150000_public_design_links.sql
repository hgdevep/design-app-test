alter table public."Disenos"
  add column "codigoPublico" text;

create or replace function public.generarCodigoPublicoDiseno(
  p_negocio_id uuid,
  p_categoria_id uuid
)
returns text
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  business_name text;
  business_words text[];
  business_prefix text;
  category_prefix text;
  base_code text;
  candidate text;
begin
  select "nombre" into business_name from public."Negocios" where "id" = p_negocio_id;
  business_words := regexp_split_to_array(trim(regexp_replace(lower(coalesce(business_name, '')), '[^a-z0-9]+', ' ', 'g')), '\s+');
  business_prefix := left(coalesce(business_words[1], 'xx'), 1) || left(coalesce(business_words[2], left(coalesce(business_words[1], 'x'), 2)), 1);
  category_prefix := left(lower(coalesce((select "slug" from public."CategoriasDisenos" where "id" = p_categoria_id), 'd')), 1);
  base_code := business_prefix || category_prefix || to_char(clock_timestamp(), 'YYMMDDHH24MISS');

  loop
    candidate := base_code || lpad(floor(random() * 100)::text, 2, '0');
    exit when not exists (select 1 from public."Disenos" where "codigoPublico" = candidate);
  end loop;

  return candidate;
end;
$$;

update public."Disenos"
set "codigoPublico" = public.generarCodigoPublicoDiseno("negocioId", "categoriaId")
where "codigoPublico" is null;

alter table public."Disenos"
  alter column "codigoPublico" set not null;

create unique index "Disenos_codigo_publico_unique"
  on public."Disenos" ("codigoPublico");

create or replace function public.asignarCodigoPublicoDiseno()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new."codigoPublico" is null or trim(new."codigoPublico") = '' then
    new."codigoPublico" := public.generarCodigoPublicoDiseno(new."negocioId", new."categoriaId");
  end if;
  return new;
end;
$$;

create trigger "Disenos_asignar_codigo_publico"
  before insert on public."Disenos"
  for each row execute function public.asignarCodigoPublicoDiseno();

create policy "Diseños digitales publicados son públicos"
  on public."Disenos"
  for select
  to anon
  using ("estado" = 'ACTIVE' and "modalidad" in ('DIGITAL', 'BOTH'));

create policy "Productos activos de diseños públicos son visibles"
  on public."ProductosServicios"
  for select
  to anon
  using (
    "estado" = 'ACTIVE'
    and exists (
      select 1 from public."Disenos" diseno
      where diseno."negocioId" = "ProductosServicios"."negocioId"
        and diseno."estado" = 'ACTIVE'
        and diseno."modalidad" in ('DIGITAL', 'BOTH')
    )
  );

create policy "Categorías de diseños públicos son visibles"
  on public."CategoriasProductosServicios"
  for select
  to anon
  using (
    "estado" = 'ACTIVE'
    and ("negocioId" is null or exists (
      select 1 from public."Disenos" diseno
      where diseno."negocioId" = "CategoriasProductosServicios"."negocioId"
        and diseno."estado" = 'ACTIVE'
        and diseno."modalidad" in ('DIGITAL', 'BOTH')
    ))
  );

create policy "Características de diseños públicos son visibles"
  on public."CaracteristicasProductosServicios"
  for select
  to anon
  using (
    "estado" = 'ACTIVE'
    and exists (
      select 1 from public."ProductosServicios" producto
      where producto."id" = "productoServicioId"
        and producto."estado" = 'ACTIVE'
    )
  );

create policy "Imágenes de diseños públicos son visibles"
  on public."ImagenesProductosServicios"
  for select
  to anon
  using (
    "estado" = 'ACTIVE'
    and exists (
      select 1 from public."ProductosServicios" producto
      where producto."id" = "productoServicioId"
        and producto."estado" = 'ACTIVE'
    )
  );
