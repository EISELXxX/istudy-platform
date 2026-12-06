import { Link } from 'react-router'
import type { View } from './model'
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
  return <div className="progress-page">
    <div className="progress-band">
      <Metric label="Посещаемость" value={marks.filter(item => item.status === 'present').length}
        total={marks.length} detail="Посещено из отмеченных занятий" to="/cabinet/student/lessons" />
      <Metric label="Домашние работы" value={data.submissions.filter(item => item.status === 'accepted').length}
        total={data.homework.length} detail="Принято из назначенных заданий" to="/cabinet/student/homework" />
      <Metric label="Практика" value={data.attempts.filter(item => item.correct).length} total={data.attempts.length}
        detail="Примеров с верным последним ответом" to="/cabinet/student/library" />
    </div>
    <section className="progress-log"><h2>История посещаемости</h2>
      {marks.length ? <ul>{marks.map(mark => {
        const lesson = lessons.get(mark.lessonId)
        return <li key={mark.lessonId}><div><strong>{lesson?.title ?? 'Занятие'}</strong>
          {lesson && <time dateTime={lesson.startsAt}>{formatDate(lesson.startsAt)}</time>}</div>
          <span className={mark.status === 'present' ? 'progress-present' : 'progress-absent'}>
            {mark.status === 'present' ? 'Присутствовал' : 'Отсутствовал'}</span>
        </li>
      })}</ul> : <p>Здесь появятся занятия, на которых преподаватель отметит посещаемость.</p>}
    </section>
  </div>
}
