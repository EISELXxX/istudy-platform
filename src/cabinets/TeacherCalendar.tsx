import { effectiveTeacher } from './schedule-policy'
import { Link } from 'react-router'
import { dayLabel, localDay, shiftDay } from './billing'
import { Panel, Empty, groupName, lessonStatuses, userName } from './ui'
import type { Lesson, View } from './model'
import './teacher-tools.css'

const weekdays = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс']
const monthLabel = new Intl.DateTimeFormat('ru-KZ', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const clock = new Intl.DateTimeFormat('ru-KZ', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Almaty' })

function shiftMonth(day: string, count: number) {
  const month = new Date(day + 'T00:00:00Z')
  month.setUTCMonth(month.getUTCMonth() + count)
  return month.toISOString().slice(0, 7)
}

function colorFor(id: string) {
  let hue = 0
  for (const char of id) hue = (hue * 37 + char.charCodeAt(0)) % 360
  return hue
}

export function TeacherCalendar({ data, lessons, params, setQuery }: {
  data: View; lessons: Lesson[]; params: URLSearchParams; setQuery: (key: string, value: string) => void
}) {
  const today = localDay()
  const target = data.lessons.find(item => item.id === params.get('lesson'))
  const requested = params.get('month') ?? (target && localDay(target.startsAt).slice(0, 7))
  const month = requested && /^(20\d{2}|19\d{2})-(0[1-9]|1[0-2])$/.test(requested) ? requested : today.slice(0, 7)
  const first = month + '-01'
  const start = shiftDay(first, -((new Date(first + 'T00:00:00Z').getUTCDay() + 6) % 7))
  const last = shiftDay(shiftMonth(first, 1) + '-01', -1)
  const days = Array.from({ length: 42 }, (_, index) => shiftDay(start, index))
    .filter((_, index) => shiftDay(start, index - index % 7) <= last)
  const byDay = new Map<string, Lesson[]>()
  for (const lesson of [...lessons].sort((a, b) => a.startsAt.localeCompare(b.startsAt))) {
    const day = localDay(lesson.startsAt)
    const entries = byDay.get(day) ?? []
    entries.push(lesson)
    byDay.set(day, entries)
  }
  const groupIds = new Set([...data.groups.map(group => group.id), ...data.lessons.map(lesson => lesson.groupId)])
  const hues = new Map([...groupIds].sort().map((id, index) => [id, (colorFor(data.actor.id) + index * 137.508) % 360]))
  const monthQuery = (value: string) => {
    const query = new URLSearchParams(params)
    query.set('month', value)
    query.delete('lesson')
    return '?' + query
  }
  const event = (lesson: Lesson) => {
    const group = data.groups.find(item => item.id === lesson.groupId) ?? data.lessonGroups?.find(item => item.id === lesson.groupId)
    const teacher = effectiveTeacher(lesson, group)
    const query = new URLSearchParams(params)
    query.set('month', month)
    query.set('lesson', lesson.id)
    return <Link key={lesson.id} to={'?' + query} className="teacher-event"
      style={{ backgroundColor: 'hsl(' + hues.get(lesson.groupId) + ' 78% 94%)', borderInlineStartColor: 'hsl(' + hues.get(lesson.groupId) + ' 55% 43%)' }}>
      <span>{clock.format(new Date(lesson.startsAt))}{lesson.status !== 'scheduled' && ' · ' + lessonStatuses[lesson.status]}</span>
      <strong>{lesson.title}</strong><small>{groupName(data, lesson.groupId)}{teacher && <><br />{userName(data, teacher)}</>}</small>
    </Link>
  }
  return <Panel title="Календарь занятий">
    <div className="teacher-toolbar">
      <label className="cab-field">Группа<select value={params.get('group') ?? ''} onChange={event => setQuery('group', event.target.value)}>
        <option value="">Все группы</option>
        {[...groupIds].map(id => <option key={id} value={id}>{groupName(data, id)}</option>)}
      </select></label>
      <nav className="student-week-nav" aria-label="Месяцы календаря">
        <Link className="button button-outline student-week-step" to={monthQuery(shiftMonth(first, -1))} aria-label="Предыдущий месяц">←</Link>
        <Link className="button button-outline" to={monthQuery(today.slice(0, 7))}>Текущий месяц</Link>
        <Link className="button button-outline student-week-step" to={monthQuery(shiftMonth(first, 1))} aria-label="Следующий месяц">→</Link>
      </nav>
    </div>
    <h3 className="calendar-title" aria-live="polite">{monthLabel.format(new Date(first + 'T00:00:00Z'))}</h3>
    <div className="teacher-month">
      {weekdays.map(label => <div className="teacher-weekday" key={label}>{label}</div>)}
      {days.map(day => <div className="teacher-day" key={day} data-outside={!day.startsWith(month)}>
        <time dateTime={day} aria-current={day === today ? 'date' : undefined} aria-label={dayLabel(day)}>{Number(day.slice(-2))}</time>
        {byDay.get(day)?.map(event)}
      </div>)}
    </div>
    <div className="teacher-agenda">
      {days.some(day => day.startsWith(month) && byDay.has(day))
        ? days.filter(day => day.startsWith(month) && byDay.has(day)).map(day => <section key={day}>
          <h4>{dayLabel(day)}</h4>{byDay.get(day)?.map(event)}
        </section>) : <Empty>В этом месяце занятий нет.</Empty>}
    </div>
  </Panel>
}
