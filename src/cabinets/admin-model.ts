import type { Category, Level } from './model.ts'
import type { Role } from '../roles.ts'

export interface Branch { id: string; title: string; managerId?: string; publicTitle?: string; address?: string }

export interface SessionSummary {
  id: string
  userId: string
  role: Role
  openedAt: string
  expiresAt: string
}
export interface DemoSession extends SessionSummary { token: string }
export interface SessionGrant { id: string; token: string; role: Role }

export interface AuditEntry {
  id: string
  actorId: string
  actorName: string
  role: Role
  branchId?: string
  action: string
  createdAt: string
}

export const dataRequestKinds = { correct: 'Исправить данные', export: 'Получить копию данных', erase: 'Удалить данные' } as const
export type DataRequestKind = keyof typeof dataRequestKinds
export interface DataRequest {
  id: string
  studentId?: string
  branchId: string
  kind: DataRequestKind
  reason: string
  status: 'pending' | 'done' | 'declined'
  createdAt: string
  resolvedAt?: string
}

export interface SharedMaterial {
  id: string; title: string; body: string; category: Category; resourceUrl?: string; updatedAt: string; revision?: string
}
export interface LevelPolicy { levels: Level[]; guidance: string }
export interface DemoTariff { id: string; title: string; amount: number; description: string; active: boolean }
export interface PublicCopy { lead: string; contacts: string }
export interface NotificationPolicy { lessons: boolean; billing: boolean; lessonLabel: string; overdueLabel: string; dueLabel: string }

export type AdminCommand =
  | { type: 'admin-course'; id?: string; title: string; description: string; standard: string; public: boolean }
  | ({ type: 'admin-levels' } & LevelPolicy)
  | { type: 'admin-library'; id?: string; title: string; body: string; category: Category; resourceUrl?: string }
  | ({ type: 'admin-tariff'; id?: string } & Omit<DemoTariff, 'id'>)
  | ({ type: 'admin-site' } & PublicCopy)
  | ({ type: 'admin-notifications' } & NotificationPolicy)
  | { type: 'admin-coin-rules'; homeworkAward: number; attendanceAward: number; guidance: string }
  | { type: 'admin-broadcast'; title: string; body: string }
  | { type: 'admin-privacy-decision'; requestId: string; approve: boolean; value: string }
  | { type: 'admin-branch'; id?: string; title: string; managerId?: string; publicTitle?: string; address?: string }
  | { type: 'admin-account'; id?: string; name: string; role: Role; branchId?: string }
  | { type: 'admin-access'; userId: string; disabled: boolean }
  | { type: 'admin-revoke'; sessionId: string }
