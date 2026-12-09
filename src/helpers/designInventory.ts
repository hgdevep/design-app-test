import type { Design } from '@/data/entities/Design'
import type { Item } from '@/data/entities/Item'

export function getDesignItems(design: Design, items: Item[]): Item[] {
  if (!design.hasInventory || design.inventoryProductIds.length === 0) return []
  const available = new Map(items.map((item) => [item.id, item]))
  return design.inventoryProductIds.flatMap((id) => available.has(id) ? [available.get(id)!] : [])
}
