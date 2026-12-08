import { useEffect, useRef, type ReactNode } from 'react'
import { Link, NavLink, useLocation } from 'react-router'
import { Brand, Page } from '../layout'
import { cabinetPath, roleContent, type Role } from '../roles'
import type { View } from './model'
import { WorkshopIcon } from './WorkshopIcon'

const menus = {
  student: [['', 'Сегодня'], ['homework', 'Дневник'], ['schedule', 'Расписание'], ['library', 'Материалы'], ['progress', 'Мой прогресс'], ['coins', 'iCoins'], ['announcements', 'Объявления'], ['profile', 'Профиль']],
  teacher: [['', 'Обзор'], ['groups', 'Мои группы'], ['schedule', 'Управление уроками'], ['library', 'Учебные материалы'], ['shared', 'Библиотека центра'], ['homework', 'Домашние задания'], ['attendance', 'Посещаемость'], ['coins', 'iCoins'], ['announcements', 'Объявления']],
  manager: [['', 'Обзор'], ['students', 'Ученики'], ['teachers', 'Преподаватели'], ['groups', 'Группы'], ['shared', 'Библиотека центра'], ['schedule', 'Расписание'], ['leads', 'Заявки'], ['billing', 'Оплата'], ['coins', 'iCoins'], ['branches', 'Филиалы'], ['attendance', 'Посещаемость'], ['announcements', 'Объявления'], ['analytics', 'Аналитика']],
  admin: [['', 'Обзор'], ['branches', 'Филиалы'], ['accounts', 'Профили и доступ'], ['settings', 'Настройки центра'], ['analytics', 'Отчёты сети'], ['journal', 'Журнал действий'], ['data', 'Данные и копии']],
} as const

export function sectionLabel(role: Role, section: string) {
  if (role === 'student' && section === 'shared') return 'Файлы центра'
  if (role === 'student' && section === 'lessons') return 'Расписание'
  return menus[role].find(([path]) => path === section)?.[1]
}

const iconNames: Record<string,string> = { '': 'today', students: 'groups', teachers: 'profile', analytics: 'progress', leads: 'homework', billing: 'coins', accounts: 'shield', shared: 'library', settings: 'lessons', journal: 'attendance', data: 'library' }

