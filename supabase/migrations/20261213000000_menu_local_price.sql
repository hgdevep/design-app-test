-- One-time, targeted upgrade of the fast-food menu and its business copies.
-- Never replace whole documents with the template: account customizations win.
-- This helper exists only in the migration connection, not as a public RPC.
create or replace function pg_temp.menu_local_price_node(node jsonb)
returns jsonb language plpgsql as $$
declare
  result jsonb := node;
  entry record;
  child jsonb;
  price jsonb;
  local_price jsonb;
  placement jsonb;
begin
  if jsonb_typeof(node) = 'array' then
    result := '[]'::jsonb;
    for child in select value from jsonb_array_elements(node) loop
      result := result || jsonb_build_array(pg_temp.menu_local_price_node(child));
    end loop;
  elsif jsonb_typeof(node) = 'object' then
    if node->>'id' = 'product-price' and node->>'type' = 'text'
      and node->>'text' ~ '^\{\{\s*product\.price\s*\}\}$' then
      -- Put placement on the new column once, retaining the original price ID.
      select coalesce(jsonb_object_agg(key, value), '{}'::jsonb) into placement
      from jsonb_each(node)
      where key in ('x','y','rotation','scaleX','scaleY','positionOffsetX','positionOffsetY','visible','locked');
      price := (node - array['rotation','scaleX','scaleY','positionOffsetX','positionOffsetY'])
        || '{"x":0,"y":0}'::jsonb;
      local_price := (price - array['name','formatter','productSlot'])
        || jsonb_build_object(
          'id', 'product-price-local', 'name', 'Precio en Bs.',
          'text', '{{product.priceLocal}}', 'height', 'auto', 'hideIfEmpty', true,
          'fontSize', round(coalesce((node->>'fontSize')::numeric, 42) * 0.55, 2)
        );
      return placement || jsonb_build_object(
        'id', 'product-prices', 'name', 'Precios', 'type', 'group',
        'x', coalesce(node->'x', '0'::jsonb), 'y', coalesce(node->'y', '0'::jsonb),
        'width', coalesce(node->'width', '190'::jsonb), 'height', 'auto',
        'layout', 'flow', 'direction', 'vertical', 'gap', 4,
        'children', jsonb_build_array(price, local_price)
      );
    end if;
    -- Handles both canonical children and legacy itemTemplate.layers.
    for entry in select key, value from jsonb_each(node) loop
      if jsonb_typeof(entry.value) in ('object','array') then
        result := jsonb_set(result, array[entry.key], pg_temp.menu_local_price_node(entry.value));
      end if;
    end loop;
  end if;
  return result;
end;
$$;

create or replace function pg_temp.menu_local_price_document(document jsonb)
returns jsonb language plpgsql as $$
begin
  -- An already authored local price is authoritative, including its styling.
  if document is null or document::text ~ '\{\{\s*product\.priceLocal\s*\}\}' then
    return document;
  end if;
  return pg_temp.menu_local_price_node(document);
end;
$$;

do $$
declare
  target uuid := '01a25699-75a0-7592-b78e-970f28857b7f';
  row record;
  document jsonb;
  preview jsonb;
begin
  for row in select * from public."DisenosPlantillas" where id = target for update loop
    document := pg_temp.menu_local_price_document(row.documento);
    preview := row."documentoVistaPrevia";
    if jsonb_typeof(preview->'templateDocument') = 'object' then
      preview := jsonb_set(preview, '{templateDocument}',
        pg_temp.menu_local_price_document(preview->'templateDocument'));
    end if;
    if document is distinct from row.documento or preview is distinct from row."documentoVistaPrevia" then
      update public."DisenosPlantillas"
      set documento = document, "documentoVistaPrevia" = preview,
          revision = revision + 1, "fechaActualizacion" = now()
      where id = row.id;
    end if;
  end loop;

  for row in select * from public."Disenos" where "disenoPlantillaId" = target for update loop
    document := pg_temp.menu_local_price_document(row.documento);
    preview := row."documentoVistaPrevia";
    if jsonb_typeof(preview->'templateDocument') = 'object' then
      preview := jsonb_set(preview, '{templateDocument}',
        pg_temp.menu_local_price_document(preview->'templateDocument'));
    end if;
    if document is distinct from row.documento or preview is distinct from row."documentoVistaPrevia" then
      update public."Disenos"
      set documento = document, "documentoVistaPrevia" = preview, "fechaActualizacion" = now()
      where id = row.id;
    end if;
  end loop;
  -- Resolved preview artwork, sample data, inventory, branding, switches and
  -- historical versions/files remain unchanged. New designs copy the upgraded
  -- published templateDocument through the existing creation function.
end;
$$;

drop function pg_temp.menu_local_price_document(jsonb);
drop function pg_temp.menu_local_price_node(jsonb);
