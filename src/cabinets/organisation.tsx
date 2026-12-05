import { Link } from 'react-router'
import { useState } from 'react'
import { walletBalance } from './access'
import { demoCoinRules, levels, type Group, type Level, type Reward, type StudentStatus, type User, type View } from './model'
import { ActionForm, Empty, Panel, SelectField, TextField, formatDate, groupOptions, upcoming, userName, valueOf, type Run } from './ui'

const studentsIn = (data: View) => data.users.filter(user => user.role === 'student')
const teachersIn = (data: View) => data.users.filter(user => user.role === 'teacher')
const enrollmentFor = (data: View, id: string) => data.enrollments.find(item => item.studentId === id && !item.endedAt)

export function GroupsPage({ data, run }: { data: View; run: Run }) {
  const manager = data.actor.role === 'manager'
  return <>
    {manager && <Panel title="Новая учебная группа"><GroupEditor data={data} run={run} /></Panel>}
    <Panel title="Список групп">
      {data.groups.length ? data.groups.map(group => {
        const roster = studentsIn(data).filter(student => enrollmentFor(data, student.id)?.groupId === group.id)
        return <details className="cab-item" key={group.id}>
          <summary><strong>{group.title}</strong> <span>{group.level} · {roster.length} чел. · {userName(data, group.teacherId)}</span></summary>
          <div className="cab-detail">
            <p>{data.branches[0]?.title}</p>
            {!manager && <Link className="text-link" to={'/cabinet/teacher/library/new?group=' + encodeURIComponent(group.id)}>Новый материал для группы</Link>}
            {roster.length ? roster.map(student => <details className="cab-item" key={student.id}>
              <summary>{student.name}</summary><div className="cab-detail">
                <p>{student.status === 'active' ? 'Учится' : 'На паузе'} · {group.level}</p>
                <p>iCoins · {walletBalance(data, student.id)}</p>
              </div>
            </details>) : <Empty>В группе пока нет учеников.</Empty>}
            {manager && <GroupEditor data={data} run={run} group={group} />}
          </div>
        </details>
      }) : <Empty>Учебных групп пока нет.</Empty>}
    </Panel>
  </>
}

function GroupEditor({ data, run, group }: { data: View; run: Run; group?: Group }) {
  return <ActionForm run={run} clear={!group} button={group ? 'Сохранить группу' : 'Создать группу'} command={form => ({
    type: 'group', id: group?.id, title: valueOf(form, 'title'), teacherId: valueOf(form, 'teacher'), courseId: valueOf(form, 'course'), level: valueOf(form, 'level') as Level,
  })}>
    <TextField name="title" label="Название группы" initial={group?.title} />
    <SelectField name="teacher" label="Преподаватель" options={teachersIn(data).map(user => [user.id, user.name])} initial={group?.teacherId} />
    <SelectField name="course" label="Курс" options={data.courses.map(item => [item.id, item.title])} initial={group?.courseId} />
    <SelectField name="level" label="Уровень" options={levels.map(item => [item, item])} initial={group?.level ?? 'B1'} />
  </ActionForm>
}

