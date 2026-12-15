import type { ImportItemInput } from './ItemRepository'

export interface InventoryImportRepository {
  importItems(inputs: ImportItemInput[]): Promise<void>
}
