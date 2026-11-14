import test from 'node:test'
import assert from 'node:assert/strict'
import { compile, flush, mount } from './helpers/vueHarness.js'
import { getApiErrorMessage } from '../src/api/error.js'
const invoice = { id: 7, finance: { payment_status_label: 'پرداخت‌نشده', paid_amount: '0.00000', remaining_amount: '5000000.00000' } }

test('owner records a confirmed installment and keeps its key on uncertain errors', async t => {
  const calls = []; let fail = true
  class Api {
    async get() { return { data: { invoice_total: '5000000.00000', payment_status: 'unpaid', payment_status_label: 'پرداخت‌نشده', payments: [] } } }
    async post(url, body) { calls.push({url, body}); if (fail) { fail = false; throw new Error('خطای اتصال') }; return { data: { invoice_total:'5000000.00000', payment_status:'partial', payment_status_label:'تسویه جزئی', remaining_amount:'3000000.00000', payments:[{id:1,kind:'payment',amount:'2000000.00000',payment_date:'2026-11-01',method:'cash',actor:'مالک'}] } } }
  }
  const ui = mount(t, compile('components/SupplierInvoiceFinance.vue', {}, { '@/api/BaseAPI': {default:Api}, '@/api/error': {getApiErrorMessage} }), { invoice, scope:{restaurant_id:'r1'}, owner:true })
  await ui.button('جزئیات و تاریخچه پرداخت').props.onClick(); await flush()
  assert.match(ui.text(), /پرداخت‌نشده/)
  const inputs = ui.all(x => x.type === 'input')
  inputs[0].props['onUpdate:modelValue']('۲,۰۰۰,۰۰۰')
  inputs[1].props['onUpdate:modelValue']('2026-11-01')
  inputs[3].props['onUpdate:modelValue'](true)
  await flush()
  const form = ui.all(x=>x.type==='form')[0]
  await form.props.onSubmit({preventDefault(){}}); await flush()
  assert.equal(calls.length,1); assert.equal(calls[0].body.amount,'2000000')
  await form.props.onSubmit({preventDefault(){}}); await flush()
  assert.equal(calls[1].body.idempotency_key,calls[0].body.idempotency_key)
  assert.match(ui.text(), /تسویه جزئی/); assert.match(ui.text(), /پرداخت دستی/)
})

test('buyer can inspect unknown status but cannot reconcile or settle', async t => {
  class Api { async get() { return { data: { invoice_total:'5000000.00000', payment_status:'unknown', payment_status_label:'وضعیت پرداخت نامشخص', payments:[] } } } }
  const ui = mount(t, compile('components/SupplierInvoiceFinance.vue', {}, { '@/api/BaseAPI':{default:Api}, '@/api/error':{getApiErrorMessage} }), {invoice,scope:{restaurant_id:'r1'},owner:false})
  await ui.button('جزئیات و تاریخچه پرداخت').props.onClick(); await flush()
  assert.match(ui.text(), /وضعیت پرداخت تاریخی نامشخص/)
  assert.equal(ui.all(x=>x.type==='form').length,0)
})

test('supplier report sends filters and shows unknown separately from current balance', async t => {
  const calls = []
  class Api { async get(url, config) { calls.push(config.params); return {data:{ summary:{remaining:'3000000.00000',unpaid:0,partial:1,unknown:1},suppliers:[{name:'تأمین',invoice_count:2,confirmed_total:'5000000.00000',paid:'2000000.00000',remaining:'3000000.00000',unknown_count:1}],results:[],total_pages:1,supplier_total_pages:1 }} } }
  const ui = mount(t, compile('components/SupplierPayablesReport.vue', {}, { '@/api/BaseAPI':{default:Api}, '@/api/error':{getApiErrorMessage}, '@/components/SupplierInvoiceFinance.vue':{default:{template:'<div></div>'}} }), {scope:{restaurant_id:'r1'}})
  await flush(); assert.match(ui.text(),/3,000,000 تومان/); assert.match(ui.text(),/نیازمند بررسی: 1/)
  ui.all(e=>e.type==='select')[0].props['onUpdate:modelValue']('unknown'); await flush()
  assert.equal(calls.at(-1).payment_status,'unknown')
})
