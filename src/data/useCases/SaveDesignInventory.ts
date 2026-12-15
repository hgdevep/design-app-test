import type { DesignRepository } from '../repositories/DesignRepository.ts'
import type { Item } from '../entities/Item.ts'

export class SaveDesignInventory {
  constructor(private readonly repository: Pick<DesignRepository, 'saveInventory'>) {}

  execute(businessId: string, designId: string, items: Item[]): Promise<void> {
    if (!businessId || !designId || new Set(items.map((item) => item.id)).size !== items.length
      || items.some((item) => !item.id || item.negocioId !== businessId || item.status !== 'ACTIVE')) {
      throw new Error('El inventario del diseño no es válido.')
    }
    return this.repository.saveInventory(designId, businessId, items)
  }
}
