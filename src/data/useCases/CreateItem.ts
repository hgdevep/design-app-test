import type { Item } from '@/data/entities/Item'
import type { CreateItemInput, ItemRepository } from '@/data/repositories/ItemRepository'
import { isValidInventoryPrice } from '../../helpers/inventoryPrice.ts'

export class CreateItem {
  constructor(private readonly itemRepository: ItemRepository) {}

  execute(input: CreateItemInput): Promise<Item> {
    if (!isValidInventoryPrice(input.price)) throw new Error('Deja el precio vacío o introduce un importe mayor que cero.')
    return this.itemRepository.create(input)
  }
}
