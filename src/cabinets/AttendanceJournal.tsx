import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { canRecordAttendance } from './attendance-roster'
import { dayLabel, localDay, shiftDay } from './billing'
import { lessonRange } from './calendar-time'
import { attendanceStatuses, isAttendanceMark, type Lesson, type Mark, type View } from './model'
import { studentWeek } from './student-learning'
import { ActionForm, Empty, Panel, type Run } from './ui'
import './teacher-tools.css'

export function AttendanceJournal({ data, run }: { data: View; run: Run }) {
  const [params, setParams] = useSearchParams()
  const [, updateClock] = useState(0)
  const selectedLesson = data.lessons.find(item => item.id === params.get('lesson') && data.attendanceRosters?.[item.id])
  const group = data.groups.find(item => item.id === (params.get('group') ?? selectedLesson?.groupId)) ?? data.groups[0]
  const lessons = data.lessons.filter(item => item.groupId === group?.id && data.attendanceRosters?.[item.id])
  const now = Date.now()
  const week = studentWeek(lessons, params.get('week') ?? (selectedLesson ? localDay(selectedLesson.startsAt) : null), now)
  const activeLesson = week.lessons.find(item => item.id === selectedLesson?.id)
    ?? week.lessons.filter(item => canRecordAttendance(item, now)).at(-1) ?? week.lessons[0]
  const nextStart = Math.min(...week.lessons.map(item => Date.parse(item.startsAt)).filter(starts => starts > now))

  useEffect(() => {
    if (!Number.isFinite(nextStart)) return
    const timer = window.setTimeout(() => updateClock(clock => clock + 1), Math.max(0, nextStart - Date.now()))
    return () => window.clearTimeout(timer)
  }, [nextStart])

  const period = (day?: string) => '?' + new URLSearchParams({ group: group?.id ?? '', ...(day ? { week: day } : {}) })
  return <Panel title="Журнал посещаемости">
    <div className="teacher-toolbar attendance-navigation">
      {group && <label className="cab-field">Группа
        <select value={group.id} onChange={event => setParams({ group: event.target.value, week: week.start })}>
          {data.groups.map(item => <option value={item.id} key={item.id}>{item.title}</option>)}
        </select>
      </label>}
      <nav className="student-week-nav" aria-label="Недели журнала">
        <Link to={period(shiftDay(week.start, -7))} className="button button-outline student-week-step" aria-label="Предыдущая неделя">←</Link>
        <Link to={period()} className="button button-outline">Текущая неделя</Link>
        <Link to={period(shiftDay(week.start, 7))} className="button button-outline student-week-step" aria-label="Следующая неделя">→</Link>
      </nav>
    </div>
    <p className="cab-muted">{dayLabel(week.start)} — {dayLabel(week.end)} · {group?.title ?? 'Нет групп'} · UTC+5</p>
    {activeLesson ? <AttendanceSheet key={group?.id + ':' + week.start} data={data} lessons={week.lessons}
      activeLesson={activeLesson} onSelect={lesson => setParams({ group: lesson.groupId, week: week.start, lesson: lesson.id })}
      now={now} run={run} />
      : <Empty>На этой неделе нет занятий. Выберите другую неделю или группу.</Empty>}
  </Panel>
}

