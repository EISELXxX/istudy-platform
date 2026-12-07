import { useRef, useState } from 'react'
import { Link } from 'react-router'
import type { Announcement, View } from './model'
import { Empty, Panel, formatDate, groupName } from './ui'
import { WorkshopIcon } from './WorkshopIcon'
import './teacher-tools.css'

export function AnnouncementBoard({ data, title }: { data: View; title: string }) {
  const [selected, setSelected] = useState<Announcement>()
  const dialog = useRef<HTMLDialogElement>(null)
  const audience = (item: Announcement) => item.organisation ? 'Все филиалы' : item.groupId ? groupName(data, item.groupId)
    : item.groupIds ? item.groupIds.map(id => groupName(data, id)).join(', ') : 'Весь филиал'
  return <Panel title={title}>
    {data.announcements.length ? <ul className="teacher-notice-grid">
      {[...data.announcements].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map(item => <li key={item.id}>
        <button type="button" className="teacher-notice" onClick={() => { setSelected(item); dialog.current?.showModal() }}>
          <span className="teacher-notice-icon"><WorkshopIcon name="announcements" /></span>
          <strong>{item.title}</strong><span className="teacher-notice-excerpt">{item.body}</span>
          <small>{formatDate(item.createdAt)}</small>
        </button>
      </li>)}
    </ul> : <Empty>Объявлений пока нет.</Empty>}
    <dialog ref={dialog} className="teacher-notice-dialog" aria-labelledby="announcement-title">
      {selected && <>
        <h2 id="announcement-title">{selected.title}</h2>
        <p className="cab-muted">{formatDate(selected.createdAt)} · {audience(selected)}</p>
        <p className="cab-text">{selected.body}</p>
        <div className="cab-links">
          {selected.lessonId && <Link className="text-link" onClick={() => dialog.current?.close()}
            to={'/cabinet/' + data.actor.role + '/schedule?lesson=' + encodeURIComponent(selected.lessonId)}>Открыть занятие</Link>}
          <form method="dialog"><button className="button button-outline" autoFocus>Закрыть</button></form>
        </div>
      </>}
    </dialog>
  </Panel>
}
