import { beforeEach, describe, expect, it, vi } from 'vitest'
import { saveCurrentUser } from '../../../lib/auth/session'

describe('reservations service API contract', () => {
  beforeEach(() => {
    vi.resetModules()
    vi.restoreAllMocks()
    vi.stubEnv('VITE_API_URL', 'https://api.test')
    vi.stubEnv('VITE_DATA_SOURCE', 'api')
  })

  it('creates a reservation with user and book ids', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      id: 30,
      idUsuario: 1,
      nombreUsuario: 'Jaime',
      idLibro: 2,
      tituloLibro: 'El principito',
      idEjemplar: null,
      codigoInventario: null,
      estado: 0,
      fechaCreacion: '2026-11-09T15:00:00Z',
      fechaExpiracionRetiro: null,
    }), { status: 200, headers: { 'Content-Type': 'application/json' } }))
    vi.stubGlobal('fetch', fetchMock)
    const { createReservation } = await import('./reservations-service')

    const reservation = await createReservation({ idUsuario: 1, idLibro: 2 })

    expect(JSON.parse(String((fetchMock.mock.calls[0][1] as RequestInit).body))).toEqual({ idUsuario: 1, idLibro: 2 })
    expect(reservation).toMatchObject({
      id: 30,
      userId: 1,
      bookId: 2,
      bookTitle: 'El principito',
      status: 'pending',
      createdAt: '2026-11-09T15:00:00Z',
      userName: 'Jaime',
    })
  })

  it('loads reader reservations from the user endpoint and maps the API response fields', async () => {
    saveCurrentUser({ id: 44, name: 'Jaime', email: 'jaime@example.com', role: 'lector' })
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify([{
      id: 30,
      idUsuario: 44,
      nombreUsuario: 'Jaime',
      idLibro: 2,
      tituloLibro: 'El principito',
      estado: 1,
      fechaCreacion: '2026-11-09T15:00:00Z',
      fechaAprobacion: '2026-11-09T16:00:00Z',
      idEjemplar: 9,
      codigoInventario: 'INV-009',
      fechaExpiracionRetiro: null,
    }]), { status: 200, headers: { 'Content-Type': 'application/json' } }))
    vi.stubGlobal('fetch', fetchMock)
    const { getReservations } = await import('./reservations-service')

    await expect(getReservations()).resolves.toMatchObject([{
      id: 30,
      userId: 44,
      bookId: 2,
      bookTitle: 'El principito',
      status: 'approved',
      createdAt: '2026-11-09T15:00:00Z',
      approvedAt: '2026-11-09T16:00:00Z',
      copyId: 9,
      copyCode: 'INV-009',
    }])
    expect(fetchMock.mock.calls[0][0]).toBe('https://api.test/api/users/44/reservations')
  })

  it('cancels a reservation with PATCH and no body', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }))
    vi.stubGlobal('fetch', fetchMock)
    const { cancelReservation } = await import('./reservations-service')

    await cancelReservation(30)

    expect((fetchMock.mock.calls[0][1] as RequestInit).method).toBe('PATCH')
    expect((fetchMock.mock.calls[0][1] as RequestInit).body).toBeUndefined()
  })

  it('loads all reservations for administrative users', async () => {
    saveCurrentUser({ id: 2, name: 'Bibliotecario', email: 'staff@example.com', role: 'admin' })
    const fetchMock = vi.fn().mockResolvedValue(new Response('[]', { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    const { getReservations } = await import('./reservations-service')

    await expect(getReservations()).resolves.toEqual([])
    expect(fetchMock.mock.calls[0][0]).toBe('https://api.test/api/reservations')
  })

  it('uses the confirmed approve route and maps the returned copy details', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      id: 30,
      idUsuario: 44,
      nombreUsuario: 'Jaime',
      idLibro: 2,
      tituloLibro: 'El principito',
      idEjemplar: 9,
      codigoInventario: 'INV-009',
      estado: 1,
      fechaCreacion: '2026-11-09T15:00:00Z',
      fechaAprobacion: '2026-11-09T16:00:00Z',
      fechaExpiracionRetiro: '2026-11-12T23:59:59Z',
    }), { status: 200, headers: { 'Content-Type': 'application/json' } }))
    vi.stubGlobal('fetch', fetchMock)
    const { approveReservation } = await import('./reservations-service')

    await expect(approveReservation(30)).resolves.toMatchObject({
      status: 'approved',
      copyCode: 'INV-009',
      expiresAt: '2026-11-12T23:59:59Z',
    })
    expect(fetchMock.mock.calls[0][0]).toBe('https://api.test/api/reservations/30/approve')
    expect((fetchMock.mock.calls[0][1] as RequestInit).method).toBe('PATCH')
    expect((fetchMock.mock.calls[0][1] as RequestInit).body).toBeUndefined()
  })

  it.each([
    ['reject', 'rejectReservation', 200],
    ['complete', 'completeReservation', 204],
  ] as const)('executes the %s operation without a request body', async (operation, serviceName, status) => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status }))
    vi.stubGlobal('fetch', fetchMock)
    const service = await import('./reservations-service')

    await service[serviceName](30)

    expect(fetchMock.mock.calls[0][0]).toBe(`https://api.test/api/reservations/30/${operation}`)
    expect((fetchMock.mock.calls[0][1] as RequestInit).method).toBe('PATCH')
    expect((fetchMock.mock.calls[0][1] as RequestInit).body).toBeUndefined()
  })

  it('rejects unknown API reservation states instead of mislabeling them', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify([{
      id: 30,
      idUsuario: 44,
      idLibro: 2,
      estado: 99,
      fechaCreacion: '2026-11-09T15:00:00Z',
    }]), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    const { getReservations } = await import('./reservations-service')
    saveCurrentUser({ id: 44, name: 'Jaime', email: 'jaime@example.com', role: 'lector' })

    await expect(getReservations()).rejects.toThrow('Estado de reserva no reconocido: 99')
  })

  it('maps all documented numeric statuses without changing their meaning', async () => {
    saveCurrentUser({ id: 44, name: 'Jaime', email: 'jaime@example.com', role: 'lector' })
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(
      ['pending', 'approved', 'rejected', 'cancelled', 'pickedUp', 'expired'].map((_, estado) => ({
        id: estado + 1,
        idUsuario: 44,
        idLibro: 2,
        estado,
        fechaCreacion: '2026-11-09T15:00:00Z',
      })),
    ), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    const { getReservations } = await import('./reservations-service')

    await expect(getReservations()).resolves.toMatchObject([
      { status: 'pending' },
      { status: 'approved' },
      { status: 'rejected' },
      { status: 'cancelled' },
      { status: 'pickedUp' },
      { status: 'expired' },
    ])
  })
})
