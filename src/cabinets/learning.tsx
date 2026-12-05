import { useState } from 'react'
import { categories, type Category, type Lesson, type LessonStatus, type Material, type Review, type View } from './model'
import { ActionForm, Empty, Panel, SelectField, TextField, formatDate, groupName, groupOptions, inputDate, lessonStatuses, localDate, submissionStatuses, upcoming, userName, valueOf, type Run } from './ui'

export function Schedule({ data, run, history = false }: { data: View; run: Run; history?: boolean }) {
  const upcomingLessons = upcoming(data)
  const nextIds = new Set(upcomingLessons.map(item => item.id))
  const past = data.lessons.filter(item => !nextIds.has(item.id)).sort((a, b) => b.startsAt.localeCompare(a.startsAt))
  return <>
    {data.actor.role !== 'student' && data.groups.length > 0 && <Panel title="Добавить занятие"><LessonEditor data={data} run={run} /></Panel>}
    {!history && <Panel title="Предстоящие занятия">{upcomingLessons.length
      ? upcomingLessons.map(lesson => <LessonDetails key={lesson.id} lesson={lesson} data={data} run={run} />)
      : <Empty>Предстоящих занятий пока нет.</Empty>}</Panel>}
    <Panel title={data.actor.role === 'student' ? 'Прошедшие и отменённые занятия' : 'История, черновики и отмены'}>
      {past.length ? past.map(lesson => <LessonDetails key={lesson.id} lesson={lesson} data={data} run={run} />) : <Empty>Записей пока нет.</Empty>}
    </Panel>
  </>
}

function LessonEditor({ data, run, lesson }: { data: View; run: Run; lesson?: Lesson }) {
  const options = Object.entries(lessonStatuses).filter(([status]) => status !== 'draft' || !lesson || lesson.status === 'draft')
  return <ActionForm run={run} button={lesson ? 'Сохранить занятие' : 'Создать занятие'} clear={!lesson}
    command={form => ({ type: 'lesson', id: lesson?.id, groupId: lesson?.groupId ?? valueOf(form, 'group'),
      title: valueOf(form, 'title'), body: valueOf(form, 'body'), startsAt: inputDate(valueOf(form, 'starts')),
      status: valueOf(form, 'status') as LessonStatus })}>
    {!lesson && <SelectField name="group" label="Группа" options={groupOptions(data)} />}
    <TextField name="title" label="Тема занятия" initial={lesson?.title} />
    <TextField name="starts" label="Дата и время (Казахстан)" type="datetime-local" initial={lesson ? localDate(lesson.startsAt) : undefined} />
    <SelectField name="status" label="Статус занятия" options={options} initial={lesson?.status ?? 'scheduled'} />
    <TextField name="body" label="Объяснение к уроку" initial={lesson?.body} multiline required={false} />
  </ActionForm>
}

function LessonDetails({ lesson, data, run }: { lesson: Lesson; data: View; run: Run }) {
  const group = data.groups.find(item => item.id === lesson.groupId)
  const linked = data.materials.filter(item => item.lessonId === lesson.id)
  const homework = data.homework.filter(item => item.lessonId === lesson.id)
  return <details className="cab-item">
    <summary><strong>{lesson.title}</strong> <span>{formatDate(lesson.startsAt)} · {lessonStatuses[lesson.status]}</span></summary>
    <div className="cab-detail">
      <p>{group?.title} · {group && userName(data, group.teacherId)}</p>
      {lesson.body && <p className="cab-text">{lesson.body}</p>}
      {linked.map(material => <MaterialItem key={material.id} data={data} material={material} run={run} />)}
      {homework.map(item => <p key={item.id}><strong>Задание · {item.title}</strong> · до {formatDate(item.dueAt)}<br />{item.body}</p>)}
      {data.actor.role !== 'student' && <LessonEditor data={data} run={run} lesson={lesson} />}
    </div>
  </details>
}

export function Library({ data, run }: { data: View; run: Run }) {
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('')
  const [level, setLevel] = useState('')
  const visible = data.materials.filter(material =>
    (!category || material.category === category)
    && (!level || data.groups.some(group => group.id === material.groupId && group.level === level))
    && `${material.title} ${material.body} ${material.category}`.toLowerCase().includes(query.trim().toLowerCase()),
  ).sort((left, right) => right.publishedAt.localeCompare(left.publishedAt))
  const allLevels = [...new Set(data.groups.map(group => group.level))]

  return <>
    {data.actor.role === 'teacher' && data.groups.length > 0 && <Panel title="Новый материал"><MaterialEditor data={data} run={run} /></Panel>}
    <Panel title="Опубликованные материалы">
      <div className="cab-filter">
        <label className="cab-field">Поиск материалов<input type="search" value={query} onChange={event => setQuery(event.target.value)} /></label>
        <label className="cab-field">Категория<select value={category} onChange={event => setCategory(event.target.value)}>
          <option value="">Все категории</option>{categories.map(item => <option key={item}>{item}</option>)}
        </select></label>
        <label className="cab-field">Уровень<select value={level} onChange={event => setLevel(event.target.value)}>
          <option value="">Все уровни</option>{allLevels.map(item => <option key={item}>{item}</option>)}
        </select></label>
      </div>
      {visible.length ? visible.map(material => <MaterialItem key={material.id} data={data} material={material} run={run} />)
        : <Empty>Материалов по этому запросу пока нет.</Empty>}
    </Panel>
  </>
}

