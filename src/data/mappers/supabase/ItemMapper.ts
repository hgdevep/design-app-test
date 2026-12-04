import type { Item } from '@/data/entities/Item'

export type ItemSupabaseRow = {
  id: string
  negocioId: string
  tipo: 'PRODUCTO' | 'SERVICIO'
  categoria: string
  nombre: string
  precio: number
  moneda: string
  fechaRegistro: string
}

export class ItemMapper {
  static toEntity(row: ItemSupabaseRow): Item {
    return {
      id: row.id,
      negocioId: row.negocioId,
      tipo: row.tipo,
      categoria: row.categoria,
      name: row.nombre,
      price: row.precio,
      currency: row.moneda,
      createdAt: row.fechaRegistro,
    }
  }
}
