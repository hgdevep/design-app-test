import type { ItemType } from './Category'

export type CatalogCurrency = 'USD' | 'VES'

export type InventoryMatch = {
  action: 'CREATE'
  existingItemId: null
  existingCategoryId: string | null
  existingPrice: number | null
  existingCurrency: string | null
} | {
  action: 'UPDATE'
  existingItemId: string
  existingCategoryId: string | null
  existingPrice: number | null
  existingCurrency: string | null
}

export interface InventoryImportSummary {
  create: number
  update: number
}

export interface ScannedCatalogItem {
  id: string
  match: InventoryMatch
  tipo: ItemType
  name: string
  categoria: string | null
  price: number | null
  currency: CatalogCurrency | null
  characteristics: { id: string; text: string }[]
  sourceDescription: string | null
  evidence: string
  priceEvidence: string | null
  reviewNotes: string[]
}

export interface ScannedCatalog {
  items: ScannedCatalogItem[]
  warnings: string[]
}
