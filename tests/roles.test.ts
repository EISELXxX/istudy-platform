import assert from 'node:assert/strict'
import test from 'node:test'
import { canOpenCabinet, roleFromPath } from '../src/roles.ts'

test('each role has its own cabinet and direct link', () => {
  assert.equal(roleFromPath('/cabinet/student'), 'student')
  assert.equal(roleFromPath('/cabinet/teacher'), 'teacher')
  assert.equal(roleFromPath('/cabinet/manager'), 'manager')
  assert.equal(roleFromPath('/cabinet/admin'), 'admin')
})

test('a cabinet opens only for the selected demo role', () => {
  assert.equal(canOpenCabinet('student', 'student'), true)
  assert.equal(canOpenCabinet('teacher', 'teacher'), true)
  assert.equal(canOpenCabinet('manager', 'manager'), true)
  assert.equal(canOpenCabinet('admin', 'admin'), true)
  assert.equal(canOpenCabinet('manager', 'admin'), false)
  assert.equal(canOpenCabinet('student', 'teacher'), false)
  assert.equal(canOpenCabinet(null, 'manager'), false)
})
