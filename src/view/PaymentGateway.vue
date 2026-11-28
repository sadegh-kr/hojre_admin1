<template>
  <section class="gateway" dir="rtl" :aria-busy="busy">
    <h1>درگاه پرداخت زرین‌پال</h1>
    <p v-if="error" role="alert">{{ error }}</p>
    <p v-if="message" role="status">{{ message }}</p>
    <form v-if="state" @submit.prevent="save(false)">
      <p>{{ state.configured ? 'شناسهٔ پذیرنده ذخیره شده است.' : 'شناسهٔ پذیرنده وارد نشده است.' }}
        {{ state.enabled ? 'پرداخت آنلاین فعال است.' : 'پرداخت آنلاین غیرفعال است.' }}</p>
      <label>نشانی بازگشت
        <input :value="state.callback_url" dir="ltr" readonly />
      </label>
      <label>محیط درگاه
        <select v-model="mode" :disabled="busy">
          <option value="sandbox">آزمایشی</option>
          <option value="production">عملیاتی</option>
        </select>
      </label>
      <label>شناسهٔ پذیرنده
        <input v-model.trim="merchant" type="password" maxlength="36" dir="ltr" autocomplete="new-password"
          placeholder="برای حفظ شناسهٔ ذخیره‌شده، خالی بگذارید" :disabled="busy" />
      </label>
      <p v-if="state.tested_at">
        آخرین آزمون {{ new Date(state.tested_at).toLocaleString('fa-IR') }}
        · {{ outcomes[state.test_result] }}
      </p>
      <div class="gateway-actions">
        <button class="admin-button admin-button--primary" :disabled="busy || !dirty" type="submit">ذخیرهٔ تنظیمات</button>
        <button class="admin-button admin-button--secondary" :disabled="busy || dirty || !state.configured" type="button" @click="probe">آزمون اتصال</button>
        <button v-if="state.enabled" class="admin-button admin-button--secondary" :disabled="busy" type="button" @click="save(false)">غیرفعال کردن</button>
      </div>
      <template v-if="!state.enabled && state.mode === 'production' && state.test_result === 'ok' && !dirty">
        <label class="gateway-confirm">
          <input v-model="confirmed" type="checkbox" /> نشانی بازگشت با نشانی ثبت‌شدهٔ این درگاه در زرین‌پال مطابقت دارد.
        </label>
        <button class="admin-button admin-button--primary" :disabled="busy || !confirmed" type="button" @click="save(true)">فعال‌سازی پرداخت آنلاین</button>
      </template>
    </form>
  </section>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import BaseAPI from '@/api/BaseAPI'
import { getApiErrorMessage } from '@/api/error'
import { useRestaurantStore } from '@/store/restaurant'

const api = new BaseAPI()
const restaurant = useRestaurantStore()
const state = ref(null)
const mode = ref('sandbox')
const merchant = ref('')
const busy = ref(false)
const confirmed = ref(false)
const error = ref('')
const message = ref('')
const dirty = computed(() => merchant.value.length > 0 || mode.value !== state.value?.mode)
const outcomes = { ok: 'ارتباط برقرار شد', rejected: 'پذیرنده توسط زرین‌پال تأیید نشد', unavailable: 'پاسخ معتبر از زرین‌پال دریافت نشد' }

async function request(method, data) {
  const id = restaurant.activeRestaurantId
  const path = `user/admin/restaurants/${id}/payment-gateway/`
  busy.value = true
  error.value = ''
  message.value = ''
  try {
    const response = await api[method](path, data)
    if (id !== restaurant.activeRestaurantId) return
    state.value = response.data
    mode.value = response.data.mode
    confirmed.value = false
    if (method === 'put') message.value = 'تنظیمات ذخیره شد.'
    if (method === 'post') message.value = outcomes[response.data.test_result]
  } catch (err) {
    if (id === restaurant.activeRestaurantId) error.value = getApiErrorMessage(err, 'عملیات درگاه انجام نشد.')
  } finally {
    busy.value = false
  }
}

function save(enabled) {
  const value = merchant.value
  merchant.value = ''
  return request('put', { mode: mode.value, enabled, callback_registered: confirmed.value, ...(value && { merchant_id: value }) })
}

function probe() { return request('post', {}) }

watch(() => restaurant.activeRestaurantId, id => {
  state.value = null
  merchant.value = ''
  if (id) request('get')
}, { immediate: true })
</script>

<style scoped>
.gateway { max-inline-size: 44rem; margin-inline: auto; padding: 1.25rem; }
.gateway form, .gateway label { display: grid; gap: .65rem; }
.gateway form { gap: 1rem; }
.gateway input:not([type=checkbox]), .gateway select { min-block-size: 44px; inline-size: 100%; padding-inline: .65rem; }
.gateway .gateway-confirm { display: flex; align-items: center; }
.gateway-actions { display: flex; flex-wrap: wrap; gap: .65rem; }
.gateway button { min-block-size: 44px; }
</style>
