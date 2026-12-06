import { projectView, teacherStudentRecord } from '../src/cabinets/access.ts'
import { seedData } from '../src/cabinets/seed.ts'
import 'fake-indexeddb/auto'
import assert from 'node:assert/strict'
import test from 'node:test'
import { createCabinetStore } from '../src/cabinets/store.ts'

test('published materials persist and are visible only to their group', async () => {
  const name = 'materials-test'
  const store = createCabinetStore(name)
  await assert.rejects(store.run('teacher', {
    type: 'material', groupId: 'other-group', title: 'Чужая запись', body: 'Текст', category: 'Reading',
  }), /группа недоступна/i)
  await assert.rejects(store.run('student', {
    type: 'material', groupId: 'evening', title: 'Чужая роль', body: 'Текст', category: 'Reading',
  }), /недоступно/i)
  await store.run('teacher', {
    type: 'material', groupId: 'evening', title: 'Новая подсказка', body: 'Найдите синоним.', category: 'Reading',
  })
  await store.close()
  const reopened = createCabinetStore(name)
  const view = await reopened.read('student')
  assert.ok(view.materials.some(item => item.title === 'Новая подсказка'))
  assert.ok(view.materials.every(item => item.groupId === 'evening'))
  await reopened.reset('manager')
  assert.ok(!(await reopened.read('student')).materials.some(item => item.title === 'Новая подсказка'))
  await reopened.close()
})

test('homework moves from assignment through submission to teacher feedback', async () => {
  const store = createCabinetStore('homework-test')
  await store.run('teacher', { type: 'homework', groupId: 'evening', title: 'Writing task', body: 'Напишите абзац.', dueAt: '2030-08-10T12:00:00Z' })
  const task = (await store.read('student')).homework.find(item => item.title === 'Writing task')!
  await store.run('student', { type: 'submit', homeworkId: task.id, body: 'My answer.' })
  const submission = (await store.read('teacher')).submissions.find(item => item.homeworkId === task.id)!
  await store.run('teacher', { type: 'review', submissionId: submission.id, feedback: 'Добавьте пример.', result: 'revise' })
  assert.equal((await store.read('student')).submissions.find(item => item.id === submission.id)?.feedback, 'Добавьте пример.')
  await store.run('student', { type: 'submit', homeworkId: task.id, body: 'My revised answer.' })
  await store.run('teacher', { type: 'review', submissionId: submission.id, feedback: 'Пример на месте.', result: 'accepted' })
  await assert.rejects(store.run('student', { type: 'submit', homeworkId: task.id, body: 'Already accepted.' }), /уже принят/i)
  await store.close()
})

test('coin writes are atomic, scoped and idempotent under concurrent retries', async () => {
  const store = createCabinetStore('coins-test')
  const command = { type: 'coin', id: 'test-award', studentId: 'ayan', delta: 10, reason: 'Практика' } as const
  await Promise.all([store.run('teacher', command), store.run('teacher', command)])
  const manager = await store.read('manager')
  assert.equal(manager.coins.filter(entry => entry.id === 'test-award').length, 1)
  assert.equal(manager.coins.filter(entry => entry.studentId === 'ayan').reduce((total, entry) => total + entry.delta, 0), 50)
  await assert.rejects(store.run('teacher', { ...command, id: 'debit', delta: -1 }), /начислять/i)
  await assert.rejects(store.run('manager', { ...command, id: 'overspend', delta: -51 }), /недостаточно/i)
  await assert.rejects(store.run('manager', { ...command, id: 'outside', studentId: 'other-student' }), /ученик недоступен/i)
  await Promise.all([store.run('manager', { type: 'redeem', id: 'redeem', studentId: 'ayan', rewardId: 'bookmark' }), store.run('manager', { type: 'redeem', id: 'redeem', studentId: 'ayan', rewardId: 'bookmark' })])
  const entries = (await store.read('student')).coins
  assert.equal(entries.reduce((total, entry) => total + entry.delta, 0), 30)
  assert.equal(entries.filter(entry => entry.id === 'redeem').length, 1)
  await store.close()
})

