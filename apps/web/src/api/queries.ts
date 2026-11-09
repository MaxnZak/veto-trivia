import type { CreatePractice } from "@vet-rounds/api"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { api } from "./client"

/*
 * Every server read and write goes through a hook here (TanStack Query).
 * Components never call `api` directly, so caching and invalidation live in one place.
 */

export const keys = {
  me: ["me"] as const,
  bank: ["bank", "full"] as const,
  demoBank: ["bank", "demo"] as const,
}

export const useMe = (enabled: boolean) => useQuery({ queryKey: keys.me, queryFn: () => api((c) => c.me.get()), enabled })

export const useCreatePractice = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: CreatePractice) => api((c) => c.me.createPractice({ payload })),
    onSuccess: (me) => queryClient.setQueryData(keys.me, me),
  })
}

/** The bank rarely changes during a session: keep it for the whole visit. */
export const useBank = (enabled: boolean) =>
  useQuery({ queryKey: keys.bank, queryFn: () => api((c) => c.bank.full()), enabled, staleTime: Infinity })

export const useDemoBank = () => useQuery({ queryKey: keys.demoBank, queryFn: () => api((c) => c.demo.bank()), staleTime: Infinity })
