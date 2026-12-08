-- The unauthenticated internal editor needs the existing font catalog to
-- preview typography. This exposes metadata and variants only; it does not
-- grant write access.
grant select on public."FuentesTipograficas" to anon;
grant select on public."VariantesFuentes" to anon;

create policy "Editor anonimo consulta fuentes activas"
  on public."FuentesTipograficas" for select to anon
  using ("estado" = 'ACTIVE' and "proveedor" = 'GOOGLE');

create policy "Editor anonimo consulta variantes de fuentes"
  on public."VariantesFuentes" for select to anon
  using (
    exists (
      select 1 from public."FuentesTipograficas" fuente
      where fuente."id" = "fuenteId"
        and fuente."estado" = 'ACTIVE'
        and fuente."proveedor" = 'GOOGLE'
    )
  );
