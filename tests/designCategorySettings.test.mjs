import test from 'node:test'
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { createClient } from '@supabase/supabase-js'
import { GetDesignCategorySettings } from '../src/data/useCases/GetDesignCategorySettings.ts'
import { DesignCategorySettingMapper } from '../src/data/mappers/supabase/DesignCategorySettingMapper.ts'
import { designBackgroundColor } from '../src/helpers/designBackground.ts'
import { tintedImageTone } from '../src/helpers/imageTone.ts'

const configUrl = new URL('../src/data/config/supabase/SupabaseConfig.ts', import.meta.url).href
const hooks = registerHooks({
  resolve(specifier, context, next) {
    return specifier.startsWith('@/')
      ? next(new URL(`../src/${specifier.slice(2)}.ts`, import.meta.url).href, context)
      : next(specifier, context)
  },
  load(url, context, next) {
    if (url === configUrl) return { format: 'module', source: 'export const supabase = null', shortCircuit: true }
    return next(url, context)
  },
})
const { SupabaseDesignCategorySettingsRepository } = await import('../src/data/repositories/supabase/SupabaseDesignCategorySettingsRepository.ts')
hooks.deregister()

test('category settings use one filtered GET, no RPC/inventory, and preserve query errors', async () => {
  const calls = []
  let fail = false
  const client = createClient('https://fixture.example.test', 'fixture-public-key', {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: async (input, init) => {
      const url = new URL(String(input))
      calls.push({ url, method: init?.method ?? 'GET' })
      return fail ? Response.json({ code: '42501', message: 'Denied' }, { status: 403 })
        : Response.json(url.searchParams.get('categoriaId') === 'eq.menu-category' ? [{ configuracion: 'PAYMENT_METHODS' }] : [])
    } },
  })
  const repository = new SupabaseDesignCategorySettingsRepository(client)
  assert.deepEqual(await repository.getByCategory('menu-category'), ['PAYMENT_METHODS'])
  assert.deepEqual(await repository.getByCategory('table-tent-category'), [])
  assert.ok(calls.every(({ url, method }) => method === 'GET' && url.pathname === '/rest/v1/DisenosCategoriasConfiguraciones'))
  assert.equal(calls[0].url.searchParams.get('select'), 'configuracion')
  assert.equal(calls[0].url.searchParams.get('order'), 'orden.asc,id.asc')
  fail = true
  await assert.rejects(repository.getByCategory('menu-category'), /No se pudieron cargar/)
  assert.equal(calls.length, 3)
})

test('settings come from the repository/category, never template or inferred slug', async () => {
  const calls = []
  const useCase = new GetDesignCategorySettings({ getByCategory: async id => {
    calls.push(id)
    return id === 'menus' ? ['PAYMENT_METHODS', 'ORDER_REQUESTS', 'EXCHANGE_RATE'] : []
  } })
  assert.deepEqual(await useCase.execute('table-tents'), [])
  assert.deepEqual(await useCase.execute('menus'), ['PAYMENT_METHODS', 'ORDER_REQUESTS', 'EXCHANGE_RATE'])
  assert.deepEqual(calls, ['table-tents', 'menus'])
  assert.throws(() => useCase.execute(''), /categoría/)
  assert.equal(DesignCategorySettingMapper.toEntity({ configuracion: 'EXCHANGE_RATE' }), 'EXCHANGE_RATE')
  assert.throws(() => DesignCategorySettingMapper.toEntity({ configuracion: 'INVALID' }))
})

test('editor/body background follows actual shorthand layer, bindings and overrides', () => {
  const source = { document: { version: 1, width: 100, height: 100, background: '#FFFFFF',
    layers: [{ id: 'background', type: 'rect', fill: '#111' }] }, previewDocument: null }
  assert.equal(designBackgroundColor(source), '#111')
  assert.equal(designBackgroundColor({ ...source, document: { ...source.document, background: 'white', layers: [] } }), 'white')
  const bound = { ...source, document: { ...source.document, layers: [{ id: 'background', type: 'rect', fill: '{{brand.color0}}' }] } }
  assert.equal(designBackgroundColor(bound, ['#ff8844']), '#ff8844')
  assert.equal(designBackgroundColor({ ...source, document: { ...source.document, brandOverrides: { backgroundColor: '#123456' } } }), '#123456')
  assert.equal(designBackgroundColor({ ...source, document: { ...source.document, brandOverrides: { colors: ['#123456', '#111111', '#222222', '#333333'] } } }), '#123456')
})

test('SVG tint selects contrast only for white/black, not colored artwork', () => {
  assert.equal(tintedImageTone('#ffffff'), 'light')
  assert.equal(tintedImageTone('#fff'), 'light')
  assert.equal(tintedImageTone('#111111'), 'dark')
  assert.equal(tintedImageTone('#000'), 'dark')
  assert.equal(tintedImageTone('#9361e8'), 'mixed')
  assert.equal(tintedImageTone('#0000ff'), 'mixed')
})
