import test from 'node:test'
import assert from 'node:assert/strict'
import { h, reactive } from 'vue'
import { compile, flush, mount } from './helpers/vueHarness.js'
import { getApiErrorMessage } from '../src/api/error.js'

test('debtor report formats balances and requests filtered pages from the server', async t => {
  const calls = [], context = reactive({ activeRestaurantId: 'r1' })
  const api = { debtors: async params => { calls.push(params); return { summary: { total: '250000', customers: 1, orders: 1 }, total_pages: 2, results: [{ customer_id: 'c1', name: 'مشتری', membership_code: '123', masked_phone: '09***', outstanding_debt: '250000', outstanding_orders_count: 1 }] } } }
  const RouterLink = { props: ['to'], render() { return h('a', {}, this.$slots.default?.()) } }
  const ui = mount(t, compile('components/loyalty/DebtorReport.vue', {}, {
    '@/api/loyalty.api': { default: api }, '@/api/error': { getApiErrorMessage }, '@/store/restaurant': { useRestaurantStore: () => context },
    'vue-router': { RouterLink },
  }))
  await flush()
  assert.match(ui.text(), /مشتریان بدهکار/)
  assert.match(ui.text(), /۲۵۰٬۰۰۰ تومان/)
  assert.equal(calls[0].debt, 'debtors')
  await ui.button('بعدی').props.onClick(); await flush()
  assert.equal(calls.at(-1).page, 2)
})
