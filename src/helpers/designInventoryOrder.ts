import type { Design } from '../data/entities/Design.ts'
import type { Item } from '../data/entities/Item.ts'
import type { TemplateLayer } from '../data/entities/DesignTemplate.ts'

export type InventoryListLayout = {
  hasList: boolean
  combined: boolean
  products: boolean
  services: boolean
  categorizedProducts: boolean
  categorizedServices: boolean
  categorizedInventory: boolean
}

/** Discover actual collection bindings, not a category slug or an inventory flag. */
export function getInventoryListLayout(design: Pick<Design, 'document' | 'previewDocument' | 'uniqueProductService' | 'uniqueItemType'>): InventoryListLayout {
  const result: InventoryListLayout = { hasList: false, combined: false, products: false, services: false,
    categorizedProducts: false, categorizedServices: false, categorizedInventory: false }
  if (design.uniqueProductService || design.uniqueItemType || design.previewDocument?.configuration?.uniqueProductService
    || design.previewDocument?.configuration?.uniqueItemType) return result
  const visit = (layers: TemplateLayer[]) => {
    for (const layer of layers) {
      if (layer.visible === false) continue
      if (layer.type === 'list' || layer.type === 'repeat') {
        const source = (layer.source ?? '').replace(/^\s*\{\{\s*|\s*\}\}\s*$/g, '').trim()
        if (/^product\.product(?:Lists?|WithCategories)$/.test(source)) {
          result.products = true
          result.categorizedProducts ||= source.endsWith('WithCategories')
        }
        if (/^service\.service(?:Lists?|WithCategories)$/.test(source)) {
          result.services = true
          result.categorizedServices ||= source.endsWith('WithCategories')
        }
        if (/^inventory\.inventory(?:Lists?|WithCategories)$/.test(source)) {
          result.combined = true
          result.categorizedInventory ||= source.endsWith('WithCategories')
        }
      }
      visit(layer.children ?? layer.layers ?? [])
      if (layer.itemTemplate) {
        if ('type' in layer.itemTemplate) visit([layer.itemTemplate as TemplateLayer])
        else visit(layer.itemTemplate.layers)
      }
    }
  }
  visit((design.document ?? design.previewDocument?.templateDocument)?.layers ?? [])
  result.hasList = result.products || result.services || result.combined
  return result
}

/** Keep saved order first; append newly available catalog entries without losing any. */
export function orderInventoryItems(items: Item[], ids: string[]): Item[] {
  const byId = new Map(items.map((item) => [item.id, item]))
  const ordered: Item[] = []
  for (const id of ids) {
    const item = byId.get(id)
    if (item) { ordered.push(item); byId.delete(id) }
  }
  return [...ordered, ...byId.values()]
}

/** Reorder a visible subset without moving or deleting the hidden type's slots. */
export function replaceInventorySubset(items: Item[], reordered: Item[]): Item[] {
  const ids = new Set(reordered.map((item) => item.id))
  let index = 0
  return items.map((item) => ids.has(item.id) ? reordered[index++]! : item)
}

export function moveInventoryEntry<T>(items: T[], from: number, to: number): T[] {
  if (from < 0 || to < 0 || from >= items.length || to >= items.length || from === to) return items
  const next = [...items]
  next.splice(to, 0, next.splice(from, 1)[0]!)
  return next
}
