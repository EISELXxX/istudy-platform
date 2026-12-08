import { openDB } from 'idb'
import type { Command } from '../src/cabinets/model.ts'
import { homeworkResult } from '../src/cabinets/homework-results.ts'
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
  await assert.rejects(reopened.reset('manager'), /руководител/i)
  await reopened.reset('admin')
  assert.ok(!(await reopened.read('student')).materials.some(item => item.title === 'Новая подсказка'))
  await reopened.close()
})

test('teacher assigns, edits, records and removes homework across role views', async () => {
  const store = createCabinetStore('offline-diary')
  const create = { type: 'homework', groupId: 'evening', studentId: 'ayan', title: 'Очное задание',
    body: 'Принесите тетрадь', dueAt: '2030-08-10T12:00:00Z', materialIds: ['guide-2'] } as const
  await assert.rejects(store.run('teacher', { ...create, materialIds: ['other-material'] }), /этой группы/)
  const created = await store.run('teacher', { ...create, materialIds: [...create.materialIds] })
  const task = created.homework.find(item => item.title === create.title)!
  const other = await store.signIn('aliya')
  assert.ok(!(await store.read('student', other.token)).homework.some(item => item.id === task.id))
  assert.deepEqual((await store.read('student')).homework.find(item => item.id === task.id)?.materialIds, ['guide-2'])

  const edit = { ...create, id: task.id, expectedRevision: 1, title: 'Новая тема', materialIds: undefined }
  const edited = await store.run('teacher', edit)
  assert.deepEqual(edited.homework.find(item => item.id === task.id)?.materialIds, ['guide-2'])
  await assert.rejects(store.run('teacher', edit), /обновилось/)
  const result = { type: 'offline-result', homeworkId: task.id, studentId: 'ayan', feedback: '', score: 0,
    result: 'incomplete', expectedRevision: 0 } as const
  await assert.rejects(store.run('student', result), /недоступно/i)
  await assert.rejects(store.run('manager', result), /недоступно/i)
  await assert.rejects(store.run('teacher', { ...result, studentId: 'aliya' }), /недоступен/i)
  await assert.rejects(store.run('teacher', { ...result, score: 101 }), /балл/i)
  await store.run('teacher', result)
  await assert.rejects(store.run('teacher', result), /обновился/i)
  await store.run('teacher', { ...result, expectedRevision: 1, result: 'revise', feedback: 'Добавьте пример.' })
  await store.run('teacher', { ...result, expectedRevision: 2, result: 'accepted', feedback: 'Проверено.' })
  for (const role of ['student', 'manager', 'admin'] as const) {
    const view = await store.read(role)
    assert.equal(view.submissions.find(item => item.homeworkId === task.id)?.status, 'accepted')
  }
  const marked = (await store.read('student')).submissions.find(item => item.homeworkId === task.id)!
  assert.equal(marked.score, 0)
  assert.equal(marked.feedback, 'Проверено.')
  assert.deepEqual(marked.previousAttempts?.map(item => item.status), ['incomplete', 'revise'])

  await assert.rejects(store.run('teacher', { type: 'homework-delete', id: task.id, expectedRevision: 1 }), /обновилось/)
  await store.run('teacher', { type: 'homework-delete', id: task.id, expectedRevision: 2 })
  for (const role of ['student', 'teacher', 'manager', 'admin'] as const) {
    const view = await store.read(role)
    assert.ok(!view.homework.some(item => item.id === task.id))
    assert.ok(!view.submissions.some(item => item.homeworkId === task.id))
  }
  const director = await store.signIn('aida')
  const raw = JSON.parse((await store.backup(director.token)).payload)
  assert.ok(raw.homework.find(item => item.id === task.id).deletedAt)
  assert.equal(raw.submissions.find(item => item.homeworkId === task.id).feedback, 'Проверено.')
  await store.close()
})

