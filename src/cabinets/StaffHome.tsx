import { Link } from 'react-router'
import { cabinetPath } from '../roles'
import { moneyLabel } from './billing'
import { homeworkResults } from './homework-results'
import type { Lesson, View } from './model'
import { managerAttention, teacherAgenda } from './staff-overview'
import { Empty, formatDate, groupName, upcoming, userName } from './ui'
import { WorkshopIcon } from './WorkshopIcon'
import './staff.css'

function lessonLink(base: string, section: string, lesson: Lesson) {
  return base + '/' + section + '?' + new URLSearchParams({ lesson: lesson.id, group: lesson.groupId })
}

export function StaffHome({ data }: { data: View }) {
  const teacher = data.actor.role === 'teacher'
  const base = cabinetPath(data.actor.role)
  const activity = [...data.activity].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 5)

  return <div className="staff-home">
    <header className="staff-heading">
      <h1>{teacher ? 'Рабочий стол' : 'Работа филиала'}</h1>
      <p>{data.actor.name} <span aria-hidden="true">·</span> {data.branches[0]?.title}</p>
    </header>
    {teacher ? <TeacherDesk data={data} base={base} /> : <ManagerDesk data={data} base={base} />}
    <section className="staff-activity"><h2>Последние действия</h2>
      {activity.length ? <ul className="staff-list">{activity.map(item => <li className="staff-event" key={item.id}>
        <span>{item.text}</span><time dateTime={item.createdAt}>{formatDate(item.createdAt)}</time>
      </li>)}</ul> : <Empty>Здесь появятся сохранённые изменения {teacher ? 'в ваших группах' : 'филиала'}.</Empty>}
    </section>
  </div>
}

function TeacherDesk({ data, base }: { data: View; base: string }) {
  const { next, pending } = teacherAgenda(data)
  const groupAccess = next && data.groups.some(group => group.id === next.groupId)
  const room = next && data.rooms?.find(item => item.id === next.roomId)?.title
  return <>
    <div className="staff-desk">
      <section className="staff-feature">
        <div className="staff-feature-label"><WorkshopIcon name="schedule" /> Ближайшее занятие</div>
        <h2>{next?.title ?? 'Предстоящих занятий пока нет'}</h2>
        {next ? <p><time dateTime={next.startsAt}>{formatDate(next.startsAt)}</time> · {groupName(data, next.groupId)}
          {room ? ' · ' + room : ''}{next.substituteId === data.actor.id ? ' · Замена' : ''}</p>
          : <p>Здесь появится ближайшее занятие, которое вы ведёте или замещаете.</p>}
        <Link className="staff-feature-link" to={next ? lessonLink(base, 'schedule', next) : base + '/schedule'}>
          {next ? 'Открыть занятие' : 'Открыть расписание'} <span aria-hidden="true">→</span>
        </Link>
        {next && groupAccess && <div className="cab-links staff-lesson-actions">
          <Link className="text-link" to={lessonLink(base, 'attendance', next)}>Посещаемость</Link>
          <Link className="text-link" to={lessonLink(base, 'homework', next)}>Домашние задания</Link>
          <Link className="text-link" to={lessonLink(base, 'library/new', next)}>Добавить материал</Link>
        </div>}
      </section>
      <section className="staff-tools">
        <h2>Преподавание</h2>
        <Link to={base + '/library/new'}><WorkshopIcon name="library" />Опубликовать материал<span aria-hidden="true">→</span></Link>
        <Link to={base + '/attendance'}><WorkshopIcon name="attendance" />Журнал посещаемости<span aria-hidden="true">→</span></Link>
        <Link to={base + '/homework?new=1'}><WorkshopIcon name="homework" />Назначить задание<span aria-hidden="true">→</span></Link>
        <Link to={base + '/schedule'}><WorkshopIcon name="schedule" />Всё расписание<span aria-hidden="true">→</span></Link>
      </section>
    </div>
    <div className="staff-worklist">
      <section className="staff-sheet">
        <h2>После занятия</h2>
        {pending.length ? <ul className="staff-list staff-follow-up">{pending.map(({ lesson, missingMarks, tasks }) => <li key={lesson.id}>
          <strong>{lesson.title} · {groupName(data, lesson.groupId)}</strong>
          <small><time dateTime={lesson.startsAt}>{formatDate(lesson.startsAt)}</time></small>
          <div className="cab-links">
            {missingMarks > 0 && <Link className="text-link" to={lessonLink(base, 'attendance', lesson)}>Посещаемость · без отметки: {missingMarks}</Link>}
            {tasks.map(task => <Link className="text-link" key={task.id} to={lessonLink(base, 'homework', lesson) + '&task=' + encodeURIComponent(task.id)}>
              Очная проверка · {task.title} · без результата: {task.remaining}
            </Link>)}
          </div>
        </li>)}</ul> : <Empty>По вашим завершённым занятиям нет незаполненных отметок или связанных заданий без результата.</Empty>}
      </section>
      <section className="staff-sheet">
        <h2>Мои группы</h2>
        {data.groups.length ? <ul className="staff-list">{data.groups.slice(0, 3).map(group => <li key={group.id}>
          <strong><Link className="text-link" to={base + '/groups?group=' + encodeURIComponent(group.id)}>{group.title}</Link></strong>
          <small>{group.level} · Учеников: {data.enrollments.filter(item => item.groupId === group.id && !item.endedAt).length}</small>
        </li>)}</ul> : <Empty>Группы пока не назначены.</Empty>}
        <Link className="text-link" to={base + '/groups'}>Все группы ({data.groups.length})</Link>
      </section>
    </div>
  </>
}

