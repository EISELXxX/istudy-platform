import { homeworkResults } from './homework-results'
import { useEffect, useId, useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router'
import { OfflineResults, ReviewFeedback } from './HomeworkReview'
import { groupStudents } from './access'
import { defaultNotifications } from './campus-settings'
import { repeatedAbsences } from './branch-reports'
import { dayLabel, localDay, moneyLabel, periodBalance, shiftDay } from './billing'
import { effectiveTeacher, lessonDuration } from './schedule-policy'
import { homeworkFilter, homeworkFilters, studentHomework, studentWeek } from './student-learning'
import { RoomDirectory, ScheduleFilters } from './ManagerSchedule'
import { MaterialResources, Practice } from './materials'
export { Library } from './materials'
import { attendanceStatuses, isAttendanceMark, type Lesson, type LessonStatus, type Material, type View } from './model'
import { ActionForm, Empty, Panel, SelectField, TextField, formatDate, groupName, groupOptions, inputDate, lessonStatuses, localDate, submissionStatuses, upcoming, userName, valueOf, type Run } from './ui'
import './student-learning.css'

function useOpenRow(prefix: string, id: string | null, context?: string) {
  useEffect(() => {
    if (!id) return
    const frame = requestAnimationFrame(() => {
      const row = document.getElementById(prefix + id)
      if (!(row instanceof HTMLDetailsElement)) return
      row.open = true
      row.querySelector('summary')?.focus({ preventScroll: true })
      row.scrollIntoView({ block: 'nearest' })
    })
    return () => cancelAnimationFrame(frame)
  }, [prefix, id, context])
}

export function Schedule({ data, run, history = false }: { data: View; run: Run; history?: boolean }) {
  const [params, setParams] = useSearchParams()
  const location = useLocation()
  const [savedMove, setSavedMove] = useState<{ locationKey: string; id: string; status: LessonStatus }>()
  const manager = data.actor.role === 'manager'
  const filters = { group: params.get('group') ?? '', teacher: params.get('teacher') ?? '', room: params.get('room') ?? '' }
  const show = (item: Lesson) => !manager || (
    (!filters.group || item.groupId === filters.group)
    && (!filters.teacher || effectiveTeacher(item, data.groups.find(group => group.id === item.groupId)) === filters.teacher)
    && (!filters.room || item.roomId === filters.room))
  const upcomingLessons = upcoming(data).filter(show)
  const nextIds = new Set(upcomingLessons.map(item => item.id))
  const past = data.lessons.filter(item => !nextIds.has(item.id) && show(item)).sort((a, b) => b.startsAt.localeCompare(a.startsAt))
  const visibleMove = savedMove?.locationKey === location.key ? savedMove : undefined
  const focusedLesson = visibleMove?.id ?? params.get('lesson')
  useOpenRow('lesson-', focusedLesson, location.key + ':' + nextIds.has(focusedLesson ?? ''))

  const editLesson: Run = async command => {
    const updated = await run(command)
    if (command.type !== 'lesson' || !command.id) return updated
    const lesson = updated.lessons.find(item => item.id === command.id)
    const remainsUpcoming = upcoming(updated).some(item => item.id === command.id)
    setSavedMove(lesson && remainsUpcoming !== nextIds.has(lesson.id)
      ? { locationKey: location.key, id: lesson.id, status: lesson.status }
      : undefined)
    return updated
  }

  return <>
    {visibleMove && <p className="cab-success" role="status">Сохранено. Статус занятия · {lessonStatuses[visibleMove.status]}.</p>}
    {data.actor.role === 'student' && !history && <WeekSchedule data={data} params={params} />}
    {manager && <ScheduleFilters data={data} values={filters} change={(key, value) => {
      const next = new URLSearchParams(params)
      if (value) next.set(key, value)
      else next.delete(key)
      setParams(next, { replace: true })
    }} />}
    {data.actor.role !== 'student' && data.groups.length > 0 && <details className="staff-creation"><summary>Добавить занятие</summary><LessonEditor data={data} run={run} /></details>}
    {!history && <Panel title="Предстоящие занятия">{upcomingLessons.length
      ? upcomingLessons.map(lesson => <LessonDetails key={lesson.id} lesson={lesson} data={data} run={editLesson} />)
      : <Empty>Предстоящих занятий пока нет.</Empty>}</Panel>}
    <Panel title={data.actor.role === 'student' ? 'Прошедшие и отменённые занятия' : 'История, черновики и отмены'}>
      {past.length ? past.map(lesson => <LessonDetails key={lesson.id} lesson={lesson} data={data} run={editLesson} />) : <Empty>Записей пока нет.</Empty>}
    </Panel>
    {manager && <RoomDirectory data={data} run={run} />}
  </>
}

function WeekSchedule({ data, params }: { data: View; params: URLSearchParams }) {
  const target = data.lessons.find(lesson => lesson.id === params.get('lesson'))
  const week = studentWeek(data.lessons, params.get('week') ?? (target ? localDay(target.startsAt) : null))
  return <Panel title="Занятия на неделе">
    <nav className="student-week-nav" aria-label="Навигация по неделям">
      <Link className="button button-outline student-week-step" to={'?week=' + shiftDay(week.start, -7)} aria-label="Предыдущая неделя"><span aria-hidden="true">←</span></Link>
      <Link className="button button-outline" to="?">Текущая неделя</Link>
      <Link className="button button-outline student-week-step" to={'?week=' + shiftDay(week.start, 7)} aria-label="Следующая неделя"><span aria-hidden="true">→</span></Link>
    </nav>
    <p className="cab-muted" aria-live="polite"><time dateTime={week.start}>{dayLabel(week.start)}</time> — <time dateTime={week.end}>{dayLabel(week.end)}</time></p>
    {week.lessons.length ? <ul className="org-lines student-week-list">{week.lessons.map(lesson => {
      const teacher = effectiveTeacher(lesson, data.groups.find(group => group.id === lesson.groupId))
      const room = data.rooms?.find(item => item.id === lesson.roomId)
      const change = data.announcements.find(note => note.lessonId === lesson.id)
      return <li key={lesson.id}>
        <div>
          <Link className="org-link" to={'?' + new URLSearchParams({ week: week.start, lesson: lesson.id })}>{lesson.title}</Link>
          <small>{[formatDate(lesson.startsAt), teacher && userName(data, teacher) + (lesson.substituteId ? ' (замена)' : ''), room?.title].filter(Boolean).join(' · ')}</small>
          {lesson.status === 'cancelled' && lesson.cancellationReason && <small>{lesson.cancellationReason}</small>}
        </div>
        <strong>{lesson.status === 'scheduled' ? change?.title ?? lessonStatuses.scheduled : lessonStatuses[lesson.status]}</strong>
      </li>
    })}</ul> : <Empty>На этой неделе занятий нет.</Empty>}
  </Panel>
}

function LessonEditor({ data, run, lesson }: { data: View; run: Run; lesson?: Lesson }) {
  const manager = data.actor.role === 'manager'
  const options = Object.entries(lessonStatuses).filter(([status]) => status !== 'draft' || !lesson || lesson.status === 'draft')
  return <ActionForm run={run} button={lesson ? 'Сохранить занятие' : 'Создать занятие'} clear={!lesson}
    command={form => ({ type: 'lesson', id: lesson?.id, groupId: lesson?.groupId ?? valueOf(form, 'group'),
      title: valueOf(form, 'title'), body: valueOf(form, 'body'), startsAt: inputDate(valueOf(form, 'starts')),
      status: valueOf(form, 'status') as LessonStatus, cancellationReason: valueOf(form, 'cancellationReason'),
      teacherPlan: data.actor.role === 'teacher' ? valueOf(form, 'teacherPlan') : undefined,
      durationMinutes: Number(valueOf(form, 'duration')),
      roomId: manager ? valueOf(form, 'room') || null : undefined,
      substituteId: manager ? valueOf(form, 'substitute') || null : undefined })}>
    {!lesson && <SelectField name="group" label="Группа" options={groupOptions(data)} />}
    <TextField name="title" label="Тема занятия" initial={lesson?.title} />
    <TextField name="starts" label="Дата и время (Казахстан)" type="datetime-local" initial={lesson ? localDate(lesson.startsAt) : undefined} />
    <TextField name="duration" label="Длительность (минуты)" type="number" initial={lessonDuration(lesson)} />
    {manager && <>
      <SelectField name="room" label="Аудитория" optional="Без аудитории" initial={lesson?.roomId}
        options={(data.rooms ?? []).map(room => [room.id, room.title + ' · ' + room.capacity + ' мест'])} />
      <SelectField name="substitute" label="Замена преподавателя" optional="Преподаватель группы" initial={lesson?.substituteId}
        options={data.users.filter(user => user.role === 'teacher' && (!user.disabled || user.id === lesson?.substituteId))
          .map(user => [user.id, user.name])} />
    </>}
    <SelectField name="status" label="Статус занятия" options={options} initial={lesson?.status ?? 'scheduled'} />
    <div className="cab-cancellation-reason">
      <TextField name="cancellationReason" label="Причина отмены" initial={lesson?.cancellationReason} required={false} />
      <p className="cab-muted">До 500 символов. Причину увидят ученики группы.</p>
    </div>
    <TextField name="body" label="Объяснение к уроку" initial={lesson?.body} multiline required={false} />
    {data.actor.role === 'teacher' && <TextField name="teacherPlan" label="План урока для преподавателя" initial={lesson?.teacherPlan} multiline required={false} />}
  </ActionForm>
}

function LessonDetails({ lesson, data, run }: { lesson: Lesson; data: View; run: Run }) {
  const group = data.groups.find(item => item.id === lesson.groupId)
  const scheduleGroup = group ?? data.lessonGroups?.find(item => item.id === lesson.groupId)
  const teacher = effectiveTeacher(lesson, scheduleGroup)
  const room = data.rooms?.find(item => item.id === lesson.roomId)
  const canEdit = data.actor.role !== 'student' && !!group
  const linked = data.materials.filter(item => item.lessonId === lesson.id)
  const homework = data.homework.filter(item => item.lessonId === lesson.id)
  return <details className="cab-item" id={'lesson-' + lesson.id}>
    <summary><strong>{lesson.title}</strong> <span>{formatDate(lesson.startsAt)} · {lessonStatuses[lesson.status]}</span></summary>
    <div className="cab-detail">
      <p>{scheduleGroup?.title}{teacher && ' · ' + userName(data, teacher)}{lesson.substituteId && ' (замена)'}</p>
      <p className="cab-muted">{lessonDuration(lesson)} мин{room && ' · ' + room.title}</p>
      {lesson.status === 'cancelled' && lesson.cancellationReason && <p className="cab-text"><strong>Причина отмены</strong><br />{lesson.cancellationReason}</p>}
      {lesson.body && <p className="cab-text">{lesson.body}</p>}
      {linked.map(material => <MaterialItem key={material.id} data={data} material={material} run={run} />)}
      {homework.map(item => <p key={item.id}>
        {data.actor.role === 'student' ? <Link className="text-link" to={'/cabinet/student/homework?task=' + encodeURIComponent(item.id)}>Задание · {item.title}</Link>
          : <strong>Задание · {item.title}</strong>} · до {formatDate(item.dueAt)}<br />{item.body}
      </p>)}
      {data.actor.role === 'teacher' && canEdit && (lesson.status === 'scheduled' || lesson.status === 'completed') &&
        <Link className="text-link" to={`/cabinet/teacher/library/new?lesson=${encodeURIComponent(lesson.id)}`}>Опубликовать материал к занятию</Link>}
      {canEdit && <LessonEditor data={data} run={run} lesson={lesson} />}
    </div>
  </details>
}

function LessonSelect({ data, groupId, initial }: { data: View; groupId: string; initial?: string }) {
  return <SelectField key={groupId} name="lesson" label="Привязать к занятию" optional="Без привязки"
    options={data.lessons.filter(item => item.groupId === groupId && (item.id === initial || item.status === 'scheduled' || item.status === 'completed')).map(item => [item.id, item.title])} initial={initial} />
}

function MaterialItem({ data, material, run }: { data: View; material: Material; run: Run }) {
  return <details className="cab-item">
    <summary><strong>{material.title}</strong> <span>{material.category} · {groupName(data, material.groupId)}</span></summary>
    <div className="cab-detail">
      {material.body && <p className="cab-text">{material.body}</p>}
      <MaterialResources material={material} />
      {data.actor.role === 'student' && material.practice && <Practice data={data} material={material} run={run} />}
      {data.actor.role === 'teacher' && <>
        {material.authorId === data.actor.id && <Link className="text-link" to={`/cabinet/teacher/library/${material.id}/edit`}>Редактировать материал</Link>}
        <Link className="text-link" to={`/cabinet/teacher/library/${material.id}/copy`}>Опубликовать копию для группы</Link>
      </>}
    </div>
  </details>
}

export function HomeworkPage({ data, run }: { data: View; run: Run }) {
  return data.actor.role === 'student' ? <StudentHomework data={data} /> : <StaffHomework data={data} run={run} />
}

function HomeworkContent({ task, data }: { task: View['homework'][number]; data: View }) {
  const materials = (task.materialIds ?? []).flatMap(id => data.materials.filter(item => item.id === id))
  return <>
    <p className="cab-text">{task.body}</p>
    {task.quiz?.length ? <ol className="staff-list" aria-label="Вопросы для очной работы">{task.quiz.map((question, index) => <li key={index}>
      <p>{question.prompt}</p>
      {question.choices?.length ? <ul>{question.choices.map(choice => <li key={choice}>{choice}</li>)}</ul> : null}
    </li>)}</ol> : null}
    {materials.length > 0 && <><h3>Учебные материалы</h3><ul className="staff-list">{materials.map(item =>
      <li key={item.id}><Link className="text-link" to={'/cabinet/' + data.actor.role + '/library/' + encodeURIComponent(item.id)}>{item.title}</Link></li>)}</ul></>}
    {materials.length < (task.materialIds?.length ?? 0) && <Empty>Часть прикреплённых материалов сейчас недоступна.</Empty>}
  </>
}

function StudentHomework({ data }: { data: View }) {
  const [params, setParams] = useSearchParams()
  const filter = homeworkFilter(params.get('status'))
  const taskId = params.get('task')
  useOpenRow('homework-', taskId)
  const assignments = studentHomework(data, filter, taskId)
  return <Panel title="Мои задания">
    <p className="cab-muted">Выполните работу к указанному сроку и покажите её преподавателю на занятии.</p>
    <label className="cab-field student-task-filter">Период
      <select value={filter} onChange={event => setParams(event.target.value === 'all' ? {} : { status: event.target.value })}>
        {Object.entries(homeworkFilters).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select>
    </label>
    {taskId && !assignments.some(item => item.task.id === taskId) && <Empty>Задание по этой ссылке недоступно.</Empty>}
    {assignments.map(({ task, answer, overdue }) => <details className="cab-item" key={task.id} id={'homework-' + task.id}>
      <summary><strong>{task.title}</strong><span>{submissionStatuses[answer?.status ?? 'submitted']}</span>
        <span className={overdue ? 'student-task-overdue' : undefined}>
          {overdue ? 'Срок прошёл · ' : 'До '}<time dateTime={task.dueAt}>{formatDate(task.dueAt)}</time>
        </span>
      </summary>
      <div className="cab-detail"><HomeworkContent task={task} data={data} />
        {answer && <ReviewFeedback answer={answer} />}
      </div>
    </details>)}
    {!assignments.length && !taskId && <Empty>Заданий за этот период нет.</Empty>}
  </Panel>
}

function StaffHomework({ data, run }: { data: View; run: Run }) {
  const [params] = useSearchParams()
  const [deletedTitle, setDeletedTitle] = useState('')
  const template = data.homework.find(item => item.id === params.get('template') && item.authorId === data.actor.id)
  const taskId = params.get('task') ?? data.submissions.find(item => item.id === params.get('answer'))?.homeworkId ?? null
  useOpenRow('homework-', taskId)
  const assignmentKey = template?.id ?? 'new'
  useOpenRow('homework-form-', params.get('new'), assignmentKey)
  return <>
    {data.groups.length > 0 && <details id="homework-form-1" className="staff-creation"><summary>Назначить домашнее задание</summary>
      <HomeworkEditor key={assignmentKey} data={data} run={run} template={template} />
    </details>}
    <Panel title="Назначенные задания">
      {deletedTitle && <p className="cab-success" role="status">Задание «{deletedTitle}» удалено.</p>}
      {data.homework.length ? data.homework.map(task => <details className="cab-item" key={task.id} id={'homework-' + task.id}>
        <summary><strong>{task.title}</strong><span>До {formatDate(task.dueAt)} · {groupName(data, task.groupId)}</span></summary>
        <div className="cab-detail">
          <HomeworkContent task={task} data={data} />
          <p className="cab-muted">{task.studentId ? 'Для ученика · ' + userName(data, task.studentId) : 'Для всей группы'}</p>
          {task.authorId === data.actor.id && <>
            <Link className="text-link" to={'?new=1&template=' + encodeURIComponent(task.id)}>Использовать как шаблон</Link>
            <details className="cab-item"><summary>Редактировать задание</summary>
              <HomeworkEditor data={data} run={run} task={task} />
            </details>
            <details className="cab-item"><summary>Удалить задание</summary>
              <ActionForm run={run} button="Подтвердить удаление" onSaved={() => setDeletedTitle(task.title)}
                command={() => ({ type: 'homework-delete', id: task.id, expectedRevision: task.revision ?? 1 })}>
                <p>Задание исчезнет из дневника. Его записи сохранятся в резервных копиях.</p>
              </ActionForm>
            </details>
          </>}
          <OfflineResults data={data} task={task} run={run} />
        </div>
      </details>) : <Empty>Заданий пока нет.</Empty>}
    </Panel>
  </>
}

function HomeworkEditor({ data, run, task, template }: { data: View; run: Run; task?: View['homework'][number]; template?: View['homework'][number] }) {
  const [savedRevision, setSavedRevision] = useState<number>()
  const revision = task?.revision ?? 1
  const initial = task ?? template
  const [group, setGroup] = useState(initial?.groupId ?? data.groups[0]?.id ?? '')
  const materials = data.materials.filter(item => item.groupId === group && (!item.lessonId
    || data.lessons.some(lesson => lesson.id === item.lessonId && lesson.status !== 'cancelled' && lesson.status !== 'draft')
    || task?.materialIds?.includes(item.id)))
  return <>
    {task && savedRevision === revision && <p className="cab-success" role="status">Задание обновлено.</p>}
    <ActionForm key={revision} run={run} clear={!task} onSaved={() => { if (task) setSavedRevision(revision + 1) }}
      button={task ? 'Сохранить задание' : 'Назначить задание'}
    command={form => ({
      type: 'homework', groupId: group, id: task?.id, expectedRevision: task ? task.revision ?? 1 : undefined,
      studentId: valueOf(form, 'recipient') || undefined, materialIds: form.getAll('materials').map(String),
      title: valueOf(form, 'title'), body: valueOf(form, 'body'),
      dueAt: inputDate(valueOf(form, 'due')), lessonId: valueOf(form, 'lesson') || undefined,
    })}>
    {!task && <>
      <label className="cab-field">Группа<select value={group} onChange={event => setGroup(event.target.value)} required>
        {data.groups.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
      </select></label>
      <SelectField key={group} name="recipient" label="Получатель" optional="Вся группа"
        options={groupStudents(data, group).map(student => [student.id, student.name])} />
    </>}
    <TextField name="title" label="Тема задания" initial={initial?.title} />
    <TextField name="body" label="Инструкции" initial={initial?.body} multiline />
    <TextField name="due" label="Срок выполнения (Казахстан)" type="datetime-local" initial={task && localDate(task.dueAt)} />
    <LessonSelect data={data} groupId={group} initial={task?.lessonId} />
    {materials.length > 0 && <fieldset className="quiz-question director-checks" key={group}><legend>Учебные материалы</legend>
      {materials.map(item => <label key={item.id}>
        <input type="checkbox" name="materials" value={item.id} defaultChecked={initial?.materialIds?.includes(item.id)} /> {item.title}
      </label>)}
    </fieldset>}
  </ActionForm></>
}

export function AttendancePage({ data, run }: { data: View; run: Run }) {
  const [params, setParams] = useSearchParams()
  const groupFilterId = useId()
  const manager = data.actor.role === 'manager'
  const group = params.get('group') ?? ''
  const lessons = data.lessons
    .filter(item => (item.status === 'completed' || item.status === 'scheduled')
      && (manager ? !group || item.groupId === group : data.groups.some(candidate => candidate.id === item.groupId)))
    .sort((a, b) => b.startsAt.localeCompare(a.startsAt))

  const today = localDay()
  const watch = manager ? repeatedAbsences(data, shiftDay(today, -29), today, group) : []
  return <>
    {manager && <Panel title="Повторные пропуски">
      <p className="cab-muted">Два и больше отмеченных пропусков за последние 30 дней.</p>
      {watch.length ? <ul className="org-lines">{watch.map(item => <li key={item.studentId}>
        <div><Link className="org-link" to={'/cabinet/manager/students?student=' + encodeURIComponent(item.studentId)}>{userName(data, item.studentId)}</Link>
          <small>Последний · {formatDate(item.latest)}</small></div><strong>Пропусков · {item.count}</strong>
      </li>)}</ul> : <Empty>Повторных пропусков по этим условиям нет.</Empty>}
    </Panel>}
    <Panel title="Журнал занятий">
    {manager && <div className="cab-filter">
      <div className="cab-field"><label htmlFor={groupFilterId}>Группа</label>
        <select id={groupFilterId} value={group} onChange={event => setParams(event.target.value ? { group: event.target.value } : {}, { replace: true })}>
          <option value="">Все группы</option>
          {groupOptions(data).map(([id, title]) => <option key={id} value={id}>{title}</option>)}
        </select>
      </div>
    </div>}
    {lessons.length ? lessons.map(lesson => {
      const members = data.attendanceRosters?.[lesson.id] ?? []
      return <details className="cab-item" key={lesson.id}>
        <summary><strong>{lesson.title}</strong> <span>{formatDate(lesson.startsAt)} · {groupName(data, lesson.groupId)}</span></summary>
        <div className="cab-detail">
          {manager ? <AttendanceSummary data={data} lesson={lesson} /> : members.length ? <ActionForm run={run} button="Сохранить посещаемость"
            command={form => ({ type: 'attendance', lessonId: lesson.id, marks: members.flatMap(({ id }) => {
              const status = valueOf(form, id)
              return isAttendanceMark(status) ? [{ studentId: id, status }] : []
            }) })}>
            {members.map(({ id, name }) => <SelectField key={id} name={id} label={name} optional="Без изменений"
              initial={data.attendance.find(mark => mark.lessonId === lesson.id && mark.studentId === id)?.status}
              options={Object.entries(attendanceStatuses)} />)}
          </ActionForm> : <Empty>В группе пока нет учеников.</Empty>}
        </div>
      </details>
    }) : <Empty>Опубликованных занятий пока нет.</Empty>}
    </Panel>
  </>
}

function AttendanceSummary({ data, lesson }: { data: View; lesson: Lesson }) {
  const marks = data.attendance.filter(item => item.lessonId === lesson.id)
  if (!marks.length) return <Empty>Отметок пока нет.</Empty>
  return <ul className="staff-list" aria-label="Отметки учеников">
    {marks.map(mark => <li className="staff-event" key={mark.studentId}>
      <strong>{userName(data, mark.studentId)}</strong>
      <span>{attendanceStatuses[mark.status]}</span>
    </li>)}
  </ul>
}

export function Announcements({ data, run }: { data: View; run: Run }) {
  const manager = data.actor.role === 'manager'
  const canPublish = manager || (data.actor.role === 'teacher' && data.groups.length > 0)
  const audiences = groupOptions(data)
  if (manager) {
    if (data.groups.length) audiences.unshift(['groups', 'Несколько групп'])
    audiences.unshift(['branch', 'Весь филиал'])
  }
  return <>
    {data.actor.role === 'student' && <StudentReminders data={data} />}
    {canPublish && <details className="staff-creation"><summary>Новое объявление</summary>
      <ActionForm run={run} clear button="Опубликовать объявление" command={form => {
        const groupId = valueOf(form, 'group')
        if (!groupId) throw new Error('Выберите получателей объявления.')
        const message = { type: 'announcement' as const, title: valueOf(form, 'title'), body: valueOf(form, 'body') }
        if (manager && groupId === 'branch') return { ...message, audience: 'branch' }
        if (manager && groupId === 'groups') return { ...message, groupIds: form.getAll('groupIds').map(String) }
        return { ...message, groupId }
      }}>
        <SelectField name="group" label={manager ? 'Получатели объявления' : 'Группа получателей'} options={audiences}
          optional={manager ? 'Выберите получателей' : undefined} />
        {manager && <fieldset className="quiz-question announcement-groups"><legend>Группы получателей</legend>
          {data.groups.map(group => <label key={group.id}><input type="checkbox" name="groupIds" value={group.id} /> {group.title}</label>)}
        </fieldset>}
        <TextField name="title" label="Заголовок объявления" />
        <TextField name="body" label="Текст объявления" multiline />
      </ActionForm>
    </details>}
    <Panel title={manager ? 'Объявления филиала' : 'Объявления'}>
      {data.announcements.length ? data.announcements.map(item => <article className="cab-record" key={item.id}>
        <h3>{item.title}</h3><p className="cab-text">{item.body}</p>
        <p className="cab-muted">{formatDate(item.createdAt)} · {item.organisation ? 'Все филиалы' : item.groupId ? groupName(data, item.groupId) : item.groupIds
          ? data.groups.filter(group => item.groupIds?.includes(group.id)).map(group => group.title).join(', ') : 'Весь филиал'}</p>
        {item.lessonId && <Link className="text-link" to={'/cabinet/' + data.actor.role + '/schedule?lesson=' + encodeURIComponent(item.lessonId)}>Открыть занятие</Link>}
      </article>) : <Empty>Объявлений пока нет.</Empty>}
    </Panel>
  </>
}


function StudentReminders({ data }: { data: View }) {
  const today = localDay()
  const through = shiftDay(today, 7)
  const policy = data.notifications ?? defaultNotifications
  const next = policy.lessons ? upcoming(data).filter(lesson => localDay(lesson.startsAt) <= through) : []
  const payments = policy.billing ? (data.billingPeriods ?? []).filter(period => period.dueOn <= through)
    .map(period => ({ period, ...periodBalance(period, data.payments ?? [], today) })).filter(item => item.balance > 0) : []
  const assignments = studentHomework(data, 'upcoming', null).filter(({ task, answer }) =>
    (!answer || answer.status === 'revise') && localDay(task.dueAt) <= through)
  const tasks = new Map(data.homework.map(task => [task.id, task]))
  const results = homeworkResults(data.submissions)
    .filter(item => localDay(item.reviewedAt ?? item.updatedAt) >= shiftDay(today, -6))
    .sort((a, b) => (b.reviewedAt ?? b.updatedAt).localeCompare(a.reviewedAt ?? a.updatedAt))
    .slice(0, 5)
  if (!next.length && !payments.length && !assignments.length && !results.length) return null
  return <Panel title="Напоминания">
    <ul className="org-lines">
      {next.map(lesson => <li key={lesson.id}><div>
        <Link className="org-link" to={'/cabinet/student/schedule?lesson=' + encodeURIComponent(lesson.id)}>{lesson.title}</Link>
        <small>{policy.lessonLabel} · {formatDate(lesson.startsAt)}</small></div></li>)}
      {assignments.map(({ task }) => <li key={task.id}><div>
        <Link className="org-link" to={'/cabinet/student/homework?task=' + encodeURIComponent(task.id)}>{task.title}</Link>
        <small>Домашнее задание · до {formatDate(task.dueAt)}</small></div></li>)}
      {results.map(item => <li key={item.id}><div>
        <Link className="org-link" to={'/cabinet/student/homework?task=' + encodeURIComponent(item.homeworkId)}>{tasks.get(item.homeworkId)?.title}</Link>
        <small>Результат проверки · {submissionStatuses[item.status]}</small></div></li>)}
      {payments.map(({ period, status, balance }) => <li key={period.id}><div>
        <Link className="org-link" to="/cabinet/student/profile">{status === 'overdue' ? policy.overdueLabel : policy.dueLabel}</Link>
        <small>До {dayLabel(period.dueOn)}</small></div><strong>{moneyLabel(balance)}</strong></li>)}
    </ul>
  </Panel>
}
