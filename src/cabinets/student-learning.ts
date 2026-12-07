import { dateOnly, localDay, shiftDay } from './billing.ts'
import type { Lesson, View } from './model.ts'

export const homeworkFilters = {
  all: 'Все задания',
  todo: 'К выполнению',
  review: 'На проверке',
  done: 'Принято',
} as const

export type HomeworkFilter = keyof typeof homeworkFilters

export function homeworkFilter(value: string | null): HomeworkFilter {
  return value && Object.hasOwn(homeworkFilters, value) ? value as HomeworkFilter : 'all'
}

export function studentHomework(data: Pick<View, 'homework' | 'submissions'>, filter: HomeworkFilter, linked: string | null, now = Date.now()) {
  const answers = new Map(data.submissions.map(answer => [answer.homeworkId, answer]))
  return data.homework.map(task => {
    const answer = answers.get(task.id)
    const state = answer?.status === 'submitted' ? 'review' : answer?.status === 'accepted' ? 'done' : 'todo'
    return { task, answer, state, overdue: state === 'todo' && Date.parse(task.dueAt) < now }
  }).filter(item => filter === 'all' || item.state === filter || item.task.id === linked)
    .sort((left, right) => Number(right.answer?.status === 'revise') - Number(left.answer?.status === 'revise')
      || Date.parse(left.task.dueAt) - Date.parse(right.task.dueAt))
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
