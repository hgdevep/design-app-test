-- A public design resolves logo metatags from the business, never from demo data.
-- Only active logos belonging to a published digital business are public.
grant select on public."RecursosVisualesNegocios" to anon;

create policy "Logos activos de diseños públicos son visibles"
  on public."RecursosVisualesNegocios"
  for select to anon
  using (
    tipo = 'LOGO' and estado = 'ACTIVE'
    and exists (
      select 1 from public."Disenos" diseno
      where diseno."negocioId" = "RecursosVisualesNegocios"."negocioId"
        and diseno.estado = 'ACTIVE'
        and diseno.modalidad in ('DIGITAL', 'BOTH')
    )
  );
