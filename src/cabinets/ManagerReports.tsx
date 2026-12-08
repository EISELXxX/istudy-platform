import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { dayLabel, localDay, moneyLabel } from './billing'
import { branchReport, retentionSummary, toCsv } from './branch-reports'
import { feedbackCategories, type FeedbackCategory, type View } from './model'
import { ActionForm, Empty, Panel, SelectField, TextField, formatDate, groupName, userName, valueOf, type Run } from './ui'
import { downloadFile } from './download'
import './manager-reports.css'

export function ManagerAnalytics({ data, run }: { data: View; run: Run }) {
  const [params] = useSearchParams()
  const feedback = params.get('tab') === 'feedback'
  const unreadOnly = feedback && params.get('status') === 'new'
  const unread = data.feedback?.filter(item => !item.reviewedAt).length ?? 0
  return <>
    <nav className="manager-no-print cab-links" aria-label="Разделы аналитики">
      <Link className={'button ' + (feedback ? 'button-outline' : 'button-primary')} to="?" aria-current={feedback ? undefined : 'page'}>Отчёт</Link>
      <Link className={'button ' + (feedback ? 'button-primary' : 'button-outline')} to="?tab=feedback" aria-current={feedback ? 'page' : undefined}>
        Отзывы{unread > 0 ? ' · ' + unread : ''}
      </Link>
    </nav>
    {feedback ? <FeedbackInbox data={data} run={run} unreadOnly={unreadOnly} /> : <BranchReportPanel data={data} />}
  </>
}

