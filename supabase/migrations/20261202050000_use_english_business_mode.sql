alter table public."Negocios"
  drop constraint if exists "Negocios_modoComercial_check";

update public."Negocios"
set "modoComercial" = case "modoComercial"
  when 'FISICO' then 'PHYSICAL'
  when 'FISICO_Y_VIRTUAL' then 'PHYSICAL_AND_VIRTUAL'
  else "modoComercial"
end;

alter table public."Negocios"
  alter column "modoComercial" set default 'PHYSICAL';

alter table public."Negocios"
  add constraint "Negocios_modoComercial_check"
  check ("modoComercial" in ('PHYSICAL', 'VIRTUAL', 'PHYSICAL_AND_VIRTUAL'));

create or replace function public.crearDatosInicialesUsuario()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  idUsuario uuid;
  idMiembro uuid;
  idNegocio uuid;
  nombreUsuario text;
begin
  nombreUsuario := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'nombre'), ''),
    nullif(split_part(coalesce(new.email, new.phone, 'Usuario'), '@', 1), ''),
    'Usuario'
  );

  insert into public."Usuarios" (
    "authUserId", "correo", "telefono", "estado", "nombre"
  )
  values (
    new.id, new.email, new.phone, 'ACTIVE', nombreUsuario
  )
  returning "id" into idUsuario;

  insert into public."MiembrosNegocios" (
    "correo", "telefono", "estado", "nombre", "usuarioId"
  )
  values (
    new.email, new.phone, 'ACTIVE', nombreUsuario, idUsuario
  )
  returning "id" into idMiembro;

  insert into public."Negocios" (
    "nombre", "actividadComercial"
  )
  values (
    nombreUsuario || ' Negocio', 'Por definir'
  )
  returning "id" into idNegocio;

  insert into public."RelacionNegociosMiembros" (
    "miembroNegocioId", "negocioId"
  )
  values (
    idMiembro, idNegocio
  );

  return new;
end;
$$;
