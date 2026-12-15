import type { Item } from '@/data/entities/Item'
import type { ItemRepository, UpdateItemInput } from '@/data/repositories/ItemRepository'
import { isValidInventoryPrice } from '../../helpers/inventoryPrice.ts'

export class UpdateItem {
  constructor(private readonly repository: ItemRepository) {}

  execute(input: UpdateItemInput): Promise<Item> {
    if (input.price !== undefined && !isValidInventoryPrice(input.price)) throw new Error('Deja el precio vacío o introduce un importe mayor que cero.')
    return this.repository.update(input)
  }
}
