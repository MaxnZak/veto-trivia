import type { AcceptInvitation, CreatePractice } from "@vet-rounds/api"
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
  invitations: ["practice", "invitations"] as const,
  members: ["practice", "members"] as const,
  preview: (token: string) => ["invitation", token] as const,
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

/* ---- the practice: invitations and members (owner only) ---- */

export const useInvitations = (enabled: boolean) => useQuery({ queryKey: keys.invitations, queryFn: () => api((c) => c.practice.invitations()), enabled })

export const useMembers = (enabled: boolean) => useQuery({ queryKey: keys.members, queryFn: () => api((c) => c.practice.members()), enabled })

/** Make a link. The link's secret comes back once, in the mutation result, and is never listed again. */
export const useInvite = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => api((c) => c.practice.invite()),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: keys.invitations }),
  })
}

export const useRevokeInvitation = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => api((c) => c.practice.revoke({ params: { id } })),
    onSettled: () => queryClient.invalidateQueries({ queryKey: keys.invitations }),
  })
}

export const useRemoveMember = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (userId: string) => api((c) => c.practice.removeMember({ params: { userId } })),
    onSettled: () => queryClient.invalidateQueries({ queryKey: keys.members }),
  })
}

/* ---- joining through a link (SPEC CPT-16, CPT-17) ---- */

/** Public: what the link says before anyone signs in. Not retried: an expired link stays expired. */
export const useInvitationPreview = (token: string) =>
  useQuery({ queryKey: keys.preview(token), queryFn: () => api((c) => c.invitation.preview({ params: { token } })), retry: false })

export const useJoin = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload: AcceptInvitation) => api((c) => c.practice.join({ payload })),
    onSuccess: (me) => queryClient.setQueryData(keys.me, me),
  })
}