test('concurrent different withdrawals cannot both spend the same balance', async () => {
  const first = createCabinetStore('concurrent-debit-test')
  const second = createCabinetStore('concurrent-debit-test')
  const request = { type: 'coin', studentId: 'ayan', delta: -30, reason: 'Ручное списание' } as const
  const results = await Promise.allSettled([
    first.run('manager', { ...request, id: 'first-debit' }),
    second.run('manager', { ...request, id: 'second-debit' }),
  ])
  assert.equal(results.filter(result => result.status === 'fulfilled').length, 1)
  assert.equal((await first.read('student')).coins.reduce((balance, item) => balance + item.delta, 0), 10)
  await first.close()
  await second.close()
})

test('manager scheduling, attendance and group announcements are shared across roles', async () => {
  const store = createCabinetStore('organisation-test')
  await store.run('manager', { type: 'group', title: 'Утренняя группа', teacherId: 'mira', courseId: 'pre-ielts', level: 'B2' })
  const group = (await store.read('manager')).groups.find(item => item.title === 'Утренняя группа')!
  await store.run('manager', { type: 'student', id: 'ayan', name: 'Аян Садыков', groupId: group.id, status: 'active' })
  await store.run('manager', { type: 'lesson', groupId: group.id, title: 'Reading practice', body: '', startsAt: '2030-08-10T12:00:00Z', status: 'scheduled' })
  const lesson = (await store.read('student')).lessons.find(item => item.title === 'Reading practice')!
  assert.ok((await store.read('teacher')).lessons.some(item => item.id === lesson.id))
  await store.run('teacher', { type: 'attendance', lessonId: lesson.id, marks: [{ studentId: 'ayan', status: 'present' }] })
  assert.ok((await store.read('manager')).attendance.some(mark => mark.lessonId === lesson.id && mark.studentId === 'ayan'))
  await store.run('teacher', { type: 'announcement', groupId: group.id, title: 'Повторяем Reading', body: 'Прочитайте памятку.' })
  assert.ok((await store.read('student')).announcements.some(item => item.title === 'Повторяем Reading'))
  await store.close()
})

test('publication receipt identifies the committed material when titles repeat', async () => {
  const store = createCabinetStore('publication-receipt')
  const command = { type: 'material', groupId: 'evening', category: 'Listening', title: 'Прогноз ответа' } as const
  try {
    const [first, second] = await Promise.all([
      store.run('teacher', { ...command, body: 'Прочитайте вопрос.' }),
      store.run('teacher', { ...command, body: 'Определите единицы измерения.' }),
    ])
    const [firstRecord, secondRecord] = [first.materials[0], second.materials[0]]
    assert.notEqual(firstRecord.id, secondRecord.id)
    assert.equal(firstRecord.body, 'Прочитайте вопрос.')
    assert.equal(secondRecord.body, 'Определите единицы измерения.')
    const student = await store.read('student')
    assert.equal(student.materials.find(item => item.id === secondRecord.id)?.body, secondRecord.body)
  } finally {
    await store.close()
  }
})

test('reward redemption uses the price the manager confirmed across two tabs', async () => {
  const checkout = createCabinetStore('quoted-reward')
  const catalogue = createCabinetStore('quoted-reward')
  const redemption = { type: 'redeem', id: 'checkout', studentId: 'ayan', rewardId: 'bookmark', expectedPrice: 20 } as const
  const edit = { type: 'reward', id: 'bookmark', title: 'Закладка', price: 25 } as const
  try {
    await catalogue.run('manager', edit)
    await assert.rejects(checkout.run('manager', redemption), /стоимость/i)
    assert.ok(!(await checkout.read('student')).coins.some(entry => entry.id === redemption.id))
    await checkout.run('manager', { ...redemption, expectedPrice: 25 })
    await catalogue.run('manager', { ...edit, price: 30 })
    await checkout.run('manager', { ...redemption, expectedPrice: 25 })
    const receipts = (await checkout.read('student')).coins.filter(entry => entry.id === redemption.id)
    assert.deepEqual(receipts.map(entry => entry.delta), [-25])
  } finally {
    await checkout.close()
    await catalogue.close()
  }
})

