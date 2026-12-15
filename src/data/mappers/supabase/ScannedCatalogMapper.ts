import type { InventoryMatch, ScannedCatalog, ScannedCatalogItem } from '../../entities/ScannedCatalog'

const reviewNotes: Record<string, string> = {
  CURRENCY_UNCONFIRMED: 'Confirma la moneda.',
  PRICE_UNCONFIRMED: 'No se pudo confirmar el precio.',
  PRICE_EVIDENCE_MISSING: 'No se encontró un precio legible.',
  CATEGORY_UNCONFIRMED: 'Completa la categoría.',
  CLASSIFICATION_UNCERTAIN: 'Revisa si es un producto o un servicio.',
  TEXT_UNCLEAR: 'Parte del texto no se ve con claridad.',
  POSSIBLE_DUPLICATE: 'Podría estar repetido.',
  OTHER_UNCERTAINTY: 'Revisa la información detectada.',
}

function invalid(): never {
  throw new Error('No se pudo interpretar el inventario escaneado.')
}

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return invalid()
  return value as Record<string, unknown>
}

function text(value: unknown, maxLength: number): string {
  if (typeof value !== 'string' || !value.trim() || value.length > maxLength) return invalid()
  return value.trim()
}

function nullableText(value: unknown, maxLength: number): string | null {
  return value === null ? null : text(value, maxLength)
}

function strings(value: unknown, limit: number, maxLength: number): string[] {
  if (!Array.isArray(value) || value.length > limit) return invalid()
  return value.map((entry) => text(entry, maxLength))
}

function nullableId(value: unknown): string | null {
  if (value === null) return null
  const id = text(value, 36)
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return invalid()
  return id.toLowerCase()
}

function inventoryMatch(value: unknown): InventoryMatch {
  const match = record(value)
  const existingItemId = nullableId(match.existingItemId)
  const existingCategoryId = nullableId(match.existingCategoryId)
  if (match.existingPrice !== null && (typeof match.existingPrice !== 'number' || !Number.isFinite(match.existingPrice) || match.existingPrice < 0)) return invalid()
  const fields = {
    existingCategoryId,
    existingPrice: match.existingPrice as number | null,
    existingCurrency: nullableText(match.existingCurrency, 20),
  }
  if (match.action === 'CREATE' && existingItemId === null) return { ...fields, action: 'CREATE', existingItemId: null }
  if (match.action === 'UPDATE' && existingItemId !== null) return { ...fields, action: 'UPDATE', existingItemId }
  return invalid()
}

export class ScannedCatalogMapper {
  static toEntity(value: unknown, newId: () => string = () => crypto.randomUUID()): ScannedCatalog {
    const response = record(value)
    if (response.schemaVersion !== '3.3' || response.requiresConfirmation !== true ||
      !Array.isArray(response.items) || response.items.length === 0 || response.items.length > 100) return invalid()

    return {
      warnings: strings(response.warnings, 20, 500),
      items: response.items.map((value): ScannedCatalogItem => {
        const item = record(value)
        if (item.type !== 'PRODUCT' && item.type !== 'SERVICE') return invalid()
        if (item.currency !== null && item.currency !== 'USD' && item.currency !== 'VES') return invalid()
        if (item.price !== null && (typeof item.price !== 'number' || !Number.isFinite(item.price) || item.price <= 0 || item.price > 1e9)) return invalid()
        if (typeof item.requiresReview !== 'boolean') return invalid()
        const issues = strings(item.issues, 15, 100)
        return {
          id: newId(),
          match: inventoryMatch(item.inventoryMatch),
          tipo: item.type,
          name: text(item.name, 200),
          categoria: nullableText(item.category, 100) ?? text(item.name, 200),
          price: item.price as number | null,
          currency: item.currency,
          characteristics: strings(item.characteristics, 100, 15000).map((text) => ({ id: newId(), text })),
          sourceDescription: item.sourceDescription === '' ? '' : nullableText(item.sourceDescription, 15000),
          evidence: text(item.evidence, 1000),
          priceEvidence: nullableText(item.priceEvidence, 100),
          reviewNotes: issues.length > 0
            ? [...new Set(issues.map((issue) => reviewNotes[issue] ?? reviewNotes.OTHER_UNCERTAINTY!))]
            : item.requiresReview ? [reviewNotes.OTHER_UNCERTAINTY!] : [],
        }
      }),
    }
  }
}