export function WorkshopShell({ role, section, data, title, animateEntry, consumeEntry, leave, children }: {
  role: Role; section: string; data?: View; title: string; animateEntry: boolean; consumeEntry: () => void; leave: () => void; children: ReactNode
}) {
  const modal = useRef<HTMLDialogElement>(null)
  const frame = useRef<HTMLDivElement>(null)
  const entryReady = animateEntry && !!data
  useEffect(() => {
    if (!entryReady) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
    if (reduced.matches || document.hidden) { consumeEntry(); return }
    const target = frame.current?.querySelector<HTMLElement>(window.matchMedia('(min-width: 1024px)').matches
      ? '.ws-brand .brand-symbol' : '.ws-mobile-brand .brand-symbol')
    if (typeof target?.animate !== 'function') { consumeEntry(); return }
    const motion = target.animate([{ transform: 'translateY(-3px) scale(.96)' }, { transform: 'none' }], {
      duration: window.matchMedia('(max-width: 640px)').matches ? 180 : 240, easing: 'cubic-bezier(.2, 0, 0, 1)',
    })
    let active = true
    const cancel = () => motion.cancel()
    window.addEventListener('pointerdown', cancel, { once: true })
    window.addEventListener('keydown', cancel, { once: true })
    document.addEventListener('visibilitychange', cancel, { once: true })
    reduced.addEventListener('change', cancel, { once: true })
    const finished = () => { if (active) consumeEntry() }
    void motion.finished.then(finished, finished)
    return () => {
      active = false
      cancel()
      window.removeEventListener('pointerdown', cancel)
      window.removeEventListener('keydown', cancel)
      document.removeEventListener('visibilitychange', cancel)
      reduced.removeEventListener('change', cancel)
    }
  }, [entryReady, consumeEntry])
  const {pathname} = useLocation()
  useEffect(() => { modal.current?.close() }, [pathname])
  const name = data?.actor.name ?? roleContent[role].name
  const identity = <div className="ws-person"><span className="ws-avatar" aria-hidden="true">{name.split(' ').map(s=>s[0]).slice(0,2).join('')}</span><span><strong>{name}</strong><small>{roleContent[role].label}</small></span></div>
  function navLabel(path: string, label: string) {
    if (role !== 'teacher') return label
    if (path === 'library') return 'Материалы'
    if (path === 'schedule') return 'Занятия'
    return label
  }
  function navLinks(parts: readonly (readonly [string,string])[]) {
    return parts.map(([path,label]) => {
      const destination = role === 'student' && ((path === 'library' && section === 'shared')
        || (path === 'schedule' && section === 'lessons')) ? section : path
      return <NavLink key={path} end={!path} to={cabinetPath(role) + (destination ? '/' + destination : '')} onClick={()=>modal.current?.close()}>
      <WorkshopIcon name={iconNames[path] ?? path}/><span>{navLabel(path, label)}</span></NavLink>
    })
  }
  const identityContext = role === 'admin' ? 'Все филиалы' : role === 'student'
    ? data?.groups[0]?.title : data?.branches[0]?.title
  const mainLinks = menus[role].slice(0, 5)
  const otherLinks = menus[role].slice(5)
  const roleSwitch = <button className="ws-switch" type="button" onClick={leave}><WorkshopIcon name="exit"/>Сменить роль</button>
  const openNav = () => modal.current?.showModal()
  return <div className={'ws-frame ws-' + role} ref={frame}>
    <a className="ws-skip" href="#workspace-content" onClick={e=>{e.preventDefault();document.getElementById('workspace-content')?.focus()}}>К содержимому</a>
    <aside className="ws-rail">
      <div className="ws-brand"><Brand/></div>
      <div className="ws-rail-body"><p className="ws-label">{roleContent[role].title}</p><nav aria-label="Разделы кабинета" className="ws-links">{navLinks(mainLinks)}<span className="ws-divider" aria-hidden="true"/>{navLinks(otherLinks)}</nav></div>
      <div className="ws-account">{identity}{roleSwitch}</div>
    </aside>
    <div className="ws-area">
      <header className="ws-topbar">
        <div className="ws-mobile-brand"><Brand/></div>
        <div className="ws-crumb"><span>{identityContext || roleContent[role].label}</span><span aria-hidden="true">/</span><strong>{sectionLabel(role, section)}</strong></div>
        <div className="ws-top-right"><span className="ws-demo">Деморежим</span>
          <Link className="ws-home" to="/">На главную <span aria-hidden="true">→</span></Link>
          <button className="ws-menu-trigger" type="button" onClick={openNav} aria-haspopup="dialog" aria-label="Меню кабинета"><WorkshopIcon name="menu"/></button></div>
      </header>
      <Page title={title}><div id="workspace-content" data-section={section} tabIndex={-1} className="cab-content ws-content">{children}</div></Page>
      <footer className="ws-footnote">Независимая учебная концепция · Данные демопрофилей вымышлены</footer>
    </div>
    {role === 'student' && <nav className="ws-bottom" aria-label="Основная навигация">{navLinks(menus.student.slice(0,4))}
      <button type="button" onClick={openNav} aria-haspopup="dialog" data-current={!menus.student.slice(0,4).some(([path]) => path === section) && section !== 'shared' && section !== 'lessons'}><WorkshopIcon name="more"/>Ещё</button></nav>}
    <dialog className="ws-dialog" ref={modal} aria-labelledby="ws-menu-title">
      <div className="ws-dialog-heading"><h2 id="ws-menu-title">Меню кабинета</h2><button className="ws-menu-close" type="button" aria-label="Закрыть меню" onClick={()=>modal.current?.close()}><WorkshopIcon name="close"/></button></div>
      {identity}<nav aria-label="Все разделы кабинета" className="ws-links">{navLinks(menus[role])}</nav>
      <div className="ws-dialog-foot"><Link to="/">На главную</Link>{roleSwitch}</div>
    </dialog>
  </div>
}
