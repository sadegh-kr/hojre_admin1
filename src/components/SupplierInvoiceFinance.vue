<script setup>
import { ref } from 'vue'
import BaseAPI from '@/api/BaseAPI'
import { getApiErrorMessage } from '@/api/error'
const props = defineProps({ invoice: { type: Object, required: true }, scope: { type: Object, required: true }, owner: Boolean })
const emit = defineEmits(['updated'])
const api = new BaseAPI(), open = ref(false), loading = ref(false), saving = ref(false), error = ref(''), finance = ref(null)
const form = ref({ amount: '', payment_date: '', method: 'transfer', reference: '', note: '', confirmed: false, idempotency_key: '' })
const prefix = () => `menu/admin/branch-inventory/invoice-drafts/${props.invoice.id}/`
const group = value => { if (value == null) return 'نامشخص'; const [n, f] = String(value).split('.'); const part = (f || '').replace(/0+$/, ''); return n.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (part ? `.${part}` : '') }
const normalize = value => String(value).replace(/[۰-۹]/g, c => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(c))).replace(/[٠-٩]/g, c => String('٠١٢٣٤٥٦٧٨٩'.indexOf(c))).replace(/[,٬]/g, '')
async function load() { loading.value = true; error.value = ''; try { finance.value = (await api.get(prefix() + 'finance/', { params: props.scope })).data } catch (e) { error.value = getApiErrorMessage(e) } finally { loading.value = false } }
async function toggle() { open.value = !open.value; if (open.value) await load() }
function newKey() { form.value.idempotency_key = crypto.randomUUID() }
async function submit() {
  if (saving.value || !form.value.confirmed) return
  if (!form.value.idempotency_key) newKey()
  saving.value = true; error.value = ''
  try {
    const endpoint = finance.value.payment_status === 'unknown' ? 'reconcile/' : 'settlements/'
    finance.value = (await api.post(prefix() + endpoint, { ...props.scope, ...form.value, amount: normalize(form.value.amount) })).data
    form.value = { amount: '', payment_date: '', method: 'transfer', reference: '', note: '', confirmed: false, idempotency_key: '' }
    emit('updated')
  } catch (e) { error.value = getApiErrorMessage(e) } finally { saving.value = false }
}
</script>
<template>
  <section class="supplier-finance">
    <p>وضعیت تسویه: <strong>{{ invoice.finance?.payment_status_label || 'نامشخص' }}</strong> · مبلغ پرداخت‌شده: {{ group(invoice.finance?.paid_amount) }} تومان · مانده بدهی: {{ group(invoice.finance?.remaining_amount) }} تومان</p>
    <button type="button" @click="toggle">{{ open ? 'بستن جزئیات مالی' : 'جزئیات و تاریخچه پرداخت' }}</button>
    <template v-if="open"><p v-if="loading">در حال دریافت…</p><p v-if="error" class="error" role="alert">{{error}}</p>
      <template v-if="finance"><p>مبلغ کل فاکتور: {{group(finance.invoice_total)}} تومان · {{finance.payment_status_label}}</p><p v-if="finance.payment_status === 'unknown'">وضعیت پرداخت تاریخی نامشخص است و در جمع بدهی تأییدشده محاسبه نمی‌شود.</p>
        <template v-if="owner"><h4>تاریخچه پرداخت‌ها</h4><p v-if="!finance.payments?.length">پرداختی ثبت نشده است.</p><ul><li v-for="entry in finance.payments" :key="entry.id">{{entry.kind === 'opening' ? 'تأیید تاریخی' : 'پرداخت دستی'}} · {{group(entry.amount)}} تومان · {{entry.payment_date}} · {{entry.method}} · {{entry.reference}} · {{entry.note}} · {{entry.actor}}</li></ul></template>
        <form v-if="owner && finance.payment_status !== 'paid'" @submit.prevent="submit"><h4>{{finance.payment_status === 'unknown' ? 'تعیین وضعیت تاریخی' : 'ثبت پرداخت'}}</h4><p v-if="finance.payment_status === 'unknown'">مبلغ پرداخت‌شدهٔ تاریخی را با استناد وارد کنید؛ برای تأیید پرداخت‌نشدن صفر وارد کنید.</p><label>مبلغ (تومان) <input v-model="form.amount" inputmode="decimal" required :disabled="saving"></label><label>تاریخ پرداخت یا تأیید <input v-model="form.payment_date" type="date" required :disabled="saving"></label><label>روش <select v-model="form.method" :disabled="saving"><option value="transfer">انتقال بانکی</option><option value="cash">نقدی</option><option value="pos">کارت</option><option value="other">سایر</option></select></label><label>شماره پیگیری <input v-model.trim="form.reference" maxlength="128" :disabled="saving"></label><label>توضیح یا منبع تأیید <textarea v-model.trim="form.note" :required="finance.payment_status === 'unknown'" maxlength="1000" :disabled="saving"></textarea></label><label><input v-model="form.confirmed" type="checkbox" required :disabled="saving"> صحت اطلاعات و پرداخت ثبت‌شده را تأیید می‌کنم.</label><button :disabled="saving || !form.confirmed">{{saving ? 'در حال ثبت…' : finance.payment_status === 'unknown' ? 'تأیید وضعیت تاریخی' : 'ثبت پرداخت'}}</button></form>
      </template>
    </template>
  </section>
</template>
<style scoped>.supplier-finance{margin:.8rem 0;padding:.8rem;border:1px solid var(--border);border-radius:10px}.supplier-finance label{display:grid;gap:.3rem;margin:.5rem 0}.supplier-finance input,.supplier-finance select,.supplier-finance textarea,.supplier-finance button{font:inherit;padding:.5rem;border:1px solid var(--border);border-radius:8px;color:var(--text);background:var(--surface)}.supplier-finance button{cursor:pointer}.supplier-finance button:disabled{opacity:.5}.error{color:var(--color-danger,#c33)}</style>
