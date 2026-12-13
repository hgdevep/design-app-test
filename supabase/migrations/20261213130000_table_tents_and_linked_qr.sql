-- Requires 20261213120000_design_template_kits.sql. No artwork is seeded.
-- Admin template-kit configuration remains public by explicit MVP decision.
alter table public."ElementosKitsDisenosPlantillas" add column "qrDestinoPlantillaId" uuid;
alter table public."ElementosKitsDisenosPlantillas" add constraint "KitQR_destino_del_mismo_kit"
  foreign key ("kitId", "qrDestinoPlantillaId")
  references public."ElementosKitsDisenosPlantillas" ("kitId", "disenoPlantillaId")
  deferrable initially deferred;
alter table public."ElementosKitsDisenosPlantillas" add check ("qrDestinoPlantillaId" is distinct from "disenoPlantillaId");
alter table public."KitsDisenos"
  add column "kitDisenoPlantillaId" uuid references public."KitsDisenosPlantillas"(id) on delete set null,
  add column "origenSnapshot" jsonb,
  add column "solicitudId" uuid;
create unique index "KitsDisenos_solicitud_unique" on public."KitsDisenos" ("negocioId", "solicitudId") where "solicitudId" is not null;
alter table public."ElementosKitsDisenos" add column "elementoKitPlantillaId" uuid
  references public."ElementosKitsDisenosPlantillas"(id) on delete set null;
alter table public."Disenos" add column "solicitudPlantillaId" uuid;
create unique index "Disenos_solicitud_plantilla_unique" on public."Disenos" ("negocioId","solicitudPlantillaId")
  where "solicitudPlantillaId" is not null;

create function public."crearDisenoDesdePlantillaConSolicitud"(p_negocio_id uuid,p_plantilla_id uuid,p_solicitud_id uuid)
returns public."Disenos" language plpgsql security definer set search_path = pg_catalog as $$
declare creado public."Disenos"%rowtype;
begin
  if not public.puedeaccedernegocio(p_negocio_id) then raise exception 'No tienes acceso a este negocio.'; end if;
  if p_solicitud_id is null then raise exception 'Falta el identificador de solicitud.'; end if;
  perform pg_advisory_xact_lock(hashtextextended('diseno:' || p_negocio_id::text || p_solicitud_id::text,0));
  select * into creado from public."Disenos" where "negocioId" = p_negocio_id and "solicitudPlantillaId" = p_solicitud_id;
  if found then
    if creado."disenoPlantillaId" <> p_plantilla_id or creado.estado = 'DELETED' then raise exception 'La solicitud ya pertenece a otro diseño.'; end if;
    return creado;
  end if;
  creado := public."crearDisenoDesdePlantilla"(p_negocio_id,p_plantilla_id);
  update public."Disenos" set "solicitudPlantillaId" = p_solicitud_id where id = creado.id returning * into creado;
  return creado;
end;
$$;
revoke all on function public."crearDisenoDesdePlantillaConSolicitud"(uuid,uuid,uuid) from public, anon;
grant execute on function public."crearDisenoDesdePlantillaConSolicitud"(uuid,uuid,uuid) to authenticated;

create table public."DisenosCodigosQR" (
  id uuid primary key default public.generaruuid7(),
  "disenoId" uuid not null unique references public."Disenos"(id) on delete cascade,
  "destinoDisenoId" uuid not null references public."Disenos"(id) on delete restrict,
  "bloqueadoPorKit" boolean not null default false,
  "kitId" uuid references public."KitsDisenos"(id) on delete set null,
  "fechaCreacion" timestamptz not null default now(),
  "fechaActualizacion" timestamptz not null default now(),
  check ("disenoId" <> "destinoDisenoId")
);
create index "DisenosCodigosQR_destino_idx" on public."DisenosCodigosQR" ("destinoDisenoId");
alter table public."DisenosCodigosQR" enable row level security;
revoke all on public."DisenosCodigosQR" from public, anon, authenticated;
grant select on public."DisenosCodigosQR" to authenticated, anon;
create policy "QR del negocio" on public."DisenosCodigosQR" for select to authenticated using (
  exists (select 1 from public."Disenos" d where d.id = "disenoId" and public.puedeaccedernegocio(d."negocioId"))
);
create policy "QR de un diseno publico" on public."DisenosCodigosQR" for select to anon using (
  exists (select 1 from public."Disenos" d where d.id = "disenoId" and d.estado = 'ACTIVE' and d.modalidad in ('DIGITAL','BOTH'))
);

