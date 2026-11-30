import { beforeEach, describe, expect, it, vi } from 'vitest'

describe('loans service API contract', () => {
  beforeEach(() => {
    vi.resetModules()
    vi.restoreAllMocks()
    vi.stubEnv('VITE_API_URL', 'https://api.test')
    vi.stubEnv('VITE_DATA_SOURCE', 'api')
  })

  it('creates a loan with copy id and UTC expiration', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      id: 20,
      idUsuario: 1,
      idEjemplar: 10,
      tituloLibro: 'Clean Code',
      fechaPrestamo: '2026-11-09T15:00:00Z',
      fechaVencimiento: '2026-11-15T23:59:59.000Z',
      estado: 'Active',
      renovaciones: 0,
    }), { status: 201, headers: { 'Content-Type': 'application/json' } }))
    vi.stubGlobal('fetch', fetchMock)
    const { createLoan } = await import('./loans-service')

    await createLoan({ idUsuario: 1, idEjemplar: 10, fechaVencimiento: '2026-11-15T23:59:59.000Z' })

    expect(fetchMock.mock.calls[0][0]).toBe('https://api.test/api/loans')
    expect(JSON.parse(String((fetchMock.mock.calls[0][1] as RequestInit).body))).toEqual({
      idUsuario: 1,
      idEjemplar: 10,
      fechaVencimiento: '2026-11-15T23:59:59.000Z',
    })
  })

  it('uses PATCH without a request body for return and renewal', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }))
    vi.stubGlobal('fetch', fetchMock)
    const { returnLoan, renewLoan } = await import('./loans-service')

    await returnLoan(20)
    await renewLoan(20)

    expect((fetchMock.mock.calls[0][1] as RequestInit).method).toBe('PATCH')
    expect((fetchMock.mock.calls[0][1] as RequestInit).body).toBeUndefined()
    expect((fetchMock.mock.calls[1][1] as RequestInit).method).toBe('PATCH')
  })

  it('loads loans for a specific user', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify([{
      id: 20,
      idUsuario: 4,
      idEjemplar: 10,
      tituloLibro: 'Clean Code',
      fechaPrestamo: '2026-11-09T15:00:00Z',
      fechaVencimiento: '2026-11-15T15:00:00Z',
      estado: 'Active',
      renovaciones: 0,
    }]), { status: 200, headers: { 'Content-Type': 'application/json' } }))
    vi.stubGlobal('fetch', fetchMock)
    const { getUserLoans } = await import('./loans-service')

    const loans = await getUserLoans(4)

    expect(fetchMock.mock.calls[0][0]).toBe('https://api.test/api/users/4/loans')
    expect(loans).toHaveLength(1)
    expect(loans[0]).toMatchObject({ userId: 4, bookTitle: 'Clean Code', status: 'Activo' })
  })

  it('creates a loan from an approved reservation and then completes the reservation in mock mode', async () => {
    vi.resetModules()
    vi.stubEnv('VITE_DATA_SOURCE', 'mock')
    window.localStorage.clear()
    const { MOCK_KEYS } = await import('../../../mocks/data')
    const { writeMockValue } = await import('../../../mocks/storage')
    writeMockValue(MOCK_KEYS.users, [{
      id: 7, name: 'María', email: 'maria@example.com', role: 'lector', active: true,
    }])
    writeMockValue(MOCK_KEYS.books, [{
      id: 12, title: 'Libro reservado', author: 'Autora', category: 'Novela', available: false,
    }])
    writeMockValue(MOCK_KEYS.copies, [{
      id: 23, bookId: 12, inventoryCode: 'INV-23', status: 'reserved',
    }])
    writeMockValue(MOCK_KEYS.loans, [])
    writeMockValue(MOCK_KEYS.reservations, [{
      id: 31,
      userId: 7,
      bookId: 12,
      copyId: 23,
      copyCode: 'INV-23',
      status: 'approved',
      createdAt: '2026-11-29T12:00:00Z',
    }])
    const { createLoan } = await import('./loans-service')
    const { completeReservation } = await import('../../reservations/services/reservations-service')

    await expect(createLoan({
      idUsuario: 7,
      idEjemplar: 23,
      fechaVencimiento: '2026-12-10T23:59:59.000Z',
    })).resolves.toMatchObject({ userId: 7, bookTitle: 'Libro reservado' })
    await completeReservation(31)

    expect(JSON.parse(window.localStorage.getItem(MOCK_KEYS.copies) ?? '[]')).toMatchObject([
      { id: 23, status: 'loaned' },
    ])
    expect(JSON.parse(window.localStorage.getItem(MOCK_KEYS.reservations) ?? '[]')).toMatchObject([
      { id: 31, status: 'pickedUp' },
    ])
  })
})
