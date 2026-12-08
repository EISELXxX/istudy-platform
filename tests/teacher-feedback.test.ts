import 'fake-indexeddb/auto'
import assert from 'node:assert/strict'
import test from 'node:test'
import { verifyBackup } from '../src/cabinets/backup.ts'
import { localDay } from '../src/cabinets/billing.ts'
import { branchReport } from '../src/cabinets/branch-reports.ts'
import { execute } from '../src/cabinets/commands.ts'
import { seedData } from '../src/cabinets/seed.ts'
import { createCabinetStore } from '../src/cabinets/store.ts'

test('attendance opens at the scheduled instant and preserves marks from earlier versions', () => {
  const data = seedData(new Date('2026-12-07T13:00:00Z'))
  const lesson = data.lessons.find(item => item.id === 'listening')!
  lesson.startsAt = '2026-12-09T18:00:00+05:00'
  data.attendance.push({ lessonId: lesson.id, studentId: 'ayan', status: 'sick' })
  const command = { type: 'attendance', lessonId: lesson.id, marks: [{ studentId: 'ayan', status: 'late' }] } as const
  assert.throws(() => execute(data, 'teacher', { ...command, marks: [...command.marks] },
    '2026-12-09T12:59:59.999Z'), /после начала/)
  assert.equal(data.attendance.at(-1)?.status, 'sick')
  execute(data, 'teacher', { ...command, marks: [...command.marks] }, '2026-12-09T13:00:00.000Z')
  assert.equal(data.attendance.at(-1)?.status, 'late')
})

test('the attendance sheet saves changes to started lessons atomically and excludes sickness from attendance totals', async t => {
  const now = Date.parse('2026-12-07T13:00:00Z')
  t.mock.timers.enable({ apis: ['Date'], now })
  const store = createCabinetStore('teacher-sheet')
  const rows = [
    { lessonId: 'reading', marks: [{ studentId: 'ayan', status: 'sick', previous: 'present' }] },
    { lessonId: 'listening', marks: [{ studentId: 'ayan', status: 'late' }] },
  ] as const
  const changes = rows.map(row => ({ ...row, marks: [...row.marks] }))
  await assert.rejects(store.run('teacher', { type: 'attendance-sheet', rows: changes }), /после начала/)
  assert.deepEqual((await store.read('student')).attendance.map(mark => mark.status), ['present'])
  t.mock.timers.setTime(Date.parse('2026-12-09T13:00:00Z'))
  await assert.rejects(store.run('teacher', { type: 'attendance-sheet',
    rows: [...changes, { lessonId: 'unknown', marks: [{ studentId: 'ayan', status: 'present' }] }] }), /занятие/i)
  assert.deepEqual((await store.read('student')).attendance.map(mark => mark.status), ['present'])
  await store.run('teacher', { type: 'attendance-sheet', rows: changes })
  await assert.rejects(store.run('teacher', { type: 'attendance-sheet', rows: changes }), /изменились/)
  const student = await store.read('student')
  assert.deepEqual(student.attendance.map(mark => mark.status), ['sick', 'late'])
  const reportFor = async () => branchReport(await store.read('manager'), '2000-01-01', '2099-12-31')
  assert.equal((await reportFor()).attended, 0)
  const listening = student.lessons.find(item => item.id === 'listening')!
  await store.run('teacher', { type: 'lesson', id: listening.id, groupId: listening.groupId, title: listening.title,
    startsAt: listening.startsAt, body: listening.body, status: 'completed' })
  const report = await reportFor()
  assert.equal(report.attended, 1)
  assert.equal(report.marks, 2)
  await store.close()
})

test('library folder permissions, files, backup and cross-branch isolation', async () => {
  const store = createCabinetStore('center-files')
  const other = await store.signIn('other-student')
  const director = await store.signIn('aida')
  const file = { name: 'practice.xlsx', blob: new Blob(['spreadsheet']) }
  await assert.rejects(store.run('student', { type: 'library-upload', folderId: 'preset-north-2', files: [file] }), /недоступна/)
  await assert.rejects(store.run('teacher', { type: 'library-folder', title: 'Чужая группа', groupId: 'other-group', studentUploads: true }), /Группа недоступна/)
  const view = await store.run('teacher', { type: 'library-folder', title: 'Упражнения', groupId: 'evening', studentUploads: true })
  const folder = view.libraryFolders!.find(item => item.title === 'Упражнения')!
  await assert.rejects(store.run('student', { type: 'library-upload', folderId: folder.id, files: [file] }, other.token), /недоступна/)
  await assert.rejects(store.run('student', { type: 'library-upload', folderId: folder.id,
    files: [{ ...file, name: 'active.html' }] }), /формат/i)
  await store.run('student', { type: 'library-upload', folderId: folder.id, files: [file] })
  const copy = await store.backup(director.token)
  assert.equal((await verifyBackup(JSON.stringify(copy))).files, 1)
  assert.ok(JSON.parse(copy.payload).files)
  const manager = await store.run('manager', { type: 'library-folder', id: folder.id, title: folder.title, studentUploads: false })
  assert.equal(await manager.libraryDocuments?.[0].blob.text(), 'spreadsheet')
  assert.equal((await store.read('student', other.token)).libraryDocuments?.length, 0)
  await assert.rejects(store.run('student', { type: 'library-upload', folderId: folder.id, files: [file] }), /недоступна/)
  await store.run('manager', { type: 'library-remove', documentId: manager.libraryDocuments![0].id })
  assert.equal((await store.read('teacher')).libraryDocuments?.length, 0)
  await store.close()
})

test('the group credit log is scoped and only shares the student’s own results', async () => {
  const store = createCabinetStore('group-checks')
  const date = localDay()
  const view = await store.run('teacher', { type: 'group-check', groupId: 'evening', title: 'Зачёт Reading', date })
  const checkId = view.groupChecks![0].id
  await assert.rejects(store.run('teacher', { type: 'group-check-results', checkId,
    results: [{ studentId: 'other-student', status: 'passed' }] }), /недоступны/)
  await store.run('teacher', { type: 'group-check-results', checkId,
    results: [{ studentId: 'ayan', status: 'passed' }, { studentId: 'aliya', status: 'retry' }] })
  assert.deepEqual((await store.read('student')).groupChecks![0]?.results, [{ studentId: 'ayan', status: 'passed' }])
  assert.equal((await store.read('manager')).groupChecks![0]?.results.length, 2)
  await store.close()
})
