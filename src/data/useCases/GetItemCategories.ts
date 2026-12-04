import type { Category, ItemType } from '@/data/entities/Category'
import type { ItemRepository } from '@/data/repositories/ItemRepository'

export class GetItemCategories {
  constructor(private readonly repository: ItemRepository) {}

  execute(negocioId: string, tipo?: ItemType): Promise<Category[]> {
    return this.repository.getCategories(negocioId, tipo)
  }
}
