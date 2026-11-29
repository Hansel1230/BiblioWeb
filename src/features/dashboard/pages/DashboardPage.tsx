import type { ReactNode } from 'react'
import { useQueries } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { EmptyState } from '../../../components/ui/EmptyState'
import { ErrorState } from '../../../components/ui/ErrorState'
import { LoadingState } from '../../../components/ui/LoadingState'
import { getBookCopy } from '../../books/services/copies-service'
import { useAuth } from '../../auth/use-auth'
import { useBooks } from '../../books/hooks/useBooks'
import { useUserLoans } from '../../loans/hooks/useLoans'
import { getUser } from '../../users/services/users-service'
import type { DashboardActivity } from '../../../types'
import {
  useDashboard,
  useDashboardAlerts,
  useDashboardBooksAvailability,
  useDashboardLoansByStatus,
  useDashboardRecentActivity,
} from '../hooks/useDashboard'

type DashboardPanelProps = {
  title: string
  isLoading: boolean
  isError: boolean
  isEmpty: boolean
  emptyMessage: string
  children: ReactNode
}

function DashboardPanel({ title, isLoading, isError, isEmpty, emptyMessage, children }: DashboardPanelProps) {
  return (
    <article className="panel">
      <h2>{title}</h2>
      {isLoading && <LoadingState message={`Cargando ${title.toLowerCase()}…`} />}
      {isError && <ErrorState message={`No se pudo cargar ${title.toLowerCase()}.`} />}
      {!isLoading && !isError && isEmpty && <EmptyState message={emptyMessage} />}
      {!isLoading && !isError && !isEmpty && children}
    </article>
  )
}

function formatActivityDate(value?: string) {
  if (!value) return ''
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleString('es-DO', { dateStyle: 'medium', timeStyle: 'short' })
}

function RecentActivityList({ activities }: { activities: DashboardActivity[] }) {
  const userQueries = useQueries({
    queries: activities.map((activity) => ({
      queryKey: ['users', 'detail', activity.userId],
      queryFn: () => {
        if (activity.userId === undefined) throw new Error('El préstamo no contiene el usuario.')
        return getUser(activity.userId)
      },
      enabled: activity.userId !== undefined && !activity.subject,
    })),
  })
  const copyQueries = useQueries({
    queries: activities.map((activity) => ({
      queryKey: ['book-copies', 'detail', activity.copyId],
      queryFn: () => {
        if (activity.copyId === undefined) throw new Error('El préstamo no contiene el ejemplar.')
        return getBookCopy(activity.copyId)
      },
      enabled: activity.copyId !== undefined && !activity.description,
    })),
  })

  return (
    <ul className="list">
      {activities.map((activity, index) => {
        const userQuery = userQueries[index]
        const copyQuery = copyQueries[index]
        const userName = activity.subject ?? userQuery?.data?.name
          ?? (activity.userId === undefined || userQuery?.isError ? 'Nombre no disponible' : 'Cargando nombre…')
        const copyCode = activity.description ?? copyQuery?.data?.inventoryCode
          ?? (activity.copyId === undefined || copyQuery?.isError ? 'Código de ejemplar no disponible' : 'Cargando código…')

        return (
          <li key={activity.id}>
            <span>
              <strong>{userName}</strong>
              <br />
              {copyCode}
              {userQuery?.isError && <small className="error-text"> No se pudo cargar el nombre.</small>}
              {copyQuery?.isError && <small className="error-text"> No se pudo cargar el ejemplar.</small>}
            </span>
            <span>
              {activity.status && <>{activity.status}<br /></>}
              {formatActivityDate(activity.borrowedAt)}
            </span>
          </li>
        )
      })}
    </ul>
  )
}

export function DashboardPage() {
  const { user } = useAuth()

  return user?.role === 'lector' ? <ReaderDashboard /> : <AdminDashboard />
}