function AttendanceSheet({ data, lessons, activeLesson, onSelect, now, run }: {
  data: View; lessons: Lesson[]; activeLesson: Lesson; onSelect: (lesson: Lesson) => void; now: number; run: Run
}) {
  const [changes, setChanges] = useState<Record<string, { status: Mark; previous?: Mark }>>({})
  const [saving, setSaving] = useState(false)
  const rosters = data.attendanceRosters ?? {}
  const names = [...new Map(lessons.flatMap(lesson => (rosters[lesson.id] ?? []).map(student => [student.id, student.name] as const)))]
    .sort((a, b) => a[1].localeCompare(b[1], 'ru'))
  const cell = (lessonId: string, studentId: string) => lessonId + ':' + studentId
  const marks = new Map(data.attendance.map(item => [cell(item.lessonId, item.studentId), item.status]))
  const activeRoster = [...(rosters[activeLesson.id] ?? [])].sort((a, b) => a.name.localeCompare(b.name, 'ru'))
  const activeEditable = canRecordAttendance(activeLesson, now)
  const weekEditable = lessons.some(lesson => canRecordAttendance(lesson, now))
  const blanks = activeRoster.map(student => cell(activeLesson.id, student.id)).filter(key => !marks.has(key) && !changes[key])
  const changeCount = Object.keys(changes).length

  if (!names.length) return <Empty>На выбранных занятиях пока нет учеников.</Empty>

  function markFor(lesson: Lesson, id: string, name: string) {
    const key = cell(lesson.id, id)
    const saved = marks.get(key)
    const status = changes[key]?.status ?? saved
    if (!canRecordAttendance(lesson, now)) {
      return <span className="attendance-readonly" data-mark={saved}>{saved ? attendanceStatuses[saved] : 'Без отметки'}</span>
    }
    return <select className="attendance-mark" data-mark={status} data-changed={!!changes[key]} disabled={saving}
      aria-label={[name, dayLabel(localDay(lesson.startsAt)), lesson.title, lessonRange(lesson)].join(' · ')} value={status ?? ''}
      onChange={event => {
        const selected = event.target.value
        setChanges(current => {
          const next = { ...current }
          if (selected === saved || !selected) delete next[key]
          else if (isAttendanceMark(selected)) next[key] = { status: selected, previous: current[key] ? current[key].previous : saved }
          return next
        })
      }}>
      <option value="" disabled={!!saved}>Без отметки</option>
      {Object.entries(attendanceStatuses).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
    </select>
  }

  const fields = <div className="attendance-layout">
    <div className="attendance-lesson-tools">
      <label className="cab-field">Занятие
        <select value={activeLesson.id} disabled={saving} onChange={event => {
          const lesson = lessons.find(item => item.id === event.target.value)
          if (lesson) onSelect(lesson)
        }}>
          {lessons.map(lesson => <option value={lesson.id} key={lesson.id}>
            {dayLabel(localDay(lesson.startsAt))} · {lessonRange(lesson)} · {lesson.title}
          </option>)}
        </select>
      </label>
      {activeEditable && <button type="button" className="button button-outline" disabled={saving || !blanks.length}
        onClick={() => setChanges(current => {
          const next = { ...current }
          for (const key of blanks) if (!next[key]) next[key] = { status: 'present' }
          return next
        })}>
        Заполнить пустые{blanks.length > 0 ? ' (' + blanks.length + ')' : ''}
      </button>}
    </div>
    <p className="cab-muted attendance-lesson-note">
      {activeEditable ? `Только пустым ячейкам выбранного занятия будет присвоено «${attendanceStatuses.present}».`
        : 'Отметки доступны после начала занятия.'}
      {' '}<Link to={'/cabinet/teacher/schedule?lesson=' + encodeURIComponent(activeLesson.id)}>Открыть занятие</Link>
    </p>
    <div className="teacher-scroll attendance-week" tabIndex={0} role="region" aria-label="Таблица посещаемости">
      <table className="teacher-attendance">
        <thead><tr><th scope="col">Ученик</th>{lessons.map(lesson => <th scope="col" key={lesson.id} data-selected={lesson.id === activeLesson.id}>
          <time dateTime={lesson.startsAt}>{dayLabel(localDay(lesson.startsAt))}</time>
          <small className="attendance-clock">{lessonRange(lesson)}</small>
          <Link to={'/cabinet/teacher/schedule?lesson=' + encodeURIComponent(lesson.id)}>{lesson.title}</Link>
          {!canRecordAttendance(lesson, now) && <small className="attendance-clock">После начала</small>}
        </th>)}</tr></thead>
        <tbody>{names.map(([id, name]) => <tr key={id}><th scope="row">{name}</th>{lessons.map(lesson =>
          <td key={lesson.id}>{rosters[lesson.id]?.some(student => student.id === id)
            ? markFor(lesson, id, name) : <span aria-label="Не в составе занятия">—</span>}</td>
        )}</tr>)}</tbody>
      </table>
    </div>
    <div className="attendance-single">
      {activeRoster.length > 0 ? <ul className="attendance-students" aria-label="Ученики на занятии">
        {activeRoster.map(({ id, name }) => <li key={id}><strong>{name}</strong>{markFor(activeLesson, id, name)}</li>)}
      </ul> : <Empty>На выбранном занятии пока нет учеников.</Empty>}
    </div>
    {(weekEditable || changeCount > 0) && <div className="attendance-draft">
      <p className="cab-muted" role="status">{changeCount ? 'Несохранённых отметок: ' + changeCount : 'Несохранённых отметок нет.'}</p>
      {changeCount > 0 && <button type="button" className="button button-outline" disabled={saving}
        onClick={() => setChanges({})}>Отменить изменения</button>}
    </div>}
  </div>

  if (!weekEditable && !changeCount) return fields

  const save: Run = async command => {
    setSaving(true)
    try { return await run(command) }
    finally { setSaving(false) }
  }

  return <ActionForm run={save} button="Сохранить посещаемость" onSaved={() => setChanges({})}
    command={() => {
      const rows = lessons.flatMap(lesson => {
        const marks = (rosters[lesson.id] ?? []).flatMap(({ id }) => {
          const change = changes[cell(lesson.id, id)]
          return change ? [{ studentId: id, ...change }] : []
        })
        return marks.length ? [{ lessonId: lesson.id, marks }] : []
      })
      if (!rows.length) throw new Error('Выберите хотя бы одну новую отметку.')
      return { type: 'attendance-sheet', rows }
    }}>
    {fields}
  </ActionForm>
}
