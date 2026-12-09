-- Additive capabilities only. No automatic changes to layouts, templates, or business snapshots.
create or replace function public."validarConfiguracionExportacionPlantilla"(p jsonb)
returns boolean language plpgsql immutable set search_path = public as $$
declare v_print jsonb; v_image jsonb; pg jsonb; s jsonb; field text; ids text[];
begin
  if jsonb_typeof(p) is distinct from 'object' or p->'version' is distinct from '1'::jsonb
    or not (p ?& array['print','image','social'])
    or jsonb_typeof(p->'social') is distinct from 'object'
    or jsonb_typeof(p#>'{social,story}') is distinct from 'boolean'
    or jsonb_typeof(p#>'{social,post}') is distinct from 'boolean' then return false; end if;
  v_print := p->'print'; v_image := p->'image';
  if v_print <> 'null'::jsonb then
    if jsonb_typeof(v_print) <> 'object'
      or not public."validarListaExportacion"(v_print->'layouts', '["SINGLE_PAGE","REPEATED_GRID","PAGINATED"]')
      or not public."validarListaExportacion"(v_print->'orientations', '["ORIGINAL","PORTRAIT","LANDSCAPE"]')
      or not public."validarListaExportacion"(v_print->'shapes', '["RECTANGLE","SQUARE","CIRCLE","ROUNDED"]')
      or not public."validarOpcionesTamanosExportacion"(v_print->'sizes', 2000, false)
      or coalesce(v_print->>'cropMarks','') not in ('OFF','OPTIONAL','REQUIRED')
      or jsonb_typeof(v_print->'sheet') is distinct from 'object'
      or not public."validarTamanosExportacion"(v_print#>'{sheet,sizes}', 10, 2000, false, false)
      then return false; end if;
    foreach field in array array['bleedMm','safeZoneMm','rasterDpi'] loop
      if jsonb_typeof(v_print->field) is distinct from 'number' then return false; end if;
    end loop;
    if (v_print->>'bleedMm')::numeric not between 0 and 20
      or (v_print->>'safeZoneMm')::numeric not between 0 and 50
      or (v_print->>'rasterDpi')::numeric not between 72 and 1200
      or mod((v_print->>'rasterDpi')::numeric,1) <> 0 then return false; end if;
    foreach field in array array['marginMm','gapMm'] loop
      if jsonb_typeof(v_print->'sheet'->field) is distinct from 'number'
        or (v_print->'sheet'->>field)::numeric not between 0 and 100 then return false; end if;
    end loop;
    for s in select value from jsonb_array_elements(v_print#>'{sizes,presets}') loop
      if (v_print->>'safeZoneMm')::numeric * 2 >= least((s->>'width')::numeric, (s->>'height')::numeric) then return false; end if;
      if not (v_print->'shapes' ?| array['RECTANGLE','ROUNDED'])
        and (s->>'width')::numeric <> (s->>'height')::numeric then return false; end if;
    end loop;
    if v_print->'layouts' ? 'PAGINATED' and not (p ? 'pagination') then return false; end if;
    if v_print->'layouts' ? 'PAGINATED' and not (v_print->'shapes' ? 'RECTANGLE') then return false; end if;
  end if;
  if v_image <> 'null'::jsonb then
    if jsonb_typeof(v_image) <> 'object'
      or not public."validarListaExportacion"(v_image->'formats', '["PNG","JPG","WEBP"]')
      or not public."validarOpcionesTamanosExportacion"(v_image->'sizes', 8192, true) then return false; end if;
  end if;
  if p ? 'pagination' then
    pg := p->'pagination';
    if jsonb_typeof(pg) is distinct from 'object'
      or jsonb_typeof(pg->'contentLayerId') is distinct from 'string'
      or length(pg->>'contentLayerId') not between 1 and 160 then return false; end if;
    ids := array[pg->>'contentLayerId'];
    foreach field in array array['headerLayerIds','footerLayerIds'] loop
      if jsonb_typeof(pg->field) is distinct from 'array' or jsonb_array_length(pg->field) > 100 then return false; end if;
      for s in select value from jsonb_array_elements(pg->field) loop
        if jsonb_typeof(s) <> 'string' or length(s#>>'{}') not between 1 and 160 or (s#>>'{}') = any(ids) then return false; end if;
        ids := array_append(ids, s#>>'{}');
      end loop;
    end loop;
    foreach field in array array['repeatHeader','repeatFooter','image','social'] loop
      if jsonb_typeof(pg->field) is distinct from 'boolean' then return false; end if;
    end loop;
    foreach field in array array['marginMm','marginPx'] loop
      if jsonb_typeof(pg->field) is distinct from 'number' then return false; end if;
    end loop;
    if (pg->>'marginMm')::numeric not between 0 and 100 or (pg->>'marginPx')::numeric not between 0 and 1000 then return false; end if;
  end if;
  return true;
exception when others then return false;
end;
$$;
