import { localDay, shiftDay } from './billing.ts'
import type { Lesson } from './model.ts'
import { lessonEnd } from './schedule-policy.ts'

const clock = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Almaty' })
export const lessonClock = (at: string | number) => clock.format(new Date(at))

export function clockMinutes(at: string | number) {
  const [hour, minute] = lessonClock(at).split(':').map(Number)
  return hour * 60 + minute
}

export function lessonRange(lesson: Lesson) {
  const ends = lessonEnd(lesson)
  return lessonClock(lesson.startsAt) + '–' + lessonClock(ends) + (localDay(ends) !== localDay(lesson.startsAt) ? ' +1 день' : '')
}

export function weekStart(day: string) {
  return shiftDay(day, -((new Date(day + 'T00:00:00Z').getUTCDay() + 6) % 7))
}

export function calendarEvents(lessons: readonly Lesson[], day: string) {
  const midnight = Date.parse(day + 'T00:00:00+05:00')
  const endOfDay = midnight + 86_400_000
  const values = lessons.flatMap(lesson => {
    const starts = Date.parse(lesson.startsAt)
    const ends = lessonEnd(lesson)
    if (starts >= endOfDay || ends <= midnight) return []
    return [{ lesson, start: (Math.max(starts, midnight) - midnight) / 60000,
      end: (Math.min(ends, endOfDay) - midnight) / 60000, lane: 0, columns: 1 }]
  }).sort((a, b) => a.start - b.start || b.end - a.end)

  let cluster: typeof values = []
  let lanes: number[] = []
  let clusterEnd = -1
  const finish = () => { for (const item of cluster) item.columns = lanes.length }
  for (const item of values) {
    if (item.start >= clusterEnd) {
      finish()
      cluster = []
      lanes = []
      clusterEnd = -1
    }
    const free = lanes.findIndex(end => end <= item.start)
    item.lane = free < 0 ? lanes.length : free
    lanes[item.lane] = item.end
    cluster.push(item)
    clusterEnd = Math.max(clusterEnd, item.end)
  }
  finish()
  return values
}