test('legacy online content survives and only teacher assessments become diary results', async () => {
  const name = 'legacy-offline-diary'
  const store = createCabinetStore(name)
  await store.read('student')
  const legacy = await openDB(name, 1)
  const raw = seedData()
  const task = raw.homework[0]
  task.mode = 'online'
  const stamp = '2026-12-05T10:00:00Z'
  raw.homeworkDrafts = [{ studentId: 'ayan', homeworkId: task.id, body: 'Черновик', updatedAt: stamp }]
  raw.submissions.push({
    id: 'legacy-answer', homeworkId: task.id, studentId: 'ayan', body: 'Последняя версия', status: 'submitted', updatedAt: stamp,
    previousAttempts: [{ body: 'Первый ответ', status: 'revise', feedback: 'Добавьте пример.', score: 60,
      updatedAt: stamp, reviewedBy: 'mira', reviewedAt: stamp }],
  })
  await legacy.put('workspace', raw, 'data')
  legacy.close()
  const before = await store.read('student')
  assert.equal(homeworkResult(before.submissions[0])?.feedback, 'Добавьте пример.')
  const forbidden = { type: 'submit', homeworkId: task.id, body: 'Новая версия' } as unknown as Command
  await assert.rejects(store.run('student', forbidden))
  await store.run('teacher', { type: 'offline-result', homeworkId: task.id, studentId: 'ayan',
    expectedRevision: 1, result: 'accepted', feedback: '', score: 100 })
  const director = await store.signIn('aida')
  const saved = JSON.parse((await store.backup(director.token)).payload)
  assert.equal(saved.homeworkDrafts[0].body, 'Черновик')
  assert.deepEqual(saved.submissions[0].previousAttempts.map(item => item.body), ['Первый ответ', 'Последняя версия'])
  assert.equal(saved.submissions[0].status, 'accepted')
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

test('manager scheduling, attendance and group announcements are shared across roles', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-07T13:00:00Z') })
  const store = createCabinetStore('organisation-test')
  await store.run('manager', { type: 'group', title: 'Утренняя группа', teacherId: 'mira', courseId: 'pre-ielts', level: 'B2' })
  const group = (await store.read('manager')).groups.find(item => item.title === 'Утренняя группа')!
  await store.run('manager', { type: 'student', id: 'ayan', name: 'Аян Садыков', groupId: group.id, status: 'active' })
  await store.run('manager', { type: 'lesson', groupId: group.id, title: 'Reading practice', body: '', startsAt: '2030-08-10T12:00:00Z', status: 'scheduled' })
  const lesson = (await store.read('student')).lessons.find(item => item.title === 'Reading practice')!
  assert.ok((await store.read('teacher')).lessons.some(item => item.id === lesson.id))
  t.mock.timers.setTime(Date.parse(lesson.startsAt))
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

test('material links and local files persist, can be reused, and reject unsupported inputs', async () => {
  const name = 'material-assets'
  const store = createCabinetStore(name)
  const material = { type: 'material', groupId: 'evening', title: 'Listening sheets', body: '',
    category: 'Listening' } as const
  await assert.rejects(store.run('teacher', { ...material, resourceUrl: 'javascript:alert(1)' }), /ссылк/i)
  await assert.rejects(store.run('teacher', { ...material, addFiles: [{ name: 'notes.svg', blob: new Blob(['svg'], { type: 'image/svg+xml' }) }] }), /формат/i)
  const file = { name: 'practice.pdf', blob: new Blob(['%PDF-1.4'], { type: 'application/pdf' }) }
  await assert.rejects(store.run('teacher', { ...material, addFiles: Array.from({ length: 4 }, () => file) }), /трёх/i)
  await store.run('teacher', { ...material, resourceUrl: 'https://example.com/practice', addFiles: [file] })
  const original = (await store.read('teacher')).materials[0]
  await store.run('teacher', { ...material, title: 'Copied sheets', copyFromId: original.id })
  const copy = (await store.read('teacher')).materials[0]
  await assert.rejects(store.run('teacher', { ...material, groupId: 'other-group', copyFromId: original.id }), /группа недоступна/i)
  await store.run('teacher', { ...material, id: original.id, removeFiles: [original.files![0].id], body: 'Updated.' })
  await store.close()
  const reopened = createCabinetStore(name)
  const view = await reopened.read('student')
  const item = view.materials.find(item => item.id === copy.id)
  assert.equal(item?.resourceUrl, 'https://example.com/practice')
  assert.equal(item?.files?.[0]?.name, 'practice.pdf')
  assert.equal(await item?.files?.[0]?.blob.text(), '%PDF-1.4')
  assert.deepEqual(view.materials.find(item => item.id === original.id)?.files, [])
  await reopened.close()
})

test('lesson plans and teacher notes are private while group topics retain their status', async () => {
  const store = createCabinetStore('teacher-plans')
  const lesson = (await store.read('teacher')).lessons.find(item => item.id === 'listening')!
  await assert.rejects(store.run('manager', { ...lesson, type: 'lesson', teacherPlan: 'Teacher only' }), /недоступно/i)
  await store.run('teacher', { ...lesson, type: 'lesson', teacherPlan: 'Listen twice and compare notes.' })
  await assert.rejects(store.run('teacher', { type: 'teacher-note', studentId: 'other-student', body: 'Private.' }), /ученик недоступен/i)
  await store.run('teacher', { type: 'teacher-note', studentId: 'ayan', body: 'Practise paraphrasing.' })
  await store.run('teacher', { type: 'group-topic', groupId: 'evening', title: 'Listening for detail', status: 'planned' })
  const teacher = await store.read('teacher')
  assert.equal(teacher.lessons.find(item => item.id === lesson.id)?.teacherPlan, 'Listen twice and compare notes.')
  assert.equal(teacher.teacherNotes?.[0]?.body, 'Practise paraphrasing.')
  const topic = teacher.groupTopics![0]
  await store.run('teacher', { type: 'group-topic', id: topic.id, groupId: 'evening', title: topic.title, status: 'covered' })
  assert.equal((await store.read('teacher')).groupTopics?.[0]?.status, 'covered')
  for (const role of ['student', 'manager'] as const) {
    const view = await store.read(role)
    assert.equal(view.lessons.find(item => item.id === lesson.id)?.teacherPlan, undefined)
    assert.deepEqual(view.teacherNotes, [])
    assert.deepEqual(view.groupTopics, [])
  }
  await store.run('teacher', { type: 'teacher-note', studentId: 'ayan', body: '' })
  assert.deepEqual((await store.read('teacher')).teacherNotes, [])
  await store.close()
})

test('a manager sends group and branch announcements without crossing branch boundaries', async () => {
  const store = createCabinetStore('manager-announcements')
  const message = { type: 'announcement', title: 'Расписание на декабрь', body: 'Проверьте расписание.' } as const
  await assert.rejects(store.run('student', { ...message, groupId: 'evening' }), /недоступно/i)
  await assert.rejects(store.run('teacher', { ...message, audience: 'branch' }), /недоступно/i)
  await assert.rejects(store.run('manager', { ...message, groupId: 'other-group' }), /группа недоступна/i)
  await store.run('manager', { ...message, groupId: 'evening' })
  await store.run('manager', { ...message, audience: 'branch', title: 'Всем филиала' })
  const student = await store.read('student')
  assert.equal(student.announcements.find(item => item.title === 'Расписание на декабрь')?.groupId, 'evening')
  assert.equal(student.announcements.find(item => item.title === 'Всем филиала')?.branchId, 'north')
  assert.ok((await store.read('teacher')).announcements.some(item => item.title === 'Всем филиала'))
  await store.close()
})

test('archiving a student closes enrollment, preserves history, and allows reactivation', async () => {
  const store = createCabinetStore('student-archive')
  await assert.rejects(store.run('manager', {
    type: 'student', id: 'other-student', name: 'Foreign student', status: 'archived',
  }), /ученик недоступен/i)
  await assert.rejects(store.run('manager', {
    type: 'student', name: 'New archived student', status: 'archived',
  }), /действующий профиль|существующий профиль/i)
  await store.run('manager', { type: 'student', id: 'ayan', name: 'Аян Садыков', status: 'archived' })
  const manager = await store.read('manager')
  assert.equal(manager.users.find(item => item.id === 'ayan')?.status, 'archived')
  assert.ok(manager.enrollments.find(item => item.studentId === 'ayan' && item.groupId === 'evening')?.endedAt)
  assert.ok(manager.attendance.some(item => item.studentId === 'ayan'))
  assert.ok(manager.coins.some(item => item.studentId === 'ayan'))
  assert.equal((await store.read('teacher')).users.some(item => item.id === 'ayan'), false)
  await store.run('manager', { type: 'student', id: 'ayan', name: 'Аян Садыков', groupId: 'evening', status: 'active' })
  assert.equal((await store.read('manager')).enrollments.filter(item => item.studentId === 'ayan').length, 2)
  assert.ok((await store.read('student')).groups.some(item => item.id === 'evening'))
  await store.close()
})
