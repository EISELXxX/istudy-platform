import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { dayLabel, localDay, shiftDay } from './billing'
import { attendanceStatuses, isAttendanceMark, type Lesson, type Mark, type View } from './model'
import { studentWeek } from './student-learning'
import { ActionForm, Empty, Panel, type Run } from './ui'
import './teacher-tools.css'

export function AttendanceJournal({ data, run }: { data: View; run: Run }) {
  const [params, setParams] = useSearchParams()
  const selectedLesson = data.lessons.find(item => item.id === params.get('lesson') && data.attendanceRosters?.[item.id])
  const group = data.groups.find(item => item.id === (params.get('group') ?? selectedLesson?.groupId)) ?? data.groups[0]
  const lessons = data.lessons.filter(item => item.groupId === group?.id && data.attendanceRosters?.[item.id])
  const week = studentWeek(lessons, params.get('week') ?? (selectedLesson ? localDay(selectedLesson.startsAt) : null))
  const period = (day?: string) => '?' + new URLSearchParams({ group: group?.id ?? '', ...(day ? { week: day } : {}) })
  return <Panel title="Журнал посещаемости">
    <div className="teacher-toolbar">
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
    <p className="cab-muted">{dayLabel(week.start)} — {dayLabel(week.end)} · {group?.title ?? 'Нет групп'}</p>
    {week.lessons.length ? <AttendanceSheet key={group?.id + ':' + week.start} data={data} lessons={week.lessons} run={run} />
      : <Empty>На этой неделе нет занятий. Выберите другую неделю или группу.</Empty>}
  </Panel>
}

function AttendanceSheet({ data, lessons, run }: { data: View; lessons: Lesson[]; run: Run }) {
  const [changes, setChanges] = useState<Record<string, { status: Mark; previous?: Mark }>>({})
  const rosters = data.attendanceRosters ?? {}
  const names = [...new Map(lessons.flatMap(lesson => (rosters[lesson.id] ?? []).map(student => [student.id, student.name] as const)))]
    .sort((a, b) => a[1].localeCompare(b[1], 'ru'))
  const cell = (lessonId: string, studentId: string) => lessonId + ':' + studentId
  const marks = new Map(data.attendance.map(item => [cell(item.lessonId, item.studentId), item.status]))
  if (!names.length) return <Empty>На выбранных занятиях пока нет учеников.</Empty>
  return <ActionForm run={run} button="Сохранить посещаемость" onSaved={() => setChanges({})}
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
    <div className="teacher-scroll" tabIndex={0} role="region" aria-label="Таблица посещаемости">
      <table className="teacher-attendance">
        <thead><tr><th scope="col">Ученик</th>{lessons.map(lesson => <th scope="col" key={lesson.id}>
          <time dateTime={lesson.startsAt}>{dayLabel(localDay(lesson.startsAt))}</time>
          <Link to={'/cabinet/teacher/schedule?lesson=' + encodeURIComponent(lesson.id)}>{lesson.title}</Link>
        </th>)}</tr></thead>
        <tbody>{names.map(([id, name]) => <tr key={id}><th scope="row">{name}</th>{lessons.map(lesson => {
          const key = cell(lesson.id, id)
          const saved = marks.get(key)
          const status = changes[key]?.status ?? saved
          const enrolled = rosters[lesson.id]?.some(student => student.id === id)
          return <td key={lesson.id}>{enrolled ? <select name={key} data-mark={status}
            aria-label={name + ' · ' + dayLabel(localDay(lesson.startsAt)) + ' · ' + lesson.title} value={status ?? ''}
            onChange={event => {
              const selected = event.target.value
              if (!isAttendanceMark(selected)) return
              setChanges(current => {
                const next = { ...current }
                if (selected === saved) delete next[key]
                else next[key] = { status: selected, previous: current[key] ? current[key].previous : saved }
                return next
              })
            }}>
            <option value="" disabled>Без отметки</option>
            {Object.entries(attendanceStatuses).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select> : <span aria-label="Не в составе занятия">—</span>}</td>
        })}</tr>)}</tbody>
      </table>
    </div>
    <p className="cab-muted">{Object.keys(changes).length > 0 ? 'Изменено отметок: ' + Object.keys(changes).length : 'Выберите статус, затем сохраните отметки.'}</p>
  </ActionForm>
}
