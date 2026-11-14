<template>
  <section class="branch-purchasing" dir="rtl">
    <h1>{{ invoices ? 'ثبت فاکتور' : 'انبار' }}</h1>
    <p v-if="invoices" class="notice" role="status">پیش‌نویس موجودی را تغییر نمی‌دهد. پس از تأیید فاکتور، موجودی به‌روزرسانی می‌شود.</p>
    <label v-if="branches.length > 1">شعبه <select v-model="branchId"><option value="">انتخاب شعبه</option><option v-for="branch in branches" :key="branch.id" :value="branch.id">{{ branch.name }}</option></select></label>
    <p v-if="!contextLoading && !loading && !branches.length && !error">شعبه مجازی برای این حساب تعریف نشده است.</p>
    <p v-if="loading || contextLoading">در حال دریافت اطلاعات…</p><p v-if="error" role="alert" class="error">{{ error }}</p>
    <template v-if="branchId">
      <div v-if="!invoices" class="actions"><RouterLink class="inventory-link" to="/dashboard/invoice-drafts">ثبت فاکتور جدید</RouterLink><button v-if="isOwner && singleRestaurantBranch" type="button" @click="toggleSetup">{{ setupMode ? 'بازگشت به انبار' : 'آماده‌سازی اولیه انبار' }}</button></div>
      <section v-if="setupMode && isOwner" class="panel"><h2>آماده‌سازی اولیه انبار</h2><p>برای هر کالای باقی‌مانده، مقدار واقعی شمارش‌شده را تأیید کنید. اقلام آماده تغییر نمی‌کنند.</p><p>آماده ثبت خرید: {{ setupSummary.ready }} — نیازمند تأیید: {{ setupSummary.remaining }}</p></section>
      <form class="search" @submit.prevent="page = 1; loadCatalog()"><input v-model.trim="search" maxlength="100" placeholder="جستجوی قلم" aria-label="جستجوی قلم"><input v-model.trim="categoryFilter" placeholder="دسته دقیق" aria-label="فیلتر دسته"><button>جستجو</button></form>
      <p v-if="search && items.some(item => item.match_type === 'similar')" role="status">نام‌های مشابه فقط پیشنهاد هستند؛ پیش از انتخاب، نوع کالا و واحد را بررسی کنید.</p>
      <div class="table-wrap"><table><thead><tr><th>قلم</th><th>دسته</th><th>واحد</th><th>موجودی شعبه</th><th>آخرین خرید</th><th>عملیات</th></tr></thead><tbody>
        <tr v-for="item in items" :key="`${item.kind}:${item.id}`"><td data-label="نام کالا">{{ item.name }} <small v-if="item.match_type === 'similar'">(پیشنهاد مشابه)</small></td><td data-label="دسته‌بندی">{{ item.category || '—' }}</td><td data-label="واحد">{{ unitLabel(item.unit) }}</td><td data-label="موجودی فعلی">{{ item.initialized ? group(item.stock) : 'نیاز به ثبت موجودی اولیه' }} <strong v-if="isLow(item)">هشدار کمبود</strong></td><td data-label="آخرین خرید">{{ item.last_purchase_date || '—' }} <span v-if="item.last_purchase_price">{{ group(item.last_purchase_price) }} تومان / {{ unitLabel(item.last_purchase_unit) }}</span></td><td data-label="عملیات"><button v-if="invoices" type="button" @click="addLine(item)">افزودن</button><button v-if="!item.initialized && isOwner" type="button" @click="startOpening(item)">ثبت موجودی اولیه</button><button v-if="item.initialized" type="button" @click="showMovements(item)">گردش‌ها</button></td></tr>
      </tbody></table><p v-if="!loading && !items.length">قلمی یافت نشد.</p></div>
      <nav class="pagination" aria-label="صفحات اقلام"><button :disabled="page <= 1" @click="page--; loadCatalog()">قبلی</button><span>{{ page }} / {{ pages }}</span><button :disabled="page >= pages" @click="page++; loadCatalog()">بعدی</button></nav>
      <form v-if="opening.item" class="panel" @submit.prevent="submitOpening"><h2>موجودی اولیه {{ opening.item.name }}</h2><label>تعداد شمارش‌شده ({{ unitLabel(opening.item.unit) }}) <input v-model="opening.quantity" inputmode="decimal" required></label><div v-if="singleRestaurantBranch"><p v-if="hasLegacy(opening.item)">مقدار ثبت‌شده قبلی: {{ group(opening.item.legacy_unallocated) }} {{ unitLabel(opening.item.unit) }}</p><label v-if="hasLegacy(opening.item)"><input v-model="opening.confirm_legacy" type="checkbox" required> تأیید می‌کنم مقدار ثبت‌شده قبلی با شمارش واقعی اصلاح شود.</label></div><label v-if="!singleRestaurantBranch && opening.item.kind === 'ingredient'">مقدار تخصیص به شعبه از موجودی قبلی <input v-model="opening.legacy_allocation" inputmode="decimal" required></label><label>توضیح شمارش <textarea v-model.trim="opening.note" required></textarea></label><button :disabled="saving">تأیید موجودی اولیه</button><button type="button" @click="opening.item = null">انصراف</button></form>
      <section v-if="history.item" class="panel"><h2>گردش {{ history.item.name }}</h2><p v-if="!history.rows.length">گردشی ثبت نشده است.</p><ul><li v-for="row in history.rows" :key="row.id">{{ movementLabel(row.type) }}: {{ group(row.quantity) }} — مانده {{ group(row.after) }} — {{ row.note }} — {{ row.actor }} — {{ row.created }}</li></ul><nav v-if="history.pages > 1" class="pagination" aria-label="صفحات گردش"><button :disabled="history.page <= 1" @click="showMovements(history.item, history.page - 1)">قبلی</button><span>{{ history.page }} / {{ history.pages }}</span><button :disabled="history.page >= history.pages" @click="showMovements(history.item, history.page + 1)">بعدی</button></nav><form v-if="isOwner" @submit.prevent="adjustStock"><h3>شمارش، برگشت، ضایعات یا اصلاح</h3><label>نوع <select v-model="adjustment.kind"><option value="count">شمارش واقعی</option><option value="return">برگشت به انبار</option><option value="waste">ضایعات</option><option value="adjustment">تغییر مثبت یا منفی</option></select></label><label>مقدار <input v-model="adjustment.quantity" inputmode="decimal" required></label><label>دلیل <textarea v-model.trim="adjustment.note" required></textarea></label><button :disabled="saving">ثبت گردش</button></form><button @click="history.item = null">بستن</button></section>
      <section class="panel"><button type="button" @click="showSupply = !showSupply">افزودن کالای مصرفی جدید</button><form v-if="showSupply" @submit.prevent="createSupply"><label>نام <input v-model.trim="supply.name" required maxlength="100"></label><button type="button" :disabled="!supply.name || loading" @click="searchSupplyCandidates">بررسی کالاهای مشابه</button><p>نتایج در فهرست بالا نمایش داده می‌شوند؛ در صورت انتخاب کالای موجود، نام و واحد آن را بررسی کنید.</p><label>دسته <input v-model.trim="supply.category" maxlength="80"></label><label>واحد پایه <select v-model="supply.unit"><option value="each">عدد</option><option value="g">گرم</option><option value="ml">میلی‌لیتر</option></select></label><button :disabled="saving">ثبت کالا</button></form></section>
      <template v-if="invoices">
        <button v-if="isOwner" type="button" @click="showSupplierReport = !showSupplierReport">{{showSupplierReport ? 'بستن حساب تأمین‌کنندگان' : 'حساب تأمین‌کنندگان'}}</button><SupplierPayablesReport v-if="isOwner && showSupplierReport" :key="reportRevision" :scope="financeScope" @updated="loadDrafts" />
        <form class="panel" @submit.prevent="saveDraft"><h2>{{ editingId ? 'ویرایش پیش‌نویس' : 'فاکتور جدید' }}</h2><div class="fields"><label>تأمین‌کننده <input v-model.trim="draft.supplier_name" required maxlength="128"></label><label>شماره فاکتور <input v-model.trim="draft.reference" maxlength="80"></label><label>تاریخ خرید <input v-model="draft.purchase_date" type="date" required></label></div>
          <p v-if="!draft.lines.length">از فهرست بالا حداقل یک قلم اضافه کنید.</p>
          <div v-for="(line, index) in draft.lines" :key="line.key" class="line"><strong>{{ line.name }}</strong><label>مقدار <input v-model="line.quantity" inputmode="decimal" required placeholder="۱"></label><label>واحد <select v-model="line.unit"><option v-for="unit in compatibleUnits(line.baseUnit)" :key="unit" :value="unit">{{ unitLabel(unit) }}</option></select></label><label>قیمت واحد (تومان) <input :value="group(line.unit_price)" inputmode="decimal" required @input="line.unit_price = normalize($event.target.value)"></label><span>جمع ردیف: {{ lineTotal(line) === null ? '—' : group(formatScaled(lineTotal(line))) }} تومان</span><button type="button" @click="draft.lines.splice(index, 1)">حذف</button></div><p v-if="draft.lines.length">جمع فاکتور: {{ draftTotal === null ? '—' : group(formatScaled(draftTotal)) }} تومان</p>
          <label>یادداشت <textarea v-model="draft.notes" maxlength="5000"></textarea></label><div class="actions"><button :disabled="saving || !draft.lines.length">{{ saving ? 'در حال ذخیره…' : 'ذخیره پیش‌نویس' }}</button><button v-if="editingId" type="button" @click="resetDraft">انصراف از ویرایش</button></div><p v-if="success" role="status">{{ success }}</p>
        </form>
        <section class="panel"><h2>فاکتورها</h2><p v-if="!drafts.length">فاکتوری ثبت نشده است.</p><article v-for="row in drafts" :key="row.id" class="draft"><strong>{{ row.supplier_name }}</strong> — {{ row.reference || 'بدون شماره' }} — {{ row.purchase_date }} — {{ row.status === 'posted' ? 'ثبت نهایی‌شده' : 'پیش‌نویس' }} <span>جمع: {{ group(row.total) }} تومان</span><ul><li v-for="(line, index) in row.lines" :key="index">{{ line.name }}: {{ line.quantity }} {{ unitLabel(line.unit) }} × {{ group(line.unit_price) }} = {{ group(line.line_total) }} تومان <span v-if="!line.initialized && row.status !== 'posted'">— نیاز به موجودی اولیه</span></li></ul><p v-if="row.status !== 'posted' && row.lines.some(line => !line.initialized)">برای ثبت نهایی این فاکتور، موجودی اولیه این اقلام باید توسط مالک تأیید شود: {{ row.lines.filter(line => !line.initialized).map(line => line.name).join('، ') }}</p><p v-else-if="row.status !== 'posted' && !row.postable">ثبت نهایی ممکن نیست؛ تاریخ، واحد و قیمت اقلام را بررسی کنید و در صورت نیاز با مالک هماهنگ کنید.</p><button v-if="row.can_edit" @click="editDraft(row)">ویرایش پیش‌نویس</button><button v-if="row.status !== 'posted'" :disabled="!row.postable || postingId !== null || editingId === row.id" @click="postInvoice(row)">ثبت نهایی</button><p v-if="editingId === row.id">برای ثبت نهایی ابتدا ویرایش را ذخیره یا لغو کنید.</p><p v-if="row.status === 'posted'">ثبت‌کننده: {{ row.posted_by }} — زمان ثبت: {{ row.posted_at }}. فاکتور فقط‌خواندنی است؛ اصلاح آن نیازمند روال جداگانه است.</p><SupplierInvoiceFinance v-if="row.status === 'posted'" :invoice="row" :scope="financeScope" :owner="isOwner" @updated="refreshFinancials" /></article><nav v-if="draftPages > 1" class="pagination" aria-label="صفحات فاکتور"><button :disabled="draftPage <= 1" @click="draftPage--; loadDrafts()">قبلی</button><span>{{ draftPage }} / {{ draftPages }}</span><button :disabled="draftPage >= draftPages" @click="draftPage++; loadDrafts()">بعدی</button></nav></section>
      </template>
    </template>
  </section>
