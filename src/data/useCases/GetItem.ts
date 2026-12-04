import type { Item } from '@/data/entities/Item'
import type { ItemRepository } from '@/data/repositories/ItemRepository'

export class GetItem {
  constructor(private readonly repository: ItemRepository) {}

  execute(negocioId: string, id: string): Promise<Item | null> {
    return this.repository.getById(negocioId, id)
  }
}
