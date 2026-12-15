import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFile } from 'node:fs/promises'
import { createClient } from '@supabase/supabase-js'
import { ManageDesignTemplateKits } from '../src/data/useCases/ManageDesignTemplateKits.ts'
import { DesignTemplateKitMapper } from '../src/data/mappers/supabase/DesignTemplateKitMapper.ts'
import { SupabaseDesignTemplateKitRepository } from '../src/data/repositories/supabase/SupabaseDesignTemplateKitRepository.ts'

const first = '01a25699-75a0-7592-b78e-970f28857b7f'
const second = '11111111-1111-7111-b111-111111111111'
const kitId = '22222222-2222-7222-b222-222222222222'
const input = { name: '  Kit gastronómico  ', description: '  Menú y etiqueta  ', templateIds: [first, second] }
const row = {
  id: kitId, nombre: 'Kit gastronómico', descripcion: 'Menú y etiqueta',
  fechaCreacion: '2026-12-13T12:00:00Z', fechaActualizacion: '2026-12-13T12:01:00Z',
  elementos: [{ disenoPlantillaId: second, orden: 1 }, { disenoPlantillaId: first, orden: 0 }],
}

test('direct kit detail loads design previews independently, with loading/error guards and no product fetch', async () => {
  const app = await readFile(new URL('../src/App.tsx', import.meta.url), 'utf8')
  const designsQuery = app.slice(app.indexOf('const designsFetch = useFetch('), app.indexOf('const viewedDesignFetch = useFetch('))
  assert.match(designsQuery, /getDesigns\.execute/)
  assert.match(designsQuery, /enabled: Boolean\([^;\n]*isKitDetailPath/)
  assert.match(app, /if \(\([^\n]*isKitDetailPath\) && designsFetch\.isLoading\) return <DesignsSkeleton/)
  assert.match(app, /if \(\([^\n]*isKitDetailPath\) && designsFetch\.error\) return <DataError/)
  const itemsQuery = app.slice(app.indexOf('const itemsFetch = useFetch('), app.indexOf('const categoriesFetch = useFetch('))
  assert.doesNotMatch(itemsQuery, /isKitDetailPath|isKitsPath/)
})

test('kit validation rejects invalid names, counts, duplicates and IDs without persistence', async () => {
  let calls = 0
  const useCase = new ManageDesignTemplateKits({ save: async () => { calls++ } })
  for (const patch of [
    { name: '' }, { name: ' '.repeat(4) }, { name: 'a'.repeat(181) },
    { description: 'a'.repeat(2001) }, { templateIds: [] }, { templateIds: [first] },
    { templateIds: Array(101).fill(first) }, { templateIds: [first, first.toUpperCase()] },
    { templateIds: [first, 'invalid'] },
  ]) {
    await assert.rejects(useCase.save({ ...input, ...patch }))
  }
  await assert.rejects(useCase.save(input, 'invalid'))
  assert.equal(calls, 0)
})

test('use case normalizes metadata, preserves selection order and distinguishes create/update', async () => {
  const requests = []
  const result = DesignTemplateKitMapper.toEntity(row)
  const useCase = new ManageDesignTemplateKits({
    getAll: async () => [result],
    save: async (...args) => { requests.push(args); return result },
  })
  const original = structuredClone(input)
  assert.deepEqual(await useCase.getAll(), [result])
  assert.equal(await useCase.save(input), result)
  assert.equal(await useCase.save({ ...input, templateIds: [second, first.toUpperCase()] }, kitId), result)
  assert.deepEqual(requests, [
    [{ name: 'Kit gastronómico', description: 'Menú y etiqueta', templateIds: [first, second] }, undefined],
    [{ name: 'Kit gastronómico', description: 'Menú y etiqueta', templateIds: [second, first] }, kitId],
  ])
  assert.deepEqual(input, original)
})

test('mapper orders relations without mutating transport data', () => {
  const original = structuredClone(row)
  assert.deepEqual(DesignTemplateKitMapper.toEntity(row).templateIds, [first, second])
  assert.deepEqual(row, original)
  assert.equal(DesignTemplateKitMapper.toParameters(input).p_id, null)
})

function repositoryWith(response) {
  const requests = []
  const client = createClient('https://kits.invalid', 'public-test-key', {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: async (url, options) => {
      requests.push({ url: new URL(url), ...options })
      return response()
    } },
  })
  return { repository: new SupabaseDesignTemplateKitRepository(client), requests }
}
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } })

test('repository uses an embedded REST catalog and a single atomic save RPC', async () => {
  const { repository, requests } = repositoryWith(() => json(requests.length === 1 ? [row] : row))
  assert.deepEqual(await repository.getAll(), [DesignTemplateKitMapper.toEntity(row)])
  assert.equal(requests[0].url.pathname, '/rest/v1/KitsDisenosPlantillas')
  assert.match(requests[0].url.searchParams.get('select'), /ElementosKitsDisenosPlantillas/)
  assert.deepEqual(await repository.save(input, kitId), DesignTemplateKitMapper.toEntity(row))
  assert.equal(requests[1].url.pathname, '/rest/v1/rpc/guardarKitDisenosPlantillas')
  assert.deepEqual(JSON.parse(requests[1].body), DesignTemplateKitMapper.toParameters(input, kitId))
  assert.equal(requests.length, 2)
})

test('repository translates schema/server failures and propagates validation messages', async () => {
  const missing = repositoryWith(() => json({ code: 'PGRST205', message: 'missing table' }, 404))
  await assert.rejects(missing.repository.getAll(), /migración de kits/)
  const invalid = repositoryWith(() => json({ code: 'P0001', message: 'Una plantilla ya no está disponible.' }, 400))
  await assert.rejects(invalid.repository.save(input), /ya no está disponible/)
  const failed = repositoryWith(() => json({ code: 'XX000', message: 'private diagnostic' }, 500))
  await assert.rejects(failed.repository.save(input), /Intenta de nuevo/)
  const empty = repositoryWith(() => json(null))
  await assert.rejects(empty.repository.save(input), /No se pudo guardar/)
})
