-- Stable business serials, versioned QR destinations and public /q/{code}.
-- Existing table-tent bindings keep their target and receive a generated code.
alter table public."Negocios" add column "codigoNegocio" text;
create sequence public."Negocios_codigoNegocio_seq";
with numbered as (
  select id, row_number() over (order by "fechaRegistro", id)::text as serial
  from public."Negocios"
)
update public."Negocios" n set "codigoNegocio" = case when length(serial) < 2 then '0' || serial else serial end
from numbered where n.id = numbered.id;
select setval('public."Negocios_codigoNegocio_seq"', greatest((select count(*) from public."Negocios"), 1),
  (select count(*) > 0 from public."Negocios"));
alter table public."Negocios" alter column "codigoNegocio" set not null,
  add constraint "Negocios_codigoNegocio_key" unique ("codigoNegocio"),
  add constraint "Negocios_codigoNegocio_format" check ("codigoNegocio" ~ '^[0-9]{2,}$');

create function public."asignarCodigoNegocio"() returns trigger
language plpgsql security definer set search_path = pg_catalog as $$
declare serial text;
begin
  if TG_OP = 'UPDATE' then
    new."codigoNegocio" := old."codigoNegocio";
  else
    serial := nextval('public."Negocios_codigoNegocio_seq"')::text;
    new."codigoNegocio" := case when length(serial) < 2 then '0' || serial else serial end;
  end if;
  return new;
end;
$$;
revoke all on function public."asignarCodigoNegocio"() from public, anon, authenticated;
revoke all on sequence public."Negocios_codigoNegocio_seq" from public, anon, authenticated;
create trigger "Negocios_asignar_codigo" before insert or update on public."Negocios"
for each row execute function public."asignarCodigoNegocio"();

alter table public."DisenosCodigosQR"
  drop constraint "DisenosCodigosQR_disenoId_key",
  drop constraint "DisenosCodigosQR_check",
  alter column "destinoDisenoId" drop not null,
  add column "negocioId" uuid references public."Negocios"(id) on delete restrict,
  add column estado text not null default 'ACTIVE' check (estado in ('ACTIVE','DELETED')),
  add column "codigoQr" text,
  add column "enlaceRedireccion" text;

create function public."generarCodigoQR"(p_negocio_id uuid) returns text
language plpgsql security definer set search_path = pg_catalog as $$
declare serial text; instant timestamptz := clock_timestamp(); candidate text;
begin
  -- Same-business writes are serialized, including concurrent kit creation.
  perform pg_advisory_xact_lock(hashtextextended('qr-code:' || p_negocio_id::text, 0));
  select "codigoNegocio" into strict serial from public."Negocios" where id = p_negocio_id;
  loop
    candidate := to_char(instant at time zone 'UTC', 'YYMMDDHH24MISS')
      || left(to_char(instant at time zone 'UTC', 'US'), 2) || serial;
    if not exists (select 1 from public."DisenosCodigosQR" where "codigoQr" = candidate) then return candidate; end if;
    -- Two fractional digits are centiseconds, not full microseconds.
    instant := instant + interval '0.01 seconds';
  end loop;
end;
$$;
revoke all on function public."generarCodigoQR"(uuid) from public, anon, authenticated;

update public."DisenosCodigosQR" q set
  "negocioId" = d."negocioId", "codigoQr" = public."generarCodigoQR"(d."negocioId"),
  "enlaceRedireccion" = '/' || n.slug || '/' || destino."codigoPublico" || '?shared=qr',
  "bloqueadoPorKit" = false
from public."Disenos" d join public."Negocios" n on n.id = d."negocioId",
  public."Disenos" destino
where d.id = q."disenoId" and destino.id = q."destinoDisenoId";

alter table public."DisenosCodigosQR"
  alter column "negocioId" set not null,
  alter column "codigoQr" set not null,
  alter column "enlaceRedireccion" set not null,
  add constraint "DisenosCodigosQR_codigoQr_key" unique ("codigoQr"),
  add constraint "DisenosCodigosQR_codigoQr_format" check ("codigoQr" ~ '^[0-9]{16,}$');
create unique index "DisenosCodigosQR_active_unique" on public."DisenosCodigosQR" ("disenoId") where estado = 'ACTIVE';
create index "DisenosCodigosQR_business_history" on public."DisenosCodigosQR" ("negocioId", "disenoId", "fechaCreacion" desc);