test('late attendance persists and stays scoped to lesson, student and branch', async () => {
  const name = 'late-attendance-test'
  const store = createCabinetStore(name)
  const command = { type: 'attendance', lessonId: 'reading', marks: [{ studentId: 'ayan', status: 'late' }] } as const
  await assert.rejects(store.run('manager', { ...command, marks: [...command.marks] }), /недоступно/i)
  await assert.rejects(store.run('student', { ...command, marks: [...command.marks] }), /недоступно/i)
  await store.run('teacher', { ...command, marks: [...command.marks] })
  await assert.rejects(store.run('teacher', {
    ...command, marks: [{ studentId: 'ayan', status: 'absent' }, { studentId: 'other-student', status: 'late' }],
  }), /недоступны/i)
  await store.close()
  const reopened = createCabinetStore(name)
  const student = await reopened.read('student')
  const manager = await reopened.read('manager')
  assert.deepEqual(student.attendance.filter(mark => mark.lessonId === 'reading'), [
    { lessonId: 'reading', studentId: 'ayan', status: 'late' },
  ])
  assert.equal(manager.attendance.find(mark => mark.lessonId === 'reading' && mark.studentId === 'aliya')?.status, 'absent')
  assert.equal(manager.attendance.find(mark => mark.lessonId === 'reading' && mark.studentId === 'ayan')?.status, 'late')
  await reopened.close()
})

test('cancellation requires a reason and publishes it only to the affected lesson', async () => {
  const store = createCabinetStore('lesson-cancellation-test')
  const command = { type: 'lesson', id: 'listening', groupId: 'evening', title: 'Listening · Числа и даты',
    startsAt: '2030-08-10T12:00:00Z', body: '', status: 'cancelled' } as const
  await assert.rejects(store.run('student', { ...command, cancellationReason: 'Причина' }), /недоступно/i)
  await assert.rejects(store.run('manager', { ...command, cancellationReason: '  ' }), /причина отмены/i)
  assert.equal((await store.read('student')).lessons.find(lesson => lesson.id === 'listening')?.status, 'scheduled')
  await store.run('manager', { ...command, cancellationReason: '  Аудитория недоступна.  ' })
  const lesson = (await store.read('student')).lessons.find(item => item.id === 'listening')
  assert.equal(lesson?.status, 'cancelled')
  assert.equal(lesson?.cancellationReason, 'Аудитория недоступна.')
  assert.equal((await store.read('teacher')).lessons.find(item => item.id === 'listening')?.cancellationReason, lesson?.cancellationReason)
  await store.run('manager', { ...command, status: 'scheduled' })
  assert.equal((await store.read('student')).lessons.find(item => item.id === 'listening')?.cancellationReason, undefined)
  await store.close()
})

test('teacher student records use only their own group history and lose access after transfer', async () => {
  const data = seedData()
  const teacher = () => projectView(data, 'teacher')
  const record = teacherStudentRecord(teacher(), 'ayan')
  assert.equal(record?.student.name, 'Аян Садыков')
  assert.deepEqual(record?.attendance.map(mark => mark.status), ['present'])
  assert.deepEqual(record?.enrollments.map(entry => entry.groupId), ['evening'])
  assert.equal(teacherStudentRecord(teacher(), 'other-student'), undefined)
  assert.equal(teacherStudentRecord(projectView(data, 'manager'), 'ayan'), undefined)
  const enrollment = data.enrollments.find(entry => entry.studentId === 'ayan')!
  enrollment.endedAt = new Date().toISOString()
  assert.equal(teacherStudentRecord(teacher(), 'ayan'), undefined)
})
