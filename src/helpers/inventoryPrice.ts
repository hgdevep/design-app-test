/** An omitted price is not a free item. Prices are stored with two decimals. */
export function isValidInventoryPrice(price: number | null): boolean {
  return price === null || (Number.isFinite(price) && price >= 0.01)
}

export function parseInventoryPrice(value: string): number | null {
  return value.trim() === '' ? null : Number(value)
}

export function isValidInventoryPriceInput(value: string): boolean {
  return isValidInventoryPrice(parseInventoryPrice(value))
}
