import { useEffect, useRef, type CSSProperties } from 'react'
import { Link } from 'react-router'
import { canRecordAttendance } from './attendance-roster'
import { dateOnly, dayLabel, localDay, shiftDay } from './billing'
import { calendarEvents, clockMinutes, lessonRange, weekStart } from './calendar-time'
import { effectiveTeacher } from './schedule-policy'
import { Panel, Empty, groupName, lessonStatuses, userName } from './ui'
import type { Lesson, View } from './model'
import './teacher-tools.css'

const weekdays = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс']
const monthLabel = new Intl.DateTimeFormat('ru-KZ', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const weekLabel = new Intl.DateTimeFormat('ru-KZ', { day: 'numeric', month: 'long', timeZone: 'UTC' })

function shiftMonth(day: string, count: number) {
  const month = new Date(day.slice(0, 7) + '-01T00:00:00Z')
  month.setUTCMonth(month.getUTCMonth() + count)
  return month.toISOString().slice(0, 10)
}

function selectedDay(value: string | undefined | null, fallback: string) {
  if (value && /^[12]\d{3}-/.test(value)) {
    try { return dateOnly(value) } catch { return fallback }
  }
  return fallback
}

function colorFor(id: string) {
  let hue = 0
  for (const char of id) hue = (hue * 37 + char.charCodeAt(0)) % 360
  return hue
}

const daysFrom = (start: string, count: number) => Array.from({ length: count }, (_, index) => shiftDay(start, index))

export function TeacherCalendar({ data, lessons, params, setQuery }: {
  data: View; lessons: Lesson[]; params: URLSearchParams; setQuery: (key: string, value: string) => void
}) {
  const now = Date.now()
  const today = localDay(now)
  const target = lessons.find(item => item.id === params.get('lesson'))
  const timeGrid = useRef<HTMLDivElement>(null)
  const selection = useRef<HTMLElement>(null)
  const selectedInCalendar = !!target && params.get('focus') === 'calendar'
  const mode = params.get('view') === 'month' || (!params.has('view') && params.has('month')) ? 'month' : 'week'
  const legacyMonth = params.get('month')
  const day = selectedDay(params.get('day') ?? params.get('week') ?? (legacyMonth && legacyMonth + '-01'), target ? localDay(target.startsAt) : today)
  const week = weekStart(day)
  const first = day.slice(0, 7) + '-01'
  const last = shiftDay(shiftMonth(day, 1), -1)
  const days = mode === 'week' ? daysFrom(week, 7) : daysFrom(weekStart(first), 42).filter(value => weekStart(value) <= last)
  const visibleDays = days.map(date => ({ date, events: calendarEvents(lessons, date) }))
  const agendaDays = visibleDays.map(({ date, events }) => ({ date,
    events: events.filter(({ lesson }) => localDay(lesson.startsAt) === date),
  })).filter(({ events }) => events.length)
  const groupIds = new Set([...data.groups.map(group => group.id), ...data.lessons.map(lesson => lesson.groupId)])
  const hues = new Map([...groupIds].sort().map((id, index) => [id, (colorFor(data.actor.id) + index * 137.508) % 360]))
  const events = visibleDays.flatMap(item => item.events)
  const from = Math.floor(Math.min(8 * 60, ...events.map(item => item.start)) / 60) * 60
  const to = Math.ceil(Math.max(20 * 60, ...events.map(item => item.end)) / 60) * 60
  const hours = Array.from({ length: (to - from) / 60 }, (_, index) => from / 60 + index)
  const focusStart = (events.find(event => event.lesson.id === target?.id) ?? events[0])?.start
  useEffect(() => {
    const grid = timeGrid.current
    const hour = grid?.querySelector('.calendar-hours span')?.getBoundingClientRect().height
    if (grid && hour) grid.scrollTop = Math.max(0, ((focusStart ?? from) - from - 60) / 60) * hour
  }, [week, mode, focusStart, from])
  useEffect(() => {
    if (!selectedInCalendar) return
    selection.current?.focus({ preventScroll: true })
    selection.current?.scrollIntoView({ block: 'nearest' })
  }, [selectedInCalendar, target?.id])

  const viewQuery = (value: string, view = mode, lessonId?: string, showInCalendar = false) => {
    const query = new URLSearchParams(params)
    for (const key of ['month', 'week', 'lesson', 'focus']) query.delete(key)
    query.set('view', view)
    query.set('day', value)
    if (lessonId) query.set('lesson', lessonId)
    if (showInCalendar) query.set('focus', 'calendar')
    return '?' + query
  }
  const navigate = (count: number) => viewQuery(mode === 'week' ? shiftDay(week, 7 * count) : shiftMonth(first, count))
  const eventLink = (lesson: Lesson, position?: CSSProperties, compact = false) => {
    const group = data.groups.find(item => item.id === lesson.groupId) ?? data.lessonGroups?.find(item => item.id === lesson.groupId)
    const teacher = effectiveTeacher(lesson, group)
    const groupTitle = groupName(data, lesson.groupId)
    const range = lessonRange(lesson)
    const label = [range, lesson.title, groupTitle, teacher && userName(data, teacher),
      lesson.status !== 'scheduled' ? lessonStatuses[lesson.status] : ''].filter(Boolean).join(' · ')
    const hue = hues.get(lesson.groupId) ?? 252
    return <Link key={lesson.id} to={viewQuery(day, mode, lesson.id, true)}
      className={'teacher-event' + (position ? ' is-timed' : '')}
      aria-current={lesson.id === target?.id ? 'true' : undefined} aria-label={label} title={label}
      data-status={lesson.status} data-compact={compact}
      style={{ ...position, backgroundColor: 'hsl(' + hue + ' 74% 93%)', borderInlineStartColor: 'hsl(' + hue + ' 57% 43%)' }}>
      <span className="calendar-event-time">{range}</span>
      <strong>{lesson.title}</strong>
      <small>{groupTitle}{lesson.status !== 'scheduled' && ' · ' + lessonStatuses[lesson.status]}</small>
    </Link>
  }
  const targetGroup = target && (data.groups.find(group => group.id === target.groupId)
    ?? data.lessonGroups?.find(group => group.id === target.groupId))
  const targetTeacher = target && effectiveTeacher(target, targetGroup)
  return <Panel title="Календарь занятий">
    <div className="teacher-toolbar calendar-toolbar">
      <nav className="student-week-nav" aria-label="Период календаря">
        <Link className="button button-outline student-week-step" to={navigate(-1)} aria-label={mode === 'week' ? 'Предыдущая неделя' : 'Предыдущий месяц'}>←</Link>
        <Link className="button button-outline" to={viewQuery(today)}>Сегодня</Link>
        <Link className="button button-outline student-week-step" to={navigate(1)} aria-label={mode === 'week' ? 'Следующая неделя' : 'Следующий месяц'}>→</Link>
      </nav>
      <h3 className="calendar-title" aria-live="polite">{mode === 'week'
        ? weekLabel.format(new Date(week)) + ' — ' + weekLabel.format(new Date(shiftDay(week, 6)))
        : monthLabel.format(new Date(first))}</h3>
      <div className="calendar-controls">
        <label className="cab-field">Группа<select value={params.get('group') ?? ''} onChange={event => setQuery('group', event.target.value)}>
          <option value="">Все группы</option>
          {[...groupIds].map(id => <option key={id} value={id}>{groupName(data, id)}</option>)}
        </select></label>
        <nav className="calendar-modes" aria-label="Вид календаря">
          <Link to={viewQuery(day, 'week')} aria-current={mode === 'week' ? 'page' : undefined}>Неделя</Link>
          <Link to={viewQuery(day, 'month')} aria-current={mode === 'month' ? 'page' : undefined}>Месяц</Link>
        </nav>
      </div>
    </div>
    <p className="cab-muted calendar-zone">Время Казахстана · UTC+5</p>
    {target && <section ref={selection} className="calendar-selection" tabIndex={-1} aria-label="Выбранное занятие">
      <div>
        <strong>{target.title}</strong>
        <p>{dayLabel(localDay(target.startsAt))} · <time dateTime={target.startsAt}>{lessonRange(target)}</time></p>
        <p>{groupName(data, target.groupId)}{targetTeacher && ' · ' + userName(data, targetTeacher)} · {lessonStatuses[target.status]}</p>
      </div>
      <div className="calendar-selection-actions">
        <Link className="button button-outline" to={viewQuery(day, mode, target.id)}>Открыть занятие</Link>
        {data.attendanceRosters?.[target.id] && <Link className="button button-outline"
          to={'/cabinet/teacher/attendance?' + new URLSearchParams({ group: target.groupId, lesson: target.id })}>
          {canRecordAttendance(target, now) ? 'Отметить посещаемость' : 'Открыть журнал'}
        </Link>}
        <Link className="button button-outline" to={viewQuery(day)}>Снять выбор</Link>
      </div>
    </section>}
    {mode === 'week' ? <div className="calendar-week" ref={timeGrid} tabIndex={0} role="region" aria-label="Календарь по времени">
      <div className="calendar-week-head"><span>UTC+5</span>
        {visibleDays.map(({ date }, index) => <div key={date} data-today={date === today}>
          <span>{weekdays[index]}</span>
          <time dateTime={date} aria-current={date === today ? 'date' : undefined}>{Number(date.slice(-2))}</time>
        </div>)}
      </div>
      <div className="calendar-week-body" style={{ minHeight: hours.length * 3.6 + 'rem' }}>
        <div className="calendar-hours">{hours.map(hour => <span key={hour}>{String(hour).padStart(2, '0')}:00</span>)}</div>
        {visibleDays.map(({ date, events }) => <div className="calendar-day-track" key={date} data-today={date === today} aria-label={dayLabel(date)}>
          {date === today && clockMinutes(now) >= from && clockMinutes(now) < to &&
            <span className="calendar-now" style={{ top: (clockMinutes(now) - from) / 60 * 3.6 + 'rem' }} aria-hidden="true" />}
          {events.map(({ lesson, start, end, lane, columns }) => eventLink(lesson, {
            top: (start - from) / 60 * 3.6 + 'rem', height: (end - start) / 60 * 3.6 + 'rem',
            insetInlineStart: 'calc(' + lane / columns * 100 + '% + 2px)',
            width: 'calc(' + 100 / columns + '% - 4px)',
          }, end - start < 45))}
        </div>)}
      </div>
    </div> : <div className="teacher-month">
      {weekdays.map(label => <div className="teacher-weekday" key={label}>{label}</div>)}
      {visibleDays.map(({ date, events }) => <div className="teacher-day" key={date} data-outside={date < first || date > last}>
        <time dateTime={date} aria-current={date === today ? 'date' : undefined} aria-label={dayLabel(date)}>{Number(date.slice(-2))}</time>
        {events.filter(({ lesson }) => localDay(lesson.startsAt) === date).map(({ lesson }) => eventLink(lesson))}
      </div>)}
    </div>}
    <div className="teacher-agenda">
      {agendaDays.length ? agendaDays.map(({ date, events }) => <section key={date}>
        <h4>{dayLabel(date)}</h4>{events.map(({ lesson }) => eventLink(lesson))}
      </section>) : <Empty>В этом периоде занятий нет.</Empty>}
    </div>
  </Panel>
}
