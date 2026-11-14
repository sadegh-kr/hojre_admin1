<template>
  <section class="cost-page" dir="rtl">
    <header class="cost-page-heading"><div><h2>مواد اولیه</h2><p>فهرست مواد ثبت‌شده برای رستوران انتخاب‌شده</p></div></header>
    <form class="cost-filter" @submit.prevent="load"><input v-model.trim="search" aria-label="جستجوی ماده اولیه" placeholder="جستجوی ماده اولیه"><button class="cost-primary" :disabled="loading">جستجو</button></form>
    <p v-if="error" class="cost-notice" role="alert">{{ error }}</p>
    <p v-if="loading" role="status">در حال دریافت مواد اولیه…</p>
    <div v-else class="resource-list"><article v-for="row in rows" :key="row.id"><strong>{{ row.name }}</strong><span>{{ row.category || 'بدون دسته‌بندی' }}</span><span>{{ row.unit }}</span></article><p v-if="!rows.length">ماده‌ای برای نمایش پیدا نشد.</p></div>
    <nav v-if="pages > 1" class="resource-pagination" aria-label="صفحه‌بندی مواد اولیه"><button class="cost-secondary" :disabled="page <= 1" @click="page--; load()">قبلی</button><span>صفحه {{ page.toLocaleString('fa-IR') }} از {{ pages.toLocaleString('fa-IR') }}</span><button class="cost-secondary" :disabled="page >= pages" @click="page++; load()">بعدی</button></nav>
  </section>
</template>
<script setup>
import { onMounted, ref, watch } from 'vue'
import BaseAPI from '@/api/BaseAPI.js'
import { getApiErrorMessage } from '@/api/error'
import { useRestaurantStore } from '@/store/restaurant'
const api = new BaseAPI(), context = useRestaurantStore(), rows = ref([]), search = ref(''), page = ref(1), pages = ref(1), loading = ref(false), error = ref('')
let generation = 0
async function load() {
  const request = ++generation
  loading.value = true; error.value = ''
  try {
    const { data } = await api.get('menu/admin/staff/ingredients/', { params: { restaurant_id: context.activeRestaurantId, search: search.value, page: page.value } })
    if (request === generation) { rows.value = data.results || []; pages.value = data.total_pages || 1 }
  } catch (cause) { if (request === generation) { rows.value = []; error.value = getApiErrorMessage(cause) } }
  finally { if (request === generation) loading.value = false }
}
watch(() => context.activeRestaurantId, () => { page.value = 1; load() })
onMounted(load)
</script>
