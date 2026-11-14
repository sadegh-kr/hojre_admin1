<script setup>
import { onMounted, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import loyaltyApi from '@/api/loyalty.api'
import { getApiErrorMessage } from '@/api/error'
import { useRestaurantStore } from '@/store/restaurant'
const restaurant = useRestaurantStore()
const data = ref(null), loading = ref(false), error = ref(''), page = ref(1), filter = ref('debtors'), ordering = ref('-outstanding_debt')
let sequence = 0
const fa = value => Number(value || 0).toLocaleString('fa-IR')
async function load() {
  const request = ++sequence
  loading.value = true; error.value = ''; data.value = null
  try { const result = await loyaltyApi.debtors({ page: page.value, debt: filter.value, ordering: ordering.value }); if (request === sequence) data.value = result }
  catch (e) { if (request === sequence) error.value = getApiErrorMessage(e) }
  finally { if (request === sequence) loading.value = false }
}
watch([filter, ordering], () => { page.value = 1; load() })
watch(() => restaurant.activeRestaurantId, () => { page.value = 1; load() })
onMounted(load)
</script>
<template>
  <section class="loyalty-card loyalty-table-wrap" aria-label="مشتریان بدهکار">
    <header class="loyalty-header"><div><h2>مشتریان بدهکار</h2><p>ماندهٔ فعلی سفارش‌های پذیرفته‌شده؛ مستقل از بازهٔ گزارش پایین صفحه</p></div><button class="admin-button admin-button--secondary" :disabled="loading" @click="load">به‌روزرسانی</button></header>
    <p>سفارش‌های تاریخی مبهم، سفارش‌های آنلاین و موارد عودت یا پرداخت نامشخص در این گزارش وارد نشده‌اند.</p>
    <p v-if="error" class="loyalty-error" role="alert">{{ error }}</p><p v-if="loading" class="loyalty-empty">در حال دریافت بدهی‌ها…</p>
    <template v-if="data">
      <div class="loyalty-stats"><article class="loyalty-stat"><small>تعداد مشتریان بدهکار</small><strong>{{fa(data.summary.customers)}}</strong></article><article class="loyalty-stat"><small>مجموع بدهی مشتریان</small><strong>{{fa(data.summary.total)}} تومان</strong></article><article class="loyalty-stat"><small>تعداد سفارش‌های پرداخت‌نشده</small><strong>{{fa(data.summary.orders)}}</strong></article></div>
      <div class="loyalty-filters"><label>مشتریان<select v-model="filter"><option value="all">همه مشتریان</option><option value="debtors">فقط بدهکاران</option></select></label><label>ترتیب<select v-model="ordering"><option value="-outstanding_debt">بیشترین بدهی</option><option value="outstanding_debt">کمترین بدهی</option></select></label></div>
      <table class="loyalty-table"><thead><tr><th>مشتری</th><th>کد عضویت</th><th>موبایل</th><th>بدهی</th><th>تعداد سفارش</th><th>قدیمی‌ترین</th></tr></thead><tbody><tr v-for="m in data.results" :key="m.customer_id"><td><RouterLink :to="`/dashboard/loyalty/customers/${m.customer_id}`">{{m.name || 'بدون نام'}}</RouterLink></td><td>{{m.membership_code}}</td><td>{{m.masked_phone}}</td><td>{{Number(m.outstanding_debt) ? `${fa(m.outstanding_debt)} تومان` : 'بدون بدهی'}}</td><td>{{fa(m.outstanding_orders_count)}}</td><td>{{m.oldest_outstanding_order ? new Date(m.oldest_outstanding_order).toLocaleDateString('fa-IR') : '—'}}</td></tr><tr v-if="!data.results.length"><td colspan="6">مشتری‌ای یافت نشد.</td></tr></tbody></table>
      <nav v-if="data.total_pages > 1" class="loyalty-pagination"><button :disabled="page <= 1" @click="page--; load()">قبلی</button><span>{{fa(page)}} / {{fa(data.total_pages)}}</span><button :disabled="page >= data.total_pages" @click="page++; load()">بعدی</button></nav>
    </template>
  </section>
</template>
