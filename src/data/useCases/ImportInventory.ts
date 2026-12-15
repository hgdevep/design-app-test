import type { ScannedCatalogItem } from '../entities/ScannedCatalog'
import type { ImportItemInput } from '../repositories/ItemRepository'
import type { InventoryImportRepository } from '../repositories/InventoryImportRepository'
import { isValidInventoryPrice } from '../../helpers/inventoryPrice.ts'

export class ImportInventory {
  constructor(private readonly repository: InventoryImportRepository) {}

  execute(businessId: string, items: ScannedCatalogItem[]): Promise<void> {
    if (!businessId || items.length === 0 || items.length > 100) throw new Error('Selecciona entre 1 y 100 elementos.')
    if (new Set(items.map((item) => item.id)).size !== items.length) throw new Error('La selección contiene elementos repetidos.')
    const inputs: ImportItemInput[] = items.map((item) => {
      if (!item.match || !['CREATE', 'UPDATE'].includes(item.match.action) ||
        (item.match.action === 'UPDATE' && !item.match.existingItemId) ||
        (item.match.action === 'CREATE' && item.match.existingItemId !== null)) {
        throw new Error('No se pudo confirmar si el elemento debe crearse o actualizarse. Vuelve a escanear el inventario.')
      }
      if (!item.name.trim() || !item.categoria?.trim() ||
        !['PRODUCT', 'SERVICE'].includes(item.tipo) ||
        !isValidInventoryPrice(item.price)) throw new Error('Revisa el nombre, la categoría, el precio y la moneda de los elementos seleccionados.')
      return {
        id: item.match.action === 'UPDATE' ? item.match.existingItemId : item.id,
        action: item.match.action,
        negocioId: businessId,
        tipo: item.tipo,
        name: item.name.trim(),
        categoria: item.categoria.trim(),
        price: item.price,
        currency: item.currency ?? item.match.existingCurrency ?? 'USD',
        characteristics: item.characteristics,
      }
    })
    if (new Set(inputs.map((input) => input.id)).size !== inputs.length) throw new Error('Varios elementos seleccionados actualizan el mismo registro. Desactiva los repetidos.')
    return this.repository.importItems(inputs)
  }
}
