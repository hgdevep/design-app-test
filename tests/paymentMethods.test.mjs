import assert from 'node:assert/strict'
import { test } from 'node:test'
import { normalizePaymentMethodInput, paymentMethodLabels, pointOfSaleInput, validatePaymentMethodInput } from '../src/helpers/paymentMethods.ts'
import { PaymentMethodMapper } from '../src/data/mappers/supabase/PaymentMethodMapper.ts'
import { CreatePaymentMethod } from '../src/data/useCases/CreatePaymentMethod.ts'
import { UpdatePaymentMethod } from '../src/data/useCases/UpdatePaymentMethod.ts'

const bank = { id: 'bank', nombre: 'Banco de prueba', codigoSudeban: '0102' }
const mobile = { type: 'PAGO_MOVIL', bankId: bank.id, identificationType: 'CEDULA', identification: ' 12345678 ',
  phone: '0414-123.45.67', beneficiary: null, accountNumber: null }
const transfer = { type: 'TRANSFERENCIA', bankId: bank.id, identificationType: 'RIF', identification: ' j12345678 ',
  phone: null, beneficiary: ' Negocio ', accountNumber: '0102 0000 0000 0000 0001' }

test('point of sale is a third distinct method, without banking requirements or stored stale data', () => {
  const pos = pointOfSaleInput()
  assert.equal(paymentMethodLabels.PUNTO_VENTA, 'Punto de venta')
  assert.equal(validatePaymentMethodInput(pos), null)
  assert.deepEqual(normalizePaymentMethodInput({ ...mobile, type: 'PUNTO_VENTA' }), pos)
  assert.deepEqual(PaymentMethodMapper.toPayload(pos), { tipo: 'PUNTO_VENTA', bancoId: null, tipoIdentificacion: null,
    identificacion: null, telefono: null, beneficiario: null, numeroCuenta: null })
  const entity = PaymentMethodMapper.toEntity({ id: 'pos', negocioId: 'business', tipo: 'PUNTO_VENTA', fechaRegistro: 'today' })
  assert.equal(entity.bank, null)
  assert.equal(entity.identification, null)
  assert.equal(entity.phone, null)
})

test('mobile payment and transfer retain existing required fields and normalization', () => {
  assert.equal(normalizePaymentMethodInput(mobile).phone, '04141234567')
  assert.equal(normalizePaymentMethodInput(transfer).identification, 'J12345678')
  assert.equal(normalizePaymentMethodInput(transfer).accountNumber, '01020000000000000001')
  assert.equal(normalizePaymentMethodInput(transfer).beneficiary, 'Negocio')
  for (const input of [mobile, transfer]) {
    for (const missing of ['bankId', 'identification', 'identificationType']) {
      assert.throws(() => normalizePaymentMethodInput({ ...input, [missing]: null }))
    }
  }
  assert.throws(() => normalizePaymentMethodInput({ ...mobile, phone: '123' }))
  assert.throws(() => normalizePaymentMethodInput({ ...transfer, accountNumber: '123' }))
  assert.throws(() => normalizePaymentMethodInput({ ...transfer, beneficiary: ' ' }))
  assert.throws(() => normalizePaymentMethodInput({ ...mobile, type: 'UNKNOWN' }))
  const payload = PaymentMethodMapper.toPayload(mobile)
  const mapped = PaymentMethodMapper.toEntity({ ...payload, id: 'mobile', negocioId: 'business', fechaRegistro: 'today' }, bank)
  assert.equal(mapped.bank.sudebanCode, '0102')
  assert.equal(mapped.identification, '12345678')
})

test('create and update use cases canonicalize POS while preserving business and method scoping', async () => {
  const calls = []
  const repo = {
    create: async (input) => { calls.push(input); return { id: 'pos', ...input } },
    update: async (...args) => { calls.push(args); return { id: args[1], ...args[2] } },
  }
  const source = { ...mobile, type: 'PUNTO_VENTA', businessId: 'business' }
  await new CreatePaymentMethod(repo).execute(source)
  assert.deepEqual(calls[0], { ...pointOfSaleInput(), businessId: 'business' })
  await new UpdatePaymentMethod(repo).execute('business', 'pos', source)
  assert.deepEqual(calls[1], ['business', 'pos', pointOfSaleInput()])
  assert.equal(source.phone, mobile.phone)
  assert.throws(() => new CreatePaymentMethod(repo).execute({ ...mobile, businessId: 'business', bankId: null }))
  assert.equal(calls.length, 2)
})
