import type { SupabaseClient } from '@supabase/supabase-js'
import { supabase } from '@/data/config/supabase/SupabaseConfig'
import type { OrderRepository } from '@/data/repositories/OrderRepository'
import type { CustomerLookup, CustomerOrderSummary, RequestOrderInput } from '@/data/entities/Order'
import { OrderMapper, type OrderSupabaseRow } from '@/data/mappers/supabase/OrderMapper'

const orderSelect = '*, detalle:PedidosDetalle(*)'

export class SupabaseOrderRepository implements OrderRepository {
  constructor(private readonly client: SupabaseClient = supabase) {}

  async customerExists(publicCode: string, identification: string): Promise<boolean> {
    const { data, error } = await this.client.rpc('existeClientePedido', { p_codigo: publicCode, p_cedula: identification })
    if (error) throw new Error('No se pudo verificar la cédula. Inténtalo de nuevo.', { cause: error })
    return data === true
  }

  async lookupCustomer(publicCode: string, identification: string): Promise<CustomerLookup> {
    const { data, error } = await this.client.rpc('obtenerClientePedido', {
      p_codigo: publicCode, p_cedula: identification,
    })
    if (error) throw new Error('No se pudo consultar la cédula. Inténtalo de nuevo.', { cause: error })
    const result = data as { exists?: boolean; name?: string | null } | null
    return { exists: result?.exists === true, name: result?.name ?? null }
  }

  async request(input: RequestOrderInput) {
    const { data, error } = await this.client.rpc('solicitarPedido', {
      p_codigo: input.publicCode, p_cedula: input.identification, p_nombre: input.customerName ?? null,
      p_solicitud_id: input.requestId,
      p_items: input.items.map((item) => ({ productoServicioId: item.itemId, cantidad: item.quantity })),
    })
    if (error) {
      const messages = [
        'Este diseño no admite pedidos.',
        'Un producto o servicio ya no está disponible. Actualiza el menú.',
        'Ingresa tu nombre y apellido para completar el pedido.',
      ]
      throw new Error(messages.includes(error.message) ? error.message : 'No se pudo guardar el pedido. Inténtalo de nuevo.', { cause: error })
    }
    return OrderMapper.toReceipt(data as { id: string; numero: number })
  }

  async getCustomerOrders(publicCode: string, identification: string): Promise<CustomerOrderSummary[]> {
    const { data, error } = await this.client.rpc('obtenerPedidosCliente', {
      p_codigo: publicCode, p_cedula: identification,
    })
    if (error) throw new Error('No se pudieron cargar tus pedidos.', { cause: error })
    return Array.isArray(data) ? data as CustomerOrderSummary[] : []
  }

  async getPage(businessId: string, page: number, pageSize: number) {
    const { data, error } = await this.client.from('Pedidos').select(orderSelect)
      .eq('negocioId', businessId).order('fechaRegistro', { ascending: false }).order('id', { ascending: false })
      .range(page * pageSize, (page + 1) * pageSize - 1)
    if (error) throw new Error('No se pudieron cargar los pedidos.', { cause: error })
    return ((data ?? []) as OrderSupabaseRow[]).map(OrderMapper.toEntity)
  }

  async getById(businessId: string, orderId: string) {
    const { data, error } = await this.client.from('Pedidos').select(orderSelect)
      .eq('negocioId', businessId).eq('id', orderId).maybeSingle()
    if (error) throw new Error('No se pudo cargar el pedido.', { cause: error })
    return data ? OrderMapper.toEntity(data as OrderSupabaseRow) : null
  }
}
