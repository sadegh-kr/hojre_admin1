import assert from 'node:assert/strict'
import test from 'node:test'
import { h, reactive } from 'vue'
import { getApiErrorMessage } from '../src/api/error.js'
import { roleHome, roleMayVisit } from '../src/utils/staffNavigation.js'
import { compile, flush, mount } from './helpers/vueHarness.js'

test('restaurant role navigation keeps owner access, limits barista, and confines purchase manager', () => {
  for (const path of ['/dashboard', '/dashboard/orders', '/dashboard/item-list', '/dashboard/user-list', '/dashboard/staff-ingredients', '/dashboard/loyalty', '/dashboard/loyalty/customers/new']) {
    assert.equal(roleMayVisit('barista', path), true, path)
    assert.equal(roleMayVisit('purchase_manager', path), false, path)
    assert.equal(roleMayVisit('owner', path), true, path)
  }
  for (const path of ['/dashboard/admin-access', '/dashboard/cost-control/production-costs', '/dashboard/finance/statistics', '/dashboard/loyalty/wallets']) {
    assert.equal(roleMayVisit('barista', path), false, path)
    assert.equal(roleMayVisit('purchase_manager', path), false, path)
    assert.equal(roleMayVisit('legacy', path), true, path)
  }
  assert.equal(roleHome('purchase_manager'), '/dashboard/branch-stock')
  assert.equal(roleMayVisit('purchase_manager', '/dashboard/staff-pending'), true)
  assert.equal(roleMayVisit('purchase_manager', '/dashboard/branch-stock'), true)
  assert.equal(roleMayVisit('purchase_manager', '/dashboard/invoice-drafts'), true)
  assert.equal(roleMayVisit('barista', '/dashboard/invoice-drafts'), false)
})

test('sidebar keeps اصلی and orders for owners and baristas; purchase role shows only scoped limited entries', async t => {
  const context = reactive({ activeRole: 'owner' })
  const auth = reactive({ isAdmin: true, canAccessFinancials: true, user: { fullname: 'آزمایشی' }, logout() {} })
  const route = reactive({ path: '/dashboard', fullPath: '/dashboard' })
  const Link = { props: ['to'], render() { return h('a', { href: this.to }, this.$slots.default?.()) } }
  const icon = { render: () => h('i') }
  const ui = mount(t, compile('components/main/Sidebar.vue', { pricingWarningSummary: async () => ({ review_required_count: 0 }) }, {
    'vue-router': { RouterLink: Link, useRoute: () => route, useRouter: () => ({ push() {} }) },
    '@/store/auth': { useAuthStore: () => auth },
    '@/store/restaurant': { useRestaurantStore: () => context },
    '@/utils/staffNavigation': { roleMayVisit },
    '@/components/common/AppIcon.vue': { default: icon },
    '@/components/main/HojrehSidebarArt.vue': { default: icon },
  }))
  await flush()
  assert.match(ui.text(), /اصلی/)
  assert.match(ui.text(), /سفارش‌ها/)
  assert.match(ui.text(), /دستور تولید/)
  auth.canAccessFinancials = false; context.activeRole = 'barista'
  await flush()
  assert.match(ui.text(), /اصلی/)
  assert.match(ui.text(), /سفارش‌ها/)
  assert.match(ui.text(), /مواد اولیه/)
  assert.doesNotMatch(ui.text(), /دستور تولید/)
  context.activeRole = 'purchase_manager'
  await flush()
  assert.match(ui.text(), /انبار و محصولات/)
  assert.match(ui.text(), /ثبت فاکتور/)
  assert.doesNotMatch(ui.text(), /سفارش‌ها|مشتریان|داشبورد/)
  assert.equal(ui.all(el => el.type === 'a' && ['/dashboard/branch-stock', '/dashboard/invoice-drafts'].includes(el.props.href)).length, 2)
})

test('the owner can assign and revoke a scoped role using the actual manager component', async t => {
  const context = reactive({ activeRole: 'owner', activeRestaurantId: 'r1', activeRestaurant: { name: 'آزمایش' } })
  const calls = [], memberships = []
  const api = {
    getAdminUsers: async () => ({ data: { data: { results: [{ id: 'u1', fullname: 'همکار', phone_number: '0912', admin_role: 'regular_admin', is_active: true }] } } }),
    getRestaurantStaff: async () => ({ data: { data: memberships } }),
    setRestaurantStaffRole: async (restaurant, user, value) => { calls.push({ restaurant, user, value }); memberships.push({ user_id: user, name: 'همکار', role: value.role, branches: value.branches }) },
    revokeRestaurantStaffRole: async (restaurant, user) => { calls.push({ restaurant, user, revoke: true }); memberships.splice(0) },
  }
  const ui = mount(t, compile('components/RestaurantStaffManager.vue', {}, {
    '@/api/auth.api': { default: api },
    '@/api/restaurant.api': { default: { listBranch: async () => ({ data: { results: [{ id: 'b1', restaurant: 'r1', name: 'شعبه مجاز' }, { id: 'b2', restaurant: 'other', name: 'خارجی' }] } }) } },
    '@/api/error': { getApiErrorMessage },
    '@/store/restaurant': { useRestaurantStore: () => context },
  }))
  window.confirm = () => true
  await flush()
  assert.match(ui.text(), /شعبه مجاز/)
  assert.doesNotMatch(ui.text(), /خارجی/)
  const selects = ui.all(el => el.type === 'select')
  selects[1].props['onUpdate:modelValue']('u1')
  selects[2].props['onUpdate:modelValue']('purchase_manager')
  const checkbox = ui.all(el => el.type === 'input' && el.props.type === 'checkbox')[0]
  checkbox.props['onUpdate:modelValue'](['b1'])
  await flush()
  await ui.all(el => el.type === 'form')[0].props.onSubmit({ preventDefault() {} })
  await flush()
  assert.deepEqual(calls[0], { restaurant: 'r1', user: 'u1', value: { role: 'purchase_manager', branches: ['b1'] } })
  assert.match(ui.text(), /مسئول خرید/)
  await ui.button('لغو نقش').props.onClick()
  await flush()
  assert.deepEqual(calls[1], { restaurant: 'r1', user: 'u1', revoke: true })
})
