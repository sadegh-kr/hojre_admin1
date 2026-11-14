import assert from 'node:assert/strict'
import test from 'node:test'
import { h, reactive } from 'vue'
import { compile, flush, mount } from './helpers/vueHarness.js'
import { getApiErrorMessage } from '../src/api/error.js'
const RouterLink = { props: ['to'], render() { return h('a', { href: this.to }, this.$slots.default?.()) } }

test('branch invoice screen saves a scoped draft and does not post stock', async t => {
  const context = reactive({ activeRestaurantId: 'r1' }), calls = []
  class Api {
    async get(url) {
      if (url.endsWith('context/')) return { data: { branches: [{ id: 'b1', name: 'شعبه' }], single_restaurant_branch: true } }
      if (url.endsWith('catalog/')) return { data: { results: [{ kind: 'ingredient', id: 1, name: 'قهوه', category: '', unit: 'g' }], total_pages: 1 } }
      return { data: { results: [] } }
    }
    async post(url, data) { calls.push({ url, data }); return { data: { id: 1, status: 'draft' } } }
  }
  const ui = mount(t, compile('view/BranchPurchasing.vue', {}, {
    '@/components/SupplierInvoiceFinance.vue': { default: { template: '<div></div>' } },
    '@/components/SupplierPayablesReport.vue': { default: { template: '<div></div>' } },
    '@/api/BaseAPI': { default: Api },
    'vue-router': { RouterLink },
    '@/api/restaurant.api': { default: { listBranch: async () => ({ data: { results: [{ id: 'b1', restaurant: 'r1', name: 'شعبه' }] } }) } },
    '@/api/error': { getApiErrorMessage }, '@/store/restaurant': { useRestaurantStore: () => context },
  }), { mode: 'invoices' })
  await flush()
  assert.match(ui.text(), /پیش‌نویس موجودی را تغییر نمی‌دهد/)
  assert.doesNotMatch(ui.text(), /انتخاب شعبه/)
  ui.button('افزودن').props.onClick()
  await flush()
  const input = ui.all(el => el.type === 'input')
  input[2].props['onUpdate:modelValue']('تأمین‌کننده')
  input[4].props['onUpdate:modelValue']('2026-10-31')
  input[5].props['onUpdate:modelValue']('2')
  input[6].props.onInput({ target: { value: '۱۲,۰۰۰' } })
  await flush()
  assert.match(ui.text(), /جمع فاکتور: 24,000 تومان/)
  const form = ui.all(el => el.type === 'form').find(el => ui.text(el).includes('فاکتور جدید'))
  await form.props.onSubmit({ preventDefault() {} })
  await flush()
  assert.equal(calls.length, 1)
  assert.equal(calls[0].url, 'menu/admin/branch-inventory/invoice-drafts/')
  assert.equal(calls[0].data.branch_id, undefined)
  assert.deepEqual(calls[0].data.lines, [{ kind: 'ingredient', item_id: 1, quantity: '2', unit: 'g', unit_price: '12000' }])
  assert.match(ui.text(), /هیچ رسیدی ثبت نشده است/)
  assert.equal(ui.button('ثبت نهایی'), undefined)
})

