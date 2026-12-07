import 'fake-indexeddb/auto'
import assert from 'node:assert/strict'
import test from 'node:test'
import { openDB } from 'idb'
import { projectView } from '../src/cabinets/access.ts'
import { networkReport } from '../src/cabinets/network-report.ts'
import { seedData } from '../src/cabinets/seed.ts'
import { verifyBackup } from '../src/cabinets/backup.ts'
import { createCabinetStore } from '../src/cabinets/store.ts'

test('the director sees the network and branch managers still see only their own branch', async () => {
  const store = createCabinetStore('admin-network')
  const director = await store.signIn('aida')
  const manager = await store.signIn('dana')
  const organisation = await store.read('admin', director.token)
  assert.equal(organisation.actor.role, 'admin')
  assert.ok(organisation.branches.length > 1)
  assert.ok(organisation.groups.some(group => group.branchId === 'east'))
  assert.deepEqual((await store.read('manager', manager.token)).branches.map(branch => branch.id), ['north'])
  await assert.rejects(store.read('admin', manager.token), /сеанс/i)
  await assert.rejects(store.run('manager', { type: 'admin-branch', title: 'Чужой доступ' }, manager.token), /руководител/i)
  await store.close()
})

test('staff account placement scopes new sessions and blocking or revoking invalidates existing sessions', async () => {
  const store = createCabinetStore('admin-accounts')
  const aida = await store.signIn('aida')
  const command = { type: 'admin-account', role: 'manager', branchId: 'east', name: 'Демо менеджер Востока' } as const
  const view = await store.run('admin', command, aida.token)
  const account = view.users.find(user => user.name === command.name)!
  const east = await store.signIn(account.id)
  assert.deepEqual((await store.read('manager', east.token)).groups.map(group => group.id), ['other-group'])
  await assert.rejects(store.run('manager', { type: 'student', id: 'ayan', name: 'Wrong branch', status: 'active' }, east.token), /ученик недоступен/i)
  await store.run('admin', { type: 'admin-revoke', sessionId: east.id }, aida.token)
  await assert.rejects(store.read('manager', east.token), /сеанс/i)
  const opened = await store.signIn(account.id)
  await store.run('admin', { type: 'admin-access', userId: account.id, disabled: true }, aida.token)
  await assert.rejects(store.read('manager', opened.token), /сеанс/i)
  await assert.rejects(store.signIn(account.id), /профиль недоступен/i)
  await assert.rejects(store.run('admin', { type: 'admin-access', userId: 'aida', disabled: true }, aida.token), /собственн/i)
  await store.run('admin', { type: 'admin-access', userId: account.id, disabled: false }, aida.token)
  const restored = await store.signIn(account.id)
  const final = await store.read('admin', aida.token)
  assert.notEqual(opened.id, restored.id)
  assert.ok(final.audit?.some(item => item.action === 'admin-access'))
  await store.close()
})

test('backup preserves attachments, excludes login data and detects a modified copy', async () => {
  const store = createCabinetStore('admin-backup')
  const director = await store.signIn('aida')
  const teacher = await store.signIn('mira')
  await store.run('teacher', {
    type: 'material', category: 'Reading', groupId: 'evening', title: 'Разбор', body: 'Текст',
    addFiles: [{ name: 'demo.pdf', blob: new Blob(['%PDF-1.4 test'], { type: 'application/pdf' }) }],
  }, teacher.token)
  await assert.rejects(store.backup(teacher.token), /сеанс/i)
  const copy = await store.backup(director.token)
  const checked = await verifyBackup(JSON.stringify(copy))
  assert.equal(checked.files, 1)
  assert.ok(copy.payload.includes('demo.pdf'))
  assert.ok(!copy.payload.includes(director.token))
  assert.ok(!copy.payload.includes('"sessions"'))
  await assert.rejects(verifyBackup(JSON.stringify({ ...copy, payload: copy.payload.replace('Разбор', 'Подмена') })), /контрольная сумма/i)
  await store.close()
})

