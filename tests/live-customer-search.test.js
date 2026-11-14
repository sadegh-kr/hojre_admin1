import assert from 'node:assert/strict'
import test from 'node:test'
import { reactive } from 'vue'
import { getApiErrorMessage } from '../src/api/error.js'
import { compile, deferred, flush, mount } from './helpers/vueHarness.js'

const waitForDebounce = () => new Promise(resolve => setTimeout(resolve, 325))

function setup(t, searchCustomers, options = {}) {
  const restaurant = reactive({ activeRestaurantId: 'restaurant-a' })
  const selected = []
  const api = { customers: async () => ({ results: [] }), searchCustomers, createCustomer: options.createCustomer || (async () => ({})) }
  const component = compile('components/loyalty/CustomerQuickSearch.vue', {}, {
    '@/api/loyalty.api': { default: api },
    '@/api/error': { getApiErrorMessage },
    '@/store/restaurant': { useRestaurantStore: () => restaurant },
  })
  const ui = mount(t, component, { modelValue: options.customer || null, 'onUpdate:modelValue': customer => selected.push(customer) })
  const input = () => ui.all(el => el.type === 'input' && el.props.type === 'search')[0]
  return { ...ui, input, restaurant, selected }
}

test('live input debounces, shows loading, presents every candidate and requires selection', async t => {
  const pending = deferred(), queries = []
  const ui = setup(t, query => { queries.push(query); return pending.promise })
  ui.input().props['onUpdate:modelValue']('0914')
  await flush()
  assert.match(ui.text(), /در حال جستجو/)
  assert.doesNotMatch(ui.text(), /یافت نشد/)
  assert.deepEqual(queries, [])
  await waitForDebounce()
  assert.deepEqual(queries, ['0914'])
  pending.resolve({ results: Array.from({ length: 6 }, (_, i) => ({
    customer_id: String(i), name: `مشتری ${i}`, masked_phone: '0914***6789', phone_last_four: '6789', points: 0,
  })) })
  await flush()
  assert.match(ui.text(), /کد مشتری: 6789/)
  assert.match(ui.text(), /مشتری 5/)
  assert.equal(ui.selected.length, 0)
  ui.button('مشتری 5').props.onClick()
  await flush()
  assert.equal(ui.selected[0].customer_id, '5')
})

test('changing restaurants clears an existing selection', async t => {
  const ui = setup(t, async () => ({ results: [] }), {
    customer: { customer_id: 'old', name: 'مشتری رستوران اول', masked_phone: '0912***6789', points: 0 },
  })
  await flush()
  ui.restaurant.activeRestaurantId = 'restaurant-b'
  await flush()
  assert.deepEqual(ui.selected, [null])
})

test('a delayed registration from another restaurant cannot select a customer in the new context', async t => {
  const pending = deferred()
  const ui = setup(t, async () => ({ results: [] }), { createCustomer: () => pending.promise })
  await flush()
  ui.button('مشتری جدید').props.onClick()
  await flush()
  const form = ui.all(el => el.type === 'form', ui.body)[0]
  const submit = form.props.onSubmit({ preventDefault() {} })
  await flush()
  ui.restaurant.activeRestaurantId = 'restaurant-b'
  await flush()
  pending.resolve({ customer: { customer_id: 'old', name: 'مشتری قدیمی', masked_phone: '0912***6789' } })
  await submit
  await flush()
  assert.equal(ui.selected.length, 0)
  assert.doesNotMatch(ui.text(), /مشتری قدیمی/)
})

test('old responses cannot replace a later query or a different restaurant', async t => {
  const pending = [], queries = []
  const ui = setup(t, query => { const result = deferred(); pending.push(result); queries.push(query); return result.promise })
  ui.input().props['onUpdate:modelValue']('علی')
  await flush()
  await waitForDebounce()
  ui.input().props['onUpdate:modelValue']('6789')
  await flush()
  await waitForDebounce()
  pending[1].resolve({ results: [{ customer_id: 'new', name: 'نام جدید', masked_phone: '0912***6789', points: 0 }] })
  await flush()
  pending[0].resolve({ results: [{ customer_id: 'old', name: 'قدیمی', masked_phone: '0912***0000', points: 0 }] })
  await flush()
  assert.match(ui.text(), /نام جدید/)
  assert.doesNotMatch(ui.text(), /قدیمی/)
  ui.restaurant.activeRestaurantId = 'restaurant-b'
  await flush()
  assert.doesNotMatch(ui.text(), /نام جدید/)
  assert.match(ui.text(), /در حال جستجو/)
  await waitForDebounce()
  assert.deepEqual(queries, ['علی', '6789', '6789'])
  pending[2].resolve({ results: [] })
  await flush()
  assert.match(ui.text(), /یافت نشد/)
  assert.equal(ui.selected.length, 0)
})
