import assert from 'node:assert/strict'
import test from 'node:test'
import { parseCart, withQuantity } from '../src/cart.ts'

test('same offer stays on one line and different offers stay separate', () => {
  const first = withQuantity([], 11, 1)
  const both = withQuantity(first, 22, 3)
  assert.deepEqual(withQuantity(both, 11, 5), [{ id: 11, quantity: 5 }, { id: 22, quantity: 3 }])
  assert.equal(first[0].quantity, 1)
})

test('out-of-range quantities cannot overwrite a cart line', () => {
  const entries = [{ id: 7, quantity: 2 }]
  for (const qty of [0, -1, 1.5, 6, NaN]) assert.equal(withQuantity(entries, 7, qty), entries)
})

test('restore retains valid retry IDs and drops unusable persisted data', () => {
  const basket = { entries: [{ id: 4, quantity: 5 }], requestId: crypto.randomUUID() }
  assert.deepEqual(parseCart(JSON.stringify(basket)), basket)
  assert.deepEqual(parseCart('[2,2,0]').entries, [{ id: 2, quantity: 1 }])
  assert.deepEqual(parseCart('broken').entries, [])
  assert.notEqual(parseCart('{"entries":[],"requestId":"invalid"}').requestId, 'invalid')
})