test('learner data requests are private and the director can correct, export and erase records', async () => {
  const store = createCabinetStore('admin-privacy')
  const director = await store.signIn('aida')
  const student = await store.signIn('ayan')
  const manager = await store.signIn('dana')
  const requested = await store.run('student', { type: 'data-request', kind: 'correct', reason: 'Имя написано с ошибкой' }, student.token)
  const request = requested.dataRequests?.[0]
  assert.ok(request)
  assert.equal((await store.read('manager', manager.token)).dataRequests?.length ?? 0, 0)
  await assert.rejects(store.run('manager', { type: 'admin-privacy-decision', requestId: request.id, approve: true, value: 'Чужое' }, manager.token), /руководител/i)
  await store.run('admin', { type: 'admin-privacy-decision', requestId: request.id, approve: true, value: 'Аян Демо' }, director.token)
  assert.equal((await store.read('student', student.token)).actor.name, 'Аян Демо')

  await store.run('student', { type: 'material-bookmark', materialId: 'guide-2', saved: true }, student.token)
  const legacy = await openDB('admin-privacy', 1)
  const tx = legacy.transaction('workspace', 'readwrite')
  const data = await tx.store.get('data')
  data.homeworkDrafts = [{ studentId: 'ayan', homeworkId: 'reading-task', body: 'Личный черновик', updatedAt: new Date().toISOString() }]
  await tx.store.put(data, 'data')
  await tx.done
  legacy.close()
  const directorView = await store.read('admin', director.token)
  assert.equal(directorView.materialBookmarks, undefined)
  assert.equal(directorView.homeworkDrafts, undefined)
  const exportView = await store.run('student', { type: 'data-request', kind: 'export', reason: '' }, student.token)
  const exported = await store.exportStudent(director.token, exportView.dataRequests![0].id)
  assert.equal(exported.profile.id, 'ayan')
  assert.ok(exported.enrollments.length > 0)
  assert.ok(exported.coins.length > 0)
  assert.equal(exported.materialBookmarks[0].materialId, 'guide-2')
  assert.equal(exported.homeworkDrafts[0].body, 'Личный черновик')
  assert.ok(!JSON.stringify(exported).includes(student.token))

  const removal = await store.run('student', { type: 'data-request', kind: 'erase', reason: '' }, student.token)
  const remove = { type: 'admin-privacy-decision', requestId: removal.dataRequests![0].id, approve: true, value: 'Аян Демо' } as const
  await assert.rejects(store.run('admin', { ...remove, value: 'Не тот профиль' }, director.token), /точное имя/i)
  const updated = await store.run('admin', remove, director.token)
  assert.equal(updated.users.some(item => item.id === 'ayan'), false)
  assert.equal(updated.coins.some(item => item.studentId === 'ayan'), false)
  assert.equal(updated.enrollments.some(item => item.studentId === 'ayan'), false)
  assert.equal(updated.dataRequests?.some(item => item.studentId === 'ayan'), false)
  assert.ok(updated.dataRequests?.some(item => item.kind === 'erase' && item.status === 'done'))
  const snapshot = JSON.parse((await store.backup(director.token)).payload)
  assert.deepEqual(snapshot.materialBookmarks, [])
  assert.deepEqual(snapshot.homeworkDrafts, [])
  await assert.rejects(store.read('student', student.token), /сеанс/i)
  await store.close()
})

test('shared standards, public settings and notices reach the intended audiences', async () => {
  const store = createCabinetStore('admin-settings')
  const director = await store.signIn('aida')
  const teacher = await store.signIn('mira')
  const student = await store.signIn('ayan')
  const manager = await store.signIn('dana')
  let view = await store.run('admin', { type: 'admin-course', title: 'Демо Intensive', description: 'Практика экзамена', standard: 'Обратная связь каждую неделю', public: true }, director.token)
  const newCourse = view.courses.find(item => item.title === 'Демо Intensive')
  assert.ok(newCourse)
  assert.equal((await store.read('teacher', teacher.token)).courses.find(item => item.id === newCourse.id)?.standard, 'Обратная связь каждую неделю')
  const publicSite = await store.readPublic()
  assert.ok(publicSite.courses.some(item => item.id === newCourse.id))
  assert.equal(Object.hasOwn(publicSite.courses.find(item => item.id === newCourse.id)!, 'standard'), false)
  await store.run('admin', { type: 'admin-levels', levels: ['B1'], guidance: 'После проверки преподавателем' }, director.token)
  await assert.rejects(store.run('manager', { type: 'group', title: 'Недоступный уровень', level: 'A2',
    courseId: newCourse.id, teacherId: 'mira' }, manager.token), /доступный уровень/i)
  await store.run('manager', { type: 'group', title: 'Новая группа B1', level: 'B1', courseId: newCourse.id, teacherId: 'mira' }, manager.token)
  view = await store.run('admin', { type: 'admin-library', title: 'Памятка сети', category: 'Reading', body: 'Ответ опирается на доказательство.',
    resourceUrl: 'https://example.org/material' }, director.token)
  const material = view.sharedMaterials?.[0]
  assert.ok(material)
  assert.equal((await store.read('student', student.token)).sharedMaterials, undefined)
  await assert.rejects(store.run('teacher', { type: 'publish-shared', sourceId: material.id, groupId: 'other-group' }, teacher.token), /группа недоступна/i)
  await store.run('teacher', { type: 'publish-shared', sourceId: material.id, groupId: 'evening' }, teacher.token)
  assert.ok((await store.read('student', student.token)).materials.some(item => item.title === 'Памятка сети'))
  await assert.rejects(store.run('teacher', { type: 'publish-shared', sourceId: material.id, groupId: 'evening' }, teacher.token), /версия.*опубликована/i)
  await store.run('admin', { type: 'admin-library', id: material.id, title: 'Памятка сети', body: 'Обновлённое объяснение',
    category: 'Reading' }, director.token)
  await store.run('teacher', { type: 'publish-shared', sourceId: material.id, groupId: 'evening' }, teacher.token)
  await store.run('admin', { type: 'admin-broadcast', title: 'Расписание сети', body: 'Проверьте время уроков.' }, director.token)
  const abroad = await store.signIn('other-student')
  assert.ok((await store.read('student', abroad.token)).announcements.some(item => item.organisation))
  assert.ok((await store.read('student', student.token)).announcements.some(item => item.organisation))
  await store.close()
})

