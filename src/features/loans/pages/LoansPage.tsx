import { useState, type FormEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useLocation } from 'react-router-dom'
import type { Loan } from '../../../types'
import { getCurrentUser } from '../../../lib/auth/session'
import { useCreateLoan, useLoans, useRenewLoan, useReturnLoan } from '../hooks/useLoans'
import { useUsers } from '../../users/hooks/useUsers'
import { getUsersByIds } from '../../users/services/users-service'
import { useBooks } from '../../books/hooks/useBooks'
import { EmptyState } from '../../../components/ui/EmptyState'
import { ErrorState } from '../../../components/ui/ErrorState'
import { LoadingState } from '../../../components/ui/LoadingState'
import { SuccessMessage } from '../../../components/ui/SuccessMessage'
import { ApiError } from '../../../lib/api/client'
import { useBookCopies } from '../../books/hooks/useBookCopies'
import { formatLoanDueDate } from '../utils/format-loan-due-date'

type LoanFormPrefill = {
  userId: number
  bookId: number
  copyId?: number
  copyCode?: string
}

function getLoanFormPrefill(state: unknown): LoanFormPrefill | undefined {
  if (typeof state !== 'object' || state === null || !('newLoan' in state)) return undefined
  const { newLoan } = state
  if (
    typeof newLoan !== 'object'
    || newLoan === null
    || !('userId' in newLoan)
    || !('bookId' in newLoan)
  ) return undefined
  if (
    typeof newLoan.userId !== 'number'
    || typeof newLoan.bookId !== 'number'
  ) return undefined

  return {
    userId: newLoan.userId,
    bookId: newLoan.bookId,
    copyId: 'copyId' in newLoan && typeof newLoan.copyId === 'number' ? newLoan.copyId : undefined,
    copyCode: 'copyCode' in newLoan && typeof newLoan.copyCode === 'string' ? newLoan.copyCode : undefined,
  }
}

