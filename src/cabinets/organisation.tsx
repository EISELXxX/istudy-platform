import { homeworkResults } from './homework-results'
import { Link, useSearchParams } from 'react-router'
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { CertificatePreview, StudentCertificates } from './Certificates'
import { effectiveTeacher, lessonDuration } from './schedule-policy'
import { teacherStudentRecord, walletBalance } from './access'
import { archiveReasons, attendanceStatuses, defaultGroupLevels, demoCoinRules, studentStatuses, type ArchiveReason, type Command, type Group, type Level, type Reward, type StudentStatus, type User, type View } from './model'
import { WorkshopIcon } from './WorkshopIcon'
import { ActionForm, Empty, Panel, SelectField, TextField, formatDate, groupOptions, submissionStatuses, upcoming, userName, valueOf, type Run } from './ui'
import { TeacherGroupTools } from './TeacherGroupTools'
import './organisation.css'

const studentsIn = (data: View) => data.users.filter(user => user.role === 'student')
const teachersIn = (data: View) => data.users.filter(user => user.role === 'teacher')
const enrollmentFor = (data: View, id: string) => data.enrollments.find(item => item.studentId === id && !item.endedAt)
const groupFor = (data: View, id: string) => data.groups.find(group => group.id === enrollmentFor(data, id)?.groupId)
const signed = (value: number) => (value > 0 ? '+' : '−') + Math.abs(value).toLocaleString('ru-KZ')

function Fold({ title, children, icon }: { title: string; children: ReactNode; icon?: string }) {
  return <details className="org-fold">
    <summary>{icon && <WorkshopIcon name={icon} />}{title}</summary>
    <div className="org-fold-body">{children}</div>
  </details>
}

function Status({ value = 'active' }: { value?: StudentStatus }) {
  return <span className={'org-status ' + (value === 'active' ? 'org-active' : value === 'archived' ? 'org-archived' : 'org-paused')}>{studentStatuses[value]}</span>
}

function rosterGroup(data: View, student: User) {
  if (student.status !== 'archived') return groupFor(data, student.id)
  const last = data.enrollments.filter(entry => entry.studentId === student.id)
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt))[0]
  return data.groups.find(group => group.id === last?.groupId)
}

export function GroupsPage({ data, run }: { data: View; run: Run }) {
  const manager = data.actor.role === 'manager'
  const [params] = useSearchParams()
  const studentId = params.get('student')
  if (data.actor.role === 'teacher' && studentId) {
    const record = teacherStudentRecord(data, studentId)
    const group = record?.enrollments.find(entry => !entry.endedAt)?.groupId
    const back = '/cabinet/teacher/groups' + (group ? '?group=' + encodeURIComponent(group) : '')
    return <>
      <Link className="text-link" to={back}>← К списку группы</Link>
      {record ? <TeacherStudentProfile data={data} run={run} record={record} />
        : <Panel title="Карточка ученика"><Empty>Ученик недоступен в ваших группах.</Empty></Panel>}
    </>
  }
  const toolsGroup = !manager ? params.get('tools') : null
  if (toolsGroup) return <TeacherGroupTools data={data} run={run} groupId={toolsGroup} />
  return <>
    <Panel title={data.branches[0]?.title ?? 'Учебные группы'}>
      <div className="org-groups">
        {data.groups.length ? data.groups.map(group => {
          const roster = studentsIn(data).filter(student => enrollmentFor(data, student.id)?.groupId === group.id)
          return <details className="org-group" key={group.id} open={params.get('group') === group.id || undefined}>
            <summary><span className="org-level">{group.level}</span>
              <span className="org-group-name"><strong>{group.title}</strong><small>{userName(data, group.teacherId)}</small></span>
              <span className="org-count">Учеников · {roster.length}</span></summary>
            <div className="org-group-body">
              {!manager && <div className="mat-actions">
                <Link className="text-link" to={'/cabinet/teacher/library/new?group=' + encodeURIComponent(group.id)}>Новый материал для группы</Link>
                <Link className="text-link" to={'?tools=' + encodeURIComponent(group.id)}>Программа и отчёт</Link>
              </div>}
              {roster.length ? <ul className="org-lines">{roster.map(student => <li key={student.id}>
                <div>{manager ? <Link className="org-link" to={'/cabinet/manager/students?student=' + encodeURIComponent(student.id)}>{student.name}</Link> : <Link className="org-link" to={'/cabinet/teacher/groups?student=' + encodeURIComponent(student.id)}>{student.name}</Link>}
                  <small>{student.status === 'active' ? 'Учится' : 'На паузе'}</small></div>
                <span>{walletBalance(data, student.id)} iCoins</span>
              </li>)}</ul> : <Empty>В группе пока нет учеников.</Empty>}
              {manager && <Fold title="Изменить группу"><GroupEditor data={data} run={run} group={group} /></Fold>}
            </div>
          </details>
        }) : <Empty>Учебных групп пока нет.</Empty>}
      </div>
    </Panel>
    {manager && <Fold title="Новая учебная группа" icon="groups"><GroupEditor data={data} run={run} /></Fold>}
  </>
}

