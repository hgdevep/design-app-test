import type { Item } from '@/data/entities/Item'
import type { ItemType } from '@/data/entities/Category'

export type ItemApiResponse = {
  id: string
  business_id?: string
  type?: ItemType | 'PRODUCTO' | 'SERVICIO'
  category?: string
  name: string
  price?: number | null
  currency?: string
  created_at: string
}

export class ItemMapper {
  static toEntity(response: ItemApiResponse): Item {
    return {
      id: response.id,
      negocioId: response.business_id ?? '',
      categoriaId: '',
      tipo: response.type === 'SERVICE' || response.type === 'SERVICIO' ? 'SERVICE' : 'PRODUCT',
      categoria: response.category ?? '',
      name: response.name,
      price: response.price ?? null,
      currency: response.currency ?? 'USD',
      status: 'ACTIVE',
      createdAt: response.created_at,
      deletedAt: null,
      characteristics: [],
      images: [],
    }
  }
}
