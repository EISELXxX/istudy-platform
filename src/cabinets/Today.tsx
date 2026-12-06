import { useEffect } from 'react'
import { Link, useLocation } from 'react-router'
import { walletBalance } from './access'
import { type Lesson, type View } from './model'
import { Empty, formatDate, submissionStatuses, upcoming, userName } from './ui'
import './today.css'

const base = '/cabinet/student'
const timeZone = 'Asia/Almaty'
const shortDate = new Intl.DateTimeFormat('ru-RU', { month: 'short', day: 'numeric', timeZone })
const dayHeading = new Intl.DateTimeFormat('ru-RU', { weekday: 'long', day: 'numeric', month: 'long', timeZone })
const dayNumber = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', timeZone })
const weekday = new Intl.DateTimeFormat('ru-RU', { weekday: 'short', timeZone })
const monthAndDay = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', timeZone })
const time = new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit', timeZone })
const materialPath = (id: string) => `${base}/library/${encodeURIComponent(id)}?from=today`

function Arrow() {
  return <span className="today-arrow" aria-hidden="true">→</span>
}

function StudyOrbit() {
  return <svg className="today-orbit" viewBox="0 0 238 210" fill="none" aria-hidden="true">
    <g transform="rotate(-23 119 111)">
      <ellipse cx="119" cy="111" rx="109" ry="59" stroke="#c5baff" strokeOpacity=".56" />
      <ellipse cx="119" cy="111" rx="88" ry="46" stroke="#d9d2ff" strokeOpacity=".23" />
      <circle cx="214" cy="82" r="5" fill="#ffb458"/>
    </g>
    <g transform="rotate(-13 118 107)" strokeLinejoin="round">
      <path d="m46 60 67 13 74-12 4 92-73 17-72-22Z" fill="#171153" stroke="#151044" strokeWidth="2.5"/>
      <path d="m50 58 63 14 69-13 3 91-68 15-68-21Z" fill="#c4bcff" stroke="#211568" strokeWidth="2"/>
      <path d="M54 49q36 1 62 21 32-9 64-2l-3 78q-32-8-61 11-28-21-63-22Z" fill="#e9e5ff" stroke="#20165f" strokeWidth="2"/>
      <path d="M116 70q29-15 65-12l-5 80q-30-4-60 19Z" fill="#fcfaff" stroke="#20165f" strokeWidth="2"/>
      <path d="M65 72q20 2 37 12M65 82q17 2 34 11M65 94q17 2 27 8M131 84q16-6 34-7M131 95q15-6 32-7M130 106q12-5 23-6" stroke="#8275b4" strokeWidth="2.4" strokeLinecap="round"/>
      <path d="M153 62q6-2 13-2l-2 25-6-3-7 7Z" fill="#ff9b36"/>
    </g>
    <path d="m41 134 1.5 5.5 5.5 1.5-5.5 1.5L41 148l-1.5-5.5-5.5-1.5 5.5-1.5Z" fill="#ffcd8d"/>
  </svg>
}

function nextHomework(data: View) {
  const responses = new Map(data.submissions.map(answer => [answer.homeworkId, answer]))
  const actionable = data.homework.filter(task => {
    const response = responses.get(task.id)
    return !response || response.status === 'revise'
  }).sort((a, b) => {
    const revisionFirst = Number(responses.get(b.id)?.status === 'revise') - Number(responses.get(a.id)?.status === 'revise')
    return revisionFirst || Date.parse(a.dueAt) - Date.parse(b.dueAt)
  })
  return actionable[0]
}

function NextAction({ data, lesson, task }: { data: View; lesson?: Lesson; task?: View['homework'][number] }) {
  const response = task && data.submissions.find(answer => answer.homeworkId === task.id)
  const overdue = task && Date.parse(task.dueAt) < Date.now()
  const latestResponse = [...data.submissions].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0]

  return <section className="today-focus" aria-labelledby="today-action-title">
    <StudyOrbit />
    <div className="today-focus-meta">
      <span className="today-kicker">{task ? 'Домашнее задание' : lesson ? 'Следующее занятие' : 'Самоподготовка'}</span>
      {response && <span className="today-status">{submissionStatuses[response.status]}</span>}
    </div>
    <h2 id="today-action-title">{task?.title ?? lesson?.title ?? 'Материалы для повторения'}</h2>
    <p className="today-instruction">{task ? (response?.feedback || task.body) : lesson ? (lesson.body || 'Подробности занятия доступны в расписании.') : 'Откройте библиотеку своей группы.'}</p>
    {task && <p className={'today-due' + (overdue ? ' is-overdue' : '')}>
      {overdue ? 'Срок прошёл · ' : 'Сдать до '}<time dateTime={task.dueAt}>{formatDate(task.dueAt)}</time>
    </p>}
    <div className="today-focus-actions">
      <Link className="button button-primary today-primary" to={task ? `${base}/homework?task=${encodeURIComponent(task.id)}` : lesson ? base + '/schedule' : base + '/library'}>
        {task ? response ? 'Доработать ответ' : 'Открыть задание' : lesson ? 'К расписанию' : 'В библиотеку'} <Arrow />
      </Link>
      {!task && latestResponse && <Link className="today-link" to={`${base}/homework?task=${encodeURIComponent(latestResponse.homeworkId)}`}>Последняя работа · {submissionStatuses[latestResponse.status]}</Link>}
    </div>
  </section>
}

