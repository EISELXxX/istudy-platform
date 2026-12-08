import assert from 'node:assert/strict'
import test from 'node:test'
import 'fake-indexeddb/auto'
import { createCabinetStore } from '../src/cabinets/store.ts'

test('a student keeps only their own result after transferring or after the work is removed', async () => {
  const store = createCabinetStore('personal-result-history')
  const teacher = await store.run('teacher', {
    type: 'homework', groupId: 'evening', title: 'Проверенная работа', body: 'Инструкции бывшей группы',
    dueAt: '2030-08-10T12:00:00Z', materialIds: ['guide-2'],
  })
  const task = teacher.homework.find(item => item.title === 'Проверенная работа')!
  try {
    for (const [studentId, score, feedback] of [['ayan', 0, 'Комментарий Аяна'], ['aliya', 70, 'Чужой комментарий']] as const) {
      await store.run('teacher', { type: 'offline-result', homeworkId: task.id, studentId, score,
        feedback, result: 'revise', expectedRevision: 0 })
    }
    const before = await store.read('student')
    assert.ok(before.homework.some(item => item.id === task.id))
    const manager = await store.run('manager', {
      type: 'group', title: 'Новая группа', courseId: before.groups[0].courseId, level: 'B1', teacherId: 'mira',
    })
    const group = manager.groups.find(item => item.title === 'Новая группа')!
    await store.run('manager', { type: 'student', id: 'ayan', name: before.actor.name, status: 'active', groupId: group.id })
    const transferred = await store.read('student')
    assert.ok(!transferred.homework.some(item => item.id === task.id))
    assert.ok(!transferred.materials.some(item => item.id === 'guide-2'))
    const history = transferred.studentHomeworkHistory!.find(item => item.taskId === task.id)!
    assert.deepEqual(history, {
      taskId: task.id, title: task.title, reviewedAt: history.reviewedAt, status: 'revise', score: 0, feedback: 'Комментарий Аяна',
    })
    assert.equal((await store.read('teacher')).studentHomeworkHistory, undefined)

    await store.run('teacher', { type: 'homework-delete', id: task.id, expectedRevision: 1 })
    assert.deepEqual((await store.read('student')).studentHomeworkHistory!.find(item => item.taskId === task.id), history)
  } finally {
    await store.close()
  }
})