create function public."validarEnlaceQR"(p text) returns boolean
language sql immutable set search_path = pg_catalog as $$
  select coalesce(length(p) between 10 and 2048
    and p ~ '^https?://[A-Za-z0-9]([A-Za-z0-9.-]*[A-Za-z0-9])?(:[0-9]{1,5})?([/?#][^[:space:]]*)?$'
    and coalesce((substring(p from '^https?://[^/?#:]+:([0-9]{1,5})(?:[/?#]|$)'))::integer <= 65535, true)
    and p !~ '[[:cntrl:]\\{}]'
    and split_part(split_part(p, '://', 2), '/', 1) !~ '@', false);
$$;
revoke all on function public."validarEnlaceQR"(text) from public, anon, authenticated;

-- Shared initializer: also handles inserts performed by the kit RPC.
create function public."inicializarCodigoQR"() returns trigger
language plpgsql security definer set search_path = pg_catalog as $$
declare source_business uuid; destination_business uuid; destination_code text; business_slug text;
begin
  select "negocioId" into strict source_business from public."Disenos" where id = new."disenoId";
  new."negocioId" := source_business;
  new."bloqueadoPorKit" := false;
  new."codigoQr" := public."generarCodigoQR"(source_business);
  if new."destinoDisenoId" is not null then
    select d."negocioId", d."codigoPublico", n.slug into destination_business, destination_code, business_slug
    from public."Disenos" d join public."Negocios" n on n.id = d."negocioId" where d.id = new."destinoDisenoId"
      and d.estado = 'ACTIVE' and d.modalidad in ('DIGITAL','BOTH');
    if destination_business is distinct from source_business then raise exception 'El destino debe pertenecer a tu negocio.'; end if;
    new."enlaceRedireccion" := '/' || business_slug || '/' || destination_code || '?shared=qr';
  end if;
  if not public."validarEnlaceQR"(new."enlaceRedireccion") then raise exception 'Escribe un enlace HTTP o HTTPS válido, sin credenciales ni espacios.'; end if;
  return new;
end;
$$;
revoke all on function public."inicializarCodigoQR"() from public, anon, authenticated;
create trigger "DisenosCodigosQR_inicializar" before insert on public."DisenosCodigosQR"
for each row execute function public."inicializarCodigoQR"();

create function public."guardarQRDisenoConEnlace"(p_negocio_id uuid, p_diseno_id uuid, p_destino_id uuid, p_enlace text)
returns uuid language plpgsql security definer set search_path = pg_catalog as $$
declare origen public."Disenos"%rowtype; actual public."DisenosCodigosQR"%rowtype; nuevo_id uuid;
begin
  if not public.puedeaccedernegocio(p_negocio_id) then raise exception 'No tienes acceso a este negocio.'; end if;
  select * into origen from public."Disenos" where id = p_diseno_id and "negocioId" = p_negocio_id and estado <> 'DELETED' for update;
  if not found then raise exception 'El diseño no está disponible.'; end if;
  if not exists (select 1 from public."capasQRDiseno"(origen.documento)) then raise exception 'El diseño no tiene una capa QR visible.'; end if;
  if (p_destino_id is null) = (p_enlace is null) then raise exception 'Elige un diseño digital o un enlace externo.'; end if;
  if p_destino_id is not null then
    perform 1 from public."Disenos" where id = p_destino_id and "negocioId" = p_negocio_id
      and id <> p_diseno_id and estado = 'ACTIVE' and modalidad in ('DIGITAL','BOTH') for share;
    if not found then raise exception 'Selecciona un diseño digital público de tu negocio.'; end if;
  elsif not public."validarEnlaceQR"(p_enlace) then
    raise exception 'Escribe un enlace HTTP o HTTPS válido, sin credenciales ni espacios.';
  end if;
  select * into actual from public."DisenosCodigosQR" where "disenoId" = p_diseno_id and estado = 'ACTIVE';
  -- Retrying the same destination after a lost response must not rotate the QR.
  if found and actual."destinoDisenoId" is not distinct from p_destino_id
    and (p_destino_id is not null or actual."enlaceRedireccion" = p_enlace) then return actual.id; end if;
  update public."DisenosCodigosQR" set estado = 'DELETED', "fechaActualizacion" = clock_timestamp()
    where "disenoId" = p_diseno_id and estado = 'ACTIVE';
  insert into public."DisenosCodigosQR" ("disenoId", "destinoDisenoId", "enlaceRedireccion", "kitId")
    values (p_diseno_id, p_destino_id, p_enlace, actual."kitId") returning id into nuevo_id;
  return nuevo_id;
end;
$$;
revoke all on function public."guardarQRDisenoConEnlace"(uuid,uuid,uuid,text) from public, anon;
grant execute on function public."guardarQRDisenoConEnlace"(uuid,uuid,uuid,text) to authenticated;

