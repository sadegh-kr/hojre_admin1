<template>
  <section class="sms-settings" dir="rtl" :aria-busy="busy">
    <h1>پیامک و ورود کاربران</h1>
    <p v-if="error" role="alert">{{ error }}</p>
    <p v-if="message" role="status">{{ message }}</p>
    <template v-if="settings">
      <p>ارائه‌دهنده آی‌پی‌پنل · {{ settings.enabled ? 'ورود پیامکی فعال است' : 'ورود پیامکی غیرفعال است' }}</p>
      <form @submit.prevent="save">
        <fieldset :disabled="busy">
          <label>کلید اتصال آی‌پی‌پنل
            <input v-model.trim="apiKey" type="password" dir="ltr" autocomplete="new-password"
              :placeholder="settings.configured ? '••••••••' : ''" />
            <small v-if="settings.configured">کلید ذخیره شده است. برای نگه داشتن آن، این فیلد را خالی بگذارید.</small>
          </label>
          <label>شمارهٔ فرستنده با ‎+98
            <input v-model.trim="form.sender" dir="ltr" inputmode="tel" required />
          </label>
          <label>شناسهٔ الگوی رمز یک‌بارمصرف
            <input v-model.trim="form.pattern" dir="ltr" required />
          </label>
          <label>نام متغیر رمز در الگو
            <input v-model.trim="form.variable" dir="ltr" required />
          </label>
          <div class="times">
            <label>اعتبار رمز به ثانیه
              <input v-model.number="form.expiry_seconds" type="number" min="90" max="180" required />
            </label>
            <label>فاصلهٔ ارسال دوباره به ثانیه
              <input v-model.number="form.cooldown_seconds" type="number" min="60" max="120" required />
            </label>
          </div>
          <label class="check"><input v-model="form.enabled" type="checkbox" :disabled="needsProbe" /> فعال‌سازی ورود پیامکی</label>
          <p v-if="needsProbe">تنظیمات را ذخیره کنید و آزمون اتصال را اجرا کنید.</p>
          <div class="actions">
            <button type="submit" class="admin-button admin-button--primary">ذخیرهٔ تنظیمات</button>
            <button type="button" class="admin-button admin-button--secondary" :disabled="!settings.configured || dirty"
              @click="request('post', { action: 'probe' })">آزمون اتصال بدون ارسال پیامک</button>
          </div>
        </fieldset>
      </form>
      <p v-if="settings.tested_at">
        آخرین آزمون {{ new Date(settings.tested_at).toLocaleString('fa-IR') }} ·
        {{ settings.connection_status === 'ok' ? 'الگوی فعال تأیید شد' : 'الگو یا اتصال تأیید نشد' }}
      </p>
      <form v-if="settings.connection_status === 'ok'" @submit.prevent="sendTest">
        <fieldset :disabled="busy || dirty">
          <legend>پیامک آزمایشی واقعی</legend>
          <label>شمارهٔ همراه گیرنده
            <input v-model.trim="phone" type="tel" dir="ltr" autocomplete="off" required />
          </label>
          <label class="check"><input v-model="confirmed" type="checkbox" required /> ارسال یک پیامک و کسر از اعتبار را تأیید می‌کنم.</label>
          <button type="submit" class="admin-button admin-button--secondary" :disabled="!confirmed">ارسال یک پیامک</button>
        </fieldset>
      </form>
    </template>
  </section>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import BaseAPI from '@/api/BaseAPI'
import { getApiErrorMessage } from '@/api/error'
import { useRestaurantStore } from '@/store/restaurant'

const api = new BaseAPI()
const restaurant = useRestaurantStore()
const settings = ref(null)
const form = ref({})
const apiKey = ref('')
const phone = ref('')
const confirmed = ref(false)
const busy = ref(false)
const error = ref('')
const message = ref('')
const fields = ['sender', 'pattern', 'variable', 'expiry_seconds', 'cooldown_seconds', 'enabled']
const connectionChanged = computed(() => !!apiKey.value || ['sender', 'pattern', 'variable']
  .some(field => form.value[field] !== settings.value?.[field]))
const needsProbe = computed(() => connectionChanged.value || settings.value?.connection_status !== 'ok')
const dirty = computed(() => !!apiKey.value || fields.some(field => form.value[field] !== settings.value?.[field]))

async function request(method, data) {
  const id = restaurant.activeRestaurantId
  busy.value = true
  error.value = message.value = ''
  try {
    const result = await api[method](`user/admin/restaurants/${id}/sms-settings/`, data)
    if (id !== restaurant.activeRestaurantId) return
    if (data?.action === 'send_test') {
      message.value = result.data.message
      return
    }
    settings.value = result.data
    form.value = Object.fromEntries(fields.map(field => [field, result.data[field]]))
    if (method === 'put') message.value = 'تنظیمات ذخیره شد.'
  } catch (failure) {
    if (id === restaurant.activeRestaurantId) error.value = getApiErrorMessage(failure, 'درخواست انجام نشد.')
  } finally {
    if (id === restaurant.activeRestaurantId) busy.value = false
  }
}

function save() {
  const payload = { ...form.value, enabled: form.value.enabled && !needsProbe.value }
  if (apiKey.value) payload.api_key = apiKey.value
  apiKey.value = ''
  return request('put', payload)
}

function sendTest() {
  if (!confirmed.value) return
  confirmed.value = false
  return request('post', { action: 'send_test', phone_number: phone.value, confirmed: true })
}

watch(() => restaurant.activeRestaurantId, id => {
  settings.value = null
  apiKey.value = phone.value = ''
  confirmed.value = false
  if (id) request('get')
}, { immediate: true })
</script>

<style scoped>
.sms-settings { max-inline-size: 44rem; margin-inline: auto; padding: 1.25rem; }
fieldset, label { display: grid; gap: .5rem; }
fieldset { border: 0; padding: 0; margin-block: 1rem; gap: 1rem; }
input:not([type=checkbox]) { min-block-size: 44px; inline-size: 100%; padding-inline: .65rem; }
.check, .actions, .times { display: flex; flex-wrap: wrap; align-items: center; gap: .7rem; }
.times > label { flex: 1 1 10rem; }
.actions button, form button { min-block-size: 44px; }
</style>
