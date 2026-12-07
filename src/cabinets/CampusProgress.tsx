import { checkStatuses } from './group-checks'
import { dayLabel } from './billing'
import { wasPresent } from './model'
import { homeworkResults } from './homework-results'
import { Link } from 'react-router'
import { Status } from './HomeworkReview'
import { attendanceStatuses, type View } from './model'
import { formatDate } from './ui'
import './progress.css'

function Metric({ label, value, total, detail, to }: {
  label: string; value: number; total: number; detail: string; to: string
}) {
  return <section className="progress-metric">
    <h2><Link to={to}>{label} <span aria-hidden="true">↗</span></Link></h2>
    {total > 0 ? <>
      <p className="progress-number"><strong>{value}</strong><span> / {total}</span></p>
      <progress value={value} max={total} aria-label={detail} />
      <p>{detail}</p>
    </> : <p className="progress-none">Данных пока нет</p>}
  </section>
}

export function CampusProgress({ data }: { data: View }) {
  const lessons = new Map(data.lessons.map(lesson => [lesson.id, lesson]))
  const marks = [...data.attendance].sort((a, b) =>
    (lessons.get(b.lessonId)?.startsAt ?? '').localeCompare(lessons.get(a.lessonId)?.startsAt ?? ''))
  const tasks = new Map(data.homework.map(task => [task.id, task.title]))
  const reviewed = homeworkResults(data.submissions).filter(answer => tasks.has(answer.homeworkId))
    .sort((a, b) => (b.reviewedAt ?? b.updatedAt).localeCompare(a.reviewedAt ?? a.updatedAt))
  return <div className="progress-page">
    <div className="progress-band">
      <Metric label="Посещаемость" value={marks.filter(item => wasPresent(item.status)).length}
        total={marks.filter(mark => mark.status !== 'sick').length} detail="Посещено из отмеченных занятий" to="/cabinet/student/lessons" />
      <Metric label="Домашние работы" value={reviewed.filter(item => item.status === 'accepted').length}
        total={data.homework.length} detail="Выполнено из назначенных заданий" to="/cabinet/student/homework" />
      <Metric label="Практика" value={data.attempts.filter(item => item.correct).length} total={data.attempts.length}
        detail="Примеров с верным последним ответом" to="/cabinet/student/library" />
    </div>
    <section className="progress-log"><h2>Работы, проверенные на занятии</h2>
      {reviewed.length ? <ul>{reviewed.map(answer => {
        const checkedAt = answer.reviewedAt ?? answer.updatedAt
        return <li className="progress-review" key={answer.id}>
          <div className="progress-review-copy">
            <Link className="org-link" to={'/cabinet/student/homework?task=' + encodeURIComponent(answer.homeworkId)}>{tasks.get(answer.homeworkId)}</Link>
            <time dateTime={checkedAt}>{formatDate(checkedAt)}</time>
            {answer.feedback && <p className="cab-text">{answer.feedback}</p>}
          </div>
          <div className="progress-review-result"><Status status={answer.status} />
            {answer.score !== undefined && <strong>{answer.score} из 100</strong>}
          </div>
        </li>
      })}</ul> : <p>Здесь появятся результаты и замечания к проверенным работам.</p>}
    </section>
    {!!data.groupChecks?.length && <section className="progress-log"><h2>Зачёты</h2>
      <ul className="org-lines">{data.groupChecks.map(check => {
        const result = check.results.find(item => item.studentId === data.actor.id)
        return <li key={check.id}><div><strong>{check.title}</strong><small>{dayLabel(check.date)}</small></div>
          <span>{result ? checkStatuses[result.status] : 'Без отметки'}</span></li>
      })}</ul>
    </section>}
    <section className="progress-log"><h2>История посещаемости</h2>
      {marks.length ? <ul>{marks.map(mark => {
        const lesson = lessons.get(mark.lessonId)
        return <li key={mark.lessonId}><div><strong>{lesson?.title ?? 'Занятие'}</strong>
          {lesson && <time dateTime={lesson.startsAt}>{formatDate(lesson.startsAt)}</time>}</div>
          <span className={'progress-' + mark.status}>
            {attendanceStatuses[mark.status]}</span>
        </li>
      })}</ul> : <p>Здесь появятся занятия, на которых преподаватель отметит посещаемость.</p>}
    </section>
  </div>
}
