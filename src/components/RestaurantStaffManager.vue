<template>
  <section v-if="context.activeRole === 'owner'" class="staff-manager" dir="rtl">
    <header><h2>نقش کارکنان این رستوران</h2><p>نقش و شعبه‌ها فقط برای {{ context.activeRestaurant?.name }} ثبت می‌شوند.</p></header>
    <p v-if="error" class="form-error" role="alert">{{ error }}</p>
    <form class="staff-form" @submit.prevent="assign">
      <label>عملیات<select v-model="creating"><option :value="false">تعیین دسترسی حساب موجود</option><option :value="true">ساخت حساب کارمند</option></select></label>
      <template v-if="creating">
        <label>نام کارمند<input v-model.trim="employee.fullname" required maxlength="100"></label>
        <label>شماره همراه<input v-model.trim="employee.phone_number" required inputmode="numeric" dir="ltr"></label>
        <label>رمز اولیه<input v-model="employee.password" required type="password" minlength="8" autocomplete="new-password"></label>
      </template>
      <template v-else>
        <label>جستجوی کارمند<input v-model.trim="search" placeholder="نام یا شماره موبایل" @input="searchPeople"></label>
        <label>کارمند<select v-model="userId" required><option value="">انتخاب کارمند</option><option v-for="person in people" :key="person.id" :value="person.id">{{ person.fullname }} · {{ person.phone_number }}</option></select></label>
      </template>
      <label>نقش<select v-model="role"><option value="barista">باریستا</option><option value="purchase_manager">مسئول خرید</option></select></label>
      <fieldset><legend>شعب مجاز</legend><label v-for="branch in branches" :key="branch.id" class="branch-option"><input v-model="selectedBranches" type="checkbox" :value="branch.id">{{ branch.name }}</label><small v-if="!branches.length">شعبه‌ای در این رستوران پیدا نشد.</small></fieldset>
      <button class="admin-button admin-button--primary" :disabled="saving || (!creating && !userId) || !selectedBranches.length">{{ saving ? 'در حال ذخیره…' : creating ? 'ساخت کارمند و ثبت دسترسی' : 'ثبت نقش' }}</button>
    </form>
    <div class="staff-assignments"><h3>کارکنان دارای دسترسی</h3><p v-if="loading">در حال دریافت…</p><p v-else-if="!memberships.length">دسترسی ثبت‌شده‌ای وجود ندارد.</p><article v-for="member in memberships" :key="member.user_id"><div><strong>{{ member.name }}</strong><span>{{ roleLabel(member.role) }} · {{ branchNames(member.branches) }}</span></div><button v-if="member.role !== 'legacy'" type="button" class="admin-button admin-button--secondary admin-button--sm" :disabled="saving" @click="revoke(member)">لغو نقش</button></article></div>
  </section>
