import { useEffect, useRef, useState } from 'react'
import { Link, Navigate } from 'react-router'
import { WorkshopShell, sectionLabel } from './WorkshopShell'
import { Today } from './Today'
import { cabinetPath, roleContent, type Role } from '../roles'
import { Announcements, AttendancePage, HomeworkPage, Library, Schedule } from './learning'
import type { Command, View } from './model'
import { Analytics, CoinsPage, GroupsPage, StudentsPage, TeachersPage } from './organisation'
import { cabinetStore } from './store'
import { ActionForm, Empty, Panel, SelectField, formatDate, groupName, upcoming, userName, valueOf, type Run } from './ui'
import './workspace.css'
import './workshop.css'

function url(role: Role, section = '') {
  return cabinetPath(role) + (section ? `/${section}` : '')
}

export function Workspace({ role, section, leave }: { role: Role; section: string; leave: () => void }) {
  const [data, setData] = useState<View>()
  const [error, setError] = useState('')
  const [refreshCount, setRefreshCount] = useState(0)
  const [resetCount, setResetCount] = useState(0)
  const [resetting, setResetting] = useState(false)
  const [notice, setNotice] = useState('')
  const readVersion = useRef(0)
  const live = useRef(false)
  const activeSection = section.startsWith('library/') ? 'library' : section
  const label = sectionLabel(role, activeSection)

  useEffect(() => {
    live.current = true
    function refresh() {
      const version = ++readVersion.current
      void cabinetStore.read(role).then(view => {
        if (live.current && version === readVersion.current) {
          setData(view)
          setError('')
        }
      }, () => {
        if (live.current && version === readVersion.current) setError('Не удалось открыть локальные данные. Попробуйте снова.')
      })
    }
    refresh()
    window.addEventListener('focus', refresh)
    return () => {
      live.current = false
      readVersion.current++
      window.removeEventListener('focus', refresh)
    }
  }, [role, refreshCount])

  async function run(command: Command) {
    const view = await cabinetStore.run(role, command)
    if (live.current) {
      readVersion.current++
      setError('')
      setData(view)
    }
    return view
  }

  async function reset() {
    if (!window.confirm('Сбросить изменения и восстановить исходные демоданные всех трёх кабинетов?')) return
    setResetting(true)
    setNotice('')
    try {
      const view = await cabinetStore.reset(role)
      readVersion.current++
      setData(view)
      setError('')
      setResetCount(count => count + 1)
      setNotice('Исходные демоданные восстановлены.')
    } catch {
      setError('Не удалось сбросить данные. Попробуйте снова.')
    } finally {
      setResetting(false)
    }
  }

  if (!label) return <Navigate replace to={url(role)} />
  const ownHeading = activeSection === 'library' || (!section && role === 'student')
  const title = !section && role !== 'student' ? roleContent[role].title : label
  return <WorkshopShell role={role} data={data} section={activeSection} title={title} leave={leave}>
    {(!ownHeading || !data) && <h1>{title}</h1>}
    {error && <div className="cab-error" role="alert">
      <p>{error}</p>
      <button className="button button-outline" type="button" onClick={() => {
        setError('')
        setRefreshCount(count => count + 1)
      }}>Повторить</button>
    </div>}
    {notice && <p role="status" className="cab-success">{notice}</p>}
    {data ? <CabinetContent key={`${section}-${resetCount}`} section={activeSection} data={data} run={run} reset={reset} resetting={resetting} />
      : !error && <p role="status">Загружаем демоданные…</p>}
  </WorkshopShell>
}

function CabinetContent({ section, data, run, reset, resetting }: { section: string; data: View; run: Run; reset: () => void; resetting: boolean }) {
  switch (section) {
    case 'schedule': return <Schedule data={data} run={run} />
    case 'lessons': return <Schedule data={data} run={run} history />
    case 'library': return <Library data={data} run={run} />
    case 'homework': return <HomeworkPage data={data} run={run} />
    case 'attendance': return <AttendancePage data={data} run={run} />
    case 'coins': return <CoinsPage data={data} run={run} />
    case 'announcements': return <Announcements data={data} run={run} />
    case 'groups': return <GroupsPage data={data} run={run} />
    case 'students': return <StudentsPage data={data} run={run} />
    case 'teachers': return <TeachersPage data={data} />
    case 'analytics': return <Analytics data={data} />
    case 'progress': return <Progress data={data} />
    case 'profile': return <>
      <StudentProfile data={data} />
      <Panel title="Настройки обзора">
        <ActionForm run={run} button="Сохранить настройку" command={form => ({
          type: 'preferences', overviewMaterials: Number(valueOf(form, 'materials')) as 3 | 7,
        })}>
          <SelectField name="materials" label="Количество материалов на главной кабинета"
            options={[['3', '3 материала'], ['7', '7 материалов']]} initial={String(data.actor.overviewMaterials ?? 3)} />
        </ActionForm>
      </Panel>
    </>
    case 'branches': return <Panel title="Рабочий филиал">
      <p>{data.branches[0]?.title} · демонстрационная площадка</p>
      <p>Этот профиль менеджера работает в пределах своего филиала.</p>
      <button className="button button-outline" type="button" onClick={reset} disabled={resetting}>{resetting ? 'Сбрасываем…' : 'Сбросить демоданные'}</button>
    </Panel>
    default: return data.actor.role === 'student' ? <Today data={data} /> : <Overview data={data} />
  }
}

