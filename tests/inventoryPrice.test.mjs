import assert from 'node:assert/strict'
import { test } from 'node:test'
import { isValidInventoryPriceInput, parseInventoryPrice } from '../src/helpers/inventoryPrice.ts'
import { CreateItem } from '../src/data/useCases/CreateItem.ts'
import { UpdateItem } from '../src/data/useCases/UpdateItem.ts'

test('optional price is null when empty and never accepts zero or invalid amounts', () => {
  for (const input of ['', '  ']) {
    assert.equal(parseInventoryPrice(input), null)
    assert.equal(isValidInventoryPriceInput(input), true)
  }
  for (const input of ['0', '0.00', '-1', 'NaN', 'Infinity', 'abc', '0.001']) {
    assert.equal(isValidInventoryPriceInput(input), false, input)
  }
  for (const input of ['0.01', '12.50']) assert.equal(isValidInventoryPriceInput(input), true)
})

test('use cases preserve explicit null, partial updates and reject invalid prices before persistence', async () => {
  const calls = []
  const repository = {
    create: async (input) => { calls.push(input); return input },
    update: async (input) => { calls.push(input); return input },
  }
  const create = new CreateItem(repository)
  const update = new UpdateItem(repository)
  assert.equal((await create.execute({ price: null })).price, null)
  assert.deepEqual(await update.execute({ price: null }), { price: null })
  assert.deepEqual(await update.execute({ name: 'Otro' }), { name: 'Otro' })
  for (const price of [0, -1, NaN, Infinity, 0.001]) {
    assert.throws(() => create.execute({ price }), /mayor que cero/)
    assert.throws(() => update.execute({ price }), /mayor que cero/)
  }
  assert.equal(calls.length, 3)
})
