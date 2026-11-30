import { describe, expect, it } from 'vitest'
import { formatLoanDueDate } from './format-loan-due-date'

describe('formatLoanDueDate', () => {
  it('shows only day, month, and year for API timestamps', () => {
    expect(formatLoanDueDate('2026-12-02T23:59:59')).toBe('02/12/2026')
    expect(formatLoanDueDate('2026-12-02')).toBe('02/12/2026')
  })

  it('returns a clear fallback for invalid dates', () => {
    expect(formatLoanDueDate('not-a-date')).toBe('Fecha no disponible')
    expect(formatLoanDueDate('2026-02-30T23:59:59')).toBe('Fecha no disponible')
  })
})
