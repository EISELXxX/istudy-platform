import type { LessonSubject } from './lesson-subjects.ts'
import type { GroupCheck, GroupCheckCommand } from './group-checks.ts'
import type { LibraryCommand, LibraryDocument, LibraryFolder } from './center-library.ts'
import type { AttendanceParticipant } from './attendance-roster.ts'
import type { Role } from '../roles.ts'
import type { AdminCommand, AuditEntry, Branch, DataRequest, DataRequestKind, DemoSession, DemoTariff, LevelPolicy, NotificationPolicy, PublicCopy, SessionSummary, SharedMaterial } from './admin-model.ts'

export const categories = ['Grammar', 'Vocabulary', 'Reading', 'Listening', 'Writing', 'Speaking', 'IELTS Strategies'] as const
export const defaultGroupLevels = ['A2', 'B1', 'B2', 'C1'] as const
export const levels = ['A1', ...defaultGroupLevels, 'C2'] as const
export const demoActors = { student: 'ayan', teacher: 'mira', manager: 'dana', admin: 'aida' } satisfies Record<Role, string>
export const demoCoinRules = { homeworkAward: 10, attendanceAward: 5 }

export type Category = typeof categories[number]
export type Level = typeof levels[number]
export type TeachingFocus = 'Speaking' | 'Reading / Listening' | 'Writing / Grammar'
export const studentStatuses = { active: 'Учится', paused: 'На паузе', archived: 'В архиве' } as const
export type StudentStatus = keyof typeof studentStatuses
export type LessonStatus = 'draft' | 'scheduled' | 'completed' | 'cancelled'
export const attendanceStatuses = {
  present: 'Пришёл',
  late: 'Опоздал',
  absent: 'Не пришёл',
  sick: 'Болеет',
} as const
export type Mark = keyof typeof attendanceStatuses

export function isAttendanceMark(value: string): value is Mark {
  return Object.hasOwn(attendanceStatuses, value)
}
export const wasPresent = (mark: Mark) => mark === 'present' || mark === 'late'
export type Review = 'revise' | 'accepted' | 'incomplete'

export interface User {
  id: string
  role: Role
  name: string
  branchId: string
  status?: StudentStatus
  overviewMaterials?: 3 | 7
  disabled?: boolean
  teachingFocus?: TeachingFocus
}

