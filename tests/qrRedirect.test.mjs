import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createClient } from '@supabase/supabase-js'
import { isQrRedirectUrl } from '../src/helpers/qrRedirect.ts'
import { designQrUrl, getDesignQrBlocker } from '../src/helpers/designQrCode.ts'
import { ManageDesignQr } from '../src/data/useCases/ManageDesignQr.ts'
import { SupabaseDesignQrRepository } from '../src/data/repositories/supabase/SupabaseDesignQrRepository.ts'
import { DesignQrMapper } from '../src/data/mappers/supabase/DesignQrMapper.ts'

test('external destinations allow HTTP(S), never credentials, executable URLs, spaces or invalid ports', () => {
  for (const value of ['https://example.com', 'https://example.com/menu?table=2#menu', 'http://example.com/menu', 'https://example.com/menu%20digital']) assert.equal(isQrRedirectUrl(value), true, value)
  for (const value of ['https://', '//example.com', 'javascript:alert(1)', 'data:text/html,test', 'https://user:password@example.com',
    'https://example.com/hello world', 'https://example.com\\@evil.com', 'https://example.com/{binding}', 'https://example.com:99999',
    'https://example.com/\n', 'https://example.com/' + 'a'.repeat(2048)]) assert.equal(isQrRedirectUrl(value), false, value)
})

test('digital and external artwork both encode /q/code, never the redirect URL', () => {
  const document = { layers: [{ type: 'qrCode' }] }
  const qrCode = { code: '2612150918192001', status: 'ACTIVE', targetId: null, target: null, redirectUrl: 'https://example.com/menu' }
  const design = { document, qrCode }
  assert.equal(designQrUrl(design, 'https://live.luceloo.com'), 'https://live.luceloo.com/q/2612150918192001')
  assert.equal(getDesignQrBlocker(design, 'https://live.luceloo.com'), null)
  assert.equal(designQrUrl({ ...design, qrCode: { ...qrCode, status: 'DELETED' } }, 'https://live.luceloo.com'), null)
  assert.equal(designQrUrl({ ...design, qrCode: { ...qrCode, code: undefined } }, 'https://live.luceloo.com'), null)
  assert.equal(designQrUrl({ ...design, qrCode: { ...qrCode, redirectUrl: 'javascript:alert(1)' } }, 'https://live.luceloo.com'), null)
})

test('history mapper selects ACTIVE, ignores deleted records and unlocks initial kit targets', () => {
  const base = { destinoDisenoId: null, destino: null, bloqueadoPorKit: true, kitId: 'kit', enlaceRedireccion: 'https://example.com' }
  assert.equal(DesignQrMapper.active([{ ...base, estado: 'DELETED', codigoQr: 'old' }, { ...base, estado: 'ACTIVE', codigoQr: 'new' }]).code, 'new')
  assert.equal(DesignQrMapper.active([{ ...base, estado: 'DELETED' }]), null)
  assert.equal(DesignQrMapper.active({ ...base, estado: 'ACTIVE' }).lockedByKit, false)
})

test('external save follows use case/repository and sends one atomic RPC without browser-generated codes', async () => {
  const calls = []
  const client = createClient('https://qr.invalid', 'test-key', {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: async (url, options) => {
      calls.push({ url: new URL(url), body: JSON.parse(options.body) })
      return Response.json('id')
    } },
  })
  const useCase = new ManageDesignQr(new SupabaseDesignQrRepository(client))
  await useCase.saveTarget('business', 'source', '', 'https://example.com/menu')
  assert.equal(calls[0].url.pathname, '/rest/v1/rpc/guardarQRDisenoConEnlace')
  assert.deepEqual(calls[0].body, { p_negocio_id: 'business', p_diseno_id: 'source', p_destino_id: null, p_enlace: 'https://example.com/menu' })
  assert.throws(() => useCase.saveTarget('business', 'source', '', 'javascript:alert(1)'), /válido/)
  assert.throws(() => useCase.saveTarget('business', 'source', 'target', 'https://example.com'), /válido/)
  assert.equal(calls.length, 1)
})

test('standalone QR requests a stored server code and rejects malformed results', async () => {
  const calls = []
  let result = '2612150918192001'
  const client = createClient('https://qr.invalid', 'test-key', {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: async (url, options) => {
      calls.push({ url: new URL(url), body: JSON.parse(options.body) })
      return Response.json(result)
    } },
  })
  const useCase = new ManageDesignQr(new SupabaseDesignQrRepository(client))
  assert.equal(await useCase.ensureCode('business', 'design'), result)
  assert.equal(calls[0].url.pathname, '/rest/v1/rpc/obtenerOCrearQRDiseno')
  assert.deepEqual(calls[0].body, { p_negocio_id: 'business', p_diseno_id: 'design' })
  result = 'unsafe-code'
  await assert.rejects(useCase.ensureCode('business', 'design'), /no es válido/)
  assert.throws(() => useCase.ensureCode('', 'design'), /no está disponible/)
})