test('posting requires initialized stock and confirmation, and posted invoice is read only', async t => {
  const context = reactive({ activeRestaurantId: 'r1', activeRole: 'purchase_manager' }), calls = []
  let posted = false
  class Api {
    async get(url) {
      if (url.endsWith('context/')) return { data: { branches: [{ id: 'b1', name: 'مجاز' }], single_restaurant_branch: true } }
      if (url.endsWith('catalog/')) return { data: { results: [{ kind: 'ingredient', id: 1, name: 'قهوه', unit: 'g', stock: null, initialized: false }], total_pages: 1 } }
      return { data: { results: [{ id: 7, supplier_name: 'تأمین‌کننده', purchase_date: '2026-10-31', total: '12000', status: posted ? 'posted' : 'draft', postable: !posted, lines: [{ kind: 'ingredient', item_id: 1, name: 'قهوه', quantity: '1', unit: 'g', unit_price: '12000', initialized: true }] }] } }
    }
    async post(url, data) { calls.push({ url, data }); posted = true; return { data: { status: 'posted', replayed: false } } }
  }
  const ui = mount(t, compile('view/BranchPurchasing.vue', {}, {
    '@/components/SupplierInvoiceFinance.vue': { default: { template: '<div></div>' } },
    '@/components/SupplierPayablesReport.vue': { default: { template: '<div></div>' } },
    '@/api/BaseAPI': { default: Api },
    'vue-router': { RouterLink },
    '@/api/restaurant.api': { default: { listBranch: async () => ({ data: { results: [{ id: 'b1', restaurant: 'r1', name: 'مجاز' }, { id: 'b2', restaurant: 'r2', name: 'خارجی' }] } }) } },
    '@/api/error': { getApiErrorMessage }, '@/store/restaurant': { useRestaurantStore: () => context },
  }), { mode: 'invoices' })
  await flush()
  assert.match(ui.text(), /نیاز به ثبت موجودی اولیه/)
  assert.doesNotMatch(ui.text(), /خارجی/)
  window.confirm = () => false
  await ui.button('ثبت نهایی').props.onClick()
  assert.equal(calls.length, 0)
  window.confirm = () => true
  await ui.button('ثبت نهایی').props.onClick()
  await flush()
  assert.equal(calls.length, 1)
  assert.equal(calls[0].url, 'menu/admin/branch-inventory/invoice-drafts/7/post/')
  assert.equal(calls[0].data.branch_id, undefined)
  assert.match(ui.text(), /ثبت نهایی‌شده/)
  assert.match(ui.text(), /فقط‌خواندنی/)
  assert.equal(ui.button('ثبت نهایی'), undefined)
})

test('uninitialized invoice is disabled and posting failures do not claim success', async t => {
  const context = reactive({ activeRestaurantId: 'r1', activeRole: 'purchase_manager' })
  let ready = false
  class Api {
    async get(url) {
      if (url.endsWith('context/')) return { data: { branches: [{ id: 'b1', name: 'شعبه' }], single_restaurant_branch: true } }
      if (url.endsWith('catalog/')) return { data: { results: [{ kind: 'ingredient', id: 1, name: 'شیر', unit: 'ml', stock: null, initialized: false }], total_pages: 1 } }
      return { data: { results: [{ id: 4, supplier_name: 'تأمین', purchase_date: '2026-10-31', total: '1', status: 'draft', postable: ready, lines: [{ kind: 'ingredient', item_id: 1, name: 'شیر', quantity: '1', unit: 'ml', unit_price: '1', initialized: ready }] }] } }
    }
    async post() { throw { response: { data: { detail: 'ثبت ناموفق بود' }, status: 400 } } }
  }
  const ui = mount(t, compile('view/BranchPurchasing.vue', {}, {
    '@/components/SupplierInvoiceFinance.vue': { default: { template: '<div></div>' } },
    '@/components/SupplierPayablesReport.vue': { default: { template: '<div></div>' } },
    '@/api/BaseAPI': { default: Api },
    'vue-router': { RouterLink },
    '@/api/restaurant.api': { default: { listBranch: async () => ({ data: { results: [{ id: 'b1', restaurant: 'r1', name: 'شعبه' }] } }) } },
    '@/api/error': { getApiErrorMessage }, '@/store/restaurant': { useRestaurantStore: () => context },
  }), { mode: 'invoices' })
  await flush()
  assert.equal(ui.button('ثبت نهایی').props.disabled, true)
  assert.match(ui.text(), /نیاز به ثبت موجودی اولیه/)
  ready = true
  const search = ui.all(el => el.type === 'form')[0]
  await search.props.onSubmit({ preventDefault() {} })
  // Reload drafts through a branch switch so that readiness comes from the server.
  context.activeRestaurantId = 'r2'; await flush(); context.activeRestaurantId = 'r1'; await flush()
  window.confirm = () => true
  await ui.button('ثبت نهایی').props.onClick()
  await flush()
  assert.match(ui.text(), /ثبت ناموفق بود/)
  assert.doesNotMatch(ui.text(), /فاکتور با موفقیت ثبت شد/)
  assert.match(ui.text(), /پیش‌نویس/)
})

