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
