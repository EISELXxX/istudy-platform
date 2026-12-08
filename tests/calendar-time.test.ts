import assert from 'node:assert/strict'
import test from 'node:test'
import { calendarEvents, lessonRange, weekStart } from '../src/cabinets/calendar-time.ts'
import { normalizeLessonSubjects, subjectFromTitle } from '../src/cabinets/lesson-subjects.ts'
import type { Lesson } from '../src/cabinets/model.ts'
import { seedData } from '../src/cabinets/seed.ts'

test('the weekly calendar uses Kazakhstan time and keeps simultaneous lessons separate', () => {
  const make = (id: string, startsAt: string, durationMinutes: number): Lesson => ({
    id, startsAt, durationMinutes, groupId: 'group', title: 'Speaking', body: '', status: 'scheduled',
  })
  const lessons = [make('a', '2026-12-07T05:00:00Z', 60), make('b', '2026-12-07T05:30:00Z', 60),
    make('c', '2026-12-07T08:00:00Z', 60), make('midnight', '2026-12-07T18:30:00Z', 60)]
  const events = calendarEvents(lessons, '2026-12-07')
  assert.deepEqual(events.map(item => [item.start, item.end, item.lane, item.columns]),
    [[600, 660, 0, 2], [630, 690, 1, 2], [780, 840, 0, 1], [1410, 1440, 0, 1]])
  assert.equal(calendarEvents(lessons, '2026-12-08')[0].end, 30)
  assert.equal(lessonRange(lessons[0]), '10:00–11:00')
  assert.equal(lessonRange(lessons[3]), '23:30–00:30 +1 день')
  assert.equal(weekStart('2026-12-13'), '2026-12-07')
})

test('old exact topics become subjects while existing teacher notes and edited plans survive', () => {
  const data = seedData(new Date('2026-12-07T05:00:00Z'))
  const [reading, listening] = data.lessons
  reading.teacherPlan = 'Личная заметка.'
  listening.body = 'Мой список упражнений.'
  data.announcements.push({ id: 'change', lessonId: reading.id, groupId: reading.groupId, authorId: 'mira',
    title: 'Занятие перенесено', body: reading.title + ' · 10:30', createdAt: reading.startsAt })
  assert.equal(normalizeLessonSubjects(data), true)
  assert.equal(reading.title, 'Reading')
  assert.equal(reading.body, '')
  assert.equal(reading.teacherPlan, 'Личная заметка.')
  assert.equal(listening.title, 'Listening')
  assert.equal(listening.body, 'Мой список упражнений.')
  assert.equal(data.announcements.at(-1)?.body, 'Reading · 10:30')
  assert.equal(normalizeLessonSubjects(data), false)
  assert.equal(subjectFromTitle('Reading / Listening · Ключевые детали'), 'Reading / Listening')
  const fresh = seedData(new Date('2026-12-07T05:00:00Z'), true)
  assert.ok(fresh.lessons.every(lesson => lesson.title === lesson.subject && !lesson.body))
})