test('owner verifies an existing count through the single-branch setup checklist', async t => {
  const context = reactive({ activeRestaurantId: 'r1', activeRole: 'owner' }), calls = []
  let initialized = false
  class Api {
    async get(url) {
      if (url.endsWith('context/')) return { data: { branches: [{ id: 'b1', name: 'شعبه' }], single_restaurant_branch: true } }
      if (url.endsWith('setup/')) return { data: { ready: initialized ? 1 : 0, remaining: initialized ? 0 : 1 } }
      return { data: { results: initialized ? [] : [{ kind: 'ingredient', id: 1, name: 'قهوه', unit: 'g', initialized: false, legacy_unallocated: '13.000' }], total_pages: 1 } }
    }
    async post(url, data) { calls.push({ url, data }); initialized = true; return { data: { id: 8 } } }
  }
  const ui = mount(t, compile('view/BranchPurchasing.vue', {}, {
    '@/components/SupplierInvoiceFinance.vue': { default: { template: '<div></div>' } },
    '@/components/SupplierPayablesReport.vue': { default: { template: '<div></div>' } },
    '@/api/BaseAPI': { default: Api }, 'vue-router': { RouterLink },
    '@/api/error': { getApiErrorMessage }, '@/store/restaurant': { useRestaurantStore: () => context },
  }), { mode: 'inventory' })
  await flush()
  assert.doesNotMatch(ui.text(), /انتخاب شعبه/)
  ui.button('آماده‌سازی اولیه انبار').props.onClick(); await flush()
  assert.match(ui.text(), /نیازمند تأیید: 1/)
  ui.button('ثبت موجودی اولیه').props.onClick(); await flush()
  const form = ui.all(el => el.type === 'form').find(el => ui.text(el).includes('موجودی اولیه قهوه'))
  const fields = ui.all(el => el.type === 'input', form)
  fields[0].props['onUpdate:modelValue']('10')
  fields[1].props['onUpdate:modelValue'](true)
  ui.all(el => el.type === 'textarea', form)[0].props['onUpdate:modelValue']('شمارش امروز')
  await flush(); window.confirm = () => true
  await form.props.onSubmit({ preventDefault() {} }); await flush()
  assert.equal(calls[0].url, 'menu/admin/branch-inventory/setup/')
  assert.equal(calls[0].data.quantity, '10')
  assert.equal(calls[0].data.confirm_legacy, true)
  assert.equal(calls[0].data.branch_id, undefined)
  assert.match(ui.text(), /نیازمند تأیید: 0/)
})

