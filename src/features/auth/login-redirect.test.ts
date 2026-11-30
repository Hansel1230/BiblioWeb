import { describe, expect, it } from 'vitest'
import { getLoginDestination } from './login-redirect'

describe('login destination', () => {
  it('sends readers directly to their dashboard', () => {
    expect(getLoginDestination('lector', '/reservations')).toBe('/dashboard')
  })

  it('keeps staff on routes available to staff', () => {
    expect(getLoginDestination('admin', '/books/12/copies?tab=history')).toBe('/books/12/copies?tab=history')
  })

  it('redirects staff away from reader-only routes', () => {
    expect(getLoginDestination('admin', '/reservations')).toBe('/dashboard')
  })

  it('rejects external redirect targets', () => {
    expect(getLoginDestination('admin', '//example.com/users')).toBe('/dashboard')
  })
})
