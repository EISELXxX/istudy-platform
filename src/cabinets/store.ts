import { openDB, type DBSchema } from 'idb'
import type { Role } from '../roles.ts'
import { projectView } from './access.ts'
import { execute } from './commands.ts'
import { type Command, type Data } from './model.ts'
import { seedData } from './seed.ts'

interface DemoDatabase extends DBSchema {
  workspace: { key: 'data'; value: Data }
}

export function createCabinetStore(name = 'istudy-cabinets') {
  let connection: ReturnType<typeof openDB<DemoDatabase>> | undefined

  function connect() {
    connection ??= openDB<DemoDatabase>(name, 1, {
      upgrade(db) { db.createObjectStore('workspace').add(seedData(), 'data') },
    }).catch((error: unknown) => {
      connection = undefined
      throw error
    })
    return connection
  }

  return {
    async read(role: Role) {
      const db = await connect()
      const data = await db.get('workspace', 'data')
      if (!data) throw new Error('Локальные данные демо недоступны.')
      return projectView(data, role)
    },
    async run(role: Role, command: Command) {
      const db = await connect()
      const transaction = db.transaction('workspace', 'readwrite')
      const completed = transaction.done
      try {
        const data = await transaction.store.get('data')
        if (!data) throw new Error('Локальные данные демо недоступны.')
        execute(data, role, command, new Date().toISOString())
        await transaction.store.put(data, 'data')
        await completed
        return projectView(data, role)
      } catch (error) {
        await completed.catch(() => undefined)
        if (error instanceof DOMException && error.name === 'QuotaExceededError') {
          throw new Error('В хранилище браузера закончилось место. Запись не сохранена. Освободите место и повторите попытку.')
        }
        throw error
      }
    },
    async reset(role: Role) {
      if (role !== 'manager') throw new Error('Сброс доступен в кабинете менеджера.')
      const db = await connect()
      const data = seedData()
      await db.put('workspace', data, 'data')
      return projectView(data, role)
    },
    async close() {
      if (connection) (await connection).close()
      connection = undefined
    },
  }
}

export const cabinetStore = createCabinetStore()
