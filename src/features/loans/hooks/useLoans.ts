import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { createLoan, getLoans, getUserLoans, renewLoan, returnLoan } from '../services/loans-service'
import type { CreateLoanInput } from '../../../types'

export function useLoans() {
  return useQuery({
    queryKey: ['loans'],
    queryFn: getLoans,
  })
}

export function useUserLoans(userId: number | undefined) {
  return useQuery({
    queryKey: ['loans', 'user', userId],
    queryFn: () => {
      if (userId === undefined) throw new Error('No se pudo identificar al usuario.')
      return getUserLoans(userId)
    },
    enabled: userId !== undefined,
  })
}

export function useCreateLoan() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (input: CreateLoanInput) => createLoan(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['loans'] })
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      void queryClient.invalidateQueries({ queryKey: ['reservations'] })
      void queryClient.invalidateQueries({ queryKey: ['books'] })
      void queryClient.invalidateQueries({ queryKey: ['book-copies'] })
    },
  })
}

function useLoanMutation(mutationFn: (id: number) => Promise<void>) {
  const queryClient = useQueryClient()
  return useMutation({ mutationFn, onSuccess: () => {
    void queryClient.invalidateQueries({ queryKey: ['loans'] })
    void queryClient.invalidateQueries({ queryKey: ['books'] })
    void queryClient.invalidateQueries({ queryKey: ['dashboard'] })
  } })
}

export function useReturnLoan() { return useLoanMutation(returnLoan) }
export function useRenewLoan() { return useLoanMutation(renewLoan) }
