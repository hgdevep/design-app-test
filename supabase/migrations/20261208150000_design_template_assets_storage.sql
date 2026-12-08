-- Public internal editor: anonymous uploads are intentionally scoped to this
-- dedicated bucket. No write access is granted to business storage.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'design-template-assets', 'design-template-assets', true, 5242880,
  array['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "design_template_assets_read" on storage.objects;
create policy "design_template_assets_read"
  on storage.objects for select to anon, authenticated
  using (bucket_id = 'design-template-assets');

drop policy if exists "design_template_assets_insert" on storage.objects;
create policy "design_template_assets_insert"
  on storage.objects for insert to anon, authenticated
  with check (
    bucket_id = 'design-template-assets'
    and (storage.foldername(name))[1] = 'images'
  );
