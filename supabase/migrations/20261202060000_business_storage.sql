alter table public."RecursosVisualesNegocios"
  add column if not exists "rutaStorage" text;

create unique index if not exists "RecursosVisualesNegocios_logo_principal_unique"
  on public."RecursosVisualesNegocios" ("negocioId")
  where "tipo" = 'LOGO' and "esPrincipal" = true;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'business-assets',
  'business-assets',
  true,
  5242880,
  array['image/png', 'image/jpeg', 'image/svg+xml']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

create policy "Recursos de negocio visibles"
  on storage.objects for select
  to public
  using (bucket_id = 'business-assets');

create policy "Miembros suben recursos de negocio"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'business-assets'
    and (storage.foldername(name))[1]::uuid in (
      select negocio."id"
      from public."Negocios" negocio
      where public.puedeAccederNegocio(negocio."id")
    )
  );

create policy "Miembros actualizan recursos de negocio"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'business-assets'
    and (storage.foldername(name))[1]::uuid in (
      select negocio."id"
      from public."Negocios" negocio
      where public.puedeAccederNegocio(negocio."id")
    )
  )
  with check (
    bucket_id = 'business-assets'
    and (storage.foldername(name))[1]::uuid in (
      select negocio."id"
      from public."Negocios" negocio
      where public.puedeAccederNegocio(negocio."id")
    )
  );

create policy "Miembros eliminan recursos de negocio"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'business-assets'
    and (storage.foldername(name))[1]::uuid in (
      select negocio."id"
      from public."Negocios" negocio
      where public.puedeAccederNegocio(negocio."id")
    )
  );
