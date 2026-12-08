import { homeworkResults } from './homework-results.ts'
import { dateOnly, localDay, shiftDay } from './billing.ts'
import type { Lesson, StudentHomeworkResult, View } from './model.ts'

export const homeworkFilters = { all: 'Все задания', upcoming: 'Предстоящие', past: 'Прошедшие' } as const

export type HomeworkFilter = keyof typeof homeworkFilters

export function homeworkFilter(value: string | null): HomeworkFilter {
  return value && Object.hasOwn(homeworkFilters, value) ? value as HomeworkFilter : 'all'
}

export function studentHomework(data: Pick<View, 'homework' | 'submissions'>, filter: HomeworkFilter, linked: string | null, now = Date.now()) {
  const answers = new Map(homeworkResults(data.submissions)
    .map(answer => [answer.homeworkId, answer]))
  return data.homework.filter(task => !task.deletedAt).map(task => {
    const answer = answers.get(task.id)
    const past = Date.parse(task.dueAt) < now
    return { task, answer, past, overdue: past && !answer }
  }).filter(item => filter === 'all' || (filter === 'past') === item.past || item.task.id === linked)
    .sort((left, right) => Number(left.past) - Number(right.past)
      || (left.past ? -1 : 1) * left.task.dueAt.localeCompare(right.task.dueAt))
}

export function studentReviewHistory(data: Pick<View, 'homework' | 'submissions' | 'studentHomeworkHistory'>) {
  const titles = new Map(data.homework.map(task => [task.id, task.title]))
  const current = homeworkResults(data.submissions).flatMap((result): StudentHomeworkResult[] => {
    const title = titles.get(result.homeworkId)
    if (title === undefined || result.status === 'submitted') return []
    return [{
      taskId: result.homeworkId, title, reviewedAt: result.reviewedAt ?? result.updatedAt,
      status: result.status, score: result.score, feedback: result.feedback,
    }]
  })
  return [...current, ...data.studentHomeworkHistory ?? []]
    .sort((a, b) => b.reviewedAt.localeCompare(a.reviewedAt))
}

export function studentWeek(lessons: readonly Lesson[], requested: string | null, now = Date.now()) {
  let day = localDay(now)
  if (requested) {
    try {
      const candidate = dateOnly(requested)
      if (candidate >= '0001-01-01' && candidate < '9999-12-25') day = candidate
    } catch {
      // Malformed dates in a shared URL fall back to the current week.
    }
  }
  const weekday = new Date(day + 'T00:00:00Z').getUTCDay()
  const start = shiftDay(day, -((weekday + 6) % 7))
  const end = shiftDay(start, 6)
  return {
    start, end,
    lessons: lessons.filter(lesson => {
      const date = localDay(lesson.startsAt)
      return lesson.status !== 'draft' && date >= start && date <= end
    }).sort((left, right) => Date.parse(left.startsAt) - Date.parse(right.startsAt)),
  }
}
