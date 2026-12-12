import type { Item } from '../data/entities/Item.ts'

export function normalizeCustomerIdentification(value: string): string {
  return value.trim().replace(/[.\s-]/g, '')
}

export function validateCustomerIdentification(value: string): string {
  const normalized = normalizeCustomerIdentification(value)
  if (!/^\d{5,12}$/.test(normalized)) throw new Error('Ingresa una cédula válida de 5 a 12 dígitos.')
  return normalized
}

export function calculateOrderTotals(items: Pick<Item, 'id' | 'price' | 'currency'>[], quantities: Record<string, number>): Record<string, number> {
  const cents: Record<string, number> = {}
  for (const item of items) {
    const quantity = quantities[item.id] ?? 0
    if (!Number.isInteger(quantity) || quantity <= 0 || quantity > 999) continue
    cents[item.currency] = (cents[item.currency] ?? 0) + Math.round(item.price * 100) * quantity
  }
  return Object.fromEntries(Object.entries(cents).map(([currency, amount]) => [currency, amount / 100]))
}

export function formatOrderAmount(amount: number, currency: string): string {
  try { return new Intl.NumberFormat('es-VE', { style: 'currency', currency }).format(amount) }
  catch { return `${amount.toFixed(2)} ${currency}` }
}

export function formatOrderNumber(number: number): string {
  return `#${String(number).padStart(3, '0')}`
}