export function StudentsPage({ data, run }: { data: View; run: Run }) {
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('')
  const [group, setGroup] = useState('')
  const visible = studentsIn(data).filter(item => item.name.toLowerCase().includes(query.trim().toLowerCase())
    && (!status || item.status === status)
    && (!group || enrollmentFor(data, item.id)?.groupId === group))
  return <>
    <Panel title="Добавить демоученика"><StudentEditor data={data} run={run} /></Panel>
    <Panel title="Ученики филиала">
      <div className="cab-filter">
        <label className="cab-field">Поиск ученика<input type="search" value={query} onChange={event => setQuery(event.target.value)} /></label>
        <label className="cab-field">Статус<select value={status} onChange={event => setStatus(event.target.value)}>
          <option value="">Все статусы</option><option value="active">Учится</option><option value="paused">На паузе</option>
        </select></label>
        <label className="cab-field">Группа<select value={group} onChange={event => setGroup(event.target.value)}>
          <option value="">Все группы</option>{data.groups.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
        </select></label>
      </div>
      {visible.length ? visible.map(student => <details className="cab-item" key={student.id}>
        <summary><strong>{student.name}</strong> <span>{student.status === 'active' ? 'Учится' : 'На паузе'}</span></summary>
        <div className="cab-detail"><StudentEditor data={data} run={run} student={student} /></div>
      </details>) : <Empty>По выбранным условиям учеников нет.</Empty>}
    </Panel>
  </>
}

function StudentEditor({ data, run, student }: { data: View; run: Run; student?: User }) {
  return <ActionForm run={run} clear={!student} button={student ? 'Сохранить профиль' : 'Добавить ученика'} command={form => ({
    type: 'student', id: student?.id, name: valueOf(form, 'name'), status: valueOf(form, 'status') as StudentStatus, groupId: valueOf(form, 'group') || undefined,
  })}>
    <TextField name="name" label="Вымышленное имя ученика" initial={student?.name} />
    <SelectField name="status" label="Статус обучения" options={[['active', 'Учится'], ['paused', 'На паузе']]} initial={student?.status} />
    <SelectField name="group" label="Учебная группа" optional="Без группы" options={groupOptions(data)} initial={student && enrollmentFor(data, student.id)?.groupId} />
  </ActionForm>
}

export function TeachersPage({ data }: { data: View }) {
  return <Panel title="Преподаватели филиала">
    {teachersIn(data).map(teacher => {
      const groups = data.groups.filter(group => group.teacherId === teacher.id)
      const lessons = upcoming(data).filter(lesson => groups.some(group => group.id === lesson.groupId))
      return <details className="cab-item" key={teacher.id}>
        <summary><strong>{teacher.name}</strong> <span>{groups.length} учеб. групп</span></summary>
        <div className="cab-detail">
          <p>{groups.map(group => group.title).join(', ') || 'Группы пока не назначены.'}</p>
          {lessons.length ? <ul>{lessons.map(lesson => <li key={lesson.id}>{lesson.title} · {formatDate(lesson.startsAt)}</li>)}</ul>
            : <Empty>Предстоящих занятий нет.</Empty>}
        </div>
      </details>
    })}
  </Panel>
}

export function CoinsPage({ data, run }: { data: View; run: Run }) {
  const { actor } = data
  const studentOptions = studentsIn(data).map(user => [user.id, `${user.name} · ${walletBalance(data, user.id)} iCoins`] as const)
  const manager = actor.role === 'manager'
  return <>
    <Panel title={actor.role === 'student' ? 'Мой баланс' : 'Балансы учеников'}>
      {actor.role === 'student' ? <p className="cab-balance">{walletBalance(data, actor.id)} iCoins</p>
        : studentOptions.length ? <ul>{studentOptions.map(([id, label]) => <li key={id}>{label}</li>)}</ul> : <Empty>Нет доступных учеников.</Empty>}
    </Panel>
    {actor.role !== 'student' && studentOptions.length > 0 && <Panel title={manager ? 'Начисление или списание' : 'Начисление ученику'}>
      <p className="cab-muted">Демоправила · домашняя работа +{demoCoinRules.homeworkAward}, посещение +{demoCoinRules.attendanceAward}. Сумму можно изменить перед подтверждением.</p>
      <ActionForm run={run} clear button="Записать операцию" command={(form, id) => ({
        type: 'coin', id, studentId: valueOf(form, 'student'), delta: Number(valueOf(form, 'amount')) * (valueOf(form, 'operation') === 'debit' ? -1 : 1), reason: valueOf(form, 'reason'),
      })}>
        <SelectField name="student" label="Ученик" options={studentOptions} />
        {manager && <SelectField name="operation" label="Вид операции" options={[['credit', 'Начисление'], ['debit', 'Списание']]} />}
        <label className="cab-field">Количество iCoins<input name="amount" type="number" min={1} max={100000} step={1} defaultValue={demoCoinRules.homeworkAward} required /></label>
        <TextField name="reason" label="Причина операции" />
      </ActionForm>
    </Panel>}
    {manager && data.rewards.length > 0 && studentOptions.length > 0 && <Panel title="Обмен на награду">
      <ActionForm run={run} clear button="Оформить обмен" command={(form, id) => ({
        type: 'redeem', id, studentId: valueOf(form, 'student'), rewardId: valueOf(form, 'reward'),
      })}>
        <SelectField name="student" label="Ученик для обмена" options={studentOptions} />
        <SelectField name="reward" label="Награда" options={data.rewards.map(item => [item.id, `${item.title} · ${item.price} iCoins`])} />
      </ActionForm>
    </Panel>}
    <Panel title="История iCoins">
      {data.coins.length ? [...data.coins].sort((left, right) => right.createdAt.localeCompare(left.createdAt)).map(entry => <div className="cab-record cab-transaction" key={entry.id}>
        <div><strong>{entry.reason}</strong><p className="cab-muted">{formatDate(entry.createdAt)}{actor.role !== 'student' && ` · ${userName(data, entry.studentId)}`}</p></div>
        <strong>{entry.delta > 0 ? '+' : '−'}{Math.abs(entry.delta)} iCoins</strong>
      </div>) : <Empty>Операций пока нет.</Empty>}
    </Panel>
    {actor.role !== 'teacher' && <Panel title="Каталог демонаград">
      {data.rewards.map(reward => manager ? <details className="cab-item" key={reward.id}>
        <summary><strong>{reward.title}</strong> <span>{reward.price} iCoins</span></summary>
        <div className="cab-detail"><RewardEditor run={run} reward={reward} /></div>
      </details> : <p className="cab-record" key={reward.id}>{reward.title} · {reward.price} iCoins</p>)}
      {manager && <details className="cab-item"><summary>Добавить награду</summary><div className="cab-detail"><RewardEditor run={run} /></div></details>}
    </Panel>}
  </>
}

function RewardEditor({ reward, run }: { reward?: Reward; run: Run }) {
  return <ActionForm run={run} clear={!reward} button={reward ? 'Сохранить награду' : 'Добавить награду'}
    command={form => ({ type: 'reward', id: reward?.id, title: valueOf(form, 'title'), price: Number(valueOf(form, 'price')) })}>
    <TextField label="Название награды" name="title" initial={reward?.title} />
    <TextField label="Цена в iCoins" type="number" name="price" initial={reward?.price} />
  </ActionForm>
}

export function Analytics({ data }: { data: View }) {
  const attended = data.attendance.filter(item => item.status === 'present').length
  const credits = data.coins.filter(item => item.delta > 0).reduce((total, item) => total + item.delta, 0)
  const debits = data.coins.filter(item => item.delta < 0).reduce((total, item) => total - item.delta, 0)
  return <>
    <Panel title="Показатели филиала">
      <dl className="cab-stat-grid">
        <div><dt>Активные ученики</dt><dd>{studentsIn(data).filter(item => item.status === 'active').length}</dd></div>
        <div><dt>Посещаемость</dt><dd>{data.attendance.length ? `${Math.round(attended / data.attendance.length * 100)} %` : 'Нет отметок'}</dd></div>
        <div><dt>Начислено iCoins</dt><dd>{credits}</dd></div>
        <div><dt>Списано iCoins</dt><dd>{debits}</dd></div>
      </dl>
    </Panel>
    <Panel title="Активность групп">
      {data.groups.length ? data.groups.map(group => <div key={group.id} className="cab-record">
        <h3>{group.title}</h3>
        <p>{data.enrollments.filter(item => item.groupId === group.id && !item.endedAt).length} учен. · {data.lessons.filter(item => item.groupId === group.id && item.status === 'completed').length} завершённых занятий · {data.materials.filter(item => item.groupId === group.id).length} материалов</p>
      </div>) : <Empty>Групп пока нет.</Empty>}
    </Panel>
  </>
}
