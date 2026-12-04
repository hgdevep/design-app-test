import type { Category } from '@/data/entities/Category'

export type CategoryApiResponse = {
  id: string
  business_id?: string | null
  type: 'PRODUCT' | 'SERVICE'
  name: string
  status?: 'ACTIVE' | 'DELETED'
  created_at: string
  deleted_at?: string | null
}

export class CategoryMapper {
  static toEntity(response: CategoryApiResponse): Category {
    return {
      id: response.id,
      negocioId: response.business_id ?? null,
      tipo: response.type,
      name: response.name,
      status: response.status ?? 'ACTIVE',
      createdAt: response.created_at,
      deletedAt: response.deleted_at ?? null,
    }
  }
}
