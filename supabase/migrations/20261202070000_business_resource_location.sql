do $$
begin
  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'RecursosVisualesNegocios'
      and column_name = 'rutaStorage'
  ) then
    alter table public."RecursosVisualesNegocios"
      rename column "rutaStorage" to "ubicacionRecurso";
  elsif not exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'RecursosVisualesNegocios'
      and column_name = 'ubicacionRecurso'
  ) then
    alter table public."RecursosVisualesNegocios"
      add column "ubicacionRecurso" text;
  end if;
end
$$;
