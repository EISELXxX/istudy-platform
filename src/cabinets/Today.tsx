import { homeworkResults } from './homework-results'
import sculpture from '../assets/signal-sculpture.jpg'
import { useEffect } from 'react'
import { Link, useLocation } from 'react-router'
import { walletBalance } from './access'
import { type Lesson, type View } from './model'
import { studentHomework } from './student-learning'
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

const lessonPath = (lesson?: Lesson) => base + '/schedule' + (lesson ? '?lesson=' + encodeURIComponent(lesson.id) : '')

function Arrow() {
  return <span className="today-arrow" aria-hidden="true">→</span>
}

function NextAction({ data, lesson, task }: { data: View; lesson?: Lesson; task?: View['homework'][number] }) {
  const checked = homeworkResults(data.submissions)
  const response = task && checked.find(answer => answer.homeworkId === task.id)
  const overdue = task && Date.parse(task.dueAt) < Date.now()
  const latestResponse = checked.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0]

  return <section className="today-focus" aria-labelledby="today-action-title">
    <img className="today-sculpture" src={sculpture} width="560" height="467" alt="" />
    <div className="today-focus-meta">
      <span className="today-kicker">{task ? 'Домашнее задание' : lesson ? 'Следующее занятие' : 'Самоподготовка'}</span>
      {task && <span className="today-status">{submissionStatuses[response?.status ?? 'submitted']}</span>}
    </div>
    <h2 id="today-action-title">{task?.title ?? lesson?.title ?? 'Материалы для повторения'}</h2>
    <p className="today-instruction">{task ? (response?.feedback || task.body) : lesson ? (lesson.body || 'Подробности занятия доступны в расписании.') : 'Откройте библиотеку своей группы.'}</p>
    {task && <p className={'today-due' + (overdue ? ' is-overdue' : '')}>
      {overdue ? 'Срок прошёл · ' : 'Выполнить до '}<time dateTime={task.dueAt}>{formatDate(task.dueAt)}</time>
    </p>}
    <div className="today-focus-actions">
      <Link className="button button-primary today-primary" to={task ? `${base}/homework?task=${encodeURIComponent(task.id)}` : lesson ? lessonPath(lesson) : base + '/library'}>
        {task ? 'Открыть задание' : lesson ? 'К расписанию' : 'В библиотеку'} <Arrow />
      </Link>
      {!task && latestResponse && <Link className="today-link" to={`${base}/homework?task=${encodeURIComponent(latestResponse.homeworkId)}`}>Последняя работа · {submissionStatuses[latestResponse.status]}</Link>}
    </div>
  </section>
}

function LessonPreview({ lesson, data }: { lesson?: Lesson; data: View }) {
  const group = data.groups.find(item => item.id === lesson?.groupId)
  return <section className="today-calendar" aria-labelledby="today-lesson-title">
    <div className="today-calendar-heading"><h2 id="today-lesson-title">Ближайший урок</h2>
      <Link to={lessonPath(lesson)} aria-label="Открыть расписание"><Arrow /></Link>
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
  const task = studentHomework(data, 'upcoming', null).find(item => !item.answer || item.answer.status === 'revise')?.task
  const materials = [...data.materials].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)).slice(0, data.actor.overviewMaterials ?? 3)
  const announcements = data.announcements.slice(0, 3)
  const review = homeworkResults(data.submissions)
    .sort((a, b) => (b.reviewedAt ?? b.updatedAt).localeCompare(a.reviewedAt ?? a.updatedAt))[0]
  const reviewedTask = review && data.homework.find(item => item.id === review.homeworkId)
  return <div className="today-workbook">
    <header className="today-masthead">
      <div><h1>Сегодня</h1><p className="today-date">{dayHeading.format(new Date())}</p></div>
      {group && <Link className="today-group" to={base + '/profile'}><strong>{group.title} · {group.level}</strong><span>{userName(data, group.teacherId)}</span></Link>}
    </header>
    <div className="today-spread">
      <NextAction data={data} lesson={lesson} task={task} />
      {!task && lesson ? <section className="today-calendar" aria-labelledby="today-plan-title">
        <div className="today-calendar-heading"><h2 id="today-plan-title">Расписание</h2><Link to={lessonPath(lesson)} aria-label="Открыть расписание"><Arrow /></Link></div>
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
        {task && review && reviewedTask && task.id !== reviewedTask.id && <section className="today-news">
          <div className="today-section-head"><h2>Последняя проверка</h2></div>
          <article><h3><Link className="today-link" to={base + '/homework?task=' + encodeURIComponent(reviewedTask.id)}>{reviewedTask.title}</Link></h3>
            <p>{submissionStatuses[review.status]}{review.score === undefined ? '' : ' · ' + review.score + ' из 100'}</p>
          </article>
        </section>}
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
