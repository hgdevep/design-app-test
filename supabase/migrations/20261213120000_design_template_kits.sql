-- Internal AdminEditor MVP: public reads and a narrowly scoped atomic save.
-- This is NOT admin authorization. Restrict the editor/API before production.
create table public."KitsDisenosPlantillas" (
  id uuid primary key default public.generaruuid7(),
  nombre text not null check (length(btrim(nombre)) between 1 and 180),
  descripcion text not null default '' check (length(descripcion) <= 2000),
  "fechaCreacion" timestamptz not null default now(),
  "fechaActualizacion" timestamptz not null default now()
);

create table public."ElementosKitsDisenosPlantillas" (
  id uuid primary key default public.generaruuid7(),
  "kitId" uuid not null references public."KitsDisenosPlantillas"(id) on delete cascade,
  "disenoPlantillaId" uuid not null references public."DisenosPlantillas"(id) on delete restrict,
  orden integer not null check (orden between 0 and 99),
  unique ("kitId", "disenoPlantillaId"),
  unique ("kitId", orden)
);
create index "KitsDisenosPlantillas_actualizacion_idx"
  on public."KitsDisenosPlantillas" ("fechaActualizacion" desc, id);
create index "ElementosKitsDisenosPlantillas_plantilla_idx"
  on public."ElementosKitsDisenosPlantillas" ("disenoPlantillaId");

alter table public."KitsDisenosPlantillas" enable row level security;
alter table public."ElementosKitsDisenosPlantillas" enable row level security;
create policy "Lectura catalogo kits plantillas MVP" on public."KitsDisenosPlantillas"
  for select to anon, authenticated using (true);
create policy "Lectura elementos kits plantillas MVP" on public."ElementosKitsDisenosPlantillas"
  for select to anon, authenticated using (true);
revoke all on public."KitsDisenosPlantillas", public."ElementosKitsDisenosPlantillas" from public, anon, authenticated;
grant select on public."KitsDisenosPlantillas", public."ElementosKitsDisenosPlantillas" to anon, authenticated;

-- No direct client DML: a kit always has 2–100 distinct, active templates.
-- Lock the kit before replacing its members to serialize concurrent edits.
create function public."guardarKitDisenosPlantillas"(
  p_id uuid, p_nombre text, p_descripcion text, p_plantillas uuid[]
) returns jsonb
language plpgsql security definer set search_path = pg_catalog
as $$
declare
  v_kit public."KitsDisenosPlantillas"%rowtype;
  v_elementos jsonb;
begin
  if p_nombre is null or length(btrim(p_nombre)) not between 1 and 180 then
    raise exception 'Escribe un nombre para el kit de hasta 180 caracteres.';
  end if;
  if p_descripcion is null or length(btrim(p_descripcion)) > 2000 then
    raise exception 'La descripción admite hasta 2000 caracteres.';
  end if;
  if p_plantillas is null or cardinality(p_plantillas) not between 2 and 100
    or array_ndims(p_plantillas) <> 1 then
    raise exception 'Selecciona entre 2 y 100 plantillas para el kit.';
  end if;
  if exists (select 1 from unnest(p_plantillas) id where id is null)
    or (select count(distinct id) from unnest(p_plantillas) id) <> cardinality(p_plantillas) then
    raise exception 'No puedes repetir una plantilla dentro del kit.';
  end if;

  if p_id is not null then
    select * into v_kit from public."KitsDisenosPlantillas" where id = p_id for update;
    if not found then raise exception 'El kit no existe o fue eliminado.'; end if;
  end if;
  -- Prevent a template from being deleted/deactivated while it is being linked.
  perform id from public."DisenosPlantillas"
    where id = any(p_plantillas) and estado = 'ACTIVE' order by id for share;
  if (select count(*) from public."DisenosPlantillas"
    where id = any(p_plantillas) and estado = 'ACTIVE') <> cardinality(p_plantillas) then
    raise exception 'Una plantilla ya no está disponible. Actualiza el catálogo y revisa la selección.';
  end if;

  if p_id is null then
    insert into public."KitsDisenosPlantillas" (nombre, descripcion)
      values (btrim(p_nombre), btrim(p_descripcion)) returning * into v_kit;
  else
    update public."KitsDisenosPlantillas" set nombre = btrim(p_nombre),
      descripcion = btrim(p_descripcion), "fechaActualizacion" = clock_timestamp()
      where id = p_id returning * into v_kit;
    delete from public."ElementosKitsDisenosPlantillas" where "kitId" = v_kit.id;
  end if;
  insert into public."ElementosKitsDisenosPlantillas" ("kitId", "disenoPlantillaId", orden)
    select v_kit.id, id, (position - 1)::integer
    from unnest(p_plantillas) with ordinality as items(id, position);
  select jsonb_agg(jsonb_build_object('disenoPlantillaId', "disenoPlantillaId", 'orden', orden) order by orden)
    into v_elementos from public."ElementosKitsDisenosPlantillas" where "kitId" = v_kit.id;
  return to_jsonb(v_kit) || jsonb_build_object('elementos', v_elementos);
end;
$$;
revoke all on function public."guardarKitDisenosPlantillas"(uuid, text, text, uuid[]) from public;
grant execute on function public."guardarKitDisenosPlantillas"(uuid, text, text, uuid[]) to anon, authenticated;
