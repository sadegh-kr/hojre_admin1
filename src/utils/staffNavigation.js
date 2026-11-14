export function roleMayVisit(role, path) {
  if (!role || role === 'owner' || role === 'legacy') return true
  if (role === 'purchase_manager') return ['/dashboard/staff-pending', '/dashboard/branch-stock', '/dashboard/invoice-drafts'].includes(path)
  if (role !== 'barista') return false
  return path === '/dashboard' || path === '/dashboard/orders' || path === '/dashboard/user-list' ||
    path === '/dashboard/item-list' || path === '/dashboard/staff-ingredients' ||
    path === '/dashboard/loyalty' || path === '/dashboard/loyalty/customers' ||
    path === '/dashboard/loyalty/customers/new' || /^\/dashboard\/loyalty\/customers\/[^/]+$/.test(path) ||
    path === '/dashboard/loyalty/points' || path === '/dashboard/loyalty/phone-order'
}

export const roleHome = role => role === 'purchase_manager' ? '/dashboard/branch-stock' : '/dashboard'
