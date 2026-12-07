import { Link, useSearchParams } from 'react-router'
import { groupStudents } from './access'
import { dayLabel, localDay } from './billing'
import { checkStatuses, groupCheckMembers, type GroupCheck } from './group-checks'
import { homeworkResults } from './homework-results'
import { groupTeacherIds, studentStatuses, wasPresent, type Group, type View } from './model'
import { TeacherGroupTools } from './TeacherGroupTools'
import { ActionForm, Empty, Panel, SelectField, TextField, formatDate, userName, valueOf, type Run } from './ui'
import { WorkshopIcon } from './WorkshopIcon'
import './teacher-tools.css'

const groupTabs = [['roster', 'Ученики'], ['attendance', 'Посещаемость'], ['homework', 'Домашние задания'], ['checks', 'Зачёты'], ['program', 'Программа и отчёт']] as const

export function TeacherGroups({ data, run }: { data: View; run: Run }) {
  const [params] = useSearchParams()
  const group = data.groups.find(item => item.id === params.get('group'))
  if (!group) return <Panel title="Выберите группу">
    {data.groups.length ? <ul className="teacher-folder-grid">{data.groups.map(item => <li key={item.id}>
      <Link to={'?group=' + encodeURIComponent(item.id)}><WorkshopIcon name="groups" /><div>
        <strong>{item.title}</strong><small>{item.level} · Учеников: {groupStudents(data, item.id).length}</small>
      </div></Link>
    </li>)}</ul> : <Empty>Вам пока не назначили группы.</Empty>}
  </Panel>
  const tab = groupTabs.find(([id]) => id === params.get('tab'))?.[0] ?? 'roster'
  const members = data.users.filter(user => user.role === 'student' && data.enrollments.some(entry =>
    entry.studentId === user.id && entry.groupId === group.id && !entry.endedAt))
  const lessons = data.lessons.filter(item => item.groupId === group.id && (item.status === 'completed' || item.status === 'scheduled'))
    .sort((a, b) => b.startsAt.localeCompare(a.startsAt))
  const tasks = data.homework.filter(task => task.groupId === group.id)
  const course = data.courses.find(item => item.id === group.courseId)
  const link = (path: string) => '/cabinet/teacher/' + path + '?group=' + encodeURIComponent(group.id)
  const results = homeworkResults(data.submissions)
  return <>
    <Link className="text-link" to="?">← Все группы</Link>
    <Panel title={group.title}>
      <p className="cab-muted">{[course?.title, group.level, userName(data, group.teacherId)].filter(Boolean).join(' · ')}</p>
      {!!group.coTeacherIds?.length && <ul className="org-lines" aria-label="Преподаватели группы">
        {groupTeacherIds(group).map(id => {
          const teacher = data.users.find(user => user.id === id)
          return teacher && <li key={id}><strong>{teacher.name}</strong><span>{teacher.teachingFocus ?? 'Преподаватель группы'}</span></li>
        })}
      </ul>}
      <dl className="cab-stat-grid org-metrics">
        <div><dt>Ученики</dt><dd>{members.length}</dd></div>
        <div><dt>Проведено занятий</dt><dd>{lessons.filter(item => item.status === 'completed').length}</dd></div>
        <div><dt>Задано работ</dt><dd>{tasks.length}</dd></div>
      </dl>
      <nav className="cab-links teacher-group-tabs" aria-label="Разделы группы">
        {groupTabs.map(([id, label]) => <Link aria-current={tab === id ? 'page' : undefined}
          className={'button ' + (tab === id ? 'button-primary' : 'button-outline')} key={id}
          to={'?' + new URLSearchParams({ group: group.id, tab: id })}>{label}</Link>)}
      </nav>
    </Panel>
    {tab === 'roster' && <Panel title="Ученики группы">
      {members.length ? <ul className="org-lines">{members.map(student => <li key={student.id}>
        <Link className="org-link" to={'?student=' + encodeURIComponent(student.id)}>{student.name}</Link>
        <span>{studentStatuses[student.status ?? 'active']}</span>
      </li>)}</ul> : <Empty>В группе пока нет учеников.</Empty>}
      <div className="cab-links">
        <Link className="button button-outline" to={link('schedule')}>Календарь группы</Link>
        <Link className="button button-outline" to={link('library/new')}>Новый материал</Link>
      </div>
    </Panel>}
    {tab === 'attendance' && <Panel title="Посещаемость группы">
      <Link className="button button-primary" to={link('attendance')}>Открыть журнал</Link>
      {lessons.length ? <ul className="org-lines">{lessons.map(lesson => {
        const marks = data.attendance.filter(item => item.lessonId === lesson.id)
        return <li key={lesson.id}><div>
          <Link className="org-link" to={link('attendance') + '&lesson=' + encodeURIComponent(lesson.id)}>{lesson.title}</Link>
          <small>{formatDate(lesson.startsAt)}</small></div>
          <span>{marks.length ? 'Пришли: ' + marks.filter(mark => wasPresent(mark.status)).length
            + ' · Не пришли: ' + marks.filter(mark => mark.status === 'absent').length
            + ' · Болеют: ' + marks.filter(mark => mark.status === 'sick').length : 'Отметок пока нет'}</span></li>
      })}</ul> : <Empty>Занятий пока нет.</Empty>}
    </Panel>}
    {tab === 'homework' && <Panel title="Домашние задания группы">
      <Link className="button button-primary" to={link('homework') + '&new=1'}>Назначить задание</Link>
      {tasks.length ? <ul className="org-lines">{tasks.map(task => <li key={task.id}>
        <div><Link className="org-link" to={link('homework') + '&task=' + encodeURIComponent(task.id)}>{task.title}</Link>
          <small>До {formatDate(task.dueAt)} · {task.studentId ? userName(data, task.studentId) : 'Вся группа'}</small></div>
        <span>Проверено: {results.filter(item => item.homeworkId === task.id).length}</span>
      </li>)}</ul> : <Empty>Заданий пока нет.</Empty>}
    </Panel>}
    {tab === 'checks' && <GroupChecks data={data} group={group} run={run} />}
    {tab === 'program' && <TeacherGroupTools data={data} run={run} groupId={group.id} />}
  </>
}

