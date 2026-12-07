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

test('an individual online assignment keeps reviewed attempts and rejects stale reviews', async () => {
  const store = createCabinetStore('graded-homework')
  const base = { type: 'homework', groupId: 'evening', title: 'Writing practice', body: 'Write a short reply.',
    dueAt: '2030-08-10T12:00:00Z' } as const
  await assert.rejects(store.run('teacher', { ...base, studentId: 'other-student' }), /ученик недоступен/i)
  await store.run('teacher', { ...base, studentId: 'ayan' })
  const task = (await store.read('student')).homework.find(item => item.title === base.title)!
  assert.equal(task.studentId, 'ayan')
  await store.run('student', { type: 'submit', homeworkId: task.id, body: 'First reply' })
  const first = (await store.read('teacher')).submissions.find(item => item.homeworkId === task.id)!
  const review = { type: 'review', submissionId: first.id, result: 'revise', feedback: 'Add an example.',
    expectedRevision: first.revision } as const
  await assert.rejects(store.run('teacher', { ...review, score: 101 }), /балл/i)
  await store.run('teacher', { ...review, score: 55 })
  await store.run('student', { type: 'submit', homeworkId: task.id, body: 'Second reply' })
  await assert.rejects(store.run('teacher', { ...review, score: 60 }), /обновился/i)
  const second = (await store.read('teacher')).submissions.find(item => item.id === first.id)!
  await store.run('teacher', { ...review, result: 'accepted', score: 0, expectedRevision: second.revision })
  const saved = (await store.read('student')).submissions.find(item => item.id === first.id)!
  assert.equal(saved.score, 0)
  assert.equal(saved.previousAttempts?.[0]?.score, 55)
  assert.equal(saved.previousAttempts?.[0]?.body, 'First reply')
  assert.equal(saved.previousAttempts?.[0]?.feedback, 'Add an example.')
  await store.close()
})

test('the teacher records an offline result for an eligible student', async () => {
  const store = createCabinetStore('offline-homework')
  await store.run('teacher', { type: 'homework', groupId: 'evening', title: 'In class', body: 'Bring your workbook.',
    dueAt: '2030-08-10T12:00:00Z', mode: 'offline' })
  const task = (await store.read('student')).homework.find(item => item.title === 'In class')!
  await assert.rejects(store.run('student', { type: 'submit', homeworkId: task.id, body: 'Paper answer' }), /офлайн/i)
  const result = { type: 'offline-result', homeworkId: task.id, studentId: 'ayan', result: 'revise',
    score: 60, feedback: 'Проверьте вывод.', expectedRevision: 0 } as const
  await assert.rejects(store.run('manager', result), /недоступно/i)
  await assert.rejects(store.run('teacher', { ...result, studentId: 'other-student' }), /ученик недоступен/i)
  await store.run('teacher', result)
  await assert.rejects(store.run('teacher', result), /обновился/i)
  await store.run('teacher', { ...result, result: 'accepted', score: 85, expectedRevision: 1 })
  const saved = (await store.read('student')).submissions.find(item => item.homeworkId === task.id)!
  assert.equal(saved.score, 85)
  assert.equal(saved.previousAttempts?.[0]?.score, 60)
  assert.equal(saved.body, '')
  await store.close()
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

test('quizzes validate the answer key, hide it from students, and grade exactly one complete attempt', async () => {
  const store = createCabinetStore('auto-graded-quiz')
  const quiz = [
    { kind: 'choice', prompt: 'Choose a verb.', choices: ['fast', 'run'], answers: ['run'] },
    { kind: 'text', prompt: 'Past tense of go?', answers: ['went'] },
  ] as const
  const assignment = { type: 'homework', groupId: 'evening', studentId: 'ayan', title: 'Quick check',
    body: 'Answer both questions.', dueAt: '2030-08-10T12:00:00Z', mode: 'quiz' } as const
  await assert.rejects(store.run('teacher', { ...assignment, quiz: [ { ...quiz[0], answers: ['walk'] } ] }), /вариант/i)
  await store.run('teacher', { ...assignment, quiz: [...quiz] })
  const task = (await store.read('student')).homework.find(item => item.title === assignment.title)!
  assert.equal(task.quiz?.length, 2)
  assert.ok(task.quiz?.every(question => !('answers' in question)))
  await assert.rejects(store.run('student', { type: 'submit', homeworkId: task.id, body: 'run' }), /тест/i)
  await assert.rejects(store.run('student', { type: 'quiz-submit', homeworkId: task.id, answers: ['run'] }), /все вопросы/i)
  await store.run('student', { type: 'quiz-submit', homeworkId: task.id, answers: ['fast', ' WENT  '] })
  const grade = (await store.read('student')).submissions.find(item => item.homeworkId === task.id)
  assert.equal(grade?.score, 50)
  assert.deepEqual(grade?.quizResult, [false, true])
  await assert.rejects(store.run('student', { type: 'quiz-submit', homeworkId: task.id, answers: ['run', 'went'] }), /уже сдан/i)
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