export interface Group { id: string; title: string; branchId: string; courseId: string; level: Level; teacherId: string; coTeacherIds?: string[] }
export const groupTeacherIds = (group: Group) => [...new Set([group.teacherId, ...(group.coTeacherIds ?? [])])]
export const archiveReasons = { completed: 'Завершил курс', withdrawn: 'Прекратил обучение' } as const
export type ArchiveReason = keyof typeof archiveReasons
export interface CourseCompletion { studentName: string; groupTitle: string; courseTitle: string }
export interface Enrollment {
  studentId: string; groupId: string; startedAt: string; endedAt?: string; endReason?: ArchiveReason | 'transfer'; completion?: CourseCompletion
}
export interface Certificate extends CourseCompletion {
  id: string; branchId: string; studentId: string; groupId: string; enrollmentStartedAt: string; completedAt: string; issuedAt: string
}
export interface Room { id: string; branchId: string; title: string; capacity: number }
export interface Lesson {
  id: string; groupId: string; title: string; body: string; startsAt: string; status: LessonStatus
  subject?: LessonSubject; cancellationReason?: string; teacherPlan?: string; durationMinutes?: number; roomId?: string; substituteId?: string; teacherAtTime?: string; instructorId?: string
}
export interface MaterialFile { id: string; name: string; blob: Blob }
export interface Material { id: string; groupId: string; authorId: string; title: string; body: string; category: Category; publishedAt: string; sourceId?: string; sourceRevision?: string; lessonId?: string; practice?: 'not-given'; resourceUrl?: string; files?: MaterialFile[] }
export type HomeworkMode = 'online' | 'offline' | 'quiz'
export interface QuizQuestion {
  kind: 'choice' | 'text'
  prompt: string
  choices?: readonly string[]
  answers?: readonly string[]
}
export interface Homework {
  id: string; groupId: string; authorId: string; title: string; body: string; dueAt: string
  lessonId?: string; studentId?: string; materialIds?: string[]; revision?: number; deletedAt?: string
  // Historical assignment data retained for backups and student exports.
  mode?: HomeworkMode; quiz?: QuizQuestion[]
}
export interface SubmissionAttempt {
  body: string; updatedAt: string; submittedAt?: string; reviewedAt?: string; reviewedBy?: string
  status: 'submitted' | Review; feedback?: string; score?: number; quizResult?: boolean[]; quizResponses?: string[]
}
export interface Submission extends SubmissionAttempt {
  id: string; homeworkId: string; studentId: string; revision?: number; previousAttempts?: SubmissionAttempt[]
}
export interface MaterialBookmark { studentId: string; materialId: string; savedAt: string }
export interface HomeworkDraft { studentId: string; homeworkId: string; body: string; updatedAt: string }
export interface Attendance { lessonId: string; studentId: string; status: Mark }
export interface Coin { id: string; studentId: string; authorId: string; delta: number; reason: string; createdAt: string; rewardId?: string }
export interface Reward { id: string; branchId: string; title: string; price: number; active?: boolean }
export type Announcement = {
  id: string; authorId: string; title: string; body: string; createdAt: string; lessonId?: string
} & (
  | { groupId: string; groupIds?: never; branchId?: never; organisation?: never }
  | { groupId?: never; groupIds: string[]; branchId?: never; organisation?: never }
  | { groupId?: never; groupIds?: never; branchId: string; organisation?: never }
  | { groupId?: never; groupIds?: never; branchId?: never; organisation: true }
)
export interface Attempt { studentId: string; materialId: string; correct: boolean; updatedAt: string }
export interface TeacherNote { teacherId: string; studentId: string; body: string; updatedAt: string }
export type TopicStatus = 'planned' | 'covered'
export interface GroupTopic { id: string; groupId: string; title: string; status: TopicStatus }
export const leadStages = {
  new: 'Новая', contacted: 'Связались', trial: 'Пробный урок', ready: 'Готов к зачислению', enrolled: 'Зачислен', closed: 'Закрыта',
} as const
export type LeadStage = keyof typeof leadStages
export const placementLevels = levels
export type PlacementLevel = typeof placementLevels[number]
export interface Lead {
  id: string; branchId: string; name: string; stage: LeadStage; note: string; createdAt: string; updatedAt: string
  courseId?: string; trialAt?: string; placementLevel?: PlacementLevel; placementScore?: number
  studentId?: string; enrolledAt?: string
}
export interface BillingPeriod {
  id: string; studentId: string; startsOn: string; endsOn: string; dueOn: string; amount: number; paused: boolean; createdAt: string
}
export interface Payment {
  id: string; periodId: string; amount: number; receivedOn: string
}

export const feedbackCategories = { lesson: 'Занятия', schedule: 'Расписание', service: 'Организация', other: 'Другое' } as const
export type FeedbackCategory = keyof typeof feedbackCategories
export interface Feedback {
  id: string; branchId: string; studentId: string; groupId?: string; category: FeedbackCategory
  rating: number; body: string; createdAt: string; reviewedAt?: string
}
export interface Activity { id: string; branchId: string; actorId: string; groupId?: string; subjectId?: string; text: string; createdAt: string }

export interface Data {
  users: User[]
  branches: Branch[]
  courses: { id: string; title: string; description?: string; standard?: string; public?: boolean }[]
  groups: Group[]
  enrollments: Enrollment[]
  lessons: Lesson[]
  rooms?: Room[]
  materials: Material[]
  homework: Homework[]
  submissions: Submission[]
  materialBookmarks?: MaterialBookmark[]
  homeworkDrafts?: HomeworkDraft[]
  attendance: Attendance[]
  groupChecks?: GroupCheck[]
  libraryFolders?: LibraryFolder[]
  libraryDocuments?: LibraryDocument[]
  coins: Coin[]
  rewards: Reward[]
  announcements: Announcement[]
  attempts: Attempt[]
  activity: Activity[]
  campusRosterVersion?: 1
  teacherNotes?: TeacherNote[]
  groupTopics?: GroupTopic[]
  leads?: Lead[]
  billingPeriods?: BillingPeriod[]
  payments?: Payment[]
  feedback?: Feedback[]
  certificates?: Certificate[]
  sessions?: DemoSession[]
  audit?: AuditEntry[]
  dataRequests?: DataRequest[]
  sharedMaterials?: SharedMaterial[]
  levelPolicy?: LevelPolicy
  coinRules?: { homeworkAward: number; attendanceAward: number; guidance: string }
  tariffs?: DemoTariff[]
  site?: PublicCopy
  notifications?: NotificationPolicy
}