test('new supply is added to the invoice without a branch selector', async t => {
  const context = reactive({ activeRestaurantId: 'r1', activeRole: 'purchase_manager' }), calls = []
  class Api {
    async get(url) {
      if (url.endsWith('context/')) return { data: { branches: [{ id: 'b1', name: 'شعبه' }], single_restaurant_branch: true } }
      return { data: { results: [], total_pages: 1 } }
    }
    async post(url, data) { calls.push({ url, data }); return { data: { id: 11, name: data.name, kind: 'supply', initialized: true } } }
  }
  const ui = mount(t, compile('view/BranchPurchasing.vue', {}, {
    '@/components/SupplierInvoiceFinance.vue': { default: { template: '<div></div>' } },
    '@/components/SupplierPayablesReport.vue': { default: { template: '<div></div>' } },
    '@/api/BaseAPI': { default: Api }, 'vue-router': { RouterLink },
    '@/api/error': { getApiErrorMessage }, '@/store/restaurant': { useRestaurantStore: () => context },
  }), { mode: 'invoices' })
  await flush()
  ui.button('افزودن کالای مصرفی جدید').props.onClick(); await flush()
  const form = ui.all(el => el.type === 'form').find(el => ui.text(el).includes('ثبت کالا'))
  ui.all(el => el.type === 'input', form)[0].props['onUpdate:modelValue']('مایع نظافت')
  await flush(); await form.props.onSubmit({ preventDefault() {} }); await flush()
  assert.equal(calls[0].url, 'menu/admin/branch-inventory/catalog/')
  assert.equal(calls[0].data.branch_id, undefined)
  assert.match(ui.text(), /مایع نظافت/)
  assert.doesNotMatch(ui.text(), /انتخاب شعبه/)
})

test('multiple authorized branches require a deliberate selection', async t => {
  const context = reactive({ activeRestaurantId: 'r1', activeRole: 'purchase_manager' }), queries = []
  class Api {
    async get(url, config) {
      if (url.endsWith('context/')) return { data: { branches: [{ id: 'b1', name: 'اول' }, { id: 'b2', name: 'دوم' }], single_restaurant_branch: false } }
      queries.push(config.params); return { data: { results: [], total_pages: 1 } }
    }
  }
  const ui = mount(t, compile('view/BranchPurchasing.vue', {}, {
    '@/components/SupplierInvoiceFinance.vue': { default: { template: '<div></div>' } },
    '@/components/SupplierPayablesReport.vue': { default: { template: '<div></div>' } },
    '@/api/BaseAPI': { default: Api }, 'vue-router': { RouterLink },
    '@/api/error': { getApiErrorMessage }, '@/store/restaurant': { useRestaurantStore: () => context },
  }), { mode: 'inventory' })
  await flush()
  assert.match(ui.text(), /انتخاب شعبه/)
  assert.equal(queries.length, 0)
  ui.all(el => el.type === 'select')[0].props['onUpdate:modelValue']('b2')
  await flush()
  assert.equal(queries[0].branch_id, 'b2')
})

test('similar stock suggestions require an explicit selection before adding a line', async t => {
  const context = reactive({ activeRestaurantId: 'r1', activeRole: 'purchase_manager' })
  class Api {
    async get(url) {
      if (url.endsWith('context/')) return { data: { branches: [{ id: 'b1', name: 'شعبه' }] } }
      if (url.endsWith('catalog/')) return { data: { results: [{ kind: 'ingredient', id: 2, name: 'شیر پرچرب', unit: 'ml', match_type: 'similar', initialized: true, stock: '0' }], total_pages: 1 } }
      return { data: { results: [] } }
    }
  }
  const ui = mount(t, compile('view/BranchPurchasing.vue', {}, {
    '@/components/SupplierInvoiceFinance.vue': { default: { template: '<div></div>' } },
    '@/components/SupplierPayablesReport.vue': { default: { template: '<div></div>' } },
    '@/api/BaseAPI': { default: Api }, 'vue-router': { RouterLink },
    '@/api/error': { getApiErrorMessage }, '@/store/restaurant': { useRestaurantStore: () => context },
  }), { mode: 'invoices' })
  await flush()
  ui.all(el => el.type === 'input')[0].props['onUpdate:modelValue']('شيرپرچرب')
  await flush()
  assert.match(ui.text(), /نام‌های مشابه فقط پیشنهاد هستند/)
  assert.match(ui.text(), /از فهرست بالا حداقل یک قلم اضافه کنید/)
  ui.button('افزودن').props.onClick()
  await flush()
  assert.doesNotMatch(ui.text(), /از فهرست بالا حداقل یک قلم اضافه کنید/)
})
