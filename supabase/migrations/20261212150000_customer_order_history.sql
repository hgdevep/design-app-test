-- Public read of only the requesting customer's orders for the current business/design.
create function public."obtenerPedidosCliente"(p_codigo text, p_cedula text)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  d public."Disenos";
begin
  if p_cedula is null or p_cedula !~ '^[0-9]{5,12}$' then
    raise exception 'Ingresa una cédula válida de 5 a 12 dígitos.';
  end if;
  select * into d
  from public."Disenos"
  where "codigoPublico" = p_codigo
    and estado = 'ACTIVE'
    and modalidad in ('DIGITAL', 'BOTH')
    and "solicitarPedidos";
  if not found then
    raise exception 'Este diseño no admite pedidos.';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', p.id,
      'number', p.numero,
      'customerName', p."clienteNombre",
      'customerIdentification', p."clienteCedula",
      'createdAt', p."fechaRegistro",
      'status', p.estado,
      'totals', p.totales,
      'lines', coalesce((
        select jsonb_agg(jsonb_build_object(
          'name', pd.nombre,
          'quantity', pd.cantidad
        ) order by pd.orden, pd.id)
        from public."PedidosDetalle" pd
        where pd."pedidoId" = p.id
      ), '[]'::jsonb)
    ) order by p."fechaRegistro" desc, p.id desc)
    from public."Pedidos" p
    where p."negocioId" = d."negocioId"
      and p."disenoId" = d.id
      and p."clienteCedula" = p_cedula
  ), '[]'::jsonb);
end;
$$;

revoke all on function public."obtenerPedidosCliente"(text, text) from public;
grant execute on function public."obtenerPedidosCliente"(text, text) to anon;
