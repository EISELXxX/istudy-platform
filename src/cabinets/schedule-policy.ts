import type { Data, Group, Lesson } from './model.ts'

export const lessonDuration = (lesson?: Pick<Lesson, 'durationMinutes'>) => lesson?.durationMinutes ?? 60
export const effectiveTeacher = (lesson: Pick<Lesson, 'substituteId' | 'teacherAtTime' | 'instructorId'>, group?: Pick<Group, 'teacherId'>) =>
  lesson.substituteId ?? lesson.instructorId ?? lesson.teacherAtTime ?? group?.teacherId

export function lessonEnd(lesson: Lesson) {
  return Date.parse(lesson.startsAt) + lessonDuration(lesson) * 60_000
}

export function assertScheduleSlot(data: Data, lesson: Lesson, group: Group) {
  if (lesson.status !== 'scheduled') return
  const start = Date.parse(lesson.startsAt)
  const end = lessonEnd(lesson)
  const teacher = effectiveTeacher(lesson, group)
  const groups = new Map(data.groups.map(item => [item.id, item]))
  groups.set(group.id, group)
  for (const other of data.lessons) {
    if (other.id === lesson.id || other.status !== 'scheduled' || Date.parse(other.startsAt) >= end || lessonEnd(other) <= start) continue
    const otherGroup = groups.get(other.groupId)
    if (otherGroup?.branchId !== group.branchId) continue
    const slot = ' «' + other.title + '» (' + formatScheduleTime(other.startsAt) + ').'
    if (other.groupId === group.id) throw new Error('У группы уже есть занятие' + slot)
    if (teacher && effectiveTeacher(other, otherGroup) === teacher) throw new Error('У преподавателя уже есть занятие' + slot)
    if (lesson.roomId && other.roomId === lesson.roomId) throw new Error('Аудитория занята на занятии' + slot)
  }
}

const scheduleTime = new Intl.DateTimeFormat('ru-KZ', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Almaty',
})
export const formatScheduleTime = (stamp: string) => scheduleTime.format(new Date(stamp))

export function scheduleChange(data: Pick<Data, 'rooms' | 'users'>, oldLesson: Lesson | undefined, lesson: Lesson, group: Group) {
  if (!oldLesson || oldLesson.status === 'draft') return undefined
  if (lesson.status === 'cancelled' && oldLesson.status !== 'cancelled') {
    return { title: 'Занятие отменено', body: lesson.title + '. ' + lesson.cancellationReason }
  }
  if (lesson.status !== 'scheduled') return undefined
  const minute = (stamp: string) => Math.floor(Date.parse(stamp) / 60_000)
  const moved = minute(lesson.startsAt) !== minute(oldLesson.startsAt)
  const changed = moved || lesson.roomId !== oldLesson.roomId || lesson.substituteId !== oldLesson.substituteId
    || lessonDuration(lesson) !== lessonDuration(oldLesson) || oldLesson.status === 'cancelled'
  if (!changed) return undefined
  const room = data.rooms?.find(item => item.id === lesson.roomId)?.title
  const teacher = data.users.find(item => item.id === effectiveTeacher(lesson, group))?.name
  return {
    title: moved ? 'Занятие перенесено' : 'Занятие обновлено',
    body: [lesson.title, formatScheduleTime(lesson.startsAt), lessonDuration(lesson) + ' мин', room, teacher].filter(Boolean).join(' · '),
  }
}
