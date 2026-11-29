import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ApiError } from '../../../lib/api/client'
import { useAuth } from '../../auth/use-auth'
import { EmptyState } from '../../../components/ui/EmptyState'
import { ErrorState } from '../../../components/ui/ErrorState'
import { LoadingState } from '../../../components/ui/LoadingState'
import { SuccessMessage } from '../../../components/ui/SuccessMessage'
import { formatLoanDueDate } from '../../loans/utils/format-loan-due-date'
import {
  useApproveReservation,
  useCancelReservation,
  useCompleteReservation,
  useRejectReservation,
  useReservations,
} from '../hooks/useReservations'
import type { Reservation } from '../../../types'

const statusDetails: Record<Reservation['status'], { label: string; className: string }> = {
  pending: { label: 'Pendiente de revisión', className: 'warning' },
  approved: { label: 'Aprobada; lista para recoger', className: 'ok' },
  rejected: { label: 'Rechazada', className: 'danger' },
  cancelled: { label: 'Cancelada', className: 'neutral' },
  expired: { label: 'Vencida', className: 'expired' },
  pickedUp: { label: 'Recogida; préstamo iniciado', className: 'info' },
}

function getErrorMessage(error: unknown, fallback: string) {
  if (error instanceof ApiError) {
    const details = error.details?.join(' ')
    return [error.message, details].filter(Boolean).join(' ')
  }
  return error instanceof Error ? error.message : fallback
}

function ReservationStatus({ status }: { status: Reservation['status'] }) {
  const details = statusDetails[status]
  return <span className={`status ${details.className}`}>{details.label}</span>
}

function ReservationsLoadingOrError({
  isLoading,
  isError,
  error,
  retry,
}: {
  isLoading: boolean
  isError: boolean
  error: unknown
  retry: () => void
}) {
  if (isLoading) return <LoadingState message="Cargando reservas…" />
  if (isError) return <ErrorState message={getErrorMessage(error, 'No se pudieron cargar las reservas.')} onRetry={retry} />
  return null
}

function ReaderReservations() {
  const query = useReservations()
  const cancelMutation = useCancelReservation()
  const [actionMessage, setActionMessage] = useState('')
  const actionLock = useRef(false)

  if (query.isLoading || query.isError) {
    return <section className="page-shell">
      <ReservationsLoadingOrError isLoading={query.isLoading} isError={query.isError} error={query.error} retry={() => void query.refetch()} />
    </section>
  }

  const reservations = query.data ?? []

  return (
    <section className="page-shell">
      <div className="page-header">
        <div><p className="eyebrow">Mi biblioteca</p><h1>Mis reservas</h1></div>
        <button type="button" className="secondary-button" disabled={query.isFetching} onClick={() => void query.refetch()}>
          {query.isFetching ? 'Actualizando…' : 'Actualizar'}
        </button>
      </div>
      {actionMessage && <SuccessMessage message={actionMessage} />}
      {cancelMutation.isError && <ErrorState message={getErrorMessage(cancelMutation.error, 'No se pudo cancelar la reserva.')} />}
      {reservations.length === 0 ? <EmptyState message="No tienes reservas registradas." /> : (
        <div className="table-panel">
          <table>
            <caption>Reservas del usuario</caption>
            <thead><tr>
              <th scope="col">Libro</th>
              <th scope="col">Estado</th>
              <th scope="col">Fecha de solicitud</th>
              <th scope="col">Fecha límite de retiro</th>
              <th scope="col">Acciones</th>
            </tr></thead>
            <tbody>{reservations.map((reservation) => {
              const canCancel = reservation.status === 'pending' || reservation.status === 'approved'
              return <tr key={reservation.id}>
                <td>{reservation.bookTitle ?? 'Libro no disponible'}</td>
                <td><ReservationStatus status={reservation.status} /></td>
                <td>{formatLoanDueDate(reservation.createdAt)}</td>
                <td>{reservation.expiresAt ? formatLoanDueDate(reservation.expiresAt) : 'No disponible'}</td>
                <td>{canCancel && <button type="button" className="table-button danger-button"
                  disabled={cancelMutation.isPending}
                  onClick={() => {
                    if (actionLock.current) return
                    if (!window.confirm(`¿Deseas cancelar la reserva de "${reservation.bookTitle ?? 'este libro'}"?`)) return
                    actionLock.current = true
                    setActionMessage('')
                    cancelMutation.reset()
                    cancelMutation.mutate(reservation.id, {
                      onSuccess: () => setActionMessage('Reserva cancelada correctamente.'),
                      onSettled: () => { actionLock.current = false },
                    })
                  }}>
                  {cancelMutation.isPending ? 'Procesando…' : 'Cancelar'}
                </button>}</td>
              </tr>
            })}</tbody>
          </table>
        </div>
      )}
    </section>
  )
}