function TeacherStudentProfile({ data, run, record }: {
  data: View; run: Run; record: NonNullable<ReturnType<typeof teacherStudentRecord>>
}) {
  const { student, enrollments, attendance } = record
  const submissions = homeworkResults(record.submissions)
  const note = data.teacherNotes?.find(item => item.studentId === student.id)
  return <>
    <Panel title={student.name}>
      <Status value={student.status} />
      <h3>История обучения</h3>
      <ul className="org-lines">{enrollments.map(entry => <li key={entry.groupId + entry.startedAt}>
        <strong>{data.groups.find(group => group.id === entry.groupId)?.title}</strong>
        <span>{formatDate(entry.startedAt)} — {entry.endedAt ? formatDate(entry.endedAt) : 'по настоящее время'}</span>
      </li>)}</ul>
    </Panel>
    <Panel title="Посещаемость">
      {attendance.length ? <ul className="org-lines">{attendance.map(mark => {
        const lesson = data.lessons.find(item => item.id === mark.lessonId)!
        return <li key={lesson.id}><div><strong>{lesson.title}</strong><small>{formatDate(lesson.startsAt)}</small></div>
          <span>{attendanceStatuses[mark.status]}</span></li>
      })}</ul> : <Empty>Отметок пока нет.</Empty>}
    </Panel>
    <Panel title="Домашние работы">
      {submissions.length ? <ul className="org-lines">{submissions.map(answer => {
        const task = data.homework.find(item => item.id === answer.homeworkId)!
        return <li key={answer.id}><div><strong>{task.title}</strong><small>{formatDate(answer.updatedAt)}</small></div>
          <span>{submissionStatuses[answer.status]}{answer.score !== undefined ? ' · ' + answer.score + ' из 100' : ''}</span></li>
      })}</ul> : <Empty>Сданных работ пока нет.</Empty>}
    </Panel>
    <Panel title="Личная заметка">
      <p className="cab-muted">Доступна только вам. Чтобы удалить заметку, очистите поле и сохраните.</p>
      <ActionForm run={run} button="Сохранить заметку"
        command={form => ({ type: 'teacher-note', studentId: student.id, body: valueOf(form, 'note') })}>
        <TextField key={student.id} name="note" label="Заметка об ученике" initial={note?.body} multiline required={false} />
      </ActionForm>
    </Panel>
  </>
}

function GroupEditor({ data, run, group }: { data: View; run: Run; group?: Group }) {
  const configured = data.levelPolicy?.levels ?? defaultGroupLevels
  const allLevels = [...new Set<Level>(group ? [...configured, group.level] : configured)]
  const teachers = teachersIn(data).filter(user => !user.disabled || user.id === group?.teacherId)
  return <ActionForm run={run} clear={!group} button={group ? 'Сохранить группу' : 'Создать группу'} command={form => ({
    type: 'group', id: group?.id, title: valueOf(form, 'title'), teacherId: valueOf(form, 'teacher'), courseId: valueOf(form, 'course'), level: valueOf(form, 'level') as Level,
  })}>
    <TextField name="title" label="Название группы" initial={group?.title} />
    <SelectField name="teacher" label="Преподаватель" options={teachers.map(user => [user.id, user.name])} initial={group?.teacherId} />
    <SelectField name="course" label="Курс" options={data.courses.map(item => [item.id, item.title])} initial={group?.courseId} />
    <SelectField name="level" label="Уровень" options={allLevels.map(item => [item, item])}
      initial={group?.level ?? (allLevels.includes('B1') ? 'B1' : allLevels[0])} />
    {data.levelPolicy?.guidance && <p className="cab-muted director-copy">{data.levelPolicy.guidance}</p>}
  </ActionForm>
}

