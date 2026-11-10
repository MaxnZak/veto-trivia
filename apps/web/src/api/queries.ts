import type { AcceptInvitation, AdminCard, CardReport, CreatePractice, SaveCard, UpdateCard } from "@vet-rounds/api"
import type { CardStatus, ReportStatus } from "@vet-rounds/domain"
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
  adminCards: ["admin", "cards"] as const,
  cardHistory: (id: string) => ["admin", "cards", id, "history"] as const,
  adminReports: ["admin", "reports"] as const,
  adminStats: ["admin", "stats"] as const,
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

/* ---- the admin space: cards (SPEC §6.4) ---- */

/** Every card, all statuses and both banks: about 1 500, filtered in the browser. */
export const useAdminCards = (enabled: boolean) => useQuery({ queryKey: keys.adminCards, queryFn: () => api((c) => c.admin.cards()), enabled })

export const useCardHistory = (id: string) => useQuery({ queryKey: keys.cardHistory(id), queryFn: () => api((c) => c.admin.history({ params: { id } })) })

/**
 * After a save: replace the card in the admin list, refresh its history, and
 * reload the playing banks so the change is dealt from the next game (SPEC ADM-28).
 */
const useCardSaved = () => {
  const queryClient = useQueryClient()
  return (saved: AdminCard) => {
    queryClient.setQueryData<ReadonlyArray<AdminCard>>(keys.adminCards, (list) => {
      if (!list) return list
      return list.some((c) => c.card.id === saved.card.id) ? list.map((c) => (c.card.id === saved.card.id ? saved : c)) : [...list, saved]
    })
    void queryClient.invalidateQueries({ queryKey: keys.cardHistory(saved.card.id) })
    void queryClient.invalidateQueries({ queryKey: ["cards"] })
  }
}

export const useCreateCard = () => {
  const saved = useCardSaved()
  return useMutation({ mutationFn: (payload: SaveCard) => api((c) => c.admin.createCard({ payload })), onSuccess: saved })
}

export const useUpdateCard = (id: string) => {
  const saved = useCardSaved()
  return useMutation({ mutationFn: (payload: UpdateCard) => api((c) => c.admin.updateCard({ params: { id }, payload })), onSuccess: saved })
}

export const useSetCardStatus = (id: string) => {
  const saved = useCardSaved()
  return useMutation({
    mutationFn: (payload: { readonly status: CardStatus; readonly version: number }) => api((c) => c.admin.setStatus({ params: { id }, payload })),
    onSuccess: saved,
  })
}

export const useRevertCard = (id: string) => {
  const saved = useCardSaved()
  return useMutation({
    mutationFn: (payload: { readonly to: number; readonly version: number }) => api((c) => c.admin.revert({ params: { id }, payload })),
    onSuccess: saved,
  })
}

/* ---- the admin inbox (SPEC ADM-51..54) ---- */

/** Refreshed every minute, so the unread count stays current across the admin space. */
export const useAdminReports = (enabled: boolean) =>
  useQuery({ queryKey: keys.adminReports, queryFn: () => api((c) => c.admin.reports()), enabled, refetchInterval: 60_000 })

export const useSetReportStatus = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ id, status }: { readonly id: string; readonly status: ReportStatus }) => api((c) => c.admin.setReportStatus({ params: { id }, payload: { status } })),
    onSuccess: (saved) =>
      queryClient.setQueryData<ReadonlyArray<CardReport>>(keys.adminReports, (list) => list?.map((r) => (r.id === saved.id ? saved : r))),
  })
}

/* ---- calibration (SPEC ADM-19) ---- */

export const useAdminStats = (enabled: boolean) => useQuery({ queryKey: keys.adminStats, queryFn: () => api((c) => c.admin.stats()), enabled })