export function LoansPage() {
  const location = useLocation()
  const initialPrefill = getLoanFormPrefill(location.state)
  const currentUser = getCurrentUser()
  const isReader = currentUser?.role === 'lector'
  const { data: loans = [], isLoading, isError } = useLoans()
  const usersQuery = useUsers()
  const users = usersQuery.data ?? []
  const missingUserIds = usersQuery.isSuccess && !isReader
    ? [...new Set(loans
      .map((loan) => loan.userId)
      .filter((userId): userId is number => userId !== undefined && !users.some((user) => user.id === userId)))]
    : []
  const missingUsersQuery = useQuery({
    queryKey: ['users', 'loan-borrowers', missingUserIds],
    queryFn: () => getUsersByIds(missingUserIds),
    enabled: missingUserIds.length > 0,
  })
  const borrowerNames = new Map([
    ...users.map((user) => [user.id, user.name] as const),
    ...(missingUsersQuery.data ?? []).map((user) => [user.id, user.name] as const),
  ])
  const { data: books = [] } = useBooks()
  const createLoanMutation = useCreateLoan()
  const returnMutation = useReturnLoan()
  const renewMutation = useRenewLoan()
  const [reservationPrefill, setReservationPrefill] = useState(initialPrefill)
  const [showForm, setShowForm] = useState(Boolean(initialPrefill))
  const [userId, setUserId] = useState(initialPrefill ? String(initialPrefill.userId) : '')
  const [bookId, setBookId] = useState(initialPrefill ? String(initialPrefill.bookId) : '')
  const [copyId, setCopyId] = useState(initialPrefill?.copyId ? String(initialPrefill.copyId) : '')
  const [dueDate, setDueDate] = useState('')
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [success, setSuccess] = useState('')
  const { data: copies = [], isLoading: copiesLoading } = useBookCopies(Number(bookId))
  const prefilledCopy = reservationPrefill?.bookId === Number(bookId)
    ? copies.find((copy) =>
      copy.id === reservationPrefill.copyId || copy.inventoryCode === reservationPrefill.copyCode,
    )
    : undefined
  const selectedCopyId = copyId || (prefilledCopy ? String(prefilledCopy.id) : '')
  const getBorrowerName = (loan: Loan) => {
    if (loan.userId !== undefined && loan.userId === currentUser?.id) return currentUser.name
    return borrowerNames.get(loan.userId ?? -1)
      ?? (missingUsersQuery.isLoading ? 'Cargando nombre…' : 'Nombre no disponible')
  }
  const visibleLoans = isReader && currentUser
    ? loans.filter((loan) => loan.userId === currentUser.id || loan.userEmail.toLowerCase() === currentUser.email.toLowerCase())
    : loans
  const filteredLoans = visibleLoans.filter((loan) => {
    const query = search.toLowerCase()
    return (!query || `${getBorrowerName(loan)} ${loan.bookTitle}`.toLowerCase().includes(query)) && (!status || loan.status === status)
  })

  const handleCreateLoan = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const dueDateUtc = new Date(`${dueDate}T23:59:59.000Z`)
    if (!Number.isFinite(dueDateUtc.getTime()) || dueDateUtc <= new Date()) {
      createLoanMutation.reset()
      setSuccess('La fecha límite debe ser una fecha futura.')
      return
    }
    createLoanMutation.reset()
    createLoanMutation.mutate(
      { idUsuario: Number(userId), idEjemplar: Number(selectedCopyId), fechaVencimiento: dueDateUtc.toISOString() },
      {
        onSuccess: () => {
          setUserId('')
          setBookId('')
          setCopyId('')
          setDueDate('')
          setReservationPrefill(undefined)
          setShowForm(false)
          setSuccess('Préstamo registrado correctamente.')
        },
      },
    )
  }

  const apiError = createLoanMutation.error
  const loanErrorMessage = apiError instanceof ApiError
    ? apiError.status === 400 ? 'Los datos del préstamo no son válidos.'
      : apiError.status === 401 ? 'Tu sesión no es válida. Inicia sesión nuevamente.'
        : apiError.status === 404 ? 'El usuario o ejemplar no existe.'
          : apiError.status === 409 ? 'El ejemplar ya está prestado o no está disponible.'
            : apiError.status === 422 ? 'La fecha o los datos del préstamo no cumplen las reglas del API.'
              : apiError.status >= 500 ? 'La API no pudo crear el préstamo.' : apiError.message
    : createLoanMutation.error instanceof Error ? createLoanMutation.error.message : ''

  return (
    <section className="page-shell">
      <div className="page-header">
        <div>
          <p className="eyebrow">Gestión</p>
          <h1>Préstamos</h1>
        </div>
        {!isReader && (
          <button type="button" className="primary-button" onClick={() => setShowForm((visible) => !visible)}>
            Nuevo préstamo
          </button>
        )}
      </div>

      {success && <SuccessMessage message={success} />}
      {showForm && !isReader && (
        <form className="form-panel" onSubmit={handleCreateLoan}>
          <h2>Registrar préstamo</h2>
          <label className="field"><span>Usuario</span><select value={userId} onChange={(event) => setUserId(event.target.value)} required><option value="">Selecciona un usuario</option>{users.filter((user) => user.active || user.id === Number(userId)).map((user) => <option key={user.id} value={user.id}>{user.name}</option>)}</select></label>
          <label className="field"><span>Libro</span><select value={bookId} onChange={(event) => { setBookId(event.target.value); setCopyId(''); if (Number(event.target.value) !== reservationPrefill?.bookId) setReservationPrefill(undefined) }} required><option value="">Selecciona un libro</option>{books.map((book) => <option key={book.id} value={book.id}>{book.title}</option>)}</select></label>
          <label className="field"><span>Ejemplar</span><select value={selectedCopyId} onChange={(event) => { setCopyId(event.target.value); if (Number(event.target.value) !== prefilledCopy?.id) setReservationPrefill(undefined) }} required disabled={!bookId || copiesLoading}><option value="">{copiesLoading ? 'Cargando ejemplares…' : 'Selecciona un ejemplar'}</option>{copies.filter((copy) => copy.status === 'available' || copy.id === prefilledCopy?.id).map((copy) => <option key={copy.id} value={copy.id}>{copy.inventoryCode}</option>)}</select></label>
          <label className="field">
            <span>Fecha límite</span>
            <input type="date" value={dueDate} onChange={(event) => setDueDate(event.target.value)} required />
          </label>
          {createLoanMutation.isError && <ErrorState message={`${loanErrorMessage} ${apiError instanceof ApiError ? (apiError.details ?? []).join(' ') : ''}`} />}
          <div className="form-actions">
            <button type="button" className="secondary-button" onClick={() => setShowForm(false)}>Cerrar</button>
            <button type="submit" className="primary-button" disabled={createLoanMutation.isPending}>
              {createLoanMutation.isPending ? 'Guardando…' : 'Guardar préstamo'}
            </button>
          </div>
        </form>
      )}

      {!isLoading && !isError && <div className="filter-bar"><label htmlFor="loan-search">Buscar</label><input id="loan-search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Usuario o libro" /><label htmlFor="loan-status">Estado</label><select id="loan-status" value={status} onChange={(event) => setStatus(event.target.value)}><option value="">Todos</option><option>Activo</option><option>Vencido</option><option>Devuelto</option></select></div>}
      {isLoading && <LoadingState message="Cargando préstamos…" />}
      {isError && <ErrorState message="No se pudieron cargar los préstamos." />}

      {!isLoading && !isError && (
        <div className="table-panel">
          <table>
            <thead>
              <tr><th scope="col">Usuario</th><th scope="col">Libro</th><th scope="col">Fecha límite</th><th scope="col">Estado</th><th scope="col">Acciones</th></tr>
            </thead>
            <tbody>
              {filteredLoans.length === 0 ? (
                <tr><td colSpan={5}><EmptyState message={isReader ? 'No tienes préstamos asignados.' : 'No hay préstamos registrados.'} /></td></tr>
              ) : filteredLoans.map((loan: Loan) => (
                <tr key={loan.id}>
                  <td>{getBorrowerName(loan)}</td>
                  <td>{loan.bookTitle}</td>
                  <td>{formatLoanDueDate(loan.dueDate)}</td>
                  <td>
                    <span className={loan.status === 'Activo' ? 'status ok' : loan.status === 'Vencido' ? 'status warning' : 'status info'}>
                      {loan.status}
                    </span>
                  </td>
                  <td><div className="table-actions">{loan.status !== 'Devuelto' && <button type="button" className="table-button secondary-button" onClick={() => { if (window.confirm('¿Registrar devolución?')) { returnMutation.mutate(loan.id); setSuccess('Devolución registrada.') } }}>Devolver</button>}{loan.status === 'Activo' && <button type="button" className="table-button secondary-button" onClick={() => { renewMutation.mutate(loan.id); setSuccess('Préstamo renovado.') }}>Renovar</button>}</div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
