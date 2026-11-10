import { Schema } from "effect"

/* A player's report about a card (SPEC ADM-50..54). */

export const REPORT_REASONS = ["clinical", "translation", "image", "duplicate", "other"] as const
export const ReportReason = Schema.Literals(REPORT_REASONS)
export type ReportReason = typeof ReportReason.Type

/** new → in_progress → resolved or dismissed; the admin who handled it is kept. */
export const REPORT_STATUSES = ["new", "in_progress", "resolved", "dismissed"] as const
export const ReportStatus = Schema.Literals(REPORT_STATUSES)
export type ReportStatus = typeof ReportStatus.Type

export const REPORT_COMMENT_MAX = 1000
