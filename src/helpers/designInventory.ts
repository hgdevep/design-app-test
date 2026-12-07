import type { Design } from '@/data/entities/Design'
import type { Item } from '@/data/entities/Item'

export function getDesignItems(design: Design, items: Item[]): Item[] {
  if (!design.hasInventory || design.inventoryProductIds.length === 0) return []
  const selected = new Set(design.inventoryProductIds)
  return items.filter((item) => selected.has(item.id))
}
