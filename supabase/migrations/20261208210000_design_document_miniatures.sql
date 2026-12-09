alter table public."Disenos"
  add column if not exists "documentoMiniaturas" jsonb not null default '{}'::jsonb;

comment on column public."Disenos"."documentoMiniaturas" is
  'Generated JSON TemplateDocument previews for design list surfaces: nineTen, square, small and story.';

update public."Disenos"
set "documentoMiniaturas" = '{}'::jsonb
where jsonb_typeof("documentoMiniaturas") = 'object'
  and exists (
    select 1
    from jsonb_each("documentoMiniaturas") as entry
    where jsonb_typeof(entry.value) = 'string'
  );