function ManagerDesk({ data, base }: { data: View; base: string }) {
  const next = upcoming(data)[0]
  const checked = homeworkResults(data.submissions).length
  const activeStudents = data.users.filter(user => user.role === 'student' && user.status === 'active')
  const teachers = data.users.filter(user => user.role === 'teacher')
  const ledger = [...data.coins].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 3)
  const attention = managerAttention(data)
  const tasks = [
    { title: 'Новые заявки', context: 'Этап «Новая»', value: attention.newLeads, path: '/leads?stage=new', icon: 'homework' },
    { title: 'Повторные пропуски', context: 'Ученики с двумя и более пропусками за 30 дней', value: attention.repeatedAbsences, path: '/attendance', icon: 'attendance' },
    { title: 'Неполные журналы', context: 'Завершённые занятия с пустыми отметками', value: attention.incompleteJournals, path: '/attendance?incomplete=1', icon: 'schedule' },
    { title: 'Просроченная оплата', context: moneyLabel(attention.overdueAmount) + ' к оплате', value: attention.overduePeriods, path: '/billing?payment=overdue', icon: 'coins' },
    { title: 'Новые отзывы', context: 'Отзывы без отметки о рассмотрении', value: attention.unreadFeedback, path: '/analytics?tab=feedback&status=new', icon: 'announcements' },
  ] as const
  const openTasks = tasks.filter(task => task.value > 0)

  return <>
    <div className="staff-desk">
      <section className="staff-sheet staff-priority">
        <h2>Требует внимания</h2>
        {openTasks.length ? <ul className="staff-list staff-attention">{openTasks.map(task => <li key={task.path}>
          <Link to={base + task.path}>
            <WorkshopIcon name={task.icon} />
            <span><strong>{task.title}</strong><small>{task.context}</small></span>
            <b>{task.value}</b><span aria-hidden="true">→</span>
          </Link>
        </li>)}</ul> : <Empty>Сейчас нет записей, требующих внимания.</Empty>}
      </section>
      <section className="staff-tools">
        <h2>Управление</h2>
        <Link to={base + '/students'}><WorkshopIcon name="groups" />Найти ученика<span aria-hidden="true">→</span></Link>
        <Link to={base + '/leads'}><WorkshopIcon name="homework" />Заявки филиала<span aria-hidden="true">→</span></Link>
        <Link to={base + '/billing'}><WorkshopIcon name="coins" />Учёт оплаты<span aria-hidden="true">→</span></Link>
        <Link to={base + '/coins'}><WorkshopIcon name="coins" />Журнал iCoins<span aria-hidden="true">→</span></Link>
        <Link to={base + '/analytics'}><WorkshopIcon name="progress" />Аналитика филиала<span aria-hidden="true">→</span></Link>
        <Link to={base + '/analytics?tab=feedback'}><WorkshopIcon name="announcements" />Отзывы учеников<span aria-hidden="true">→</span></Link>
      </section>
    </div>
    <div className="staff-worklist">
      <section className="staff-sheet">
        <h2>Состав филиала</h2>
        <dl className="staff-roster">
          <div><dt><Link to={base + '/students?status=active'}>Активные ученики</Link></dt><dd>{activeStudents.length}</dd></div>
          <div><dt><Link to={base + '/groups'}>Группы</Link></dt><dd>{data.groups.length}</dd></div>
          <div><dt><Link to={base + '/teachers'}>Преподаватели</Link></dt><dd>{teachers.length}</dd></div>
        </dl>
        <p className="cab-muted">Результатов очной проверки за всё время: {checked}</p>
      </section>
      <section className="staff-sheet">
        <h2>Ближайшее занятие</h2>
        {next ? <div className="staff-lesson"><time dateTime={next.startsAt}>{formatDate(next.startsAt)}</time>
          <h3><Link to={lessonLink(base, 'schedule', next)}>{next.title}</Link></h3>
          <p>{groupName(data, next.groupId)}</p>
        </div> : <Empty>Предстоящих занятий пока нет.</Empty>}
        <Link className="text-link" to={base + '/schedule'}>Расписание филиала</Link>
      </section>
    </div>
    <section className="staff-activity">
      <h2>Последние операции iCoins</h2>
      {ledger.length ? <ul className="staff-list">{ledger.map(entry => <li className="staff-entry" key={entry.id}>
        <div><strong>{userName(data, entry.studentId)}</strong><small>{entry.reason}</small></div>
        <b>{entry.delta > 0 ? '+' : '−'}{Math.abs(entry.delta)}</b>
      </li>)}</ul> : <Empty>В журнале пока нет операций.</Empty>}
    </section>
  </>
}
