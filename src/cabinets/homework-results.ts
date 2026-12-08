import type { Submission } from './model.ts'

/** Retain the latest teacher result if a legacy online resend followed it. */
export function homeworkResult(record: Submission | undefined): Submission | undefined {
  if (!record) return
  if (record.reviewedBy && record.status !== 'submitted') return record
  const saved = record.previousAttempts?.slice().reverse().find(attempt => attempt.reviewedBy && attempt.status !== 'submitted')
  if (saved) return { ...record, ...saved }
}

export function homeworkResults(records: readonly Submission[]) {
  return records.flatMap(record => homeworkResult(record) ?? [])
}