function GroupChecks({ data, group, run }: { data: View; group: Group; run: Run }) {
  const checks = (data.groupChecks ?? []).filter(item => item.groupId === group.id)
  return <Panel title="Зачёты группы">
    <details className="staff-creation"><summary>Добавить зачёт</summary>
      <ActionForm clear run={run} button="Создать зачёт" command={form => ({
        type: 'group-check', groupId: group.id, title: valueOf(form, 'title'), date: valueOf(form, 'date'),
      })}>
        <TextField name="title" label="Тема зачёта" />
        <TextField name="date" label="Дата зачёта" type="date" initial={localDay()} />
      </ActionForm>
    </details>
    {checks.length ? checks.map(check => <details className="cab-item" key={check.id}>
      <summary><strong>{check.title}</strong><span>{dayLabel(check.date)} · Отметок: {check.results.length}</span></summary>
      <CheckForm data={data} check={check} run={run} />
    </details>) : <Empty>Зачётов пока нет.</Empty>}
  </Panel>
}

function CheckForm({ data, check, run }: { data: View; check: GroupCheck; run: Run }) {
  const members = groupCheckMembers(data, check)
  return members.length ? <ActionForm run={run} button="Сохранить зачёт" command={form => ({
    type: 'group-check-results', checkId: check.id, results: members.flatMap(student => {
      const status = valueOf(form, student.id)
      const previous = check.results.find(item => item.studentId === student.id)?.status
      return Object.hasOwn(checkStatuses, status) && status !== previous
        ? [{ studentId: student.id, status: status as keyof typeof checkStatuses }] : []
    }),
  })}>
    {members.map(student => <SelectField key={student.id} name={student.id} label={student.name} optional="Без отметки"
      options={Object.entries(checkStatuses)} initial={check.results.find(item => item.studentId === student.id)?.status} />)}
  </ActionForm> : <Empty>На дату зачёта в группе нет учеников.</Empty>
}
