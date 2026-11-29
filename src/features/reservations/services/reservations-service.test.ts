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
    }), { status: 201, headers: { 'Content-Type': 'application/json' } }))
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
      idEjemplar: null,
      codigoInventario: null,
      estado: 1,
      fechaCreacion: '2026-11-09T15:00:00Z',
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
})
