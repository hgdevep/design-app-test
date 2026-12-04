import type { Item } from '@/data/entities/Item'

export interface CreateItemInput {
  negocioId: string
  tipo: 'PRODUCTO' | 'SERVICIO'
  categoria: string
  name: string
  price: number
  currency?: string
}

export interface ItemRepository {
  create(input: CreateItemInput): Promise<Item>
}
