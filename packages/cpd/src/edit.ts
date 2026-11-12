import type { CpdRecord, CpdSession } from "@vet-rounds/domain"

/*
 * What a device does to records it already holds. Kept apart from the
 * message tables, so the app can load it at start-up without them
 * (`@vet-rounds/cpd/edit`).
 */

/** The only change a record accepts after issue (SPEC CPD-31). */
export const editReflection = (session: CpdSession, recordId: string, text: string, now: number): CpdSession => ({
  ...session,
  updatedAt: now,
  records: session.records.map((r) => (r.recordId === recordId && r.reflection !== text ? { ...r, reflection: text, reflectionEditedAt: now } : r)),
})

/** Two copies of one record: the newest reflection edit wins, everything else is immutable (SPEC CPD-42). */
export const mergeRecord = (a: CpdRecord, b: CpdRecord): CpdRecord => ((b.reflectionEditedAt ?? 0) > (a.reflectionEditedAt ?? 0) ? { ...a, reflection: b.reflection, reflectionEditedAt: b.reflectionEditedAt } : a)
