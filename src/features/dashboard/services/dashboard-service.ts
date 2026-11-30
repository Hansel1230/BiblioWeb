import { apiGet } from '../../../lib/api/client'
import { dataSource } from '../../../lib/api/config'
import { endpoints } from '../../../lib/api/endpoints'
import { defaultMockBooks, defaultMockDashboard, defaultMockLoans } from '../../../mocks/data'
import type {
  DashboardActivity,
  DashboardAlertCounts,
  DashboardBookAvailability,
  DashboardData,
  DashboardLoanStatus,
} from '../../../types'

type DashboardSummaryResponse = {
  activeLoans?: number
  availableBooks?: number
  activeUsers?: number
  overdueLoans?: number
  recentActivity?: DashboardData['recentActivity']
  alerts?: DashboardData['alerts']
}

function mapDashboardSummary(response: DashboardSummaryResponse): DashboardData {
  const activeLoans = response.activeLoans ?? 0
  const availableBooks = response.availableBooks ?? 0
  const activeUsers = response.activeUsers ?? 0
  const overdueLoans = response.overdueLoans ?? 0

  return {
    stats: [
      { label: 'Préstamos activos', value: activeLoans.toLocaleString('es-DO'), change: '', positive: true },
      { label: 'Libros disponibles', value: availableBooks.toLocaleString('es-DO'), change: '', positive: true },
      { label: 'Usuarios activos', value: activeUsers.toLocaleString('es-DO'), change: '', positive: true },
      { label: 'Retrasos', value: overdueLoans.toLocaleString('es-DO'), change: '', positive: overdueLoans === 0 },
    ],
    recentActivity: Array.isArray(response.recentActivity) ? response.recentActivity : [],
    alerts: Array.isArray(response.alerts) ? response.alerts : [],
  }
}

export function getDashboard(): Promise<DashboardData> {
  return dataSource === 'mock'
    ? Promise.resolve(defaultMockDashboard)
    : apiGet<DashboardSummaryResponse>(endpoints.dashboard).then(mapDashboardSummary)
}

type DashboardActivityResponse = {
  id: number
  userId: number
  copyId: number
  borrowedAt: string
  status: string | number
}

const loanStatuses = ['Activo', 'Devuelto', 'Vencido', 'Cancelado']

function mapLoanStatus(status: string | number): string {
  if (typeof status === 'number') return loanStatuses[status] ?? `Estado ${status}`
  const statuses: Record<string, string> = {
    Active: 'Activo',
    Returned: 'Devuelto',
    Overdue: 'Vencido',
    Cancelled: 'Cancelado',
  }
  return statuses[status] ?? status
}

export function getDashboardRecentActivity(): Promise<DashboardActivity[]> {
  if (dataSource === 'mock') {
    return Promise.resolve(defaultMockDashboard.recentActivity.map((activity) => ({
      ...activity,
      status: '',
    })))
  }
  return apiGet<DashboardActivityResponse[]>(endpoints.dashboardRecentActivity).then((activities) =>
    activities.map((activity) => ({
      ...activity,
      status: mapLoanStatus(activity.status),
    })),
  )
}

export function getDashboardAlerts(): Promise<DashboardAlertCounts> {
  if (dataSource === 'mock') {
    return Promise.resolve({ overdueLoans: 17, pendingReservations: 5, pendingFines: 0 })
  }
  return apiGet<DashboardAlertCounts>(endpoints.dashboardAlerts)
}

export function getDashboardBooksAvailability(): Promise<DashboardBookAvailability[]> {
  if (dataSource === 'mock') {
    return Promise.resolve(defaultMockBooks.map((book) => ({
      id: book.id,
      title: book.title,
      total: book.copies ?? 0,
      available: book.available ? book.copies ?? 0 : 0,
    })))
  }
  return apiGet<DashboardBookAvailability[]>(endpoints.dashboardBooksAvailability)
}

export function getDashboardLoansByStatus(): Promise<DashboardLoanStatus[]> {
  if (dataSource === 'mock') {
    const counts = new Map<string, number>()
    for (const loan of defaultMockLoans) {
      const status = loan.status
      counts.set(status, (counts.get(status) ?? 0) + 1)
    }
    return Promise.resolve([...counts].map(([status, count]) => ({ status, count })))
  }
  return apiGet<DashboardLoanStatus[]>(endpoints.dashboardLoansByStatus).then((statuses) =>
    statuses.map((item) => ({
      ...item,
      status: mapLoanStatus(item.status),
    })),
  )
}
