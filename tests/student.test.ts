import 'fake-indexeddb/auto'
import assert from 'node:assert/strict'
import test from 'node:test'
import { createCabinetStore } from '../src/cabinets/store.ts'

test('bookmarks belong to their owner and never reveal another group material', async () => {
  const store = createCabinetStore('student-bookmarks')
  const ayan = await store.signIn('ayan')
  const aliya = await store.signIn('aliya')
  const mira = await store.signIn('mira')
  await assert.rejects(store.run('student', { type: 'material-bookmark', materialId: 'other-material', saved: true }, ayan.token), /материал недоступен/i)
  const bookmark = { type: 'material-bookmark', materialId: 'guide-2', saved: true } as const
  await store.run('student', bookmark, ayan.token)
  await store.run('student', bookmark, ayan.token)
  await store.close()
  const own = await store.read('student', ayan.token)
  assert.deepEqual(own.materialBookmarks?.map(item => item.materialId), ['guide-2'])
  assert.equal((await store.read('student', aliya.token)).materialBookmarks?.length, 0)
  assert.equal((await store.read('teacher', mira.token)).materialBookmarks, undefined)
  await store.run('student', { ...bookmark, saved: false }, ayan.token)
  assert.equal((await store.read('student', ayan.token)).materialBookmarks?.length, 0)
  await store.close()
})

test('online drafts are private, survive reload and are cleared on successful submission', async () => {
  const store = createCabinetStore('student-drafts')
  const ayan = await store.signIn('ayan')
  const mira = await store.signIn('mira')
  const save = { type: 'homework-draft', homeworkId: 'reading-task', body: 'Первая строка.\nВторая строка.' } as const
  await store.run('student', save, ayan.token)
  await store.close()
  const learner = await store.read('student', ayan.token)
  assert.equal(learner.homeworkDrafts?.[0]?.body, save.body)
  assert.equal(learner.submissions.length, 0)
  const staff = await store.read('teacher', mira.token)
  assert.equal(staff.homeworkDrafts, undefined)
  assert.equal(staff.submissions.length, 0)
  await assert.rejects(store.run('student', { ...save, body: 'x'.repeat(6001) }, ayan.token), /6000/)
  await store.run('student', { type: 'submit', homeworkId: save.homeworkId, body: save.body }, ayan.token)
  assert.equal((await store.read('student', ayan.token)).homeworkDrafts?.length, 0)
  const sent = (await store.read('teacher', mira.token)).submissions[0]
  assert.equal(sent.body, save.body)
  await store.run('student', save, ayan.token)
  assert.equal((await store.read('student', ayan.token)).homeworkDrafts?.[0]?.body, save.body)
  await store.run('teacher', { type: 'review', submissionId: sent.id, result: 'revise', feedback: 'Добавьте пример.' }, mira.token)
  await store.run('student', { ...save, body: 'Пример.' }, ayan.token)
  assert.equal((await store.read('student', ayan.token)).homeworkDrafts?.[0]?.body, 'Пример.')
  await store.run('student', { ...save, body: '' }, ayan.token)
  assert.equal((await store.read('student', ayan.token)).homeworkDrafts?.length, 0)
  await store.run('student', { type: 'submit', homeworkId: save.homeworkId, body: 'Исправленный ответ' }, ayan.token)
  await store.run('student', save, ayan.token)
  await store.run('teacher', { type: 'review', submissionId: sent.id, result: 'accepted', feedback: 'Теперь верно.' }, mira.token)
  assert.equal((await store.read('student', ayan.token)).homeworkDrafts?.length, 0)
  await assert.rejects(store.run('student', save, ayan.token), /принят/i)
  await store.close()
})
