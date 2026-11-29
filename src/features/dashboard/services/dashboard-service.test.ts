import { beforeEach, describe, expect, it, vi } from 'vitest'

describe('dashboard service API contracts', () => {
  beforeEach(() => {
    vi.resetModules()
    vi.restoreAllMocks()
    vi.stubEnv('VITE_API_URL', 'https://api.test')
    vi.stubEnv('VITE_DATA_SOURCE', 'api')
    window.localStorage.clear()
  })

  it('loads activity, alert counts, availability, and loan status from their endpoints', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify([{
        id: 8,
        userId: 12,
        copyId: 5,
        borrowedAt: '2026-11-29T20:11:17.147Z',
        status: 1,
      }]), { status: 200, headers: { 'Content-Type': 'application/json' } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        overdueLoans: 2,
        pendingReservations: 3,
        pendingFines: 1,
      }), { status: 200, headers: { 'Content-Type': 'application/json' } }))
      .mockResolvedValueOnce(new Response(JSON.stringify([{
        id: 4,
        title: 'Clean Architecture',
        total: 5,
        available: 2,
      }]), { status: 200, headers: { 'Content-Type': 'application/json' } }))
      .mockResolvedValueOnce(new Response(JSON.stringify([
        { status: 'Returned', count: 3 },
        { status: 'Active', count: 2 },
      ]), { status: 200, headers: { 'Content-Type': 'application/json' } }))
    vi.stubGlobal('fetch', fetchMock)
    const {
      getDashboardAlerts,
      getDashboardBooksAvailability,
      getDashboardLoansByStatus,
      getDashboardRecentActivity,
    } = await import('./dashboard-service')

    const [activity, alerts, books, loanStatuses] = await Promise.all([
      getDashboardRecentActivity(),
      getDashboardAlerts(),
      getDashboardBooksAvailability(),
      getDashboardLoansByStatus(),
    ])

    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      'https://api.test/api/dashboard/recent-activity',
      'https://api.test/api/dashboard/alerts',
      'https://api.test/api/dashboard/books-availability',
      'https://api.test/api/dashboard/loans-by-status',
    ])
    expect(activity).toMatchObject([{ id: 8, userId: 12, copyId: 5, status: 'Devuelto' }])
    expect(alerts).toEqual({ overdueLoans: 2, pendingReservations: 3, pendingFines: 1 })
    expect(books).toEqual([{ id: 4, title: 'Clean Architecture', total: 5, available: 2 }])
    expect(loanStatuses).toEqual([
      { status: 'Devuelto', count: 3 },
      { status: 'Activo', count: 2 },
    ])
  })
})
