create function public."obtenerClientePedido"(p_codigo text, p_cedula text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  cliente public."Clientes";
begin
  if p_cedula is null or p_cedula !~ '^[0-9]{5,12}$' then
    raise exception 'Ingresa una cédula válida de 5 a 12 dígitos.';
  end if;
  if not exists (
    select 1 from public."Disenos"
    where "codigoPublico" = p_codigo
      and estado = 'ACTIVE'
      and modalidad in ('DIGITAL', 'BOTH')
      and "solicitarPedidos"
      and "tieneInventario"
  ) then
    raise exception 'Este diseño no admite pedidos.';
  end if;
  select * into cliente
  from public."Clientes"
  where cedula = p_cedula and estado = 'ACTIVE';
  return jsonb_build_object(
    'exists', found,
    'name', case when found then cliente."nombresApellidos" else null end
  );
end;
$$;

revoke all on function public."obtenerClientePedido"(text, text) from public;
grant execute on function public."obtenerClientePedido"(text, text) to anon;
