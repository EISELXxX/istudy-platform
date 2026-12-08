import { lazy, Suspense, useCallback, useEffect, useState } from 'react'
import { Link, Navigate, Route, Routes, useNavigate, useParams } from 'react-router'
import { Home } from './Home'
import { PublicPage } from './layout'
import { LessonCover } from './LessonCover'
import { cabinetPath, canOpenCabinet, roleContent, roleFromPath, roles, type Role } from './roles'
import { WorkshopIcon } from './cabinets/WorkshopIcon'
import { cabinetStore, watchWorkspace } from './cabinets/store'
import { demoActors } from './cabinets/model'
import type { SessionGrant } from './cabinets/admin-model'

const Workspace = lazy(() => import('./cabinets/Workspace').then(module => ({ default: module.Workspace })))
const sessionKey = 'istudy-demo-session'

function readSession(): SessionGrant | null {
  try {
    const session = JSON.parse(window.sessionStorage.getItem(sessionKey) ?? 'null')
    return session && typeof session.id === 'string' && typeof session.token === 'string' && roles.includes(session.role) ? session : null
  } catch {
    return null
  }
}

function rememberSession(session: SessionGrant | null) {
  try {
    if (session) window.sessionStorage.setItem(sessionKey, JSON.stringify(session))
    else window.sessionStorage.removeItem(sessionKey)
  } catch {
    // The current tab can still use its in-memory session.
  }
}

export function App() {
  const [session, setSession] = useState<SessionGrant | null>(readSession)
  const [notice, setNotice] = useState('')
  const [entrySessionId, setEntrySessionId] = useState<string>()
  const navigate = useNavigate()
  const consumeEntry = useCallback(() => setEntrySessionId(undefined), [])

  async function signIn(userId: string) {
    const next = await cabinetStore.signIn(userId, session?.token)
    setSession(next)
    setEntrySessionId(next.id)
    setNotice('')
    rememberSession(next)
    navigate(cabinetPath(next.role))
  }

  const signOut = useCallback((message?: string) => {
    rememberSession(null)
    setSession(null)
    setEntrySessionId(undefined)
    setNotice(message ?? '')
    if (session?.token) void cabinetStore.signOut(session.token).catch(() => {})
    navigate('/login', { replace: Boolean(message) })
  }, [navigate, session?.token])

  return (
    <Routes>
      <Route index element={<Home />} />
      <Route path="/login" element={<Login signIn={signIn} notice={notice} />} />
      <Route path="/cabinet/:role/*" element={<CabinetRoute session={session} animateEntry={!!session && session.id === entrySessionId} consumeEntry={consumeEntry} leave={signOut} />} />
      <Route path="*" element={<NotFound />} />
    </Routes>
  )
}

type LoginProfile = Awaited<ReturnType<typeof cabinetStore.loginProfiles>>[number]

function Login({ signIn, notice }: { signIn: (userId: string) => Promise<void>; notice: string }) {
  const [profiles, setProfiles] = useState<LoginProfile[]>([])
  const [selected, setSelected] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [refreshCount, setRefreshCount] = useState(0)
  useEffect(() => {
    let active = true
    function refresh() {
      void cabinetStore.loginProfiles().then(items => {
        if (active) setProfiles(items)
      }, () => {
        if (active) setError('Профили не загрузились. Попробуйте ещё раз.')
      })
    }
    refresh()
    const unsubscribe = watchWorkspace(refresh)
    return () => { active = false; unsubscribe() }
  }, [refreshCount])

  async function enter(userId: string) {
    setPending(true)
    setError('')
    try { await signIn(userId) } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Не удалось открыть демопрофиль.')
      setRefreshCount(count => count + 1)
    } finally { setPending(false) }
  }

  const primary = (role: Role) => profiles.find(account => account.role === role && account.id === demoActors[role])
    ?? profiles.find(account => account.role === role)
  const icons: Record<Role, string> = { student: 'lessons', teacher: 'attendance', manager: 'groups', admin: 'shield' }
  return <PublicPage title="Вход">
    <section className="container campus-login" aria-labelledby="login-title">
      <div className="login-intro">
        <span className="campus-eyebrow">Демонстрационный вход</span>
        <h1 id="login-title">Выберите свою роль<span>.</span></h1>
        <p>Войдите в учебный профиль без регистрации. Данные четырёх кабинетов связаны в этом браузере.</p>
        <LessonCover />
      </div>
      <div className="login-actions">
        {notice && <p className="public-notice" role="status">{notice}</p>}
        {error && <div className="public-error" role="alert">
          <p>{error}</p>
          <button className="button button-outline" type="button" onClick={() => { setError(''); setRefreshCount(count => count + 1) }}>Обновить профили</button>
        </div>}
        <ul className="campus-role-list">
          {roles.map(role => {
            const account = primary(role)
            return <li key={role}><button type="button" disabled={!account || pending} onClick={() => account && void enter(account.id)}>
              <span className={'campus-role-icon role-' + role}><WorkshopIcon name={icons[role]} /></span>
              <span className="campus-role-info"><strong>{roleContent[role].label}</strong><small>{roleContent[role].description}</small></span>
              <span aria-hidden="true" className="role-entry">↗</span>
            </button></li>
          })}
        </ul>
        {profiles.length > 0 && <details className="login-profiles"><summary>Войти другим демопрофилем</summary>
          <form className="profile-form" onSubmit={event => { event.preventDefault(); if (selected) void enter(selected) }}>
            <label className="profile-field">Демопрофиль
              <select aria-label="Демопрофиль" required value={selected} onChange={event => setSelected(event.target.value)}>
                <option value="">Выберите профиль</option>
                {profiles.map(account => <option key={account.id} value={account.id}>
                  {account.name} · {account.teachingFocus ?? roleContent[account.role].label} · {account.branch}
                </option>)}
              </select>
            </label>
            <button className="button button-primary" type="submit" disabled={!selected || pending}>Открыть профиль</button>
          </form>
        </details>}
      </div>
    </section>
  </PublicPage>
}

function CabinetRoute({ session, animateEntry, consumeEntry, leave }: { session: SessionGrant | null; animateEntry: boolean; consumeEntry: () => void; leave: (message?: string) => void }) {
  const { role, '*': section = '' } = useParams()
  const requestedRole = roleFromPath(`/cabinet/${role}`)
  if (!requestedRole) return <NotFound />
  if (!session || !canOpenCabinet(session.role, requestedRole)) return <Navigate to="/login" replace />
  return <Suspense fallback={<p className="container interior" role="status">Открываем кабинет…</p>}>
    <Workspace key={session.id} role={requestedRole} session={session} section={section} animateEntry={animateEntry} consumeEntry={consumeEntry} leave={leave} />
  </Suspense>
}

function NotFound() {
  return <PublicPage title="Страница не найдена">
    <section className="container public-missing">
      <p className="campus-eyebrow">Ошибка 404</p>
      <h1>Страница не найдена</h1>
      <p>Проверьте адрес или выберите, куда перейти.</p>
      <div className="campus-actions">
        <Link className="button campus-primary" to="/">На главную</Link>
        <Link className="campus-alt" to="/login">Личный кабинет <span aria-hidden="true">↗</span></Link>
      </div>
    </section>
  </PublicPage>
}
