import { CenterFiles } from './CenterFiles'
import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, useSearchParams } from 'react-router'
import { StudentDataRequests } from './DirectorData'
import { SharedLibrary } from './DirectorSettings'
import { DirectorWorkspace } from './DirectorWorkspace'
import type { SessionGrant } from './admin-model'
import { DemoSessionError } from './demo-sessions'
import { WorkshopShell, sectionLabel } from './WorkshopShell'
import { CertificatePreview, StudentCertificates } from './Certificates'
import { CampusProgress } from './CampusProgress'
import { StaffHome } from './StaffHome'
import { Today } from './Today'
import { cabinetPath, roleContent, type Role } from '../roles'
import { Announcements, AttendancePage, HomeworkPage, Library, Schedule } from './learning'
import { ManagerAdmissions } from './ManagerAdmissions'
import { ManagerAnalytics, StudentFeedback } from './ManagerReports'
import { BillingDesk, StudentBilling } from './BillingDesk'
import { studentStatuses, type Command, type View } from './model'
import { CoinsPage, GroupsPage, StudentsPage, TeachersPage } from './organisation'
import { cabinetStore, watchWorkspace } from './store'
import { ActionForm, Empty, Panel, SelectField, userName, valueOf, type Run } from './ui'
import './workspace.css'
import './workshop.css'

function url(role: Role, section = '') {
  return cabinetPath(role) + (section ? `/${section}` : '')
}

export function Workspace({ role, session, section, animateEntry, consumeEntry, leave }: { role: Role; session: SessionGrant; section: string; animateEntry: boolean; consumeEntry: () => void; leave: (message?: string) => void }) {
  const [data, setData] = useState<View>()
  const [error, setError] = useState('')
  const [refreshCount, setRefreshCount] = useState(0)
  const [resetting, setResetting] = useState(false)
  const readVersion = useRef(0)
  const live = useRef(false)
  const activeSection = section.startsWith('library/') ? 'library' : section
  const label = sectionLabel(role, activeSection)

  useEffect(() => {
    live.current = true
    function refresh() {
      const version = ++readVersion.current
      void cabinetStore.read(role, session.token).then(view => {
        if (live.current && version === readVersion.current) {
          setData(view)
          setError('')
        }
      }, failure => {
        if (!live.current || version !== readVersion.current) return
        if (failure instanceof DemoSessionError) leave(failure.message)
        else setError('Не удалось открыть локальные данные. Попробуйте снова.')
      })
    }
    refresh()
    window.addEventListener('focus', refresh)
    const unsubscribe = watchWorkspace(refresh)
    return () => {
      unsubscribe()
      live.current = false
      readVersion.current++
      window.removeEventListener('focus', refresh)
    }
  }, [role, session.token, leave, refreshCount])

  async function run(command: Command) {
    const view = await cabinetStore.run(role, command, session.token).catch(failure => {
      if (failure instanceof DemoSessionError) leave(failure.message)
      throw failure
    })
    if (live.current) {
      readVersion.current++
      setError('')
      setData(view)
    }
    return view
  }

  async function reset() {
    if (!window.confirm('Сбросить демобазу всех филиалов? Будет загружен исходный пример. Все локальные изменения и сеансы будут удалены.')) return
    setResetting(true)
    try {
      await cabinetStore.reset(role, session.token)
      leave('Демобаза сброшена до исходного примера. Войдите снова.')
    } catch {
      setError('Не удалось сбросить данные. Попробуйте снова.')
    } finally {
      setResetting(false)
    }
  }

  if (!label) return <Navigate replace to={url(role)} />
  const ownHeading = activeSection === 'library' || !section
  const title = !section && role !== 'student' ? roleContent[role].title : label
  return <WorkshopShell role={role} data={data} section={activeSection} title={title} animateEntry={animateEntry} consumeEntry={consumeEntry} leave={() => leave()}>
    {(!ownHeading || !data) && <h1>{title}</h1>}
    {error && <div className="cab-error" role="alert">
      <p>{error}</p>
      <button className="button button-outline" type="button" onClick={() => {
        setError('')
        setRefreshCount(count => count + 1)
      }}>Повторить</button>
    </div>}
    {data ? role === 'admin' ? <DirectorWorkspace key={section} section={activeSection} data={data} run={run}
      session={session} reset={reset} resetting={resetting} /> : <CabinetContent key={section} section={activeSection} data={data} run={run} />
      : !error && <p role="status">Загружаем демоданные…</p>}
  </WorkshopShell>
}