export type View = Omit<Data, 'sessions'> & { actor: User; lessonGroups?: Group[]; sessions?: SessionSummary[]; attendanceRosters?: Record<string, AttendanceParticipant[]>; studentHomeworkHistory?: StudentHomeworkResult[] }
export interface StudentHomeworkResult {
  taskId: string
  title: string
  reviewedAt: string
  status: Review
  score?: number
  feedback?: string
}
type TitleBody = { title: string; body: string }

export type Command =
  | GroupCheckCommand
  | LibraryCommand
  | AdminCommand
  | { type: 'publish-shared'; sourceId: string; groupId: string }
  | { type: 'data-request'; kind: DataRequestKind; reason: string }
  | ({ type: 'lesson'; id?: string; groupId: string; subject?: LessonSubject; startsAt: string; status: LessonStatus; cancellationReason?: string; teacherPlan?: string; durationMinutes?: number; roomId?: string | null; substituteId?: string | null } & TitleBody)
  | ({ type: 'material'; id?: string; groupId: string; category: Category; lessonId?: string; resourceUrl?: string; copyFromId?: string; addFiles?: Omit<MaterialFile, 'id'>[]; removeFiles?: string[] } & TitleBody)
  | ({ type: 'homework'; groupId: string; dueAt: string; lessonId?: string; studentId?: string; materialIds?: string[]; id?: string; expectedRevision?: number } & TitleBody)
  | ({ type: 'announcement' } & ({ groupId: string; groupIds?: never; audience?: never }
    | { groupId?: never; groupIds: readonly string[]; audience?: never }
    | { groupId?: never; groupIds?: never; audience: 'branch' }) & TitleBody)
  | { type: 'material-bookmark'; materialId: string; saved: boolean }
  | { type: 'homework-delete'; id: string; expectedRevision: number }
  | { type: 'offline-result'; homeworkId: string; studentId: string; feedback: string; result: Review; score?: number; expectedRevision: number }
  | { type: 'room'; id?: string; title: string; capacity: number }
  | { type: 'attendance'; lessonId: string; marks: { studentId: string; status: Mark }[] }
  | { type: 'attendance-sheet'; rows: { lessonId: string; marks: { studentId: string; status: Mark; previous?: Mark }[] }[] }
  | { type: 'coin'; id: string; studentId: string; delta: number; reason: string }
  | { type: 'redeem'; id: string; studentId: string; rewardId: string; expectedPrice?: number }
  | { type: 'reward'; id?: string; title: string; price: number; active?: boolean }
  | { type: 'student'; id?: string; name: string; groupId?: string; status: StudentStatus; archiveReason?: ArchiveReason }
  | { type: 'group'; id?: string; title: string; courseId: string; level: Level; teacherId: string }
  | { type: 'attempt'; materialId: string; answer: 'false' | 'not-given' }
  | { type: 'teacher-note'; studentId: string; body: string }
  | { type: 'group-topic'; id?: string; groupId: string; title: string; status: TopicStatus }
  | { type: 'lead'; id?: string; name: string; stage: Exclude<LeadStage, 'enrolled'>; note: string; courseId?: string
      trialAt?: string; placementLevel?: PlacementLevel; placementScore?: number }
  | { type: 'lead-enroll'; leadId: string; groupId: string }
  | { type: 'billing-period'; id?: string; studentId: string; startsOn: string; endsOn: string; dueOn: string; amount: number; paused: boolean }
  | { type: 'billing-payment'; id: string; periodId: string; receivedOn: string; amount: number }
  | { type: 'feedback'; id: string; rating: number; category: FeedbackCategory; body: string }
  | { type: 'feedback-reviewed'; id: string }
  | { type: 'certificate'; studentId: string; groupId: string; enrollmentStartedAt: string }
  | { type: 'preferences'; overviewMaterials: 3 | 7 }
