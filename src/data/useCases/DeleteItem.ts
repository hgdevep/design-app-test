import type { ItemRepository } from '@/data/repositories/ItemRepository'

export class DeleteItem {
  constructor(private readonly repository: ItemRepository) {}

  execute(negocioId: string, id: string): Promise<void> {
    return this.repository.delete(negocioId, id)
  }
}
