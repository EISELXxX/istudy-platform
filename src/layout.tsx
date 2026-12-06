import brandMark from './assets/brand-mark.jpg'
import { useEffect, useRef, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router'

export function Brand() {
  return (
    <Link className="brand" to="/" aria-label="iStudy — главная">
      <img className="brand-sculpture" src={brandMark} width="56" height="47" alt="" />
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

export function Footer() {
  const { pathname } = useLocation()

  if (pathname.startsWith('/cabinet/')) return null
  return (
    <footer className="site-footer">
      <div className="container footer-inner">
        <Brand />
        <p>{pathname === '/'
          ? 'Независимая демо-концепция, не официальный сайт iStudy'
          : 'Независимый учебный прототип. Данные в кабинетах вымышлены.'}</p>
      </div>
    </footer>
  )
}
