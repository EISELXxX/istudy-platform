import 'fake-indexeddb/auto'
import assert from 'node:assert/strict'
import test from 'node:test'
import { canSeeLesson } from '../src/cabinets/access.ts'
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


test('the admissions pipeline records a trial and placement and enrolls once in the same branch', async () => {
  const store = createCabinetStore('manager-admissions')
  const lead = { type: 'lead', name: 'Демо кандидат', stage: 'new', note: 'Вечерние занятия' } as const
  await assert.rejects(store.run('teacher', lead), /недоступно/i)
  await assert.rejects(store.run('manager', { ...lead, stage: 'trial' }), /пробного/i)
  await store.run('manager', lead)
  const item = (await store.read('manager')).leads!.find(candidate => candidate.name === lead.name)!
  assert.deepEqual((await store.read('teacher')).leads, [])
  assert.deepEqual((await store.read('student')).leads, [])
  const conversion = { type: 'lead-enroll', leadId: item.id, groupId: 'evening' } as const
  await assert.rejects(store.run('manager', conversion), /готов/i)
  await store.run('manager', { ...lead, id: item.id, stage: 'trial', trialAt: '2030-08-21T10:00:00Z' })
  await store.run('manager', { ...lead, id: item.id, stage: 'ready', placementLevel: 'B1', placementScore: 67,
    trialAt: '2030-08-21T10:00:00Z' })
  await assert.rejects(store.run('manager', { ...conversion, groupId: 'other-group' }), /группа недоступна/i)
  await store.run('manager', conversion)
  await assert.rejects(store.run('manager', conversion), /уже зачислен/i)
  const view = await store.read('manager')
  const enrolled = view.leads!.find(candidate => candidate.id === item.id)!
  assert.equal(enrolled.stage, 'enrolled')
  assert.equal(enrolled.placementScore, 67)
  assert.equal(view.users.filter(student => student.name === lead.name).length, 1)
  assert.ok(view.enrollments.some(entry => entry.studentId === enrolled.studentId && entry.groupId === 'evening'))
  await store.close()
})

test('billing marks partial and full payments, rejects duplicates and overlapping periods, and preserves pauses', async () => {
  const store = createCabinetStore('manager-billing')
  const period = { type: 'billing-period', studentId: 'ayan', startsOn: '2026-01-01', endsOn: '2026-01-31',
    dueOn: '2026-01-10', amount: 30000, paused: false } as const
  await assert.rejects(store.run('teacher', period), /недоступно/i)
  await assert.rejects(store.run('manager', { ...period, studentId: 'other-student' }), /ученик недоступен/i)
  await assert.rejects(store.run('manager', { ...period, dueOn: '2026-02-30' }), /дату/i)
  await store.run('manager', period)
  const saved = (await store.read('manager')).billingPeriods![0]
  await assert.rejects(store.run('manager', { ...period, startsOn: '2026-01-31', endsOn: '2026-02-28' }), /пересекается/i)
  const payment = { type: 'billing-payment', id: 'part-payment', periodId: saved.id, receivedOn: '2026-01-08', amount: 12000 } as const
  await store.run('manager', payment)
  await store.run('manager', payment)
  await assert.rejects(store.run('manager', { ...payment, amount: 13000 }), /номер операции/i)
  await assert.rejects(store.run('manager', { ...payment, id: 'too-much', amount: 19000 }), /остаток/i)
  await assert.rejects(store.run('manager', { ...period, id: saved.id, amount: 11000 }), /уже внесен/i)
  await store.run('manager', { ...period, id: saved.id, paused: true })
  const paused = (await store.read('student')).billingPeriods!.find(item => item.id === saved.id)!
  assert.equal(paused.paused, true)
  assert.equal((await store.read('student')).payments!.length, 1)
  await store.run('manager', { ...payment, id: 'final-payment', amount: 18000 })
  await store.run('manager', { ...period, startsOn: '2026-02-01', endsOn: '2026-02-28', dueOn: '2026-02-10' })
  assert.equal((await store.read('student')).billingPeriods!.length, 2)
  assert.equal((await store.read('student')).payments!.reduce((total, item) => total + item.amount, 0), 30000)
  assert.deepEqual((await store.read('teacher')).billingPeriods, [])
  await store.close()
})


