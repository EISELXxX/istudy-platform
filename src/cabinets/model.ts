import type { Role } from '../roles.ts'

export const categories = ['Grammar', 'Vocabulary', 'Reading', 'Listening', 'Writing', 'Speaking', 'IELTS Strategies'] as const
export const levels = ['A2', 'B1', 'B2', 'C1'] as const
export const demoActors = { student: 'ayan', teacher: 'mira', manager: 'dana' } satisfies Record<Role, string>
export const demoCoinRules = { homeworkAward: 10, attendanceAward: 5 }

export type Category = typeof categories[number]
export type Level = typeof levels[number]
export type StudentStatus = 'active' | 'paused'
export type LessonStatus = 'draft' | 'scheduled' | 'completed' | 'cancelled'
export const attendanceStatuses = {
  present: 'Присутствовал',
  late: 'Опоздал',
  absent: 'Отсутствовал',
} as const
export type Mark = keyof typeof attendanceStatuses

export function isAttendanceMark(value: string): value is Mark {
  return Object.hasOwn(attendanceStatuses, value)
}
export type Review = 'revise' | 'accepted'

export interface User {
  id: string
  role: Role
  name: string
  branchId: string
  status?: StudentStatus
  overviewMaterials?: 3 | 7
}

export interface Group { id: string; title: string; branchId: string; courseId: string; level: Level; teacherId: string }
export interface Enrollment { studentId: string; groupId: string; startedAt: string; endedAt?: string }
export interface Lesson { id: string; groupId: string; title: string; body: string; startsAt: string; status: LessonStatus; cancellationReason?: string }
export interface Material { id: string; groupId: string; authorId: string; title: string; body: string; category: Category; publishedAt: string; lessonId?: string; practice?: 'not-given' }
export interface Homework { id: string; groupId: string; authorId: string; title: string; body: string; dueAt: string; lessonId?: string }
export interface Submission { id: string; homeworkId: string; studentId: string; body: string; updatedAt: string; status: 'submitted' | Review; feedback?: string }
export interface Attendance { lessonId: string; studentId: string; status: Mark }
export interface Coin { id: string; studentId: string; authorId: string; delta: number; reason: string; createdAt: string; rewardId?: string }
export interface Reward { id: string; branchId: string; title: string; price: number }
export interface Announcement { id: string; groupId: string; authorId: string; title: string; body: string; createdAt: string }
export interface Attempt { studentId: string; materialId: string; correct: boolean; updatedAt: string }
export interface Activity { id: string; branchId: string; actorId: string; groupId?: string; text: string; createdAt: string }

export interface Data {
  users: User[]
  branches: { id: string; title: string }[]
  courses: { id: string; title: string }[]
  groups: Group[]
  enrollments: Enrollment[]
  lessons: Lesson[]
  materials: Material[]
  homework: Homework[]
  submissions: Submission[]
  attendance: Attendance[]
  coins: Coin[]
  rewards: Reward[]
  announcements: Announcement[]
  attempts: Attempt[]
  activity: Activity[]
}

export type View = Data & { actor: User }
type TitleBody = { title: string; body: string }

export type Command =
  | ({ type: 'lesson'; id?: string; groupId: string; startsAt: string; status: LessonStatus; cancellationReason?: string } & TitleBody)
  | ({ type: 'material'; id?: string; groupId: string; category: Category; lessonId?: string } & TitleBody)
  | ({ type: 'homework'; groupId: string; dueAt: string; lessonId?: string } & TitleBody)
  | ({ type: 'announcement'; groupId: string } & TitleBody)
  | { type: 'submit'; homeworkId: string; body: string }
  | { type: 'review'; submissionId: string; feedback: string; result: Review }
  | { type: 'attendance'; lessonId: string; marks: { studentId: string; status: Mark }[] }
  | { type: 'coin'; id: string; studentId: string; delta: number; reason: string }
  | { type: 'redeem'; id: string; studentId: string; rewardId: string; expectedPrice?: number }
  | { type: 'reward'; id?: string; title: string; price: number }
  | { type: 'student'; id?: string; name: string; groupId?: string; status: StudentStatus }
  | { type: 'group'; id?: string; title: string; courseId: string; level: Level; teacherId: string }
  | { type: 'attempt'; materialId: string; answer: 'false' | 'not-given' }
  | { type: 'preferences'; overviewMaterials: 3 | 7 }
