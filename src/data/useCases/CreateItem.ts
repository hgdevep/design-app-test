import type { Item } from '@/data/entities/Item'
import type { CreateItemInput, ItemRepository } from '@/data/repositories/ItemRepository'

export class CreateItem {
  constructor(private readonly itemRepository: ItemRepository) {}

  execute(input: CreateItemInput): Promise<Item> {
    return this.itemRepository.create(input)
  }
}
