import { WorkshopIcon } from './cabinets/WorkshopIcon'
import brandMark from './assets/brand-mark.svg'
import { useEffect, useRef, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router'

export function Brand() {
  return (
    <Link className="brand" to="/" aria-label="iStudy — главная">
      <img className="brand-symbol" src={brandMark} width="80" height="68" alt="" />
      <span aria-hidden="true">iStudy</span>
    </Link>
  )
}

export function Page({ title, children }: { title: string; children: ReactNode }) {
  const main = useRef<HTMLElement>(null)
  const { pathname } = useLocation()

  useEffect(() => {
    document.title = `${title} — iStudy`
    window.scrollTo(0, 0)
    main.current?.focus({ preventScroll: true })
  }, [pathname, title])

  return <main id="main" ref={main} tabIndex={-1}>{children}</main>
}

const publicSections = [
  ['course', 'Курсы', 'lessons'],
  ['prices', 'Тарифы', 'coins'],
  ['branches', 'Филиалы', 'branches'],
] as const

export function PublicPage({ title, children, home = false }: { title: string; children: ReactNode; home?: boolean }) {
  const { search } = useLocation()
  const section = new URLSearchParams(search).get('section')
  return <div className="public-campus">
    <header className="public-header">
      <div className="container public-header-inner">
        <Brand />
        <nav className="public-sections" aria-label="Разделы главной страницы">
          {publicSections.map(([id, label, icon]) => <Link key={id} to={'/?section=' + id} aria-current={home && section === id ? 'location' : undefined}>
            <WorkshopIcon name={icon} />{label}
          </Link>)}
        </nav>
        {home
          ? <Link className="public-header-action" to="/login"><WorkshopIcon name="profile"/>Личный кабинет</Link>
          : <Link className="public-header-action" to="/"><WorkshopIcon name="today"/>На главную</Link>}
      </div>
    </header>
    <Page title={title}>{children}</Page>
    <footer className="public-footer">
      <div className="container public-footer-inner">
        <Brand />
        <p>Независимая демо-концепция, не официальный сайт iStudy</p>
        <Link to="/?section=faq">Частые вопросы</Link>
      </div>
    </footer>
  </div>
}
