import type { Data, User } from './model.ts'
import type { DemoSession } from './admin-model.ts'

export class DemoSessionError extends Error {
  constructor() {
    super('Демосеанс завершён. Выберите профиль ещё раз.')
  }
}

export function recordAudit(data: Data, actor: User, action: string, createdAt: string) {
  (data.audit ??= []).unshift({
    id: crypto.randomUUID(), actorId: actor.id, actorName: actor.name, role: actor.role,
    branchId: actor.role === 'admin' ? undefined : actor.branchId, action, createdAt,
  })
}

export function newSession(actor: User, openedAt: string): DemoSession {
  return {
    id: crypto.randomUUID(), userId: actor.id, role: actor.role, token: crypto.randomUUID(), openedAt,
    expiresAt: new Date(Date.parse(openedAt) + 24 * 60 * 60 * 1000).toISOString(),
  }
}

export function revokeAccountSessions(data: Data, userId: string) {
  data.sessions = (data.sessions ?? []).filter(item => item.userId !== userId)
}