-- Visible QR slots, including legacy image bindings. No execution of document data.
create function public."capasQRDiseno"(p jsonb) returns table(id text)
language sql immutable set search_path = pg_catalog as $$
  with recursive capas(capa, visible) as (
    select value, coalesce(value->>'visible','true') <> 'false'
    from jsonb_array_elements(coalesce(p->'layers','[]'::jsonb))
    union all
    select child.value, parent.visible and coalesce(child.value->>'visible','true') <> 'false'
    from capas parent cross join lateral jsonb_array_elements(
      coalesce(parent.capa->'children',parent.capa->'layers',parent.capa#>'{itemTemplate,layers}','[]'::jsonb)
    ) child
  )
  select capa->>'id' from capas where visible and
    ((capa->>'type' = 'qrCode' and coalesce(capa->>'src','{{design.qrCode}}') ~ '^\{\{\s*design\.qrCode\s*\}\}$')
      or (capa->>'type' = 'image' and capa->>'src' ~ '^\{\{\s*design\.qrCode\s*\}\}$'));
$$;

create function public."guardarQRDiseno"(p_negocio_id uuid, p_diseno_id uuid, p_destino_id uuid)
returns uuid language plpgsql security definer set search_path = pg_catalog as $$
declare origen public."Disenos"%rowtype; destino public."Disenos"%rowtype;
begin
  if not public.puedeaccedernegocio(p_negocio_id) then raise exception 'No tienes acceso a este negocio.'; end if;
  select * into origen from public."Disenos" where id = p_diseno_id and "negocioId" = p_negocio_id and estado <> 'DELETED' for update;
  if not found then raise exception 'El diseño no está disponible.'; end if;
  if exists (select 1 from public."DisenosCodigosQR" where "disenoId" = p_diseno_id and "bloqueadoPorKit") then
    raise exception 'El QR está vinculado al diseño digital de su kit y no se puede cambiar.';
  end if;
  if not exists (select 1 from public."capasQRDiseno"(origen.documento)) then raise exception 'El diseño no tiene una capa QR visible.'; end if;
  select * into destino from public."Disenos" where id = p_destino_id and "negocioId" = p_negocio_id
    and id <> p_diseno_id and estado = 'ACTIVE' and modalidad in ('DIGITAL','BOTH') for share;
  if not found then raise exception 'Selecciona un diseño digital público de tu negocio.'; end if;
  insert into public."DisenosCodigosQR" ("disenoId","destinoDisenoId") values (p_diseno_id,p_destino_id)
    on conflict ("disenoId") do update set "destinoDisenoId" = excluded."destinoDisenoId", "fechaActualizacion" = clock_timestamp();
  return p_diseno_id;
end;
$$;
revoke all on function public."guardarQRDiseno"(uuid,uuid,uuid) from public, anon;
grant execute on function public."guardarQRDiseno"(uuid,uuid,uuid) to authenticated;

create function public."protegerVinculosQRDiseno"() returns trigger
language plpgsql security definer set search_path = pg_catalog as $$
begin
  if new."negocioId" <> old."negocioId" and exists (
    select 1 from public."DisenosCodigosQR" where "disenoId" = old.id or "destinoDisenoId" = old.id
  ) then raise exception 'No puedes trasladar un diseño con QR a otro negocio.'; end if;
  if (new.estado = 'DELETED' or new."codigoPublico" <> old."codigoPublico") and exists (
    select 1 from public."DisenosCodigosQR" where "destinoDisenoId" = old.id
  ) then raise exception 'Hay códigos QR vinculados a este diseño. No puedes eliminarlo ni cambiar su enlace público.'; end if;
  if new.documento is distinct from old.documento and exists (
    select 1 from public."DisenosCodigosQR" where "disenoId" = old.id and "bloqueadoPorKit"
  ) and exists (
    select id from public."capasQRDiseno"(old.documento)
    except select id from public."capasQRDiseno"(new.documento)
  ) then raise exception 'El QR obligatorio del kit debe permanecer visible y vinculado.'; end if;
  return new;
end;
$$;
revoke all on function public."protegerVinculosQRDiseno"() from public, anon, authenticated;
create trigger "ProtegerVinculosQR" before update on public."Disenos"
  for each row execute function public."protegerVinculosQRDiseno"();

-- New endpoint keeps the four-argument MVP endpoint compatible.
create function public."guardarKitDisenosPlantillasConQR"(
  p_id uuid, p_nombre text, p_descripcion text, p_plantillas uuid[], p_qr_destinos jsonb
) returns jsonb language plpgsql security definer set search_path = pg_catalog as $$
declare resultado jsonb; entrada record; origen public."DisenosPlantillas"%rowtype; destino public."DisenosPlantillas"%rowtype;
begin
  if jsonb_typeof(p_qr_destinos) is distinct from 'object' then raise exception 'Las reglas QR del kit no son válidas.'; end if;
  resultado := public."guardarKitDisenosPlantillas"(p_id,p_nombre,p_descripcion,p_plantillas);
  for entrada in select key,value from jsonb_each_text(p_qr_destinos) loop
    if not (entrada.key::uuid = any(p_plantillas)) or not (entrada.value::uuid = any(p_plantillas))
      or entrada.key::uuid = entrada.value::uuid then raise exception 'El QR debe apuntar a otro elemento del mismo kit.'; end if;
    select * into origen from public."DisenosPlantillas" where id = entrada.key::uuid;
    select * into destino from public."DisenosPlantillas" where id = entrada.value::uuid;
    if not exists (select 1 from public."capasQRDiseno"(origen.documento)) then raise exception 'La plantilla de origen no tiene una capa QR visible.'; end if;
    if destino.modalidad not in ('DIGITAL','BOTH') then raise exception 'El destino del QR debe ser una plantilla digital.'; end if;
    update public."ElementosKitsDisenosPlantillas" set "qrDestinoPlantillaId" = destino.id
      where "kitId" = (resultado->>'id')::uuid and "disenoPlantillaId" = origen.id;
  end loop;
  return (resultado - 'elementos') || jsonb_build_object('elementos', (
    select jsonb_agg(jsonb_build_object('disenoPlantillaId',"disenoPlantillaId",'orden',orden,'qrDestinoPlantillaId',"qrDestinoPlantillaId") order by orden)
    from public."ElementosKitsDisenosPlantillas" where "kitId" = (resultado->>'id')::uuid
  ));
end;
$$;
revoke all on function public."guardarKitDisenosPlantillasConQR"(uuid,text,text,uuid[],jsonb) from public;
grant execute on function public."guardarKitDisenosPlantillasConQR"(uuid,text,text,uuid[],jsonb) to anon, authenticated;

create function public."obtenerKitsPlantillasDisponibles"() returns jsonb
language sql stable security definer set search_path = pg_catalog as $$
  select coalesce(jsonb_agg(item order by item->>'fechaActualizacion' desc),'[]'::jsonb) from (
    select to_jsonb(k) || jsonb_build_object('elementos', (
      select jsonb_agg(jsonb_build_object('disenoPlantillaId',e."disenoPlantillaId",'orden',e.orden,'qrDestinoPlantillaId',e."qrDestinoPlantillaId") order by e.orden)
      from public."ElementosKitsDisenosPlantillas" e where e."kitId" = k.id
    )) item from public."KitsDisenosPlantillas" k
    where (select count(*) from public."ElementosKitsDisenosPlantillas" where "kitId" = k.id) >= 2
    and not exists (
      select 1 from public."ElementosKitsDisenosPlantillas" e join public."DisenosPlantillas" p on p.id = e."disenoPlantillaId"
      left join public."DisenosPlantillas" destino on destino.id = e."qrDestinoPlantillaId"
      where e."kitId" = k.id and (p.estado <> 'ACTIVE' or not p.publicada or p."documentoVistaPrevia" is null
        or (e."qrDestinoPlantillaId" is not null and
          (not exists (select 1 from public."capasQRDiseno"(p."documentoVistaPrevia"->'templateDocument'))
            or coalesce(destino."documentoVistaPrevia"#>>'{configuration,modality}','') not in ('DIGITAL','BOTH'))))
    )
  ) disponibles;
$$;
revoke all on function public."obtenerKitsPlantillasDisponibles"() from public, anon;
grant execute on function public."obtenerKitsPlantillasDisponibles"() to authenticated;

create function public."crearKitDisenosDesdePlantilla"(p_negocio_id uuid, p_kit_plantilla_id uuid, p_solicitud_id uuid)
returns uuid language plpgsql security definer set search_path = pg_catalog as $$
declare plantilla public."KitsDisenosPlantillas"%rowtype; elemento record; creado public."Disenos"%rowtype;
  kit_id uuid; mapa jsonb := '{}'::jsonb; snapshot jsonb;
begin
  if not public.puedeaccedernegocio(p_negocio_id) then raise exception 'No tienes acceso a este negocio.'; end if;
  if p_solicitud_id is null then raise exception 'Falta el identificador de solicitud del kit.'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_negocio_id::text || p_solicitud_id::text,0));
  select id into kit_id from public."KitsDisenos" where "negocioId" = p_negocio_id and "solicitudId" = p_solicitud_id;
  if found then
    if not exists (select 1 from public."KitsDisenos" where id = kit_id and "kitDisenoPlantillaId" = p_kit_plantilla_id) then
      raise exception 'La solicitud ya pertenece a otro kit.';
    end if;
    return kit_id;
  end if;
  select * into plantilla from public."KitsDisenosPlantillas" where id = p_kit_plantilla_id for update;
  if not found then raise exception 'El kit de plantillas no existe.'; end if;
  if not exists (select 1 from jsonb_array_elements(public."obtenerKitsPlantillasDisponibles"()) k where k->>'id' = plantilla.id::text) then
    raise exception 'Publica todas las plantillas y revisa las reglas QR antes de crear el kit.';
  end if;
  -- Freeze the source metadata/rules; edits to the catalog never unlock existing QRs.
  select jsonb_agg(to_jsonb(e) order by e.orden) into snapshot from public."ElementosKitsDisenosPlantillas" e where e."kitId" = plantilla.id;
  insert into public."KitsDisenos" ("negocioId",nombre,descripcion,estado,"kitDisenoPlantillaId","origenSnapshot","solicitudId")
    values (p_negocio_id,plantilla.nombre,plantilla.descripcion,'ACTIVE',plantilla.id,
      to_jsonb(plantilla) || jsonb_build_object('elementos',snapshot),p_solicitud_id) returning id into kit_id;
  for elemento in select * from public."ElementosKitsDisenosPlantillas" where "kitId" = plantilla.id order by orden loop
    creado := public."crearDisenoDesdePlantilla"(p_negocio_id,elemento."disenoPlantillaId");
    mapa := mapa || jsonb_build_object(elemento."disenoPlantillaId"::text,creado.id);
    insert into public."ElementosKitsDisenos" ("kitId","disenoId",orden,"elementoKitPlantillaId")
      values (kit_id,creado.id,elemento.orden,elemento.id);
  end loop;
  for elemento in select * from public."ElementosKitsDisenosPlantillas" where "kitId" = plantilla.id and "qrDestinoPlantillaId" is not null loop
    if not exists (select 1 from public."Disenos" where id = (mapa->>elemento."qrDestinoPlantillaId"::text)::uuid
      and estado = 'ACTIVE' and modalidad in ('DIGITAL','BOTH')) then raise exception 'El destino publicado del QR no es digital.'; end if;
    if not exists (select 1 from public."Disenos" d cross join lateral public."capasQRDiseno"(d.documento) q
      where d.id = (mapa->>elemento."disenoPlantillaId"::text)::uuid) then raise exception 'Publica la capa QR del hablador antes de crear el kit.'; end if;
    insert into public."DisenosCodigosQR" ("disenoId","destinoDisenoId","bloqueadoPorKit","kitId")
      values ((mapa->>elemento."disenoPlantillaId"::text)::uuid,(mapa->>elemento."qrDestinoPlantillaId"::text)::uuid,true,kit_id);
  end loop;
  return kit_id;
end;
$$;
revoke all on function public."crearKitDisenosDesdePlantilla"(uuid,uuid,uuid) from public, anon;
grant execute on function public."crearKitDisenosDesdePlantilla"(uuid,uuid,uuid) to authenticated;

-- Preserve the previous validator, including its OID/dependent constraints, and
-- validate TABLE_TENT before delegating all existing configuration checks.
do $migration$
declare definition text;
begin
  definition := pg_get_functiondef('public."validarConfiguracionExportacionPlantilla"(jsonb)'::regprocedure);
  definition := replace(definition, 'public."validarConfiguracionExportacionPlantilla"(', 'public."validarConfiguracionExportacionBaseV1"(');
  execute definition;
end;
$migration$;
revoke all on function public."validarConfiguracionExportacionBaseV1"(jsonb) from public;
grant execute on function public."validarConfiguracionExportacionBaseV1"(jsonb) to anon, authenticated;
create or replace function public."validarConfiguracionExportacionPlantilla"(p jsonb) returns boolean
language plpgsql immutable set search_path = pg_catalog as $$
declare tent jsonb; field jsonb; key text; normalized jsonb; layouts jsonb;
begin
  normalized := p;
  if p#>'{print,layouts}' ? 'TABLE_TENT' or p#>'{print,tableTent}' is not null then
    tent := p#>'{print,tableTent}';
    if jsonb_typeof(tent) is distinct from 'object'
      or not (p#>'{print,shapes}' ? 'RECTANGLE') or not (p#>'{print,orientations}' ? 'ORIGINAL')
      or coalesce(tent->>'foldMarks','') not in ('OFF','OPTIONAL','REQUIRED') then return false; end if;
    foreach key in array array['base','glueTab'] loop
      field := tent->key;
      if jsonb_typeof(field) is distinct from 'object'
        or jsonb_typeof(field->'min') is distinct from 'number' or jsonb_typeof(field->'max') is distinct from 'number'
        or jsonb_typeof(field->'value') is distinct from 'number' or jsonb_typeof(field->'allowCustom') is distinct from 'boolean'
        or (field->>'min')::numeric < 1 or (field->>'max')::numeric > 500
        or (field->>'value')::numeric not between (field->>'min')::numeric and (field->>'max')::numeric then return false; end if;
    end loop;
    if not public."validarListaExportacion"(p#>'{print,layouts}','["SINGLE_PAGE","REPEATED_GRID","PAGINATED","TABLE_TENT"]') then return false; end if;
    select jsonb_agg(distinct case when value = '"TABLE_TENT"'::jsonb then '"SINGLE_PAGE"'::jsonb else value end)
      into layouts from jsonb_array_elements(p#>'{print,layouts}');
    normalized := jsonb_set(p,'{print,layouts}',layouts);
  end if;
  return public."validarConfiguracionExportacionBaseV1"(normalized);
exception when others then return false;
end;
$$;
