import type { Item } from '@/data/entities/Item'
import type { ItemRepository, UpdateItemInput } from '@/data/repositories/ItemRepository'

export class UpdateItem {
  constructor(private readonly repository: ItemRepository) {}

  execute(input: UpdateItemInput): Promise<Item> {
    return this.repository.update(input)
  }
}
