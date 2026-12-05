import { useState } from 'react'
import { Link, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router'
import { Home } from './Home'
import { Brand, Footer, Page } from './layout'
import { cabinetPath, canOpenCabinet, roleContent, roleFromPath, roles, type Role } from './roles'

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
        <Route path="/cabinet/:role" element={<CabinetRoute currentRole={role} leave={() => changeRole(null)} />} />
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
          <p className="intro">Откройте демонстрационный кабинет. Для входа достаточно выбрать один из учебных профилей.</p>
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
  const { pathname } = useLocation()
  const requestedRole = roleFromPath(pathname)
  if (!requestedRole) return <NotFound />
  if (!canOpenCabinet(currentRole, requestedRole)) return <Navigate to="/login" replace />
  const content = roleContent[requestedRole]

  return (
    <>
      <InnerHeader><button className="button button-outline" type="button" onClick={leave}>Сменить роль</button></InnerHeader>
      <Page title={content.title}>
        <section className="container interior" aria-labelledby="cabinet-title">
          <p className="overline">Демопрофиль · {content.name}</p>
          <h1 id="cabinet-title">{content.title}</h1>
          <p className="intro">{content.description}</p>
          <article className="workspace-panel">
            <h2>{content.heading}</h2>
            <p>{content.detail}</p>
            <p className="workspace-note">Это стартовый экран кабинета. Здесь появятся инструменты для вашей роли.</p>
          </article>
        </section>
      </Page>
    </>
  )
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
