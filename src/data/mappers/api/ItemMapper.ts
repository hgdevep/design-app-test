import type { Item } from '@/data/entities/Item'

export type ItemApiResponse = {
  id: string
  business_id?: string
  type?: 'PRODUCTO' | 'SERVICIO'
  category?: string
  name: string
  price?: number
  currency?: string
  created_at: string
}

export class ItemMapper {
  static toEntity(response: ItemApiResponse): Item {
    return {
      id: response.id,
      negocioId: response.business_id ?? '',
      tipo: response.type ?? 'PRODUCTO',
      categoria: response.category ?? '',
      name: response.name,
      price: response.price ?? 0,
      currency: response.currency ?? 'USD',
      createdAt: response.created_at,
    }
  }
}