function BranchReportPanel({ data }: { data: View }) {
  const today = localDay()
  const month = today.slice(0, 8) + '01'
  const [from, setFrom] = useState(month)
  const [to, setTo] = useState(today)
  const valid = Boolean(from && to && from <= to)
  const report = valid ? branchReport(data, from, to) : null
  const retention = valid ? retentionSummary(data, from, to, today) : null
  const attendance = report?.marks ? report.attended + ' / ' + report.marks : 'Нет данных'
  const branch = data.branches[0]?.title ?? 'Филиал'
  const metrics = report ? [
    ['Активные ученики сейчас', report.activeStudents], ['Завершено занятий', report.completedLessons],
    ['Отменено занятий', report.cancelledLessons], ['Посещено из отмеченных', attendance],
    ['Заполнено отметок журнала', report.expectedMarks ? report.recordedMarks + ' / ' + report.expectedMarks : 'Нет данных'],
    ['Выполнено работ', report.accepted], ['Заявок', report.newLeads], ['Зачислений из заявок', report.enrollments],
    ['Внесено (₸)', report.paymentTotal], ['Начислено iCoins', report.credits], ['Списано iCoins', report.debits],
  ] as const : []
  function download() {
    if (!report) return
    const rows: (string | number)[][] = [
      ['Раздел', 'Запись', 'Показатель', 'Значение'],
      ['Отчёт', branch, 'Начало периода', from],
      ['Отчёт', branch, 'Конец периода', to],
      ...metrics.map(([label, value]) => ['Итого', branch, label, value]),
    ]
    for (const group of report.groups) {
      rows.push(['Группы', group.title, 'Учеников в группе сейчас', group.students],
        ['Группы', group.title, 'Завершено занятий', group.completed],
        ['Группы', group.title, 'Опубликовано материалов', group.materials],
        ['Группы', group.title, 'Посещено из отмеченных', group.marks ? group.attended + ' / ' + group.marks : 'Нет данных'],
        ['Группы', group.title, 'Заполнено отметок журнала', group.expectedMarks ? group.recordedMarks + ' / ' + group.expectedMarks : 'Нет данных'],
        ['Группы', group.title, 'Выполнено работ', group.accepted],
        ['Группы', group.title, 'Средний балл', group.average ?? 'Нет оценок'])
    }
    if (retention) rows.push(['Продления', branch, 'Периодов с истёкшим сроком наблюдения', retention.observed],
      ['Продления', branch, 'Продлено в течение 7 дней', retention.renewed],
      ['Продления', branch, 'Учеников с отмеченным уходом', retention.departures])
    for (const teacher of report.teachers) {
      rows.push(['Преподаватели', teacher.name, 'Занятий в расписании', teacher.lessons],
        ['Преподаватели', teacher.name, 'Минут в расписании', teacher.minutes],
        ['Преподаватели', teacher.name, 'Результатов очной проверки', teacher.reviewed])
    }
    downloadFile(toCsv(rows), 'text/csv;charset=utf-8', 'istudy-report-' + from + '-' + to + '.csv')
  }
  return <>
    <div className="manager-no-print">
      <Panel title="Период отчёта">
        <div className="cab-filter">
          <label className="cab-field">Отчёт с<input type="date" value={from} onChange={event => setFrom(event.target.value)} /></label>
          <label className="cab-field">Отчёт по<input type="date" value={to} onChange={event => setTo(event.target.value)} /></label>
        </div>
        <div className="cab-links">
          <button className="button button-outline" type="button" onClick={() => { setFrom(today); setTo(today) }}>Сегодня</button>
          <button className="button button-outline" type="button" onClick={() => { setFrom(month); setTo(today) }}>Этот месяц</button>
          <button className="button button-primary" type="button" onClick={download} disabled={!valid}>Скачать CSV для Excel</button>
          <button className="button button-outline" type="button" onClick={() => window.print()} disabled={!valid}>Печать / PDF</button>
        </div>
        {!valid && <p className="cab-error" role="alert">Укажите начало и конец отчёта в правильном порядке.</p>}
      </Panel>
    </div>
    {report && <div className="manager-print">
      <Panel title={'Отчёт · ' + branch}>
        <p className="cab-muted">{dayLabel(from)} — {dayLabel(to)} · время Казахстана</p>
        <dl className="cab-stat-grid org-metrics">
          {metrics.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{label === 'Внесено (₸)' && typeof value === 'number' ? moneyLabel(value) : value}</dd></div>)}
        </dl>
      </Panel>
      <Panel title="Успеваемость и посещаемость групп">
        <p className="cab-muted">Посещаемость и полнота журнала относятся к завершённым занятиям. Болезнь учитывается в полноте журнала и исключается из доли посещений. В среднем балле учитываются выполненные работы с оценкой.</p>
        {report.groups.length ? <table className="org-table org-analytics">
          <caption className="sr-only">Группы, посещаемость, выполненные работы и средний балл</caption>
          <thead><tr><th scope="col">Группа</th><th scope="col">Ученики сейчас</th><th scope="col">Журнал</th><th scope="col">Посещено</th><th scope="col">Выполнено работ</th><th scope="col">Средний балл</th></tr></thead>
          <tbody>{report.groups.map(group => <tr key={group.id}>
            <th scope="row">{group.title}<small className="manager-table-meta">Уроков · {group.completed} · Материалов · {group.materials}</small></th>
            <td><span className="org-mobile-label">Ученики сейчас · </span>{group.students}</td>
            <td><span className="org-mobile-label">Журнал · </span>{group.expectedMarks ? group.recordedMarks + ' / ' + group.expectedMarks : 'Нет данных'}</td>
            <td><span className="org-mobile-label">Посещено · </span>{group.marks ? group.attended + ' / ' + group.marks : 'Нет данных'}</td>
            <td><span className="org-mobile-label">Выполнено · </span>{group.accepted}</td>
            <td><span className="org-mobile-label">Средний балл · </span>{group.average === undefined ? 'Нет оценок' : group.average + ' из 100'}</td>
          </tr>)}</tbody>
        </table> : <Empty>Групп пока нет.</Empty>}
      </Panel>
      {retention && <Panel title="Продления и уход">
        <p className="cab-muted">Считаются периоды, после окончания которых прошло не меньше семи дней. Уход учитывается, если менеджер указал его при закрытии зачисления.</p>
        <ul className="org-lines">
          <li><strong>Продлено в течение семи дней</strong><span>{retention.observed ? retention.renewed + ' / ' + retention.observed : 'Периодов пока нет'}</span></li>
          <li><strong>Прекратили обучение</strong><span>{retention.departures}</span></li>
        </ul>
      </Panel>}
      <Panel title="Нагрузка преподавателей">
        <p className="cab-muted">Занятия в расписании без отмен. Учитывается последняя отметка преподавателя по каждой работе.</p>
        {report.teachers.length ? <table className="org-table org-analytics">
          <caption className="sr-only">Нагрузка и проверки преподавателей</caption>
          <thead><tr><th scope="col">Преподаватель</th><th scope="col">Занятий</th><th scope="col">Минут в расписании</th><th scope="col">Проверок</th></tr></thead>
          <tbody>{report.teachers.map(teacher => <tr key={teacher.id}><th scope="row">{teacher.name}</th>
            <td><span className="org-mobile-label">Занятий · </span>{teacher.lessons}</td>
            <td><span className="org-mobile-label">Минут · </span>{teacher.minutes}</td>
            <td><span className="org-mobile-label">Проверок · </span>{teacher.reviewed}</td>
          </tr>)}</tbody>
        </table> : <Empty>Преподавателей пока нет.</Empty>}
      </Panel>
    </div>}
  </>
}