function StaffReservations() {
  const navigate = useNavigate()
  const query = useReservations()
  const approveMutation = useApproveReservation()
  const rejectMutation = useRejectReservation()
  const completeMutation = useCompleteReservation()
  const [actionMessage, setActionMessage] = useState('')
  const actionLock = useRef(false)
  const isMutating = approveMutation.isPending || rejectMutation.isPending || completeMutation.isPending
  const mutationError = approveMutation.error ?? rejectMutation.error ?? completeMutation.error

  if (query.isLoading || query.isError) {
    return <section className="page-shell">
      <ReservationsLoadingOrError isLoading={query.isLoading} isError={query.isError} error={query.error} retry={() => void query.refetch()} />
    </section>
  }

  const reservations = (query.data ?? []).filter(({ status }) => status === 'pending' || status === 'approved')

  return (
    <section className="page-shell">
      <div className="page-header">
        <div><p className="eyebrow">Gestión bibliotecaria</p><h1>Reservas</h1></div>
        <button type="button" className="secondary-button" disabled={query.isFetching} onClick={() => void query.refetch()}>
          {query.isFetching ? 'Actualizando…' : 'Actualizar'}
        </button>
      </div>
      {actionMessage && <SuccessMessage message={actionMessage} />}
      {mutationError && <ErrorState message={getErrorMessage(mutationError, 'No se pudo procesar la reserva.')} />}
      {reservations.length === 0 ? <EmptyState message="No hay reservas pendientes ni aprobadas para retirar." /> : (
        <div className="table-panel">
          <table>
            <caption>Reservas pendientes y aprobadas</caption>
            <thead><tr>
              <th scope="col">Usuario</th>
              <th scope="col">Libro</th>
              <th scope="col">Fecha de solicitud</th>
              <th scope="col">Estado</th>
              <th scope="col">Ejemplar</th>
              <th scope="col">Fecha límite de retiro</th>
              <th scope="col">Acciones</th>
            </tr></thead>
            <tbody>{reservations.map((reservation) => (
              <tr key={reservation.id}>
                <td>{reservation.userName ?? 'Nombre no disponible'}</td>
                <td>{reservation.bookTitle ?? 'Libro no disponible'}</td>
                <td>{formatLoanDueDate(reservation.createdAt)}</td>
                <td><ReservationStatus status={reservation.status} /></td>
                <td>{reservation.status === 'approved' ? reservation.copyCode ?? 'No asignado' : '—'}</td>
                <td>{reservation.status === 'approved' && reservation.expiresAt ? formatLoanDueDate(reservation.expiresAt) : '—'}</td>
                <td className="reservation-actions">
                  {reservation.status === 'pending' && <>
                    <button type="button" className="table-button" disabled={isMutating} onClick={() => {
                      if (!window.confirm(`¿Aprobar la reserva de "${reservation.bookTitle ?? 'este libro'}" para ${reservation.userName ?? 'este usuario'}?`)) return
                      setActionMessage('')
                      approveMutation.reset()
                      rejectMutation.reset()
                      approveMutation.mutate(reservation.id, {
                        onSuccess: () => setActionMessage('Reserva aprobada correctamente.'),
                      })
                    }}>{isMutating ? 'Procesando…' : 'Aprobar'}</button>
                    <button type="button" className="table-button danger-button" disabled={isMutating} onClick={() => {
                      if (!window.confirm(`¿Rechazar la reserva de "${reservation.bookTitle ?? 'este libro'}"?`)) return
                      setActionMessage('')
                      approveMutation.reset()
                      rejectMutation.reset()
                      rejectMutation.mutate(reservation.id, {
                        onSuccess: () => setActionMessage('Reserva rechazada correctamente.'),
                      })
                    }}>{isMutating ? 'Procesando…' : 'Rechazar'}</button>
                  </>}
                  {reservation.status === 'approved' && <button type="button" className="table-button"
                    disabled={isMutating}
                    onClick={async () => {
                      if (actionLock.current) return
                      if (!window.confirm(`¿Completar la reserva de "${reservation.bookTitle ?? 'este libro'}" para ${reservation.userName ?? 'este usuario'} y continuar al nuevo préstamo?`)) return
                      actionLock.current = true
                      setActionMessage('')
                      approveMutation.reset()
                      rejectMutation.reset()
                      completeMutation.reset()
                      try {
                        await completeMutation.mutateAsync(reservation.id)
                        navigate('/loans', {
                          state: {
                            newLoan: {
                              userId: reservation.userId,
                              bookId: reservation.bookId,
                              copyId: reservation.copyId,
                              copyCode: reservation.copyCode,
                            },
                          },
                        })
                      } catch {
                        actionLock.current = false
                      }
                    }}>
                    {completeMutation.isPending ? 'Completando…' : 'Nuevo préstamo'}
                  </button>}
                </td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </section>
  )
}

export function ReservationsPage() {
  const { user } = useAuth()
  return user?.role === 'admin' ? <StaffReservations /> : <ReaderReservations />
}