function Overview({ data }: { data: View }) {
  const { actor } = data
  const lesson = upcoming(data)[0]
  const students = data.users.filter(user => user.role === 'student' && user.status === 'active').length
  const group = data.groups[0]
  return <>
    <p className="cab-greeting">Здравствуйте, {actor.name.split(' ')[0]}!</p>
    <Panel title={actor.role === 'manager' ? data.branches[0]?.title ?? 'Филиал' : 'Учебная работа'}>
      <dl className="cab-stat-grid">
        <div><dt>Активные ученики</dt><dd>{students}</dd></div>
        <div><dt>Группы</dt><dd>{data.groups.length}</dd></div>
        {actor.role === 'teacher' ? <div><dt>Работы на проверке</dt><dd>{data.submissions.filter(item => item.status === 'submitted').length}</dd></div>
          : <div><dt>Преподаватели</dt><dd>{data.users.filter(user => user.role === 'teacher').length}</dd></div>}
      </dl>
      {actor.role === 'teacher' ? <div className="cab-links">
        <Link className="text-link" to={url(actor.role, 'groups')}>{group?.title ?? 'Мои группы'}</Link>
        <Link className="text-link" to={url(actor.role, 'library')}>Публикация материалов</Link>
        <Link className="text-link" to={url(actor.role, 'homework')}>Проверка заданий</Link>
      </div> : <div className="cab-links"><Link className="text-link" to={url(actor.role, 'students')}>Управление учениками</Link>
        <Link className="text-link" to={url(actor.role, 'analytics')}>Аналитика филиала</Link></div>}
    </Panel>
    <Panel title="Ближайшее занятие">
      {lesson ? <p>{lesson.title} · {formatDate(lesson.startsAt)} · {groupName(data, lesson.groupId)}</p> : <Empty>Предстоящих занятий пока нет.</Empty>}
      <Link className="text-link" to={url(actor.role, 'schedule')}>Открыть расписание</Link>
    </Panel>
    <Panel title="Последние действия">
      {data.activity.length ? <ul>{data.activity.slice(0, 5).map(item => <li key={item.id}>{item.text} · {formatDate(item.createdAt)}</li>)}</ul>
        : <Empty>Новые действия появятся здесь.</Empty>}
    </Panel>
    {actor.role === 'manager' && <Panel title="Последние операции iCoins">
      {[...data.coins].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 3).map(entry => <p key={entry.id}>
        {userName(data, entry.studentId)} · {entry.delta > 0 ? '+' : ''}{entry.delta} iCoins · {entry.reason}
      </p>)}
      <Link className="text-link" to={url(actor.role, 'coins')}>Открыть журнал операций</Link>
    </Panel>}
  </>
}

function StudentProfile({ data }: { data: View }) {
  const group = data.groups[0]
  return <Panel title="Мой учебный профиль">
    <p>{data.actor.name} · {data.actor.status === 'active' ? 'Учится' : 'На паузе'}</p>
    {group ? <><p>{data.courses.find(course => course.id === group.courseId)?.title} · {group.level}</p>
      <p>{group.title} · {userName(data, group.teacherId)}</p></> : <Empty>Активная учебная группа пока не назначена.</Empty>}
  </Panel>
}

function Progress({ data }: { data: View }) {
  const present = data.attendance.filter(item => item.status === 'present').length
  const accepted = data.submissions.filter(item => item.status === 'accepted').length
  const correct = data.attempts.filter(item => item.correct).length
  return <>
    <Panel title="Мои результаты">
      <dl className="cab-stat-grid">
        <div><dt>Посещено из отмеченных</dt><dd>{present} / {data.attendance.length}</dd></div>
        <div><dt>Принято домашних работ</dt><dd>{accepted} / {data.homework.length}</dd></div>
        <div><dt>Разобрано учебных примеров</dt><dd>{data.attempts.length}</dd></div>
        <div><dt>Последний ответ верный</dt><dd>{correct} / {data.attempts.length}</dd></div>
      </dl>
    </Panel>
    <Panel title="История посещаемости">
      {data.attendance.length ? data.attendance.map(item => <p key={item.lessonId}>{data.lessons.find(lesson => lesson.id === item.lessonId)?.title} · {item.status === 'present' ? 'Присутствовал' : 'Отсутствовал'}</p>)
        : <Empty>Посещаемость пока не отмечена.</Empty>}
    </Panel>
  </>
}