</template>
<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import BaseAPI from '@/api/BaseAPI'
import SupplierInvoiceFinance from '@/components/SupplierInvoiceFinance.vue'
import SupplierPayablesReport from '@/components/SupplierPayablesReport.vue'
import { getApiErrorMessage } from '@/api/error'
import { useRestaurantStore } from '@/store/restaurant'
const props = defineProps({ mode: { type: String, default: 'inventory' } })
const invoices = computed(() => props.mode === 'invoices')
const context = useRestaurantStore(), api = new BaseAPI(), branches = ref([]), branchId = ref(''), items = ref([]), drafts = ref([]), draftPage = ref(1), draftPages = ref(1), search = ref(''), categoryFilter = ref(''), page = ref(1), pages = ref(1), loading = ref(false), saving = ref(false), postingId = ref(null), error = ref(''), success = ref('')
const isOwner = computed(() => context.activeRole === 'owner')
const showSupplierReport = ref(false), reportRevision = ref(0)
const opening = reactive({ item: null, quantity: '', legacy_allocation: '0', confirm_legacy: false, note: '' }), history = reactive({ item: null, rows: [], page: 1, pages: 1 })
const singleRestaurantBranch = ref(false), setupMode = ref(false), showSupply = ref(false), setupSummary = reactive({ ready: 0, remaining: 0 })
const contextLoading = ref(false)
const adjustment = reactive({ kind: 'count', quantity: '', note: '', key: '' })
const editingId = ref(null)
const supply = reactive({ name: '', category: '', unit: 'each' })
const draft = reactive({ supplier_name: '', reference: '', purchase_date: '', notes: '', lines: [] })
let generation = 0, lineKey = 0, catalogSequence = 0, draftSequence = 0, branchSequence = 0
const normalize = text => String(text).replace(/[۰-۹]/g, c => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(c))).replace(/[٠-٩]/g, c => String('٠١٢٣٤٥٦٧٨٩'.indexOf(c))).replace(/,/g, '')
const group = value => { const [whole, fraction] = String(value || '').split('.'); return whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (fraction === undefined ? '' : `.${fraction}`) }
const scaled = (value, digits) => { const text = normalize(value); if (!new RegExp(`^\\d+(?:\\.\\d{0,${digits}})?$`).test(text)) return null; const [whole, fraction = ''] = text.split('.'); return BigInt(whole) * (10n ** BigInt(digits)) + BigInt(fraction.padEnd(digits, '0') || '0') }
const lineTotal = line => { const quantity = scaled(line.quantity, 3), price = scaled(line.unit_price, 2); return quantity === null || price === null ? null : quantity * price }
const formatScaled = value => { const text = value.toString().padStart(6, '0'), fraction = text.slice(-5).replace(/0+$/, ''); return text.slice(0, -5) + (fraction ? `.${fraction}` : '') }
const draftTotal = computed(() => { const values = draft.lines.map(lineTotal); return values.some(value => value === null) ? null : values.reduce((sum, value) => sum + value, 0n) })
const unitLabel = unit => ({ g: 'گرم', kg: 'کیلوگرم', ml: 'میلی‌لیتر', l: 'لیتر', each: 'عدد', item: 'عدد' })[unit] || unit
const compatibleUnits = unit => unit === 'g' ? ['g', 'kg'] : unit === 'ml' ? ['ml', 'l'] : ['each']
const movementLabel = type => ({ opening_balance: 'افتتاح', purchase_receipt: 'رسید خرید', sale_consumption: 'مصرف سفارش', sale_reversal: 'برگشت سفارش', stock_return: 'برگشت به انبار', waste: 'ضایعات', stock_count_adjustment: 'شمارش', manual_adjustment: 'اصلاح دستی' })[type] || type
const milli = value => { const parts = String(value || '0').split('.'); return BigInt(parts[0] || '0') * 1000n + BigInt((parts[1] || '').padEnd(3, '0').slice(0, 3)) }
const isLow = item => item.initialized && item.low_stock_threshold && milli(item.low_stock_threshold) > 0n && milli(item.stock) <= milli(item.low_stock_threshold)
const params = () => ({ restaurant_id: context.activeRestaurantId, ...(branches.value.length > 1 ? { branch_id: branchId.value } : {}) })
const financeScope = computed(() => params())
const hasLegacy = item => item?.legacy_unallocated !== undefined && Number(item.legacy_unallocated) !== 0
function refreshFinancials() { reportRevision.value++; loadDrafts() }
function addLine(item) { draft.lines.push({ key: ++lineKey, kind: item.kind, item_id: item.id, name: item.name, baseUnit: item.unit, quantity: '', unit: item.unit, unit_price: '' }) }
function searchSupplyCandidates() { search.value = supply.name; categoryFilter.value = ''; page.value = 1; loadCatalog() }
function resetDraft() { editingId.value = null; draft.lines = []; draft.supplier_name = ''; draft.reference = ''; draft.notes = '' }
function editDraft(row) { editingId.value = row.id; draft.supplier_name = row.supplier_name; draft.reference = row.reference; draft.purchase_date = row.purchase_date; draft.notes = row.notes; draft.lines = row.lines.map(line => ({ key: ++lineKey, kind: line.kind, item_id: line.item_id, name: line.name, baseUnit: line.base_unit, quantity: line.quantity, unit: line.unit, unit_price: line.unit_price })) }
function startOpening(item) { opening.item = item; opening.quantity = ''; opening.legacy_allocation = '0'; opening.confirm_legacy = false; opening.note = 'شمارش فیزیکی و تأیید مالک' }
async function loadSetup() { if (!isOwner.value || !singleRestaurantBranch.value || !branchId.value) return; const current = generation; try { const response = await api.get('menu/admin/branch-inventory/setup/', { params: params() }); if (current === generation) Object.assign(setupSummary, response.data) } catch (cause) { if (current === generation) error.value = getApiErrorMessage(cause) } }
function toggleSetup() { setupMode.value = !setupMode.value; page.value = 1; loadCatalog(); if (setupMode.value) loadSetup() }
async function submitOpening() {
  if (saving.value || !opening.item || !window.confirm('افتتاح موجودی با این شمارش و تخصیص تأیید شود؟')) return
  saving.value = true; error.value = ''; const current = generation
  try { await api.post(singleRestaurantBranch.value ? 'menu/admin/branch-inventory/setup/' : 'menu/admin/branch-inventory/opening/', { ...params(), kind: opening.item.kind, item_id: opening.item.id, quantity: normalize(opening.quantity), legacy_allocation: normalize(opening.legacy_allocation), confirm_legacy: opening.confirm_legacy, note: opening.note }); if (current !== generation) return; opening.item = null; await loadCatalog(); await loadDrafts(); await loadSetup() }
  catch (cause) { if (current === generation) error.value = getApiErrorMessage(cause) } finally { saving.value = false }
}
async function showMovements(item, pageNumber = 1) {
  error.value = ''; const current = generation
  try { const response = await api.get(`menu/admin/branch-inventory/balances/${item.balance_id}/movements/`, { params: { ...params(), page: pageNumber } }); if (current === generation) { history.item = item; history.rows = response.data.results; history.page = response.data.page || 1; history.pages = response.data.total_pages || 1; adjustment.key = crypto.randomUUID(); adjustment.quantity = ''; adjustment.note = '' } }
  catch (cause) { if (current === generation) error.value = getApiErrorMessage(cause) }
}
async function adjustStock() {
  if (saving.value || !history.item || !window.confirm('این گردش موجودی ثبت شود؟')) return
  saving.value = true; error.value = ''; const current = generation; const item = history.item
  try { await api.post(`menu/admin/branch-inventory/balances/${item.balance_id}/movements/`, { ...params(), kind: adjustment.kind, quantity: normalize(adjustment.quantity), note: adjustment.note, idempotency_key: adjustment.key }); if (current !== generation) return; await loadCatalog(); await showMovements(item) }
  catch (cause) { if (current === generation) error.value = getApiErrorMessage(cause) } finally { saving.value = false }
}
async function postInvoice(row) {
  if (postingId.value !== null || !row.postable || !window.confirm('ثبت نهایی فاکتور و ورود موجودی تأیید شود؟ پس از ثبت، فاکتور قابل ویرایش نیست.')) return
  postingId.value = row.id; error.value = ''; success.value = ''; const current = generation
  try { const response = await api.post(`menu/admin/branch-inventory/invoice-drafts/${row.id}/post/`, params()); if (current !== generation) return; success.value = response.data.replayed ? 'فاکتور قبلاً ثبت نهایی شده بود.' : 'فاکتور با موفقیت ثبت شد و موجودی انبار به‌روزرسانی شد.'; await loadCatalog(); await loadDrafts(); reportRevision.value++ }
  catch (cause) { if (current === generation) error.value = getApiErrorMessage(cause) } finally { postingId.value = null }
}
async function loadBranches() {
  branches.value = []; branchId.value = ''; singleRestaurantBranch.value = false; setupMode.value = false; showSupply.value = false; items.value = []; drafts.value = []; draft.lines = []; error.value = ''; contextLoading.value = true; const current = ++generation, sequence = ++branchSequence
  try { const response = await api.get('menu/admin/branch-inventory/context/', { params: { restaurant_id: context.activeRestaurantId } }); if (current !== generation) return; branches.value = response.data.branches || []; singleRestaurantBranch.value = Boolean(response.data.single_restaurant_branch); if (branches.value.length === 1) branchId.value = branches.value[0].id }
  catch (cause) { if (current === generation) error.value = getApiErrorMessage(cause) }
  finally { if (sequence === branchSequence) contextLoading.value = false }
}
async function loadCatalog() {
  if (!branchId.value) return
  const current = generation, sequence = ++catalogSequence; loading.value = true; error.value = ''
  try { const response = await api.get('menu/admin/branch-inventory/catalog/', { params: { ...params(), search: search.value, category: categoryFilter.value, needs_setup: setupMode.value ? 'true' : undefined, page: page.value } }); if (current === generation && sequence === catalogSequence) { items.value = response.data.results; pages.value = response.data.total_pages } }
  catch (cause) { if (current === generation && sequence === catalogSequence) error.value = getApiErrorMessage(cause) }
  finally { if (current === generation && sequence === catalogSequence) loading.value = false }
}
async function loadDrafts() {
  if (!invoices.value || !branchId.value) return
  const current = generation, sequence = ++draftSequence
  try { const response = await api.get('menu/admin/branch-inventory/invoice-drafts/', { params: { ...params(), page: draftPage.value } }); if (current === generation && sequence === draftSequence) { drafts.value = response.data.results; draftPages.value = response.data.total_pages || 1 } }
  catch (cause) { if (current === generation && sequence === draftSequence) error.value = getApiErrorMessage(cause) }
}
async function createSupply() {
  if (saving.value) return; saving.value = true; error.value = ''; const current = generation
  try { const unit = supply.unit; const response = await api.post('menu/admin/branch-inventory/catalog/', { ...params(), ...supply }); if (current !== generation) return; if (invoices.value) addLine({ ...response.data, unit }); supply.name = ''; supply.category = ''; showSupply.value = false; await loadCatalog(); await loadSetup() }
  catch (cause) { if (current === generation) error.value = getApiErrorMessage(cause) } finally { saving.value = false }
}
async function saveDraft() {
  if (saving.value) return; saving.value = true; error.value = ''; success.value = ''; const current = generation
  try { const body = { ...params(), ...draft, lines: draft.lines.map(row => ({ kind: row.kind, item_id: row.item_id, quantity: normalize(row.quantity), unit: row.unit, unit_price: normalize(row.unit_price) })) }; if (editingId.value) await api.patch(`menu/admin/branch-inventory/invoice-drafts/${editingId.value}/`, body); else await api.post('menu/admin/branch-inventory/invoice-drafts/', body); if (current !== generation) return; success.value = 'پیش‌نویس ذخیره شد؛ هیچ رسیدی ثبت نشده است.'; resetDraft(); await loadDrafts() }
  catch (cause) { if (current === generation) error.value = getApiErrorMessage(cause) } finally { saving.value = false }
}
watch(() => context.activeRestaurantId, loadBranches)
watch(invoices, () => { drafts.value = []; if (invoices.value && branchId.value) loadDrafts() })
watch(branchId, () => { generation++; page.value = 1; draftPage.value = 1; setupMode.value = false; items.value = []; drafts.value = []; loading.value = false; error.value = ''; resetDraft(); opening.item = null; history.item = null; success.value = ''; if (branchId.value) { loadCatalog(); loadDrafts() } }, { flush: 'sync' })
onMounted(loadBranches)
</script>
<style scoped>
.branch-purchasing{color:var(--text);padding:1rem}.notice,.panel{background:var(--surface);border:1px solid var(--border);border-radius:var(--card-radius);padding:1rem;margin:1rem 0}.notice{color:var(--muted)}.fields,.line,.actions,.search,.pagination{display:flex;gap:.75rem;flex-wrap:wrap;align-items:end;margin:.8rem 0}.inventory-link{display:inline-flex;align-items:center;padding:.6rem .9rem;border-radius:8px;background:var(--primary);color:var(--on-primary);text-decoration:none;font-weight:700}label{display:grid;gap:.35rem;margin:.5rem 0}input,select,textarea,button{font:inherit;color:var(--text);background:var(--surface);border:1px solid var(--border);border-radius:8px;padding:.6rem}button{cursor:pointer}button:disabled{opacity:.55;cursor:not-allowed}.table-wrap{overflow:auto}table{width:100%;border-collapse:collapse}th,td{text-align:right;padding:.7rem;border-bottom:1px solid var(--border)}.error{color:var(--color-danger,#c33)}.draft{border-top:1px solid var(--border);padding:.8rem 0}.draft span{display:inline-block;margin-inline:1rem}.line{border-top:1px solid var(--border);padding:.8rem 0}@media(max-width:600px){.line>*{width:100%}.branch-purchasing{padding:.5rem}table,tbody,tr,td{display:block;width:100%}thead{display:none}tr{margin:.75rem 0;border:1px solid var(--border);border-radius:12px;background:var(--surface)}td{display:flex;align-items:center;justify-content:space-between;gap:.75rem;flex-wrap:wrap;text-align:left;padding:.55rem .75rem}td::before{content:attr(data-label);font-weight:700;color:var(--muted);margin-inline-end:auto}td:last-child{border-bottom:0}}
</style>
