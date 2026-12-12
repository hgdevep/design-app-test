import type { Order, OrderReceipt } from '@/data/entities/Order'

export type OrderSupabaseRow = {
  id: string
  numero: number
  negocioId: string
  disenoId: string
  clienteNombre: string
  clienteCedula: string
  estado: Order['status']
  fechaRegistro: string
  totales: Record<string, number | string>
  detalle: {
    id: string; productoServicioId: string; nombre: string; tipo: 'PRODUCT' | 'SERVICE'
    cantidad: number; precioUnitario: number | string; moneda: string; subtotal: number | string; orden: number
  }[]
}

export class OrderMapper {
  static toEntity(row: OrderSupabaseRow): Order {
    return {
      id: row.id, number: row.numero, businessId: row.negocioId, designId: row.disenoId,
      customerName: row.clienteNombre, customerIdentification: row.clienteCedula,
      status: row.estado, createdAt: row.fechaRegistro,
      totals: Object.fromEntries(Object.entries(row.totales).map(([currency, value]) => [currency, Number(value)])),
      lines: (row.detalle ?? []).map((line) => ({
        id: line.id, itemId: line.productoServicioId, name: line.nombre, type: line.tipo,
        quantity: line.cantidad, unitPrice: Number(line.precioUnitario), currency: line.moneda,
        subtotal: Number(line.subtotal), order: line.orden,
      })).sort((a, b) => a.order - b.order),
    }
  }

  static toReceipt(row: { id: string; numero: number }): OrderReceipt {
    return { id: row.id, number: row.numero }
  }
}
