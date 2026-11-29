import { apiGet, apiPatchWithoutBody, apiPost } from '../../../lib/api/client'
import { dataSource } from '../../../lib/api/config'
import { endpoints } from '../../../lib/api/endpoints'
import { getCurrentUser } from '../../../lib/auth/session'
import { MOCK_KEYS } from '../../../mocks/data'
import { readMockValue, writeMockValue } from '../../../mocks/storage'
import type { CreateReservationInput, Reservation, User } from '../../../types'

function currentMockUserId() {
  const currentUser = getCurrentUser()
  const users = readMockValue<User[]>(MOCK_KEYS.users, [])
  return users.find((user) => user.email.toLowerCase() === currentUser?.email.toLowerCase())?.id
}

export function getReservations(): Promise<Reservation[]> {
  if (dataSource === 'api') {
    const currentUser = getCurrentUser()
    const endpoint = currentUser?.id && currentUser.role === 'lector'
      ? `${endpoints.users}/${currentUser.id}/reservations`
      : endpoints.reservations
    return apiGet<ReservationResponse[]>(endpoint).then((reservations) => reservations.map(mapReservation))
  }
  const userId = currentMockUserId()
  const reservations = readMockValue<Reservation[]>(MOCK_KEYS.reservations, [])
  return Promise.resolve(getCurrentUser()?.role === 'admin'
    ? reservations
    : reservations.filter((item) => item.userId === userId))
}

export function createReservation(input: CreateReservationInput): Promise<Reservation> {
  if (dataSource === 'api') return apiPost<ReservationResponse, CreateReservationInput>(endpoints.reservations, input).then(mapReservation)
  const reservations = readMockValue<Reservation[]>(MOCK_KEYS.reservations, [])
  const userId = input.idUsuario
  if (!userId) return Promise.reject(new Error('Debes iniciar sesión para reservar.'))
  if (reservations.some((item) => item.userId === userId && item.bookId === input.idLibro && ['pending', 'approved'].includes(item.status))) {
    return Promise.reject(new Error('Ya existe una reserva para este libro.'))
  }
  const reservation: Reservation = {
    id: Math.max(0, ...reservations.map((item) => item.id)) + 1,
    userId,
    bookId: input.idLibro,
    status: 'pending',
    createdAt: new Date().toISOString(),
  }
  writeMockValue(MOCK_KEYS.reservations, [reservation, ...reservations])
  return Promise.resolve(reservation)
}

export function cancelReservation(id: number): Promise<void> {
  if (dataSource === 'api') return apiPatchWithoutBody<void>(`${endpoints.reservations}/${id}/cancel`)
  const updated = readMockValue<Reservation[]>(MOCK_KEYS.reservations, []).map((item) => item.id === id ? { ...item, status: 'cancelled' as const } : item)
  writeMockValue(MOCK_KEYS.reservations, updated)
  return Promise.resolve()
}

export function approveReservation(id: number): Promise<Reservation | undefined> {
  if (dataSource === 'api') {
    return apiPatchWithoutBody<ReservationResponse | undefined>(`${endpoints.reservations}/${id}/approve`)
      .then((reservation) => reservation ? mapReservation(reservation) : undefined)
  }
  return updateMockReservation(id, 'approved')
}

export function rejectReservation(id: number): Promise<void> {
  if (dataSource === 'api') return apiPatchWithoutBody<void>(`${endpoints.reservations}/${id}/reject`)
  return updateMockReservation(id, 'rejected').then(() => undefined)
}

export function completeReservation(id: number): Promise<void> {
  if (dataSource === 'api') return apiPatchWithoutBody<void>(`${endpoints.reservations}/${id}/complete`)
  return updateMockReservation(id, 'pickedUp').then(() => undefined)
}

function updateMockReservation(id: number, status: Reservation['status']): Promise<Reservation> {
  const reservations = readMockValue<Reservation[]>(MOCK_KEYS.reservations, [])
  const reservation = reservations.find((item) => item.id === id)
  if (!reservation) {
    return Promise.reject(new Error('La reserva no existe.'))
  }
  const updatedReservation = { ...reservation, status }
  writeMockValue(MOCK_KEYS.reservations, reservations.map((reservation) =>
    reservation.id === id ? { ...reservation, status } : reservation,
  ))
  return Promise.resolve(updatedReservation)
}

type ReservationResponse = {
  id: number
  idUsuario: number
  nombreUsuario?: string | null
  idLibro: number
  tituloLibro?: string | null
  idEjemplar?: number | null
  codigoInventario?: string | null
  estado: 'Pending' | 'Approved' | 'Rejected' | 'Cancelled' | 'PickedUp' | 'Expired' | number
  fechaCreacion: string
  fechaAprobacion?: string | null
  fechaExpiracionRetiro?: string | null
}

function mapReservation(reservation: ReservationResponse): Reservation {
  const statusMap: Record<string, Reservation['status']> = {
    Pending: 'pending',
    Approved: 'approved',
    Rejected: 'rejected',
    Cancelled: 'cancelled',
    PickedUp: 'pickedUp',
    Expired: 'expired',
  }
  const numericStatuses: Reservation['status'][] = ['pending', 'approved', 'rejected', 'cancelled', 'pickedUp', 'expired']
  const status = typeof reservation.estado === 'number'
    ? numericStatuses[reservation.estado]
    : statusMap[reservation.estado]
  if (!status) throw new Error(`Estado de reserva no reconocido: ${reservation.estado}`)

  return {
    id: reservation.id,
    userId: reservation.idUsuario,
    userName: reservation.nombreUsuario ?? undefined,
    bookId: reservation.idLibro,
    bookTitle: reservation.tituloLibro ?? undefined,
    copyId: reservation.idEjemplar ?? undefined,
    copyCode: reservation.codigoInventario ?? undefined,
    status,
    createdAt: reservation.fechaCreacion,
    approvedAt: reservation.fechaAprobacion ?? undefined,
    expiresAt: reservation.fechaExpiracionRetiro ?? undefined,
  }
}
