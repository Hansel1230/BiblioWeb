import { useQuery } from '@tanstack/react-query'
import {
  getDashboard,
  getDashboardAlerts,
  getDashboardBooksAvailability,
  getDashboardLoansByStatus,
  getDashboardRecentActivity,
} from '../services/dashboard-service'

export function useDashboard() {
  return useQuery({
    queryKey: ['dashboard'],
    queryFn: getDashboard,
  })
}

export function useDashboardRecentActivity() {
  return useQuery({
    queryKey: ['dashboard', 'recent-activity'],
    queryFn: getDashboardRecentActivity,
  })
}

export function useDashboardAlerts() {
  return useQuery({
    queryKey: ['dashboard', 'alerts'],
    queryFn: getDashboardAlerts,
  })
}

export function useDashboardBooksAvailability() {
  return useQuery({
    queryKey: ['dashboard', 'books-availability'],
    queryFn: getDashboardBooksAvailability,
  })
}

export function useDashboardLoansByStatus() {
  return useQuery({
    queryKey: ['dashboard', 'loans-by-status'],
    queryFn: getDashboardLoansByStatus,
  })
}
