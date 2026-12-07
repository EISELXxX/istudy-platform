import { homeworkResults } from './homework-results'
import { Link } from 'react-router'
import { cabinetPath } from '../roles'
import { localDay, moneyLabel, periodBalance } from './billing'
import type { View } from './model'
import { formatDate, groupName, upcoming, userName } from './ui'
import { WorkshopIcon } from './WorkshopIcon'
import './staff.css'

export function StaffHome({ data }: { data: View }) {
  const teacher = data.actor.role === 'teacher'
  const base = cabinetPath(data.actor.role)
  const next = upcoming(data)[0]
  const tasks = [...data.homework].sort((a, b) => a.dueAt.localeCompare(b.dueAt))
  const nextTask = tasks.find(task => Date.parse(task.dueAt) >= Date.now()) ?? tasks.at(-1)
  const checked = homeworkResults(data.submissions).length
  const activeStudents = data.users.filter(user => user.role === 'student' && user.status === 'active')
  const teachers = data.users.filter(user => user.role === 'teacher')
  const ledger = [...data.coins].sort((a,b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 3)
  const activity = [...data.activity].sort((a,b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 5)
  const leadCount = (data.leads ?? []).filter(item => item.stage !== 'enrolled' && item.stage !== 'closed').length
  const today = localDay()
  const overdue = (data.billingPeriods ?? []).map(period => periodBalance(period, data.payments ?? [], today))
    .filter(item => item.status === 'overdue').reduce((sum, item) => sum + item.balance, 0)
  const unread = (data.feedback ?? []).filter(item => !item.reviewedAt).length
  const nextUrl = next ? base + '/schedule?lesson=' + encodeURIComponent(next.id) : base + '/schedule'

  return <div className="staff-home">
    <header className="staff-heading">
      <h1>{teacher ? 'Рабочий стол' : 'Работа филиала'}</h1>
      <p>{data.actor.name} <span aria-hidden="true">·</span> {data.branches[0]?.title}</p>
    </header>

    <div className="staff-desk">
      {teacher ? <section className="staff-feature">
        <div className="staff-feature-label"><WorkshopIcon name="homework"/> Проверка домашних работ</div>
        <h2>{nextTask?.title ?? 'Домашних заданий пока нет'}</h2>
        <p>{nextTask ? groupName(data, nextTask.groupId) + ' · До ' + formatDate(nextTask.dueAt) : 'Назначьте задание и внесите результаты после занятия.'}</p>
        <Link className="staff-feature-link" to={base + '/homework' + (nextTask ? '?task=' + encodeURIComponent(nextTask.id) : '')}>
          {nextTask ? 'Открыть журнал задания' : 'Открыть задания'} <span aria-hidden="true">→</span></Link>
      </section> : <section className="staff-feature staff-feature-manager">
        <div className="staff-feature-label"><WorkshopIcon name="schedule"/> Ближайшее занятие</div>
        <h2>{next?.title ?? 'Расписание свободно'}</h2>
        <p>{next ? formatDate(next.startsAt) + ' · ' + groupName(data, next.groupId) : 'В расписание можно добавить занятие для группы.'}</p>
        <Link className="staff-feature-link" to={nextUrl}>{next ? 'Открыть занятие' : 'Открыть расписание'} <span aria-hidden="true">→</span></Link>
      </section>}
      <section className="staff-tools">
        <h2>{teacher ? 'Преподавание' : 'Управление'}</h2>
        <Link to={base + (teacher ? '/library/new' : '/students')}><WorkshopIcon name={teacher ? 'library' : 'groups'}/>{teacher ? 'Опубликовать материал' : 'Найти ученика'}<span aria-hidden="true">→</span></Link>
        <Link to={base + (teacher ? '/attendance' : '/coins')}><WorkshopIcon name={teacher ? 'attendance' : 'coins'}/>{teacher ? 'Отметить посещаемость' : 'Открыть журнал iCoins'}<span aria-hidden="true">→</span></Link>
        <Link to={base + (teacher ? '/homework?new=1' : '/analytics')}><WorkshopIcon name={teacher ? 'homework' : 'progress'}/>{teacher ? 'Назначить задание' : 'Аналитика филиала'}<span aria-hidden="true">→</span></Link>
        {!teacher && <>
          <Link to={base + '/leads'}><WorkshopIcon name="homework"/>Заявки в работе<span>{leadCount}</span></Link>
          <Link to={base + '/billing'}><WorkshopIcon name="coins"/>Просрочено<span>{moneyLabel(overdue)}</span></Link>
          <Link to={base + '/analytics?tab=feedback'}><WorkshopIcon name="announcements"/>Новые отзывы<span>{unread}</span></Link>
        </> }
      </section>
    </div>
    <div className="staff-worklist">
      <section className="staff-sheet">
        <h2>{teacher ? 'Ближайшее занятие' : 'Состав филиала'}</h2>
        {teacher ? next ? <div className="staff-lesson"><time dateTime={next.startsAt}>{formatDate(next.startsAt)}</time>
          <h3><Link to={nextUrl}>{next.title}</Link></h3><p>{groupName(data, next.groupId)}</p></div> : <p>Предстоящих занятий пока нет.</p>
        : <dl className="staff-roster">
          <div><dt><Link to={base+'/students'}>Активные ученики</Link></dt><dd>{activeStudents.length}</dd></div>
          <div><dt><Link to={base+'/groups'}>Группы</Link></dt><dd>{data.groups.length}</dd></div>
          <div><dt><Link to={base+'/teachers'}>Преподаватели</Link></dt><dd>{teachers.length}</dd></div>
          <div><dt><Link to={base+'/analytics'}>Проверено домашних работ</Link></dt><dd>{checked}</dd></div>
        </dl>}
        {teacher && <Link className="text-link" to={base + '/schedule'}>Всё расписание</Link>}
      </section>
      <section className="staff-sheet">
        <h2>{teacher ? 'Мои группы' : 'Последние операции iCoins'}</h2>
        {teacher ? <>
          {data.groups.length ? <ul className="staff-list">{data.groups.slice(0, 3).map(group => <li key={group.id}>
            <strong>{group.title}</strong><small>{group.level} · Учеников: {data.enrollments.filter(item => item.groupId === group.id && !item.endedAt).length}</small>
          </li>)}</ul> : <p>Группы пока не назначены.</p>}
          <Link className="text-link" to={base + '/groups'}>Все группы ({data.groups.length})</Link>
        </> : ledger.length ? <ul className="staff-list">{ledger.map(entry => <li className="staff-entry" key={entry.id}>
          <div><strong>{userName(data, entry.studentId)}</strong><small>{entry.reason}</small></div>
          <b>{entry.delta > 0 ? '+' : '−'}{Math.abs(entry.delta)}</b></li>)}</ul> : <p>В журнале пока нет операций.</p>}
      </section>
    </div>
    <section className="staff-activity"><h2>Последние действия</h2>
      {activity.length ? <ul className="staff-list">{activity.map(item => <li className="staff-event" key={item.id}>
        <span>{item.text}</span><time dateTime={item.createdAt}>{formatDate(item.createdAt)}</time></li>)}</ul>
        : <p>Здесь появятся сохранённые изменения {teacher ? 'в ваших группах' : 'филиала'}.</p>}
    </section>
  </div>
}
