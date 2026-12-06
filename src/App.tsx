import { useState } from 'react'
import { Link, Navigate, Route, Routes, useNavigate, useParams } from 'react-router'
import { Home } from './Home'
import { Brand, Footer, Page } from './layout'
import { cabinetPath, canOpenCabinet, roleContent, roleFromPath, roles, type Role } from './roles'
import { WorkshopIcon } from './cabinets/WorkshopIcon'
import { Workspace } from './cabinets/Workspace'

const roleKey = 'istudy-demo-role'

function readRole(): Role | null {
  try {
    const value = window.sessionStorage.getItem(roleKey)
    return roles.find((role) => role === value) ?? null
  } catch {
    return null
  }
}

export function App() {
  const [role, setRole] = useState<Role | null>(readRole)
  const navigate = useNavigate()

  function changeRole(next: Role | null) {
    setRole(next)
    try {
      if (next) window.sessionStorage.setItem(roleKey, next)
      else window.sessionStorage.removeItem(roleKey)
    } catch {
      // Role selection still works until the page is reloaded.
    }
    navigate(next ? cabinetPath(next) : '/login')
  }

  return (
    <>
      <Routes>
        <Route index element={<Home />} />
        <Route path="/login" element={<Login selectRole={changeRole} />} />
        <Route path="/cabinet/:role/*" element={<CabinetRoute currentRole={role} leave={() => changeRole(null)} />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
      <Footer />
    </>
  )
}

function InnerHeader({ children }: { children?: React.ReactNode }) {
  return (
    <header className="site-header">
      <div className="container header-inner">
        <Brand />
        {children ?? <Link className="text-link" to="/">На главную</Link>}
      </div>
    </header>
  )
}

function Login({ selectRole }: { selectRole: (role: Role) => void }) {
  return <>
    <InnerHeader />
    <Page title="Вход">
      <section className="container campus-login" aria-labelledby="login-title">
        <div className="login-intro">
          <span className="campus-eyebrow">Демонстрационный вход</span>
          <h1 id="login-title">Выберите <br/>свою роль<span>.</span></h1>
          <p>Войдите в учебный профиль без регистрации. Данные трёх кабинетов связаны в этом браузере.</p>
          <div className="login-trajectory" aria-hidden="true"><i/><b/></div>
        </div>
        <ul className="campus-role-list">
          {roles.map(role => <li key={role}><button type="button" onClick={() => selectRole(role)}>
            <span className={'campus-role-icon role-' + role}><WorkshopIcon name={role === 'student' ? 'lessons' : role === 'teacher' ? 'attendance' : 'groups'}/></span>
            <span className="campus-role-info"><strong>{roleContent[role].label}</strong><small>{roleContent[role].description}</small></span>
            <span aria-hidden="true" className="role-entry">↗</span>
          </button></li>)}
        </ul>
      </section>
    </Page>
  </>
}

function CabinetRoute({ currentRole, leave }: { currentRole: Role | null; leave: () => void }) {
  const { role, '*': section = '' } = useParams()
  const requestedRole = roleFromPath(`/cabinet/${role}`)
  if (!requestedRole) return <NotFound />
  if (!canOpenCabinet(currentRole, requestedRole)) return <Navigate to="/login" replace />
  return <Workspace key={requestedRole} role={requestedRole} section={section} leave={leave} />
}

function NotFound() {
  return (
    <>
      <InnerHeader />
      <Page title="Страница не найдена">
        <section className="container interior">
          <h1>Страница не найдена</h1>
          <Link className="button button-primary" to="/">На главную</Link>
        </section>
      </Page>
    </>
  )
}
