import { Link } from 'react-router-dom'
import { EmptyState } from '../../../components/ui/EmptyState'
import { ErrorState } from '../../../components/ui/ErrorState'
import { LoadingState } from '../../../components/ui/LoadingState'
import { useAuth } from '../../auth/use-auth'
import { useBooks } from '../../books/hooks/useBooks'
import { useUserLoans } from '../../loans/hooks/useLoans'
import { useDashboard } from '../hooks/useDashboard'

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
  const { data, isLoading, isError } = useDashboard()

  return (
    <section className="page-shell">
      <div className="page-header">
        <div>
          <p className="eyebrow">Panel general</p>
          <h1>Dashboard de biblioteca</h1>
        </div>
      </div>

      {isLoading && <p>Cargando indicadores…</p>}
      {isError && <p className="error-text">No se pudo cargar el dashboard.</p>}

      {data && (
        <>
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

          <div className="content-grid">
            <article className="panel">
              <h2>Actividad reciente</h2>
              <ul className="list">
                {data.recentActivity.map((activity) => (
                  <li key={activity.id}><span>{activity.subject}</span><span>{activity.description}</span></li>
                ))}
              </ul>
            </article>

            <article className="panel">
              <h2>Alertas</h2>
              <ul className="list">
                {data.alerts.map((alert) => (
                  <li key={alert.id}><span>{alert.label}</span><span>{alert.detail}</span></li>
                ))}
              </ul>
            </article>
          </div>
        </>
      )}
    </section>
  )
}
