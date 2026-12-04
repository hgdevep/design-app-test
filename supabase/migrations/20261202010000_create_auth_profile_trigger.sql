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

drop trigger if exists al_crear_usuario_crear_datos_iniciales on auth.users;

create trigger al_crear_usuario_crear_datos_iniciales
  after insert on auth.users
  for each row
  execute function public.crearDatosInicialesUsuario();