test('network comparison uses branch-local payments and conversion for the inquiry cohort', async () => {
  const data = seedData(new Date('2026-12-07T12:00:00Z'))
  const period = { startsOn: '2026-12-01', endsOn: '2026-12-30', dueOn: '2026-12-06', paused: false, createdAt: '2026-11-30T19:00:00Z' }
  data.billingPeriods = [
    { ...period, id: 'north-period', studentId: 'ayan', amount: 24_000 },
    { ...period, id: 'east-period', studentId: 'other-student', amount: 32_000 },
  ]
  data.payments = [
    { id: 'first', periodId: 'north-period', amount: 10_000, receivedOn: '2026-12-03' },
    { id: 'second', periodId: 'east-period', amount: 32_000, receivedOn: '2026-12-05' },
  ]
  const lead = { name: 'Демо', note: '', stage: 'enrolled' as const, updatedAt: '2026-12-05T12:00:00Z', enrolledAt: '2026-12-05T12:00:00Z' }
  data.leads = [
    { ...lead, id: 'matching', branchId: 'north', createdAt: '2026-12-02T12:00:00Z' },
    { ...lead, id: 'earlier', branchId: 'north', createdAt: '2026-11-27T12:00:00Z' },
    { ...lead, id: 'east-lead', branchId: 'east', stage: 'new', enrolledAt: undefined, createdAt: '2026-12-05T12:00:00Z' },
  ]
  const report = networkReport(projectView(data, 'admin'), '2026-12-01', '2026-12-07', '2026-12-07')
  const [north, east, west] = report.branches
  assert.equal(report.totals.paid, 42_000)
  assert.equal(report.totals.overdue, 14_000)
  assert.equal(north.paid, 10_000)
  assert.equal(east.paid, 32_000)
  assert.equal(west.paid, 0)
  assert.deepEqual([north.converted, north.inquiries, east.converted, east.inquiries], [1, 1, 0, 1])
  assert.ok(north.teachers.every(item => item.id !== 'other-teacher'))
  assert.ok(east.groups.every(item => item.id !== 'evening'))
})

test('an existing browser database gains the director without changing saved lessons', async () => {
  const data = seedData()
  data.users = data.users.filter(user => user.role !== 'admin')
  data.lessons[0].title = 'Сохранённое занятие'
  const original = await openDB('admin-previous-version', 1, {
    upgrade(db) { db.createObjectStore('workspace').add(data, 'data') },
  })
  original.close()
  const store = createCabinetStore('admin-previous-version')
  const director = await store.signIn('aida')
  assert.equal((await store.read('admin', director.token)).lessons[0].title, 'Сохранённое занятие')
  const student = await store.signIn('ayan')
  assert.equal((await store.read('student', student.token)).lessons[0].title, 'Сохранённое занятие')
  await store.close()
})

test('tariff visibility, suggested coins and reminder settings persist in their consumer views', async () => {
  const store = createCabinetStore('admin-preferences')
  const director = await store.signIn('aida')
  const teacher = await store.signIn('mira')
  const student = await store.signIn('ayan')
  await store.run('admin', { type: 'admin-tariff', id: 'group', title: 'Группа',
    amount: 24_000, description: 'Групповая практика', active: false }, director.token)
  assert.ok(!(await store.readPublic()).tariffs.some(item => item.id === 'group'))
  assert.equal((await store.read('admin', director.token)).tariffs?.find(item => item.id === 'group')?.active, false)
  await assert.rejects(store.run('admin', { type: 'admin-coin-rules', homeworkAward: -5, attendanceAward: 7, guidance: '' },
    director.token), /сумма/i)
  await store.run('admin', { type: 'admin-coin-rules', homeworkAward: 14, attendanceAward: 7, guidance: 'После отметки' }, director.token)
  assert.equal((await store.read('teacher', teacher.token)).coinRules?.homeworkAward, 14)
  await store.run('admin', { type: 'admin-notifications', lessons: false, billing: true,
    lessonLabel: 'Урок скоро', dueLabel: 'Оплата скоро', overdueLabel: 'Есть просрочка' }, director.token)
  assert.equal((await store.read('student', student.token)).notifications?.lessons, false)
  assert.equal((await store.read('teacher', teacher.token)).notifications, undefined)
  await store.close()
})
