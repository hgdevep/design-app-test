import type { Item } from '@/data/entities/Item'
import type { ItemRepository } from '@/data/repositories/ItemRepository'

export class AddItemImages {
  constructor(private readonly repository: ItemRepository) {}

  execute(negocioId: string, productoServicioId: string, files: File[]): Promise<Item> {
    return this.repository.addImages(negocioId, productoServicioId, files)
  }
}