-- Standalone QR uses /q/code too. A self-target is only created if unconfigured.
create function public."obtenerOCrearQRDiseno"(p_negocio_id uuid, p_diseno_id uuid)
returns text language plpgsql security definer set search_path = pg_catalog as $$
declare origen public."Disenos"%rowtype; codigo text;
begin
  if not public.puedeaccedernegocio(p_negocio_id) then raise exception 'No tienes acceso a este negocio.'; end if;
  select * into origen from public."Disenos" where id = p_diseno_id and "negocioId" = p_negocio_id
    and estado = 'ACTIVE' and modalidad in ('DIGITAL','BOTH') for update;
  if not found then raise exception 'El diseño digital no está público.'; end if;
  select "codigoQr" into codigo from public."DisenosCodigosQR" where "disenoId" = p_diseno_id and estado = 'ACTIVE';
  if found then
    if public."resolverCodigoQR"(codigo) is null then raise exception 'El destino del QR ya no está disponible. Revisa su vinculación.'; end if;
    return codigo;
  end if;
  if exists (select 1 from public."capasQRDiseno"(origen.documento)) then
    raise exception 'Configura primero la vinculación QR del diseño.';
  end if;
  insert into public."DisenosCodigosQR" ("disenoId","destinoDisenoId")
    values (p_diseno_id,p_diseno_id) returning "codigoQr" into codigo;
  return codigo;
end;
$$;
revoke all on function public."obtenerOCrearQRDiseno"(uuid,uuid) from public, anon;
grant execute on function public."obtenerOCrearQRDiseno"(uuid,uuid) to authenticated;

-- Keep the previous digital-only endpoint working without the old kit lock.
create or replace function public."guardarQRDiseno"(p_negocio_id uuid, p_diseno_id uuid, p_destino_id uuid)
returns uuid language plpgsql security definer set search_path = pg_catalog as $$
begin
  perform public."guardarQRDisenoConEnlace"(p_negocio_id, p_diseno_id, p_destino_id, null);
  return p_diseno_id;
end;
$$;

create or replace function public."protegerVinculosQRDiseno"() returns trigger
language plpgsql security definer set search_path = pg_catalog as $$
begin
  if new."negocioId" <> old."negocioId" and exists (
    select 1 from public."DisenosCodigosQR" where "disenoId" = old.id or "destinoDisenoId" = old.id
  ) then raise exception 'No puedes trasladar un diseño con QR a otro negocio.'; end if;
  if exists (
    select 1 from public."DisenosCodigosQR" where "destinoDisenoId" = old.id and estado = 'ACTIVE'
      and (new."codigoPublico" <> old."codigoPublico" or (new.estado = 'DELETED' and "disenoId" <> old.id))
  ) then raise exception 'Hay códigos QR activos vinculados a este diseño. Cambia su destino antes de eliminarlo o cambiar su enlace.'; end if;
  return new;
end;
$$;

-- Public resolution returns one URL, not business metadata or QR history.
create function public."resolverCodigoQR"(p_codigo text) returns text
language sql stable security definer set search_path = pg_catalog as $$
  select q."enlaceRedireccion" from public."DisenosCodigosQR" q
  join public."Disenos" source on source.id = q."disenoId" and source."negocioId" = q."negocioId"
  join public."Negocios" n on n.id = q."negocioId"
  left join public."Disenos" destination on destination.id = q."destinoDisenoId"
  where q."codigoQr" = p_codigo and q.estado = 'ACTIVE' and source.estado <> 'DELETED'
    and (q."destinoDisenoId" is null or (destination.estado = 'ACTIVE' and destination.modalidad in ('DIGITAL','BOTH')
      and destination."negocioId" = q."negocioId"))
    and public."validarEnlaceQR"(q."enlaceRedireccion");
$$;
revoke all on function public."resolverCodigoQR"(text) from public;
grant execute on function public."resolverCodigoQR"(text) to anon, authenticated;
drop policy "QR de un diseno publico" on public."DisenosCodigosQR";
create policy "QR de un diseno publico" on public."DisenosCodigosQR" for select to anon using (
  estado = 'ACTIVE' and exists (select 1 from public."Disenos" d where d.id = "disenoId"
    and d.estado = 'ACTIVE' and d.modalidad in ('DIGITAL','BOTH'))
);
comment on column public."DisenosCodigosQR"."codigoQr" is 'UTC YYMMDDHHmmss + 2 centisecond digits + immutable business serial (minimum 2 digits).';
notify pgrst, 'reload schema';
