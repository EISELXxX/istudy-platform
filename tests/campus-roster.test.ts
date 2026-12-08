import 'fake-indexeddb/auto'
import assert from 'node:assert/strict'
import test from 'node:test'
import { groupStudents, projectView } from '../src/cabinets/access.ts'
import { groupTeacherIds } from '../src/cabinets/model.ts'
import { assertScheduleSlot, effectiveTeacher } from '../src/cabinets/schedule-policy.ts'
import { createCabinetStore } from '../src/cabinets/store.ts'
import { seedData } from '../src/cabinets/seed.ts'

test('all three public branches have three groups of five and all three specialties in every timetable', () => {
  const data = seedData(new Date('2026-12-07T14:00:00+05:00'), true)
  for (const branch of data.branches) {
    assert.ok(branch.address)
    assert.ok(branch.managerId)
    const groups = data.groups.filter(group => group.branchId === branch.id)
    const students = data.users.filter(user => user.branchId === branch.id && user.role === 'student')
    const teachers = data.users.filter(user => user.branchId === branch.id && user.role === 'teacher')
    assert.equal(groups.length, 3)
    assert.equal(students.length, 15)
    assert.equal(teachers.length, 3)
    const ids = teachers.map(teacher => teacher.id).sort()
    for (const group of groups) {
      assert.equal(groupStudents(data, group.id).length, 5)
      assert.deepEqual(groupTeacherIds(group).sort(), ids)
      const lessons = data.lessons.filter(item => item.groupId === group.id && item.id.startsWith('demo-lesson-'))
      assert.equal(lessons.length, 3)
      assert.deepEqual(lessons.map(lesson => effectiveTeacher(lesson, group)).sort(), ids)
      for (const lesson of lessons) assert.doesNotThrow(() => assertScheduleSlot(data, lesson, group))
    }
  }
  assert.deepEqual(projectView(data, 'teacher').groups.map(group => group.branchId), ['north', 'north', 'north'])
})

test('opening the expanded roster preserves old records and saves the addition only once', async () => {
  const name = 'roster-upgrade'
  const old = createCabinetStore(name)
  const manager = await old.signIn('dana')
  await old.run('manager', { type: 'student', id: 'ayan', name: 'Аян · тестовое имя', status: 'active', groupId: 'evening' }, manager.token)
  const student = await old.signIn('ayan')
  await old.run('student', { type: 'material-bookmark', materialId: 'guide-2', saved: true }, student.token)
  await old.close()

  const first = createCabinetStore(name, true)
  const second = createCabinetStore(name, true)
  const snapshots = await Promise.all([first.read('manager', manager.token), second.read('manager', manager.token)])
  for (const view of snapshots) {
    assert.equal(view.users.filter(user => user.role === 'student').length, 15)
    assert.equal(view.groups.length, 3)
    assert.ok(view.users.some(user => user.name === 'Аян · тестовое имя'))
  }
  const promoted = await second.signIn('demo-manager-west')
  assert.equal((await second.read('manager', promoted.token)).users.filter(user => user.role === 'student').length, 15)
  assert.equal((await second.read('student', student.token)).materialBookmarks?.[0]?.materialId, 'guide-2')
  await first.close()
  await second.close()
})