function FeedbackInbox({ data, run, unreadOnly }: { data: View; run: Run; unreadOnly: boolean }) {
  const feedback = (data.feedback ?? []).filter(item => !unreadOnly || !item.reviewedAt)
  return <Panel title="Отзывы учеников">
    <nav className="cab-links" aria-label="Состояние отзывов">
      <Link className="text-link" to="?tab=feedback" aria-current={unreadOnly ? undefined : 'page'}>Все отзывы</Link>
      <Link className="text-link" to="?tab=feedback&status=new" aria-current={unreadOnly ? 'page' : undefined}>Без отметки о рассмотрении</Link>
    </nav>
    {feedback.length ? feedback.map(item => <article className="cab-record" key={item.id}>
      <h3>{feedbackCategories[item.category]} · {item.rating} из 5</h3>
      <p className="cab-muted">{userName(data, item.studentId)}{item.groupId ? ' · ' + groupName(data, item.groupId) : ''} · {formatDate(item.createdAt)}</p>
      <p className="cab-text">{item.body}</p>
      {item.reviewedAt ? <p className="cab-muted">Рассмотрен · {formatDate(item.reviewedAt)}</p>
        : <ActionForm run={run} button="Отметить рассмотренным" command={() => ({ type: 'feedback-reviewed', id: item.id })}>{null}</ActionForm>}
    </article>) : <Empty>{unreadOnly ? 'Все отзывы рассмотрены.' : 'Отзывов пока нет.'}</Empty>}
  </Panel>
}

export function StudentFeedback({ data, run }: { data: View; run: Run }) {
  return <Panel title="Отзыв о курсе">
    <details className="staff-creation"><summary>Оставить отзыв филиалу</summary>
      <ActionForm run={run} clear button="Передать отзыв" command={(fields, id) => ({
        type: 'feedback', id, category: valueOf(fields, 'category') as FeedbackCategory,
        rating: Number(valueOf(fields, 'rating')), body: valueOf(fields, 'body'),
      })}>
        <SelectField name="category" label="Тема отзыва" options={Object.entries(feedbackCategories)} />
        <SelectField name="rating" label="Общая оценка" options={[5, 4, 3, 2, 1].map(rating => [String(rating), rating + ' из 5'])} />
        <TextField name="body" label="Что получилось или можно улучшить" multiline />
      </ActionForm>
    </details>
    {!!data.feedback?.length && <ul className="org-lines" aria-label="Мои отзывы">{data.feedback.map(item => <li key={item.id}>
      <div><strong>{feedbackCategories[item.category]} · {item.rating} из 5</strong><small>{formatDate(item.createdAt)}</small>
        <p className="cab-text">{item.body}</p></div><span>{item.reviewedAt ? 'Рассмотрен' : 'Передан'}</span>
    </li>)}</ul>}
  </Panel>
}
