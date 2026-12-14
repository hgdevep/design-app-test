-- Live app: stable public identifiers. Do not regenerate on rename.
alter table public."Negocios" add column slug text;

create function public."asignarSlugNegocio"() returns trigger
language plpgsql security definer set search_path = pg_catalog
as $$
declare
  base text;
  candidate text;
  suffix integer := 1;
begin
  if TG_OP = 'UPDATE' and OLD.slug is not null then
    NEW.slug := OLD.slug;
    return NEW;
  end if;
  base := left(regexp_replace(
    lower(translate(coalesce(NEW.nombre, ''),
      'áàäâãåéèëêíìïîóòöôõúùüûñçýÿÁÀÄÂÃÅÉÈËÊÍÌÏÎÓÒÖÔÕÚÙÜÛÑÇÝŸ',
      'aaaaaaeeeeiiiiooooouuuuncyyaaaaaaeeeeiiiiooooouuuuncyy')),
    '[^a-z0-9]', '', 'g'), 48);
  if base = '' then base := 'negocio'; end if;
  -- One lock also covers collisions between e.g. "Cris papas02" and the
  -- second "Cris papas". The unique constraint is the final safeguard.
  perform pg_advisory_xact_lock(14122026, 5174);
  candidate := base;
  while exists (select 1 from public."Negocios" n where n.slug = candidate and n.id <> NEW.id) loop
    suffix := suffix + 1;
    candidate := base || case when suffix < 10 then '0' else '' end || suffix::text;
  end loop;
  NEW.slug := candidate;
  return NEW;
end;
$$;
revoke all on function public."asignarSlugNegocio"() from public, anon, authenticated;

create trigger "Negocios_asignar_slug" before insert or update on public."Negocios"
for each row execute function public."asignarSlugNegocio"();

-- Deterministic backfill, including businesses without any public design.
do $$
declare business record;
begin
  for business in select id from public."Negocios" order by "fechaRegistro", id loop
    update public."Negocios" set slug = null where id = business.id;
  end loop;
end;
$$;

alter table public."Negocios"
  alter column slug set not null,
  add constraint "Negocios_slug_format" check (slug ~ '^[a-z0-9]+$'),
  add constraint "Negocios_slug_key" unique (slug);

comment on column public."Negocios".slug is
  'Stable lowercase alphanumeric public slug; duplicate names receive 02, 03, ...';
notify pgrst, 'reload schema';
