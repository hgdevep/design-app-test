import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ScannedCatalogMapper } from '../src/data/mappers/supabase/ScannedCatalogMapper.ts'
import { ScanCatalog } from '../src/data/useCases/ScanCatalog.ts'
import { ImportInventory } from '../src/data/useCases/ImportInventory.ts'

export function catalogResponse() {
  return {
    schemaVersion: '3.3', requiresConfirmation: true, model: 'test-model',
    inventorySummary: { create: 1, update: 1 },
    currencyReview: { required: true, unresolvedItems: 1 },
    warnings: ['Parte del catálogo está cortada.'],
    items: [
      { type: 'PRODUCT', name: 'Combo hamburguesa', category: 'Combos', price: 8.5, currency: 'USD',
        characteristics: ['Pan artesanal', 'Papas y refresco'], sourceDescription: 'Pan artesanal; papas y refresco',
        evidence: 'Combo hamburguesa', priceEvidence: 'Ref. 8,50', requiresReview: false, issues: [],
        inventoryMatch: { action: 'CREATE', existingItemId: null, existingCategoryId: null, existingPrice: null, existingCurrency: null } },
      { type: 'SERVICE', name: 'Masaje', category: null, price: null, currency: null,
        characteristics: [], sourceDescription: null, evidence: 'Masaje', priceEvidence: null,
        requiresReview: true, issues: ['CATEGORY_UNCONFIRMED', 'PRICE_UNCONFIRMED', 'CURRENCY_UNCONFIRMED'],
        inventoryMatch: { action: 'UPDATE', existingItemId: '01a27bda-ad7e-7831-bf3f-ec27e89d252e', existingCategoryId: '01a27bda-ad7e-7831-bf3f-ec27e89d252f', existingPrice: 12, existingCurrency: 'USD' } },
    ],
  }
}
function mapped() {
  let next = 0
  return ScannedCatalogMapper.toEntity(catalogResponse(), () => `id-${++next}`)
}

test('maps 3.3 response: CREATE/UPDATE matches, mixed catalog, features and unresolved data without guessing', () => {
  const catalog = mapped()
  assert.equal(catalog.items.length, 2)
  assert.deepEqual(catalog.warnings, ['Parte del catálogo está cortada.'])
  assert.equal(catalog.items[0].tipo, 'PRODUCT')
  assert.equal(catalog.items[0].price, 8.5)
  assert.equal(catalog.items[0].currency, 'USD')
  assert.deepEqual(catalog.items[0].characteristics, [{ id: 'id-2', text: 'Pan artesanal' }, { id: 'id-3', text: 'Papas y refresco' }])
  assert.equal(catalog.items[1].tipo, 'SERVICE')
  assert.equal(catalog.items[1].categoria, 'Masaje')
  assert.equal(catalog.items[1].price, null)
  assert.equal(catalog.items[1].currency, null)
  assert.equal(catalog.items[1].reviewNotes.length, 3)
  assert.equal(catalog.items[0].sourceDescription, 'Pan artesanal; papas y refresco')
  assert.equal(catalog.items[0].match.action, 'CREATE')
  assert.equal(catalog.items[0].match.existingItemId, null)
  assert.equal(catalog.items[1].match.action, 'UPDATE')
  assert.equal(catalog.items[1].match.existingItemId, '01a27bda-ad7e-7831-bf3f-ec27e89d252e')
  assert.equal(catalog.items[1].match.existingPrice, 12)
  assert.equal(catalog.items[1].match.existingCurrency, 'USD')
})

test('rejects empty, malformed, unsupported or incomplete scan output', () => {
  for (const output of [null, {}, { ...catalogResponse(), items: [] }, { ...catalogResponse(), schemaVersion: '3.2' }, { ...catalogResponse(), requiresConfirmation: false }]) {
    assert.throws(() => ScannedCatalogMapper.toEntity(output), /interpretar/)
  }
  for (const patch of [{ type: 'COMBO' }, { currency: 'EUR' }, { price: 0 }, { price: -5 }, { price: NaN }, { name: '' }, { category: undefined }, { characteristics: null }]) {
    const output = catalogResponse()
    Object.assign(output.items[0], patch)
    assert.throws(() => ScannedCatalogMapper.toEntity(output), /interpretar/)
  }
})

test('never guesses CREATE when inventoryMatch is missing, invalid or UPDATE lacks an existing UUID', () => {
  const fields = { existingCategoryId: null, existingPrice: null, existingCurrency: null }
  for (const inventoryMatch of [undefined, null, {}, { ...fields, action: 'SKIP', existingItemId: null },
    { ...fields, action: 'UPDATE', existingItemId: null }, { ...fields, action: 'UPDATE', existingItemId: 'invalid' },
    { ...fields, action: 'CREATE', existingItemId: '01a27bda-ad7e-7831-bf3f-ec27e89d252e' }]) {
    const response = catalogResponse()
    response.items[0].inventoryMatch = inventoryMatch
    assert.throws(() => ScannedCatalogMapper.toEntity(response), /interpretar/)
  }
})

test('scan validates file limit, MIME and business before calling the repository', async () => {
  const calls = []
  const scan = new ScanCatalog({ scan: async (...input) => { calls.push(input); return mapped() } })
  const image = new File(['test'], 'photo.jpg', { type: 'image/jpeg' })
  assert.throws(() => scan.execute('', image), /negocio/)
  for (const file of [new File([], 'empty.jpg', { type: 'image/jpeg' }), new File(['test'], 'photo.svg', { type: 'image/svg+xml' }), new File([new Uint8Array(4 * 1024 * 1024 + 1)], 'big.jpg', { type: 'image/jpeg' })]) {
    assert.throws(() => scan.execute('session-business', file), /4 MB/)
  }
  assert.equal(calls.length, 0)
  await scan.execute('session-business', image)
  assert.deepEqual(calls[0], ['session-business', image])
})

test('import persists only confirmed selection for the session business, preserving IDs, currency and optional price', async () => {
  const calls = []
  const importer = new ImportInventory({ importItems: async (items) => { calls.push(items) } })
  const catalog = mapped()
  assert.throws(() => importer.execute('session-business', []), /Selecciona/)
  await importer.execute('session-business', catalog.items)
  assert.equal(calls[0].length, 2)
  assert.equal(calls[0][1].categoria, 'Masaje')
  assert.equal(calls[0][1].currency, 'USD')
  const selected = { ...catalog.items[1], categoria: 'Bienestar', currency: 'VES' }
  await importer.execute('session-business', [selected])
  assert.equal(calls[1][0].negocioId, 'session-business')
  assert.equal(calls[1][0].id, selected.match.existingItemId)
  assert.notEqual(calls[1][0].id, selected.id)
  assert.equal(calls[1][0].action, 'UPDATE')
  assert.equal(calls[1][0].tipo, 'SERVICE')
  assert.equal(calls[1][0].price, null)
  assert.equal(calls[1][0].currency, 'VES')
  assert.throws(() => importer.execute('session-business', [{ ...catalog.items[0], price: 0 }]), /Revisa/)
  assert.throws(() => importer.execute('session-business', [selected, { ...selected }]), /repetidos/)
  assert.throws(() => importer.execute('session-business', [selected, { ...selected, id: 'different-row' }]), /mismo registro/)
  assert.throws(() => importer.execute('session-business', [{ ...selected, match: undefined }]), /crearse o actualizarse/)
  await importer.execute('session-business', [catalog.items[0]])
  assert.equal(calls[2][0].id, catalog.items[0].id)
  assert.equal(calls[2][0].action, 'CREATE')
})
