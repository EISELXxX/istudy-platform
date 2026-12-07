import { normalizeLessonSubjects } from './lesson-subjects.ts'
import { addCampusRosters } from './campus-roster.ts'
import { openDB, type DBSchema } from 'idb'
import type { Role } from '../roles.ts'
import { publicContent } from './campus-settings.ts'
import { createBackup } from './backup.ts'
import { exportStudentData } from './privacy.ts'
import { actorFor, projectView } from './access.ts'
import type { SessionGrant } from './admin-model.ts'
import { execute } from './commands.ts'
import { newSession, recordAudit } from './demo-sessions.ts'
import type { Command, Data } from './model.ts'
import { demoDirector, seedData } from './seed.ts'

interface DemoDatabase extends DBSchema {
  workspace: { key: 'data'; value: Data }
}

const updates = 'istudy-workspace-updates'

function notifyWorkspace() {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') return
  const channel = new BroadcastChannel(updates)
  channel.postMessage('updated')
  channel.close()
}

export function watchWorkspace(refresh: () => void) {
  if (typeof BroadcastChannel === 'undefined') return () => {}
  const channel = new BroadcastChannel(updates)
  channel.onmessage = refresh
  return () => channel.close()
}

function initialised(data: Data | undefined) {
  if (!data) throw new Error('Локальные данные демо недоступны.')
  if (!data.users.some(user => user.role === 'admin')) data.users.push(demoDirector(data.branches[0]?.id))
  return data
}

export function createCabinetStore(name = 'istudy-cabinets', expanded = false) {
  let connection: ReturnType<typeof openDB<DemoDatabase>> | undefined

  function connect() {
    connection ??= openDB<DemoDatabase>(name, 1, {
      upgrade(db) { db.createObjectStore('workspace').add(seedData(new Date(), expanded), 'data') },
    }).then(async db => {
      if (!expanded) return db
      const transaction = db.transaction('workspace', 'readwrite')
      const completed = transaction.done
      try {
        const data = initialised(await transaction.store.get('data'))
        const rostersAdded = addCampusRosters(data)
        const subjectsUpdated = normalizeLessonSubjects(data)
        if (rostersAdded || subjectsUpdated) await transaction.store.put(data, 'data')
        await completed
        return db
      } catch (error) {
        await completed.catch(() => undefined)
        db.close()
        throw error
      }
    }).catch((error: unknown) => {
      connection = undefined
      throw error
    })
    return connection
  }

  async function snapshot() {
    return initialised(await (await connect()).get('workspace', 'data'))
  }

  async function write<T>(change: (data: Data) => { result: T; replacement?: Data }) {
    const transaction = (await connect()).transaction('workspace', 'readwrite')
    const completed = transaction.done
    try {
      const data = initialised(await transaction.store.get('data'))
      const { result, replacement } = change(data)
      await transaction.store.put(replacement ?? data, 'data')
      await completed
      notifyWorkspace()
      return result
    } catch (error) {
      await completed.catch(() => undefined)
      if (error instanceof DOMException && error.name === 'QuotaExceededError') {
        throw new Error('В хранилище браузера закончилось место. Запись не сохранена. Освободите место и повторите попытку.')
      }
      throw error
    }
  }

  return {
    async readPublic() { return publicContent(await snapshot()) },
    async loginProfiles() {
      const data = await snapshot()
      return data.users.filter(user => !user.disabled).map(user => ({
        id: user.id, name: user.name, role: user.role,
        branch: user.role === 'admin' ? 'Все филиалы' : data.branches.find(branch => branch.id === user.branchId)?.title,
        teachingFocus: user.teachingFocus,
      }))
    },
    signIn(userId: string, previousToken?: string) {
      return write<SessionGrant>(data => {
        const user = data.users.find(item => item.id === userId && !item.disabled)
        if (!user) throw new Error('Демопрофиль недоступен. Обновите список.')
        const now = new Date().toISOString()
        const session = newSession(user, now)
        data.sessions = [session, ...(data.sessions ?? []).filter(item => item.token !== previousToken && item.expiresAt > now)]
        recordAudit(data, user, 'sign-in', now)
        return { result: { id: session.id, token: session.token, role: session.role } }
      })
    },
    signOut(token: string) {
      return write(data => {
        const session = data.sessions?.find(item => item.token === token)
        const user = data.users.find(item => item.id === session?.userId)
        if (session && user) {
          data.sessions = data.sessions?.filter(item => item.id !== session.id)
          recordAudit(data, user, 'sign-out', new Date().toISOString())
        }
        return { result: undefined }
      })
    },
    async read(role: Role, token?: string) {
      return projectView(await snapshot(), role, token)
    },
    run(role: Role, command: Command, token?: string) {
      return write(data => {
        const now = new Date().toISOString()
        const actor = actorFor(data, role, token)
        execute(data, role, command, now, token)
        recordAudit(data, actor, command.type, now)
        return { result: projectView(data, role, token) }
      })
    },
    async backup(token: string) {
      const data = await snapshot()
      actorFor(data, 'admin', token)
      return createBackup(data, new Date().toISOString())
    },
    exportStudent(token: string, requestId: string) {
      return write(data => {
        const actor = actorFor(data, 'admin', token)
        const now = new Date().toISOString()
        const result = exportStudentData(data, requestId, now)
        recordAudit(data, actor, 'admin-privacy-export', now)
        return { result }
      })
    },
    reset(role: Role, token?: string) {
      return write(data => {
        if (actorFor(data, role, token).role !== 'admin') throw new Error('Сброс всех филиалов доступен только руководителю.')
        const fresh = seedData(new Date(), expanded)
        return { result: projectView(fresh, 'admin'), replacement: fresh }
      })
    },
    async close() {
      if (connection) (await connection).close()
      connection = undefined
    },
  }
}

export const cabinetStore = createCabinetStore('istudy-cabinets', true)
