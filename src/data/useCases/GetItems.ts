import type { Item } from '@/data/entities/Item'
import type { ItemRepository } from '@/data/repositories/ItemRepository'

export class GetItems {
  constructor(private readonly repository: ItemRepository) {}

  execute(negocioId: string): Promise<Item[]> {
    return this.repository.getAll(negocioId)
  }
}
