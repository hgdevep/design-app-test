drop function if exists public.correoUsuarioExiste(text);

revoke select on table public."MiembrosNegocios" from anon;
grant select ("id", "correo") on table public."MiembrosNegocios" to anon;

create policy "Anonimo puede comprobar correo de miembro"
  on public."MiembrosNegocios"
  for select
  to anon
  using (true);
