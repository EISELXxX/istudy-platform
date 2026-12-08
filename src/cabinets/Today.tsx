import sculpture from '../assets/signal-sculpture.jpg'
import { useEffect } from 'react'
import { Link, useLocation } from 'react-router'
import { walletBalance } from './access'
import { lessonRange } from './calendar-time'
import { type Lesson, type View } from './model'
import { effectiveTeacher } from './schedule-policy'
import { studentHomework, studentReviewHistory } from './student-learning'
import { Empty, formatDate, submissionStatuses, upcoming, userName } from './ui'
import './today.css'

const base = '/cabinet/student'
const timeZone = 'Asia/Almaty'
const shortDate = new Intl.DateTimeFormat('ru-RU', { month: 'short', day: 'numeric', timeZone })
const dayHeading = new Intl.DateTimeFormat('ru-RU', { weekday: 'long', day: 'numeric', month: 'long', timeZone })
const materialPath = (id: string) => base + '/library/' + encodeURIComponent(id) + '?from=today'
const lessonPath = (id: string) => base + '/schedule?lesson=' + encodeURIComponent(id)
const homeworkPath = (id: string) => base + '/homework?task=' + encodeURIComponent(id)

function Arrow() {
  return <span className="today-arrow" aria-hidden="true">→</span>
}

function NextLesson({ data, lesson }: { data: View; lesson?: Lesson }) {
  const group = data.groups.find(item => item.id === lesson?.groupId)
  const instructor = lesson && effectiveTeacher(lesson, group)
  const room = data.rooms?.find(item => item.id === lesson?.roomId)
  const place = [data.branches[0]?.title, room?.title].filter(Boolean).join(' · ')
  return <section className="today-focus today-next-lesson" aria-labelledby="today-action-title">
    <img className="today-sculpture" src={sculpture} width="560" height="467" alt="" />
    <div className="today-focus-meta"><span className="today-kicker">Ближайшее занятие</span></div>
    <h2 id="today-action-title">{lesson?.title ?? 'Занятия пока не назначены'}</h2>
    {lesson && <>
      <p className="today-lesson-time"><time dateTime={lesson.startsAt}>{dayHeading.format(new Date(lesson.startsAt))}</time> · {lessonRange(lesson)}</p>
      {instructor && <p className="today-instruction">{userName(data, instructor)}{lesson.substituteId && ' · замена'}</p>}
      {place && <p className="today-instruction">{place}</p>}
    </>}
    <div className="today-focus-actions">
      <Link className="button button-primary today-primary" to={lesson ? lessonPath(lesson.id) : base + '/schedule'}>
        {lesson ? 'Открыть занятие' : 'Открыть расписание'} <Arrow />
      </Link>
    </div>
  </section>
}

function HomeworkPreview({ data, lesson }: { data: View; lesson?: Lesson }) {
  const outstanding = studentHomework(data, 'upcoming', null).filter(item => !item.answer || item.answer.status === 'revise')
  const linked = lesson && outstanding.find(item => item.task.lessonId === lesson.id)
  const preparation = linked ?? outstanding[0]
  const material = lesson && data.materials.find(item => item.lessonId === lesson.id)
  return <section className="today-calendar today-preparation" aria-labelledby="today-preparation-title">
    <div className="today-calendar-heading">
      <h2 id="today-preparation-title">{linked || (!preparation && material) ? 'Подготовка к занятию' : 'Ближайшие задания'}</h2>
      <Link to={base + '/homework'} aria-label="Открыть дневник"><Arrow /></Link>
    </div>
    {preparation ? <>
      <h3><Link className="today-title-link" to={homeworkPath(preparation.task.id)}>{preparation.task.title}</Link></h3>
      <p className="today-calendar-context">До <time dateTime={preparation.task.dueAt}>{formatDate(preparation.task.dueAt)}</time></p>
      <p className="today-calendar-context">{preparation.answer ? 'Посмотрите замечание преподавателя' : 'Выполните работу офлайн'}</p>
    </> : !material && <p className="today-calendar-context">Новых заданий пока нет.</p>}
    {material && <Link className="today-link" to={materialPath(material.id)} id={'today-prep-material-' + material.id}>Памятка · {material.title} <Arrow /></Link>}
  </section>
}

export function Today({ data }: { data: View }) {
  const location = useLocation()
  const returnMaterial = location.state?.focusMaterial
  useEffect(() => {
    if (typeof returnMaterial !== 'string') return
    const frame = requestAnimationFrame(() => {
      const row = document.getElementById('today-material-' + returnMaterial)
        ?? document.getElementById('today-prep-material-' + returnMaterial)
      row?.focus({ preventScroll: true })
      row?.scrollIntoView({ block: 'nearest' })
    })
    return () => cancelAnimationFrame(frame)
  }, [returnMaterial])
  const group = data.groups[0]
  const lesson = upcoming(data)[0]
  const materials = [...data.materials].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)).slice(0, data.actor.overviewMaterials ?? 3)
  const announcements = data.announcements.slice(0, 3)
  const review = studentReviewHistory(data)[0]
  return <div className="today-workbook">
    <header className="today-masthead">
      <div><h1>Сегодня</h1><p className="today-date">{dayHeading.format(new Date())}</p></div>
      {group && <Link className="today-group" to={base + '/profile'}><strong>{group.title} · {group.level}</strong><span>{userName(data, group.teacherId)}</span></Link>}
    </header>
    <div className="today-spread">
      <NextLesson data={data} lesson={lesson} />
      <HomeworkPreview data={data} lesson={lesson} />
    </div>
    <div className="today-index">
      <section aria-labelledby="today-materials-title">
        <div className="today-section-head">
          <h2 id="today-materials-title">Свежие материалы</h2>
          <Link className="today-link" to={base + '/library'}>Все материалы <Arrow /></Link>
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
      <aside className="today-side-notes" aria-label="Обратная связь, объявления и баланс">
        {review && <section className="today-news">
          <div className="today-section-head"><h2>Последняя проверка</h2></div>
          <article><h3><Link className="today-link" to={homeworkPath(review.taskId)}>{review.title}</Link></h3>
            <p>{submissionStatuses[review.status]}{review.score === undefined ? '' : ' · ' + review.score + ' из 100'}</p>
            {review.feedback && <p className="today-latest-feedback">{review.feedback}</p>}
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
