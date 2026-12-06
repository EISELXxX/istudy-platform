import 'fake-indexeddb/auto'
import assert from 'node:assert/strict'
import test from 'node:test'
import { canSeeLesson, projectView } from '../src/cabinets/access.ts'
import { createCabinetStore } from '../src/cabinets/store.ts'
import { seedData } from '../src/cabinets/seed.ts'

test('manager rooms and substitute assignments enforce overlap, scope, and notices', async () => {
  const store = createCabinetStore('branch-scheduling')
  const createRoom = { type: 'room', title: 'Речь и практика', capacity: 12 } as const
  await assert.rejects(store.run('teacher', createRoom), /недоступно/i)
  await store.run('manager', createRoom)
  await assert.rejects(store.run('manager', { ...createRoom, title: ' речь и практика ' }), /уже есть/i)
  const room = (await store.read('manager')).rooms!.find(item => item.title === createRoom.title)!
  const lesson = { type: 'lesson', groupId: 'evening', title: 'Разговорная практика',
    startsAt: '2030-08-20T08:00:00Z', body: '', status: 'scheduled', roomId: room.id,
    durationMinutes: 90, substituteId: 'samat' } as const
  await assert.rejects(store.run('teacher', lesson), /недоступно/i)
  await assert.rejects(store.run('manager', { ...lesson, substituteId: 'other-teacher' }), /преподавателя своего филиала/i)
  await assert.rejects(store.run('manager', { ...lesson, durationMinutes: 0 }), /длительность/i)
  await store.run('manager', lesson)
  const view = await store.read('manager')
  const record = view.lessons.find(item => item.title === lesson.title)!
  assert.equal(record.substituteId, 'samat')
  assert.equal((await store.read('student')).rooms?.find(item => item.id === room.id)?.title, createRoom.title)
  await store.run('manager', { type: 'group', title: 'Вторая группа', teacherId: 'samat', courseId: 'pre-ielts', level: 'B1' })
  const other = (await store.read('manager')).groups.find(item => item.title === 'Вторая группа')!
  const overlap = { ...lesson, groupId: other.id, title: 'Другой урок', startsAt: '2030-08-20T09:00:00Z' }
  await assert.rejects(store.run('manager', { ...overlap, roomId: null, substituteId: null }), /преподавател[ья]/i)
  await assert.rejects(store.run('manager', { ...overlap, substituteId: 'mira' }), /аудитория/i)
  await store.run('manager', { ...overlap, startsAt: '2030-08-20T09:30:00Z' })
  await store.run('manager', { ...lesson, id: record.id, startsAt: '2030-08-20T07:00:00Z' })
  assert.ok((await store.read('student')).announcements.some(item => item.lessonId === record.id && item.title.includes('перенесено')))
  const demo = seedData()
  const samat = demo.users.find(item => item.id === 'samat')!
  const otherTeacher = demo.users.find(item => item.id === 'other-teacher')!
  assert.equal(canSeeLesson(demo, samat, record), true)
  assert.equal(canSeeLesson(demo, otherTeacher, record), false)
  await store.close()
})
