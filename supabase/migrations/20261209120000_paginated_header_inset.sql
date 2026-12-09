-- Forward-only, optional header setting. Existing pagination uses edge-aligned artwork.
-- Keep the previously applied pagination migration immutable.
create function public."validarMargenEncabezadoPaginado"(p jsonb)
returns boolean language sql immutable set search_path = public as $$
  select case when coalesce(p->'pagination' ? 'headerInset', false)
    then jsonb_typeof(p#>'{pagination,headerInset}') = 'boolean'
    else true end;
$$;

alter table public."DisenosPlantillasExportacionConfiguracion"
  add constraint "Exportacion_encabezado_margen_valido"
  check (public."validarMargenEncabezadoPaginado"(configuracion));

alter table public."DisenosPlantillas"
  add constraint "Plantilla_encabezado_margen_valido"
  check (public."validarMargenEncabezadoPaginado"("documentoVistaPrevia"#>'{configuration,exportConfiguration}'));
