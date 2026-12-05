import { useState } from 'react'
import { Link, Navigate, Route, Routes, useNavigate, useParams } from 'react-router'
import { Home } from './Home'
import { Brand, Footer, Page } from './layout'
import { cabinetPath, canOpenCabinet, roleContent, roleFromPath, roles, type Role } from './roles'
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
  return (
    <>
      <InnerHeader />
      <Page title="Вход">
        <section className="container interior" aria-labelledby="login-title">
          <p className="overline">Личный кабинет</p>
          <h1 id="login-title">Выберите свою роль</h1>
          <p className="intro">Выберите учебный профиль. Данные во всех трёх кабинетах общие для этого браузера. Вход в демо доступен без аккаунта.</p>
          <ul className="role-list">
            {roles.map((role) => (
              <li key={role}>
                <button className="role-choice" type="button" onClick={() => selectRole(role)}>
                  <span className="role-icon" aria-hidden="true">{roleContent[role].label[0]}</span>
                  <span><strong>{roleContent[role].label}</strong><span className="role-description">{roleContent[role].description}</span></span>
                  <span className="role-action" aria-hidden="true">Войти</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      </Page>
    </>
  )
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