function ReaderDashboard() {
  const { user } = useAuth()
  const booksQuery = useBooks()
  const loansQuery = useUserLoans(user?.id)
  const availableBooks = booksQuery.data?.filter((book) => book.available) ?? []
  const activeLoans = loansQuery.data?.filter((loan) => loan.status !== 'Devuelto').length ?? 0
  const hasUserId = typeof user?.id === 'number'

  return (
    <section className="page-shell">
      <div className="page-header">
        <div>
          <p className="eyebrow">Panel general</p>
          <h1>Mi panel</h1>
          <p>Hola, {user?.name}. Consulta tus préstamos y los libros disponibles para reservar.</p>
        </div>
      </div>

      <div className="stats-grid">
        <article className="stat-card">
          <p>Mis préstamos activos</p>
          <strong>{hasUserId ? activeLoans.toLocaleString('es-DO') : '—'}</strong>
        </article>
        <article className="stat-card">
          <p>Libros disponibles</p>
          <strong>{booksQuery.data ? availableBooks.length.toLocaleString('es-DO') : '—'}</strong>
        </article>
      </div>

      {(!hasUserId || booksQuery.isError || loansQuery.isError) && (
        <ErrorState message="No se pudo cargar toda la información del panel. Intenta nuevamente." />
      )}
      {(booksQuery.isLoading || (hasUserId && loansQuery.isLoading)) && (
        <LoadingState message="Cargando tu panel…" />
      )}

      {!booksQuery.isLoading && !booksQuery.isError && (
        <article className="panel">
          <div className="page-header">
            <h2>Libros disponibles para reservar</h2>
            <Link to="/catalog" className="primary-button">Ir al catálogo</Link>
          </div>
          {availableBooks.length === 0 ? (
            <EmptyState message="No hay libros disponibles para reservar en este momento." />
          ) : (
            <ul className="list">
              {availableBooks.map((book) => (
                <li key={book.id}>
                  <span><strong>{book.title}</strong><br />{book.author}</span>
                  <span>{book.category}</span>
                </li>
              ))}
            </ul>
          )}
        </article>
      )}
    </section>
  )
}

function AdminDashboard() {
  const summaryQuery = useDashboard()
  const activityQuery = useDashboardRecentActivity()
  const alertsQuery = useDashboardAlerts()
  const availabilityQuery = useDashboardBooksAvailability()
  const loanStatusesQuery = useDashboardLoansByStatus()
  const { data } = summaryQuery
  const activities = activityQuery.data ?? []
  const availability = availabilityQuery.data ?? []
  const loanStatuses = loanStatusesQuery.data ?? []
  const alerts = alertsQuery.data
  const hasAlerts = alerts
    ? alerts.overdueLoans > 0 || alerts.pendingReservations > 0 || alerts.pendingFines > 0
    : false

  return (
    <section className="page-shell">
      <div className="page-header">
        <div>
          <p className="eyebrow">Panel general</p>
          <h1>Dashboard de biblioteca</h1>
        </div>
      </div>

      {summaryQuery.isLoading && <LoadingState message="Cargando indicadores…" />}
      {summaryQuery.isError && <ErrorState message="No se pudo cargar el resumen del dashboard." />}

      {data && (
        <div className="stats-grid">
          {data.stats.map((stat) => (
            <article key={stat.label} className="stat-card">
              <p>{stat.label}</p>
              <strong>{stat.value}</strong>
              {stat.change && <span className={stat.positive ? 'trend positive' : 'trend negative'}>
                {stat.change}
              </span>}
            </article>
          ))}
        </div>
      )}

      <div className="content-grid">
        <DashboardPanel
          title="Actividad reciente"
          isLoading={activityQuery.isLoading}
          isError={activityQuery.isError}
          isEmpty={activities.length === 0}
          emptyMessage="No hay préstamos recientes."
        >
          <RecentActivityList activities={activities} />
        </DashboardPanel>

        <DashboardPanel
          title="Alertas"
          isLoading={alertsQuery.isLoading}
          isError={alertsQuery.isError}
          isEmpty={!hasAlerts}
          emptyMessage="No hay alertas pendientes."
        >
          {alerts && (
            <ul className="list">
              <li><span>Préstamos vencidos</span><strong>{alerts.overdueLoans.toLocaleString('es-DO')}</strong></li>
              <li><span>Reservas pendientes</span><strong>{alerts.pendingReservations.toLocaleString('es-DO')}</strong></li>
              <li><span>Multas pendientes</span><strong>{alerts.pendingFines.toLocaleString('es-DO')}</strong></li>
            </ul>
          )}
        </DashboardPanel>

        <DashboardPanel
          title="Disponibilidad por libro"
          isLoading={availabilityQuery.isLoading}
          isError={availabilityQuery.isError}
          isEmpty={availability.length === 0}
          emptyMessage="No hay datos de disponibilidad para mostrar."
        >
          <ul className="list">
            {availability.map((book) => (
              <li key={book.id}>
                <span>{book.title}</span>
                <strong>{book.available} disponibles de {book.total}</strong>
              </li>
            ))}
          </ul>
        </DashboardPanel>

        <DashboardPanel
          title="Préstamos por estado"
          isLoading={loanStatusesQuery.isLoading}
          isError={loanStatusesQuery.isError}
          isEmpty={loanStatuses.length === 0}
          emptyMessage="No hay préstamos para resumir."
        >
          <ul className="list">
            {loanStatuses.map((item) => (
              <li key={item.status}>
                <span>{item.status}</span>
                <strong>{item.count.toLocaleString('es-DO')}</strong>
              </li>
            ))}
          </ul>
        </DashboardPanel>
      </div>
    </section>
  )
}
