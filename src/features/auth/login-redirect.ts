import type { UserRole } from '../../types'

const dashboardPath = '/dashboard'

export function getLoginDestination(role: UserRole, requestedPath?: string): string {
  if (role === 'lector' || !requestedPath?.startsWith('/') || requestedPath.startsWith('//')) {
    return dashboardPath
  }

  let destination: URL
  try {
    destination = new URL(requestedPath, 'http://biblioweb.local')
  } catch {
    return dashboardPath
  }

  if (destination.origin !== 'http://biblioweb.local') return dashboardPath

  const isAllowedForStaff = [
    '/dashboard',
    '/books',
    '/users',
    '/loans',
  ].includes(destination.pathname) || /^\/books\/\d+\/copies$/.test(destination.pathname)

  if (!isAllowedForStaff) return dashboardPath
  return `${destination.pathname}${destination.search}${destination.hash}`
}