function LessonSelect({ data, groupId, initial }: { data: View; groupId: string; initial?: string }) {
  return <SelectField key={groupId} name="lesson" label="Привязать к занятию" optional="Без привязки"
    options={data.lessons.filter(item => item.groupId === groupId && (item.status === 'scheduled' || item.status === 'completed')).map(item => [item.id, item.title])} initial={initial} />
}

function MaterialEditor({ data, run, material, duplicate = false }: { data: View; run: Run; material?: Material; duplicate?: boolean }) {
  const [group, setGroup] = useState(material?.groupId ?? data.groups[0]?.id ?? '')
  return <ActionForm run={run} clear={!material} button={duplicate ? 'Опубликовать копию' : material ? 'Сохранить материал' : 'Опубликовать материал'}
    command={form => ({ type: 'material', id: duplicate ? undefined : material?.id, groupId: group, title: valueOf(form, 'title'), body: valueOf(form, 'body'),
      category: valueOf(form, 'category') as Category, lessonId: valueOf(form, 'lesson') || undefined })}>
    <label className="cab-field">Группа получателей<select value={group} onChange={event => setGroup(event.target.value)} required>
      {data.groups.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
    </select></label>
    <TextField name="title" label="Название материала" initial={material?.title} />
    <SelectField name="category" label="Категория материала" options={categories.map(item => [item, item])} initial={material?.category} />
    <LessonSelect data={data} groupId={group} initial={!duplicate && group === material?.groupId ? material.lessonId : undefined} />
    <TextField name="body" label="Объяснение" initial={material?.body} multiline />
  </ActionForm>
}

function MaterialItem({ data, material, run }: { data: View; material: Material; run: Run }) {
  return <details className="cab-item">
    <summary><strong>{material.title}</strong> <span>{material.category} · {groupName(data, material.groupId)}</span></summary>
    <div className="cab-detail">
      <p className="cab-text">{material.body}</p>
      {data.actor.role === 'student' && material.practice && <Practice data={data} material={material} run={run} />}
      {data.actor.role === 'teacher' && <>
        {material.authorId === data.actor.id && <details className="cab-item">
          <summary>Редактировать материал</summary><div className="cab-detail"><MaterialEditor data={data} material={material} run={run} /></div>
        </details>}
        <details className="cab-item">
          <summary>Опубликовать копию для группы</summary><div className="cab-detail"><MaterialEditor data={data} material={material} run={run} duplicate /></div>
        </details>
      </>}
    </div>
  </details>
}

function Practice({ data, material, run }: { data: View; material: Material; run: Run }) {
  const attempt = data.attempts.find(item => item.materialId === material.id)
  return <div className="cab-practice">
    <p lang="en">The study room opens at nine on weekdays.</p>
    <p><strong>Утверждение</strong> <span lang="en">The study room opens at nine on Sundays.</span></p>
    <ActionForm run={run} button="Проверить ответ"
      command={form => ({ type: 'attempt', materialId: material.id, answer: valueOf(form, 'answer') as 'false' | 'not-given' })}>
      <SelectField label="Ваш ответ" name="answer" optional="Выберите вариант" options={[['false', 'False'], ['not-given', 'Not Given']]} initial={attempt ? (attempt.correct ? 'not-given' : 'false') : undefined} />
    </ActionForm>
    {attempt && <p role="status"><strong>{attempt.correct ? 'Верно.' : 'Правильный ответ — Not Given.'}</strong> В тексте указаны будни. О воскресенье ничего не сказано.</p>}
  </div>
}

export function HomeworkPage({ data, run }: { data: View; run: Run }) {
  const [group, setGroup] = useState(data.groups[0]?.id ?? '')
  return <>
    {data.actor.role === 'teacher' && data.groups.length > 0 && <Panel title="Назначить домашнее задание">
      <ActionForm run={run} clear button="Назначить задание" command={form => ({ type: 'homework', groupId: group,
        title: valueOf(form, 'title'), body: valueOf(form, 'body'), dueAt: inputDate(valueOf(form, 'due')), lessonId: valueOf(form, 'lesson') || undefined })}>
        <label className="cab-field">Группа<select value={group} onChange={event => setGroup(event.target.value)} required>
          {data.groups.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
        </select></label>
        <TextField name="title" label="Название задания" />
        <TextField name="body" label="Условие задания" multiline />
        <TextField name="due" label="Срок сдачи (Казахстан)" type="datetime-local" />
        <LessonSelect data={data} groupId={group} />
      </ActionForm>
    </Panel>}
    <Panel title={data.actor.role === 'student' ? 'Мои задания' : 'Назначенные задания'}>
      {data.homework.length ? data.homework.map(task => {
        const submissions = data.submissions.filter(answer => answer.homeworkId === task.id)
        const own = submissions[0]
        return <details className="cab-item" key={task.id}>
          <summary><strong>{task.title}</strong> <span>До {formatDate(task.dueAt)} · {data.actor.role === 'student' ? (own ? submissionStatuses[own.status] : 'К выполнению') : groupName(data, task.groupId)}</span></summary>
          <div className="cab-detail">
            <p className="cab-text">{task.body}</p>
            {data.actor.role === 'student' ? <>
              {own?.feedback && <p className="cab-text"><strong>Комментарий преподавателя</strong><br />{own.feedback}</p>}
              {own?.status === 'accepted' ? <p className="cab-text">Принятый ответ · {own.body}</p>
                : <ActionForm run={run} button={own ? 'Обновить ответ' : 'Отправить ответ'}
                  command={form => ({ type: 'submit', homeworkId: task.id, body: valueOf(form, 'answer') })}>
                  <TextField name="answer" label="Текст ответа" initial={own?.body} multiline />
                </ActionForm>}
            </> : submissions.length ? submissions.map(answer => <div className="cab-review" key={answer.id}>
              <h3>{userName(data, answer.studentId)} · {submissionStatuses[answer.status]}</h3>
              <p className="cab-text">{answer.body}</p>
              {answer.status === 'submitted' ? <ActionForm run={run} button="Сохранить проверку"
                command={form => ({ type: 'review', submissionId: answer.id, feedback: valueOf(form, 'feedback'), result: valueOf(form, 'result') as Review })}>
                <TextField name="feedback" label="Комментарий преподавателя" multiline />
                <SelectField name="result" label="Результат проверки" options={[['accepted', 'Принято'], ['revise', 'Нужна доработка']]} />
              </ActionForm> : <p className="cab-text">{answer.feedback}</p>}
            </div>) : <Empty>Ответов пока нет.</Empty>}
          </div>
        </details>
      }) : <Empty>Заданий пока нет.</Empty>}
    </Panel>
  </>
}

export function AttendancePage({ data, run }: { data: View; run: Run }) {
  const lessons = data.lessons.filter(item => item.status === 'completed' || item.status === 'scheduled')
  return <Panel title="Журнал занятий">
    {lessons.length ? lessons.map(lesson => {
      const members = data.enrollments.filter(item => item.groupId === lesson.groupId && !item.endedAt)
      return <details className="cab-item" key={lesson.id}>
        <summary><strong>{lesson.title}</strong> <span>{formatDate(lesson.startsAt)} · {groupName(data, lesson.groupId)}</span></summary>
        <div className="cab-detail">
          {members.length ? <ActionForm run={run} button="Сохранить посещаемость"
            command={form => ({ type: 'attendance', lessonId: lesson.id, marks: members.flatMap(({ studentId }) => {
              const status = valueOf(form, studentId)
              return status === 'present' || status === 'absent' ? [{ studentId, status }] : []
            }) })}>
            {members.map(({ studentId }) => <SelectField key={studentId} name={studentId} label={userName(data, studentId)} optional="Без изменений"
              initial={data.attendance.find(mark => mark.lessonId === lesson.id && mark.studentId === studentId)?.status}
              options={[['present', 'Присутствовал'], ['absent', 'Отсутствовал']]} />)}
          </ActionForm> : <Empty>В группе пока нет учеников.</Empty>}
        </div>
      </details>
    }) : <Empty>Опубликованных занятий пока нет.</Empty>}
  </Panel>
}

export function Announcements({ data, run }: { data: View; run: Run }) {
  return <>
    {data.actor.role === 'teacher' && data.groups.length > 0 && <Panel title="Новое объявление">
      <ActionForm run={run} clear button="Опубликовать объявление" command={form => ({ type: 'announcement', groupId: valueOf(form, 'group'), title: valueOf(form, 'title'), body: valueOf(form, 'body') })}>
        <SelectField name="group" label="Группа получателей" options={groupOptions(data)} />
        <TextField name="title" label="Заголовок объявления" />
        <TextField name="body" label="Текст объявления" multiline />
      </ActionForm>
    </Panel>}
    <Panel title="Объявления группы">
      {data.announcements.length ? data.announcements.map(item => <article className="cab-record" key={item.id}>
        <h3>{item.title}</h3><p className="cab-text">{item.body}</p><p className="cab-muted">{formatDate(item.createdAt)} · {groupName(data, item.groupId)}</p>
      </article>) : <Empty>Объявлений пока нет.</Empty>}
    </Panel>
  </>
}