export function StudentsPage({ data, run }: { data: View; run: Run }) {
  const [params, setParams] = useSearchParams()
  const query = params.get('q') ?? ''
  const status = params.get('status') ?? ''
  const group = params.get('group') ?? ''
  const course = params.get('course') ?? ''
  function change(key: string, value: string) {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true })
  }
  const students = studentsIn(data)
  const student = students.find(user => user.id === params.get('student'))
  const visible = students.filter(item => item.name.toLowerCase().includes(query.trim().toLowerCase())
    && (!status || item.status === status)
    && (!group || rosterGroup(data, item)?.id === group)
    && (!course || rosterGroup(data, item)?.courseId === course))

  if (student) {
    const certificateId = params.get('certificate')
    if (certificateId) {
      const back = new URLSearchParams(params)
      back.delete('certificate')
      return <CertificatePreview certificate={data.certificates?.find(item => item.id === certificateId && item.studentId === student.id)}
        back={'?' + back.toString()} />
    }
    const origin = new URLSearchParams(params)
    origin.delete('student')
    const enrolled = rosterGroup(data, student)
    const history = data.enrollments.filter(entry => entry.studentId === student.id).sort((a, b) => b.startedAt.localeCompare(a.startedAt))
    return <>
      <Link className="text-link org-back" to={{ search: origin.toString() }}>← К списку учеников</Link>
      <Panel title={student.name}>
        <Status value={student.status} />
        <dl className="org-facts">
          <div><dt>{student.status === 'archived' ? 'Последняя группа' : 'Группа'}</dt><dd>{enrolled?.title ?? 'Без группы'}</dd></div>
          {enrolled && <div><dt>Преподаватель</dt><dd>{userName(data, enrolled.teacherId)}</dd></div>}
          <div><dt>Баланс</dt><dd>{walletBalance(data, student.id)} iCoins</dd></div>
        </dl>
        <Link className="text-link" to={'/cabinet/manager/billing?student=' + encodeURIComponent(student.id)}>Периоды обучения и оплата</Link>
      </Panel>
      <Fold title="Изменить профиль" icon="profile"><StudentEditor key={student.id} data={data} run={run} student={student} /></Fold>
      <Panel title="История зачислений">
        {history.length ? <ul className="org-lines">{history.map(entry => <li key={entry.groupId + entry.startedAt}>
          <strong>{data.groups.find(item => item.id === entry.groupId)?.title ?? 'Группа'}</strong>
          <span>{formatDate(entry.startedAt)} — {entry.endedAt ? formatDate(entry.endedAt) : 'сейчас'}{entry.endReason && ' · ' + (entry.endReason === 'transfer' ? 'Перевод' : archiveReasons[entry.endReason])}</span>
        </li>)}</ul> : <Empty>Зачислений пока нет.</Empty>}
      </Panel>
      <StudentCertificates data={data} studentId={student.id} enrollments={history} run={run} />
    </>
  }
  return <>
    <Panel title={data.branches[0]?.title ?? 'Ученики филиала'}>
      <div className="cab-filter org-filter">
        <label className="cab-field">Поиск ученика<input type="search" placeholder="Имя или фамилия" value={query} onChange={event => change('q', event.target.value)} /></label>
        <label className="cab-field">Статус<select value={status} onChange={event => change('status', event.target.value)}>
          <option value="">Все статусы</option>{Object.entries(studentStatuses).map(([value, title]) => <option key={value} value={value}>{title}</option>)}
        </select></label>
        <label className="cab-field">Группа<select value={group} onChange={event => change('group', event.target.value)}>
          <option value="">Все группы</option>{data.groups.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
        </select></label>
        <label className="cab-field">Курс<select value={course} onChange={event => change('course', event.target.value)}>
          <option value="">Все курсы</option>{data.courses.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
        </select></label>
      </div>
      <p className="org-result" role="status">Учеников в списке · {visible.length}</p>
      {visible.length ? <table className="org-table org-roster"><caption className="sr-only">Ученики филиала, группы, статус и баланс</caption>
        <thead><tr><th scope="col">Ученик</th><th scope="col">Группа</th><th scope="col">Статус</th><th scope="col">iCoins</th></tr></thead>
        <tbody>{visible.map(user => {
          const profile = new URLSearchParams(params)
          profile.set('student', user.id)
          return <tr key={user.id}><th scope="row"><Link className="org-link" to={{ search: profile.toString() }}>{user.name}</Link></th>
            <td>{rosterGroup(data, user)?.title ?? 'Без группы'}</td><td><Status value={user.status} /></td>
            <td className="org-amount">{walletBalance(data, user.id)}<span className="org-mobile-label"> iCoins</span></td></tr>
        })}</tbody>
      </table> : <Empty>По выбранным условиям учеников нет.</Empty>}
    </Panel>
    <Fold title="Добавить демоученика" icon="profile"><StudentEditor data={data} run={run} /></Fold>
  </>
}

function StudentEditor({ data, run, student }: { data: View; run: Run; student?: User }) {
  return <ActionForm run={run} clear={!student} button={student ? 'Сохранить профиль' : 'Добавить ученика'} command={form => ({
    type: 'student', id: student?.id, name: valueOf(form, 'name'), status: valueOf(form, 'status') as StudentStatus, groupId: valueOf(form, 'group') || undefined,
    archiveReason: valueOf(form, 'archiveReason') as ArchiveReason || undefined,
  })}>
    <TextField name="name" label="Вымышленное имя ученика" initial={student?.name} />
    <SelectField name="status" label="Статус обучения" options={Object.entries(studentStatuses).filter(([value]) => student || value !== 'archived')} initial={student?.status} />
    {student && <p className="cab-muted">Статус «В архиве» закрывает текущее зачисление. История обучения сохранится.</p>}
    {student && student.status !== 'archived' && enrollmentFor(data, student.id) && <div className="org-archive-reason">
      <SelectField name="archiveReason" label="Причина архивации" optional="Без уточнения"
        options={Object.entries(archiveReasons)} />
    </div>}
    <SelectField name="group" label="Учебная группа" optional="Без группы" options={groupOptions(data)} initial={student && enrollmentFor(data, student.id)?.groupId} />
  </ActionForm>
}

export function TeachersPage({ data }: { data: View }) {
  const teachers = teachersIn(data)
  return <Panel title={data.branches[0]?.title ?? 'Преподаватели филиала'}>
    {teachers.length ? teachers.map(teacher => {
      const groups = data.groups.filter(group => group.teacherId === teacher.id)
      const lessons = upcoming(data).filter(lesson => effectiveTeacher(lesson, data.groups.find(group => group.id === lesson.groupId)) === teacher.id)
      const total = lessons.reduce((minutes, lesson) => minutes + lessonDuration(lesson), 0)
      return <details className="org-group" key={teacher.id}>
        <summary><WorkshopIcon name="profile" /><span className="org-group-name"><strong>{teacher.name}</strong><small>{groups.map(group => group.title).join(' · ') || 'Группы пока не назначены'}</small></span><span className="org-count">Групп · {groups.length}</span></summary>
        <div className="org-group-body">
          <p className="cab-muted">Предстоящая нагрузка · {lessons.length} занятий · {total} мин</p>
          {lessons.length ? <ul className="org-lines">{lessons.map(lesson => <li key={lesson.id}><Link className="org-link" to={'/cabinet/manager/schedule?lesson=' + encodeURIComponent(lesson.id)}>{lesson.title}</Link><span>{formatDate(lesson.startsAt)}{lesson.substituteId ? ' · замена' : ''}</span></li>)}</ul>
            : <Empty>Предстоящих занятий нет.</Empty>}
        </div>
      </details>
    }) : <Empty>Преподавателей пока нет.</Empty>}
  </Panel>
}

type Movement = Extract<Command, { type: 'coin' | 'redeem' }>

function MovementForm({ data, run, redeem = false }: { data: View; run: Run; redeem?: boolean }) {
  const [draft, setDraft] = useState<Movement>()
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const busy = useRef(false)
  const fields = useRef<HTMLFormElement>(null)
  const confirmation = useRef<HTMLHeadingElement>(null)
  const submit = useRef<HTMLButtonElement>(null)
  const rules = data.coinRules ?? { ...demoCoinRules, guidance: '' }
  const studentOptions = studentsIn(data).map(user => [user.id, `${user.name} · ${walletBalance(data, user.id)} iCoins`] as const)
  useEffect(() => { if (draft) confirmation.current?.focus() }, [draft])
  const reward = draft?.type === 'redeem' ? data.rewards.find(item => item.id === draft.rewardId) : undefined
  const delta = draft?.type === 'coin' ? draft.delta : -(draft?.expectedPrice ?? 0)
  const reason = draft?.type === 'coin' ? draft.reason : reward?.title
  function prepare(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const id = crypto.randomUUID()
    const studentId = valueOf(form, 'student')
    setMessage('')
    setError('')
    const selectedReward = data.rewards.find(item => item.active !== false && item.id === valueOf(form, 'reward'))
    if (redeem && !selectedReward) {
      setError('Награда недоступна. Выберите другую.')
      return
    }
    setDraft(redeem && selectedReward ? { type: 'redeem', id, studentId, rewardId: selectedReward.id, expectedPrice: selectedReward.price }
      : { type: 'coin', id, studentId, delta: Number(valueOf(form, 'amount')) * (valueOf(form, 'operation') === 'debit' ? -1 : 1), reason: valueOf(form, 'reason').trim() })
  }
  function close() {
    setDraft(undefined)
    setError('')
    requestAnimationFrame(() => submit.current?.focus())
  }
  async function confirm() {
    if (!draft || busy.current) return
    busy.current = true
    setSaving(true)
    setError('')
    try {
      const updated = await run(draft)
      const balance = walletBalance(updated, draft.studentId)
      setMessage(`Операция проведена. ${userName(updated, draft.studentId)} · баланс ${balance} iCoins.`)
      fields.current?.reset()
      close()
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Не удалось сохранить операцию. Попробуйте снова.')
    } finally {
      busy.current = false
      setSaving(false)
    }
  }
  return <>
    <form ref={fields} className="cab-form" hidden={Boolean(draft)} onSubmit={prepare}>
      {!redeem && <p className="cab-muted director-copy">Рекомендуемые начисления · домашняя работа +{rules.homeworkAward}, посещение +{rules.attendanceAward}. {rules.guidance}</p>}
      <SelectField name="student" label={redeem ? 'Ученик для обмена' : 'Ученик'} options={studentOptions} />
      {redeem ? <SelectField name="reward" label="Награда" options={data.rewards.filter(item => item.active !== false).map(item => [item.id, `${item.title} · ${item.price} iCoins`])} /> : <>
        {data.actor.role === 'manager' && <SelectField name="operation" label="Вид операции" options={[['credit', 'Начисление'], ['debit', 'Списание']]} />}
        <label className="cab-field">Количество iCoins<input name="amount" type="number" min={1} max={100000} step={1} defaultValue={rules.homeworkAward} required /></label>
        <TextField name="reason" label="Причина операции" />
      </>}
      {error && !draft && <p className="cab-error" role="alert">{error}</p>}
      <button ref={submit} className="button button-primary" type="submit">{redeem ? 'Оформить обмен' : 'Записать операцию'}</button>
    </form>
    {draft && <section className="org-confirm">
      <h3 ref={confirmation} tabIndex={-1}>Подтвердите {redeem ? 'обмен' : delta > 0 ? 'начисление' : 'списание'}</h3>
      <dl className="org-facts">
        <div><dt>Ученик</dt><dd>{userName(data, draft.studentId)}</dd></div>
        <div><dt>Сумма</dt><dd>{signed(delta)} iCoins</dd></div>
        <div><dt>{redeem ? 'Награда' : 'Причина'}</dt><dd>{reason}</dd></div>
      </dl>

      <div className="cab-links"><button type="button" className="button button-primary" onClick={confirm} disabled={saving}>{saving ? 'Сохраняем…' : 'Подтвердить'}</button>
        <button type="button" className="button button-outline" onClick={close} disabled={saving}>Изменить</button></div>
    </section>}
    {error && <p className="cab-error" role="alert">{error}</p>}
    {message && <p className="cab-success" role="status">{message}</p>}
  </>
}

export function CoinsPage({ data, run }: { data: View; run: Run }) {
  const student = data.actor.role === 'student'
  const manager = data.actor.role === 'manager'
  const [selected, setSelected] = useState('')
  const students = studentsIn(data)
  const entries = data.coins.filter(item => !selected || item.studentId === selected).sort((left, right) => right.createdAt.localeCompare(left.createdAt))
  return <>
    {student && <Panel title="Мой баланс"><p className="cab-balance">{walletBalance(data, data.actor.id)} iCoins</p></Panel>}
    {!student && students.length > 0 && <div className="org-actions">
      <Fold title="Новая операция" icon="coins"><MovementForm data={data} run={run} /></Fold>
      {manager && data.rewards.some(item => item.active !== false) && <Fold title="Обмен на награду" icon="coins"><MovementForm data={data} run={run} redeem /></Fold>}
    </div>}
    <Panel title={student ? 'История iCoins' : 'Журнал операций'}>
      {!student && <label className="cab-field org-student-filter">Ученик<select value={selected} onChange={event => setSelected(event.target.value)}>
        <option value="">Все ученики</option>{students.map(user => <option key={user.id} value={user.id}>{user.name}</option>)}</select></label>}
      {entries.length ? <ul className="org-ledger">{entries.map(entry => <li key={entry.id}>
        <div className="org-entry"><strong>{entry.reason}</strong><small>{formatDate(entry.createdAt)}{!student && ` · ${userName(data, entry.studentId)}`}</small></div>
        <strong className={'org-delta ' + (entry.delta > 0 ? 'org-credit' : '')}>{signed(entry.delta)} iCoins</strong>
      </li>)}</ul> : <Empty>Записанных операций пока нет.</Empty>}
    </Panel>
    {!student && <Fold title="Балансы учеников" icon="profile">{students.length ? <ul className="org-lines">{students.map(user =>
      <li key={user.id}><strong>{user.name}</strong><span>{walletBalance(data, user.id)} iCoins</span></li>)}</ul> : <Empty>Нет доступных учеников.</Empty>}</Fold>}
    {data.actor.role !== 'teacher' && <Panel title="Каталог демонаград">
      {data.rewards.length ? data.rewards.map(reward => manager ? <details className="org-group" key={reward.id}>
        <summary><strong>{reward.title}</strong> <span className="org-count">{reward.active === false ? 'Скрыта · ' : ''}{reward.price} iCoins</span></summary>
        <div className="org-group-body"><RewardEditor run={run} reward={reward} /></div>
      </details> : <div className="org-reward" key={reward.id}><strong>{reward.title}</strong><span>{reward.price} iCoins</span></div>) : <Empty>Демонаград пока нет.</Empty>}
      {manager && <Fold title="Добавить награду"><RewardEditor run={run} /></Fold>}
    </Panel>}
  </>
}

function RewardEditor({ reward, run }: { reward?: Reward; run: Run }) {
  return <ActionForm run={run} clear={!reward} button={reward ? 'Сохранить награду' : 'Добавить награду'}
    command={form => ({ type: 'reward', id: reward?.id, title: valueOf(form, 'title'), price: Number(valueOf(form, 'price')), active: valueOf(form, 'availability') === 'active' })}>
    <TextField label="Название награды" name="title" initial={reward?.title} />
    <TextField label="Цена в iCoins" type="number" name="price" initial={reward?.price} />
    <SelectField label="Доступность награды" name="availability" initial={reward?.active === false ? 'hidden' : 'active'}
      options={[['active', 'Доступна для обмена'], ['hidden', 'Скрыта из каталога']]} />
  </ActionForm>
}