function CabinetContent({ section, data, run }: { section: string; data: View; run: Run }) {
  switch (section) {
    case 'schedule': return <Schedule data={data} run={run} />
    case 'lessons': return <Schedule data={data} run={run} history />
    case 'shared': return <>
      {data.actor.role === 'student' && <nav className="cab-links mat-views" aria-label="Разделы материалов">
        <Link className="button button-outline" to="/cabinet/student/library">К урокам</Link>
        <Link className="button button-outline" to="/cabinet/student/library?saved=1">Избранное</Link>
        <Link className="button button-primary" to="/cabinet/student/shared" aria-current="page">Файлы центра</Link>
      </nav>}
      <CenterFiles data={data} run={run} />
      {data.actor.role === 'teacher' && <SharedLibrary data={data} run={run} />}
    </>
    case 'library': return <Library data={data} run={run} />
    case 'homework': return <HomeworkPage data={data} run={run} />
    case 'attendance': return <AttendancePage data={data} run={run} />
    case 'coins': return <CoinsPage data={data} run={run} />
    case 'announcements': return <Announcements data={data} run={run} />
    case 'groups': return <GroupsPage data={data} run={run} />
    case 'students': return <StudentsPage data={data} run={run} />
    case 'leads': return <ManagerAdmissions data={data} run={run} />
    case 'billing': return <BillingDesk data={data} run={run} />
    case 'teachers': return <TeachersPage data={data} />
    case 'analytics': return <ManagerAnalytics data={data} run={run} />
    case 'progress': return <CampusProgress data={data} />
    case 'profile': return <StudentProfilePage data={data} run={run} />
    case 'branches': return <Panel title="Рабочий филиал">
      <p>{data.branches[0]?.title} · демонстрационная площадка</p>
      <p>Этот профиль менеджера работает в пределах своего филиала.</p>
      {data.branches[0]?.managerId && <p>Ответственный менеджер · {userName(data, data.branches[0].managerId)}</p>}
    </Panel>
    default: return data.actor.role === 'student' ? <Today data={data} /> : <StaffHome data={data} />
  }
}

function StudentProfilePage({ data, run }: { data: View; run: Run }) {
  const [params] = useSearchParams()
  const certificate = params.get('certificate')
  if (certificate) return <CertificatePreview certificate={data.certificates?.find(item => item.id === certificate)}
    back="/cabinet/student/profile" />
  return <>
    <StudentProfile data={data} />
    <StudentBilling data={data} />
    <StudentCertificates data={data} studentId={data.actor.id} />
    <StudentFeedback data={data} run={run} />
    <StudentDataRequests data={data} run={run} />
    <Panel title="Настройки обзора">
      <ActionForm run={run} button="Сохранить настройку" command={form => ({
        type: 'preferences', overviewMaterials: Number(valueOf(form, 'materials')) as 3 | 7,
      })}>
        <SelectField name="materials" label="Количество материалов на главной кабинета"
          options={[['3', '3 материала'], ['7', '7 материалов']]} initial={String(data.actor.overviewMaterials ?? 3)} />
      </ActionForm>
    </Panel>
  </>
}

function StudentProfile({ data }: { data: View }) {
  const group = data.groups[0]
  return <Panel title="Мой учебный профиль">
    <p>{data.actor.name} · {studentStatuses[data.actor.status ?? 'active']}</p>
    {group ? <><p>{data.courses.find(course => course.id === group.courseId)?.title} · {group.level}</p>
      <p>{group.title} · {userName(data, group.teacherId)}</p></> : <Empty>Активная учебная группа пока не назначена.</Empty>}
  </Panel>
}
