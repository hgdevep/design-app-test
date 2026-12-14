-- Preserve historical totals: their delivery source cannot be reconstructed.
alter table public."EstadisticasDisenos"
  add column "visualizacionesApp" bigint not null default 0 check ("visualizacionesApp" >= 0),
  add column "visualizacionesQR" bigint not null default 0 check ("visualizacionesQR" >= 0),
  add column "visualizacionesDirectas" bigint not null default 0 check ("visualizacionesDirectas" >= 0);

alter table public."EventosDisenos"
  add column origen text not null default 'UNKNOWN'
    check (origen in ('APP', 'QR', 'DIRECT', 'UNKNOWN'));
alter table public."EventosDisenos" alter column origen set default 'DIRECT';

-- Clients append events under the existing public-design INSERT policy.
-- Aggregates are derived server-side, never read/modified/written by visitors.
create function public."acumularEventoDiseno"() returns trigger
language plpgsql security definer set search_path = pg_catalog
as $$
begin
  insert into public."EstadisticasDisenos" as stats (
    "disenoId", "visualizacionesTotal", "visitantesUnicos", "clicsTotal",
    "compartidosTotal", "descargasTotal", "visualizacionesApp", "visualizacionesQR",
    "visualizacionesDirectas", "ultimaVisualizacion", "fechaActualizacion"
  ) values (
    NEW."disenoId",
    case when NEW.tipo = 'VIEW' then 1 else 0 end,
    case when NEW.tipo = 'VIEW' then 1 else 0 end,
    case when NEW.tipo = 'CTA_CLICK' then 1 else 0 end,
    case when NEW.tipo = 'SHARE' then 1 else 0 end,
    case when NEW.tipo = 'DOWNLOAD' then 1 else 0 end,
    case when NEW.tipo = 'VIEW' and NEW.origen = 'APP' then 1 else 0 end,
    case when NEW.tipo = 'VIEW' and NEW.origen = 'QR' then 1 else 0 end,
    case when NEW.tipo = 'VIEW' and NEW.origen = 'DIRECT' then 1 else 0 end,
    case when NEW.tipo = 'VIEW' then NEW."fechaCreacion" else null end,
    statement_timestamp()
  )
  on conflict ("disenoId") do update set
    "visualizacionesTotal" = stats."visualizacionesTotal" + excluded."visualizacionesTotal",
    "visitantesUnicos" = stats."visitantesUnicos" + excluded."visitantesUnicos",
    "clicsTotal" = stats."clicsTotal" + excluded."clicsTotal",
    "compartidosTotal" = stats."compartidosTotal" + excluded."compartidosTotal",
    "descargasTotal" = stats."descargasTotal" + excluded."descargasTotal",
    "visualizacionesApp" = stats."visualizacionesApp" + excluded."visualizacionesApp",
    "visualizacionesQR" = stats."visualizacionesQR" + excluded."visualizacionesQR",
    "visualizacionesDirectas" = stats."visualizacionesDirectas" + excluded."visualizacionesDirectas",
    "ultimaVisualizacion" = greatest(stats."ultimaVisualizacion", excluded."ultimaVisualizacion"),
    "fechaActualizacion" = excluded."fechaActualizacion";
  return NEW;
end;
$$;
revoke all on function public."acumularEventoDiseno"() from public, anon, authenticated;
create trigger "EventosDisenos_acumular" after insert on public."EventosDisenos"
for each row execute function public."acumularEventoDiseno"();

revoke update on public."EstadisticasDisenos" from anon, authenticated;

comment on column public."EventosDisenos".origen is
  'APP: shared=app (legacy true); QR: shared=qr; DIRECT: no recognized source; UNKNOWN: historical.';
comment on column public."EstadisticasDisenos"."visualizacionesApp" is
  'Views received through app-shared/copied links since source tracking started.';
comment on column public."EstadisticasDisenos"."visualizacionesQR" is
  'Views received through QR-tagged links, not verified physical scans.';
comment on column public."EstadisticasDisenos"."visualizacionesDirectas" is
  'Views without a recognized source since source tracking started.';
notify pgrst, 'reload schema';