function LessonPreview({ lesson, data }: { lesson?: Lesson; data: View }) {
  const group = data.groups.find(item => item.id === lesson?.groupId)
  return <section className="today-calendar" aria-labelledby="today-lesson-title">
    <div className="today-calendar-heading"><h2 id="today-lesson-title">Ближайший урок</h2>
      <Link to={base + '/schedule'} aria-label="Открыть расписание"><Arrow /></Link>
    </div>
    {lesson ? <>
      <div className="today-calendar-date">
        <time dateTime={lesson.startsAt} className="today-calendar-number">{dayNumber.format(new Date(lesson.startsAt))}</time>
        <p><span>{monthAndDay.formatToParts(new Date(lesson.startsAt)).find(part => part.type === 'month')?.value}</span><small>{weekday.format(new Date(lesson.startsAt))} · {time.format(new Date(lesson.startsAt))}</small></p>
      </div>
      <h3>{lesson.title}</h3>
      {group && <p className="today-calendar-context">{group.title}</p>}
    </> : <p className="today-calendar-context">Предстоящих занятий пока нет.</p>}
  </section>
}

export function Today({ data }: { data: View }) {
  const location = useLocation()
  const returnMaterial = location.state?.focusMaterial
  useEffect(() => {
    if (typeof returnMaterial !== 'string') return
    const frame = requestAnimationFrame(() => {
      const row = document.getElementById('today-material-' + returnMaterial)
      row?.focus({ preventScroll: true })
      row?.scrollIntoView({ block: 'nearest' })
    })
    return () => cancelAnimationFrame(frame)
  }, [returnMaterial])
  const group = data.groups[0]
  const lesson = upcoming(data)[0]
  const task = nextHomework(data)
  const materials = [...data.materials].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)).slice(0, data.actor.overviewMaterials ?? 3)
  const announcements = data.announcements.slice(0, 3)
  return <div className="today-workbook">
    <header className="today-masthead">
      <div><h1>Сегодня</h1><p className="today-date">{dayHeading.format(new Date())}</p></div>
      {group && <Link className="today-group" to={base + '/profile'}><strong>{group.title} · {group.level}</strong><span>{userName(data, group.teacherId)}</span></Link>}
    </header>
    <div className="today-spread">
      <NextAction data={data} lesson={lesson} task={task} />
      {!task && lesson ? <section className="today-calendar" aria-labelledby="today-plan-title">
        <div className="today-calendar-heading"><h2 id="today-plan-title">Расписание</h2><Link to={base + '/schedule'} aria-label="Открыть расписание"><Arrow /></Link></div>
        <p className="today-calendar-slot">{dayHeading.format(new Date(lesson.startsAt))}</p>
        <time className="today-calendar-number" dateTime={lesson.startsAt}>{time.format(new Date(lesson.startsAt))}</time>
        {group && <p className="today-calendar-context">{group.title}</p>}
      </section> : <LessonPreview data={data} lesson={lesson} />}
    </div>
    <div className="today-index">
      <section aria-labelledby="today-materials-title">
        <div className="today-section-head">
          <h2 id="today-materials-title">Свежие материалы</h2>
          <Link className="today-link" to={base + '/library'}>В библиотеку <Arrow /></Link>
        </div>
        {materials.length ? <ul className="today-materials">
          {materials.map(material => <li key={material.id}>
            <Link to={materialPath(material.id)} id={'today-material-' + material.id}>
              <span className="today-file" aria-hidden="true"><i /></span>
              <span className="today-material-copy"><small lang="en">{material.category}</small><strong>{material.title}</strong></span>
              <time dateTime={material.publishedAt}>{shortDate.format(new Date(material.publishedAt))}</time>
              <Arrow />
            </Link>
          </li>)}
        </ul> : <Empty>В вашей группе пока нет публикаций.</Empty>}
      </section>
      <aside className="today-side-notes" aria-label="Новости и баланс">
        <section className="today-news"><div className="today-section-head">
          <h2>Объявления</h2><Link to={base + '/announcements'} aria-label="Все объявления"><Arrow /></Link>
        </div>
          {announcements.length ? announcements.map(note => <article key={note.id}>
            <time dateTime={note.createdAt}>{shortDate.format(new Date(note.createdAt))}</time><h3>{note.title}</h3>
            <p>{note.body}</p>
          </article>) : <Empty>Объявлений пока нет.</Empty>}
        </section>
        <Link className="today-wallet" to={base + '/coins'}>
          <span>Мой баланс</span><strong>{walletBalance(data, data.actor.id)} iCoins</strong><Arrow />
        </Link>
      </aside>
    </div>
  </div>
}
