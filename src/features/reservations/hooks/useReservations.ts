import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  approveReservation,
  cancelReservation,
  completeReservation,
  createReservation,
  getReservations,
  rejectReservation,
} from '../services/reservations-service'
import type { CreateReservationInput, Reservation } from '../../../types'
import { getCurrentUser } from '../../../lib/auth/session'

function reservationsQueryKey() {
  const user = getCurrentUser()
  return ['reservations', user?.id, user?.role] as const
}

async function invalidateReservationData(queryClient: ReturnType<typeof useQueryClient>) {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: ['reservations'] }),
    queryClient.invalidateQueries({ queryKey: ['loans'] }),
    queryClient.invalidateQueries({ queryKey: ['books'] }),
    queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
  ])
}

export function useCreateReservation() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (input: CreateReservationInput) => createReservation(input),
    onSuccess: () => invalidateReservationData(queryClient),
  })
}

export function useReservations(enabled = true) {
  return useQuery({ queryKey: reservationsQueryKey(), queryFn: getReservations, enabled, staleTime: 0 })
}

export function useCancelReservation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: cancelReservation,
    onSettled: () => invalidateReservationData(queryClient),
  })
}

export function useApproveReservation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: approveReservation,
    onSuccess: (reservation) => {
      if (reservation) {
        queryClient.setQueryData<Reservation[]>(reservationsQueryKey(), (reservations) =>
          reservations?.map((item) => item.id === reservation.id ? reservation : item),
        )
      }
    },
    onSettled: () => invalidateReservationData(queryClient),
  })
}

export function useRejectReservation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: rejectReservation,
    onSettled: () => invalidateReservationData(queryClient),
  })
}

export function useCompleteReservation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: completeReservation,
    onSettled: () => invalidateReservationData(queryClient),
  })
}
