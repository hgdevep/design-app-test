-- Disposable plain PostgreSQL ONLY: never connect this fixture to Supabase.
do $$
begin
  if exists (select 1 from pg_namespace where nspname in ('auth','storage'))
    or exists (select 1 from pg_tables where schemaname = 'public') then
    raise exception 'Tests require an empty disposable PostgreSQL database.';
  end if;
end;
$$;
create role anon;
create role authenticated;
create schema auth;
create table auth.users (id uuid primary key, email text, phone text, raw_user_meta_data jsonb);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
$$;
create schema storage;
create table storage.buckets (
  id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]
);
create table storage.objects (
  id uuid primary key default gen_random_uuid(), bucket_id text, name text
);
create function storage.foldername(text) returns text[] language sql immutable as $$
  select (string_to_array($1, '/'))[1:array_length(string_to_array($1, '/'), 1)-1];
$$;
alter table storage.objects enable row level security;
grant usage on schema public, auth, storage to anon, authenticated;
grant select, insert, update, delete on storage.objects to anon, authenticated;
-- Simulate Supabase's permissive default ACLs; the baseline must replace them.
alter default privileges in schema public grant all on tables to anon, authenticated;
\ir ../../supabase/migrations/20261210000000_initial_schema.sql