</template>
<script setup>
import { onBeforeUnmount, ref, watch } from 'vue'
import authApi from '@/api/auth.api'
import restaurantApi from '@/api/restaurant.api'
import { getApiErrorMessage } from '@/api/error'
import { useRestaurantStore } from '@/store/restaurant'
const context = useRestaurantStore(), memberships = ref([]), branches = ref([]), people = ref([]), search = ref(''), userId = ref(''), role = ref('barista'), selectedBranches = ref([]), loading = ref(false), saving = ref(false), error = ref('')
let generation = 0, peopleGeneration = 0, searchTimer
const creating = ref(false)
const employee = ref({ fullname: '', phone_number: '', password: '' })
const roleLabel = role => ({ legacy: 'دسترسی قبلی', barista: 'باریستا', purchase_manager: 'مسئول خرید' })[role] || role
const branchNames = ids => ids.length ? ids.map(id => branches.value.find(branch => String(branch.id) === String(id))?.name || 'شعبه نامشخص').join('، ') : 'همه شعب مجاز قبلی'
async function loadPeople() {
  const request = generation, peopleRequest = ++peopleGeneration
  try { const { data } = await authApi.getAdminUsers({ search: search.value, page_size: 100 }); if (request === generation && peopleRequest === peopleGeneration) people.value = (data.data?.results || []).filter(user => user.admin_role === 'regular_admin' && user.is_active && !user.is_superuser) }
  catch (cause) { if (request === generation && peopleRequest === peopleGeneration) error.value = getApiErrorMessage(cause) }
}
function searchPeople() { clearTimeout(searchTimer); userId.value = ''; searchTimer = setTimeout(loadPeople, 300) }
async function load() {
  const request = ++generation, restaurant = context.activeRestaurantId
  memberships.value = []; branches.value = []; selectedBranches.value = []; userId.value = ''; error.value = ''
  if (!restaurant || context.activeRole !== 'owner') return
  loading.value = true
  try {
    const [staff, branchResponse] = await Promise.all([authApi.getRestaurantStaff(restaurant), restaurantApi.listBranch(), loadPeople()])
    if (request !== generation) return
    memberships.value = staff.data.data || []
    const payload = branchResponse.data?.data || branchResponse.data
    branches.value = (payload.results || payload || []).filter(branch => String(branch.restaurant) === String(restaurant))
  } catch (cause) { if (request === generation) error.value = getApiErrorMessage(cause) }
  finally { if (request === generation) loading.value = false }
}
async function assign() {
  if (saving.value || (!creating.value && !userId.value) || !selectedBranches.value.length) return
  const restaurant = context.activeRestaurantId
  saving.value = true; error.value = ''
  try {
    const assignment = { role: role.value, branches: selectedBranches.value }
    if (creating.value) {
      await authApi.createRestaurantStaff(restaurant, { ...employee.value, ...assignment })
      employee.value = { fullname: '', phone_number: '', password: '' }
      creating.value = false
    } else {
      await authApi.setRestaurantStaffRole(restaurant, userId.value, assignment)
    }
    if (restaurant === context.activeRestaurantId) await load()
  }
  catch (cause) { if (restaurant === context.activeRestaurantId) error.value = getApiErrorMessage(cause) }
  finally { saving.value = false }
}
async function revoke(member) {
  if (saving.value || !window.confirm(`نقش ${member.name} در این رستوران لغو شود؟`)) return
  const restaurant = context.activeRestaurantId
  saving.value = true; error.value = ''
  try { await authApi.revokeRestaurantStaffRole(restaurant, member.user_id); if (restaurant === context.activeRestaurantId) await load() }
  catch (cause) { if (restaurant === context.activeRestaurantId) error.value = getApiErrorMessage(cause) }
  finally { saving.value = false }
}
watch(() => [context.activeRestaurantId, context.activeRole], load, { immediate: true })
onBeforeUnmount(() => { generation++; peopleGeneration++; clearTimeout(searchTimer) })
</script>
<style scoped>
.staff-manager{padding:1rem;border:1px solid var(--border);border-radius:var(--card-radius);background:var(--surface)}h2{margin:0;font-size:1rem}h3{font-size:.9rem}header p,.staff-assignments span,small{color:var(--muted);font-size:.76rem}.staff-form{display:flex;align-items:end;gap:.7rem;flex-wrap:wrap}.staff-form>label{display:grid;gap:.3rem;min-width:160px;flex:1;color:var(--muted);font-size:.75rem}.staff-form input:not([type=checkbox]),select{width:100%;min-height:40px;padding:.4rem;border:1px solid var(--border-strong);border-radius:var(--control-radius);background:var(--input);color:var(--text);font:inherit}fieldset{min-width:180px;max-width:100%;border:1px solid var(--border);border-radius:var(--control-radius);font-size:.75rem}.branch-option{display:flex;align-items:center;gap:.4rem}.staff-assignments article{display:flex;align-items:center;justify-content:space-between;gap:.7rem;padding:.6rem 0;border-top:1px solid var(--border)}.staff-assignments article div{display:grid}.form-error{padding:.6rem;color:var(--danger-text);background:var(--color-danger-subtle);border-radius:var(--control-radius)}@media(max-width:620px){.staff-form>label,fieldset,.staff-form>button{width:100%}.staff-form{align-items:stretch}}
</style>