test('a manager can hide a reward without invalidating exchanges already confirmed', async () => {
  const store = createCabinetStore('manager-reward-availability')
  const exchange = { type: 'redeem', id: 'completed-exchange', studentId: 'ayan', rewardId: 'bookmark', expectedPrice: 20 } as const
  await store.run('manager', exchange)
  await store.run('manager', { type: 'reward', id: 'bookmark', title: 'Закладка', price: 20, active: false })
  assert.equal((await store.read('student')).rewards.some(item => item.id === 'bookmark'), false)
  await assert.rejects(store.run('manager', { ...exchange, id: 'new-exchange' }), /недоступна/i)
  await store.run('manager', exchange)
  assert.equal((await store.read('manager')).coins.filter(item => item.id === exchange.id).length, 1)
  await store.close()
})

test('a single manager announcement can target several eligible groups', async () => {
  const store = createCabinetStore('manager-announcement-groups')
  await store.run('manager', { type: 'group', title: 'Вторая группа', teacherId: 'samat', courseId: 'pre-ielts', level: 'B1' })
  const group = (await store.read('manager')).groups.find(item => item.title === 'Вторая группа')!
  const command = { type: 'announcement', groupIds: ['evening', group.id], title: 'Общее расписание', body: 'Проверьте время.' } as const
  await assert.rejects(store.run('teacher', command), /недоступно/i)
  await assert.rejects(store.run('manager', { ...command, groupIds: ['evening', 'other-group'] }), /группа недоступна/i)
  await store.run('manager', command)
  const manager = await store.read('manager')
  assert.equal(manager.announcements.filter(item => item.title === command.title).length, 1)
  assert.equal((await store.read('student')).announcements.filter(item => item.title === command.title).length, 1)
  await store.run('manager', { type: 'student', id: 'ayan', name: 'Аян Садыков', status: 'active', groupId: group.id })
  assert.equal((await store.read('student')).announcements.filter(item => item.title === command.title).length, 1)
  await store.close()
})

test('a blocked teacher cannot be added to a new lesson as a substitute', async () => {
  const store = createCabinetStore('blocked-substitute')
  await store.run('admin', { type: 'admin-access', userId: 'samat', disabled: true })
  await assert.rejects(store.run('manager', { type: 'lesson', groupId: 'evening', title: 'Новая замена',
    startsAt: '2030-08-20T08:00:00Z', body: '', status: 'scheduled', substituteId: 'samat' }), /доступного преподавателя/i)
  await store.close()
})

test('the lesson journal respects enrollment time and permits correction after transfer', async () => {
  const store = createCabinetStore('historical-attendance')
  let manager = await store.run('manager', { type: 'student', name: 'Новый демоученик', groupId: 'evening', status: 'active' })
  const lateArrival = manager.users.find(user => user.name === 'Новый демоученик')!
  await assert.rejects(store.run('teacher', { type: 'attendance', lessonId: 'reading', marks: [
    { studentId: lateArrival.id, status: 'absent' },
  ] }), /недоступны/)
  manager = await store.run('manager', { type: 'group', title: 'Другая демогруппа', courseId: 'pre-ielts', level: 'B2', teacherId: 'samat' })
  const second = manager.groups.find(group => group.title === 'Другая демогруппа')!
  await store.run('manager', { type: 'student', id: 'ayan', name: 'Аян Садыков', groupId: second.id, status: 'active' })
  const teacher = await store.run('teacher', { type: 'attendance', lessonId: 'reading', marks: [
    { studentId: 'ayan', status: 'late' },
  ] })
  assert.ok(!teacher.users.some(user => user.id === 'ayan'))
  assert.ok(teacher.attendanceRosters?.reading.some(user => user.id === 'ayan'))
  assert.equal(teacher.attendance.find(mark => mark.lessonId === 'reading' && mark.studentId === 'ayan')?.status, 'late')
  await store.close()
})
