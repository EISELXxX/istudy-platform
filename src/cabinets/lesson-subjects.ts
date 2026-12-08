import type { Data } from './model.ts'

export const lessonSubjects = ['Speaking', 'Reading', 'Listening', 'Writing', 'Grammar', 'Reading / Listening', 'Writing / Grammar', 'General English'] as const
export type LessonSubject = typeof lessonSubjects[number]

const aliases: Record<LessonSubject, readonly string[]> = {
  Speaking: ['speaking', 'спикинг'],
  Reading: ['reading', 'ридинг'],
  Listening: ['listening', 'листенинг'],
  Writing: ['writing', 'врайтинг'],
  Grammar: ['grammar', 'грамматика', 'граммар'],
  'Reading / Listening': ['reading / listening', 'reading/listening'],
  'Writing / Grammar': ['writing / grammar', 'writing/grammar'],
  'General English': ['general english'],
}

export function subjectFromTitle(title: string): LessonSubject {
  const value = title.trim().toLowerCase()
  const order: readonly LessonSubject[] = ['Reading / Listening', 'Writing / Grammar', ...lessonSubjects]
  return order.find(subject => aliases[subject].some(name => value === name
    || (value.startsWith(name) && /^[\s·:—–-]/u.test(value.slice(name.length))))) ?? 'General English'
}

const legacyWork = {
  reading: 'Сравниваем утверждение с тем, что действительно сказано в тексте.',
  listening: 'Определяем по контексту, какой ответ ожидается.',
  roster: [
    'Отвечаем на вопрос, приводим причину и один конкретный пример.',
    'Находим перефразирование и выделяем числа, имена и даты на слух.',
    'Собираем аргумент и проверяем согласование времён.',
  ],
} as const

export function normalizeLessonSubjects(data: Data) {
  const oldTitles = new Map<string, string>()
  const renamed = new Map<string, LessonSubject>()
  let changed = false
  for (const lesson of data.lessons) {
    if (lesson.subject && lesson.title === lesson.subject) continue
    const old = lesson.title
    const subject = lesson.subject ?? subjectFromTitle(old)
    const template = lesson.id === 'reading' ? legacyWork.reading : lesson.id === 'listening' ? legacyWork.listening
      : lesson.id.startsWith('demo-lesson-') ? legacyWork.roster[Number(lesson.id.slice(-1))] : undefined
    if (template && lesson.body === template) lesson.body = ''
    if (old !== subject) {
      oldTitles.set(lesson.id, old)
      renamed.set(lesson.groupId + ':' + old, subject)
    }
    lesson.subject = subject
    lesson.title = subject
    changed = true
  }
  for (const item of data.announcements) {
    const old = item.lessonId ? oldTitles.get(item.lessonId) : undefined
    if (!old || !item.body.startsWith(old) || !['Занятие отменено', 'Занятие обновлено', 'Занятие перенесено'].includes(item.title)) continue
    const lesson = data.lessons.find(lesson => lesson.id === item.lessonId)
    if (lesson) item.body = lesson.title + item.body.slice(old.length)
  }
  for (const item of data.activity) {
    const prefix = /^(Занятие отменено|Занятие обновлено|Посещаемость отмечена): /u.exec(item.text)?.[0]
    const subject = prefix && renamed.get(item.groupId + ':' + item.text.slice(prefix.length))
    if (subject) item.text = prefix + subject
  }
  return changed
}
