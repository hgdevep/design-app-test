-- Internal QR destinations are stored as routes, so each live environment
-- completes them with its own VITE_PUBLIC_APP_URL. External links stay absolute.
update public."DisenosCodigosQR" q
set "enlaceRedireccion" = regexp_replace(q."enlaceRedireccion", '^https://live\.luceloo\.com', '')
where q."destinoDisenoId" is not null
  and q."enlaceRedireccion" like 'https://live.luceloo.com/%';

create or replace function public."inicializarCodigoQR"() returns trigger
language plpgsql security definer set search_path = pg_catalog as $$
declare source_business uuid; destination_business uuid; destination_code text; business_slug text;
begin
  select "negocioId" into strict source_business from public."Disenos" where id = new."disenoId";
  new."negocioId" := source_business;
  new."bloqueadoPorKit" := false;
  new."codigoQr" := public."generarCodigoQR"(source_business);
  if new."destinoDisenoId" is not null then
    select d."negocioId", d."codigoPublico", n.slug into destination_business, destination_code, business_slug
    from public."Disenos" d join public."Negocios" n on n.id = d."negocioId"
    where d.id = new."destinoDisenoId" and d.estado = 'ACTIVE' and d.modalidad in ('DIGITAL','BOTH');
    if destination_business is distinct from source_business then raise exception 'El destino debe pertenecer a tu negocio.'; end if;
    new."enlaceRedireccion" := '/' || business_slug || '/' || destination_code || '?shared=qr';
  end if;
  if new."destinoDisenoId" is null and not public."validarEnlaceQR"(new."enlaceRedireccion") then
    raise exception 'Escribe un enlace HTTP o HTTPS válido, sin credenciales ni espacios.';
  end if;
  return new;
end;
$$;

create or replace function public."guardarQRDisenoConEnlace"(p_negocio_id uuid, p_diseno_id uuid, p_destino_id uuid, p_enlace text)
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
  if found and actual."destinoDisenoId" is not distinct from p_destino_id
    and (p_destino_id is not null or actual."enlaceRedireccion" = p_enlace) then return actual.id; end if;
  update public."DisenosCodigosQR" set estado = 'DELETED', "fechaActualizacion" = clock_timestamp()
    where "disenoId" = p_diseno_id and estado = 'ACTIVE';
  insert into public."DisenosCodigosQR" ("disenoId", "destinoDisenoId", "enlaceRedireccion", "kitId")
    values (p_diseno_id, p_destino_id, p_enlace, actual."kitId") returning id into nuevo_id;
  return nuevo_id;
end;
$$;

create or replace function public."resolverCodigoQR"(p_codigo text) returns text
language sql stable security definer set search_path = pg_catalog as $$
  select q."enlaceRedireccion" from public."DisenosCodigosQR" q
  join public."Disenos" source on source.id = q."disenoId" and source."negocioId" = q."negocioId"
  left join public."Disenos" destination on destination.id = q."destinoDisenoId"
  where q."codigoQr" = p_codigo and q.estado = 'ACTIVE' and source.estado <> 'DELETED'
    and (q."destinoDisenoId" is null or (
      destination.estado = 'ACTIVE' and destination."negocioId" = q."negocioId"
    ))
    and (
      public."validarEnlaceQR"(q."enlaceRedireccion")
      or (
        q."destinoDisenoId" is not null
        and q."enlaceRedireccion" ~ '^/[a-z0-9]+/[^/[:space:]?#]+(\?[^#[:space:]]*)?(#[^[:space:]]*)?$'
      )
    );
$$;
