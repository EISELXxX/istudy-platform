import { useState, type ReactNode } from 'react'
import { useSearchParams } from 'react-router'
import { dayLabel, localDay, moneyLabel } from './billing'
import { toCsv } from './branch-reports'
import { downloadFile } from './download'
import type { View } from './model'
import { networkReport } from './network-report'
import { Empty, Panel } from './ui'
import './manager-reports.css'

export function reportRatio(part: number, total: number) {
  return total ? part + ' / ' + total + ' · ' + Math.round(part * 100 / total) + '%' : 'Нет данных'
}

export function DataCell({ label, children }: { label: string; children: ReactNode }) {
  return <td><span className="org-mobile-label">{label} · </span>{children}</td>
}

export function DirectorReports({ data }: { data: View }) {
  const today = localDay()
  const month = today.slice(0, 8) + '01'
  const [from, setFrom] = useState(month)
  const [to, setTo] = useState(today)
  const [params, setParams] = useSearchParams()
  const branchId = data.branches.find(item => item.id === params.get('branch'))?.id ?? ''
  const report = from && to && from <= to ? networkReport(data, from, to, today) : null
  const branches = report?.branches.filter(item => !branchId || item.id === branchId) ?? []
  const active = branchId ? branches[0]?.active ?? 0 : report?.totals.active
  const paid = branchId ? branches[0]?.paid ?? 0 : report?.totals.paid
  const overdue = branchId ? branches[0]?.overdue ?? 0 : report?.totals.overdue
  const heading = branches.length === 1 && branchId ? branches[0].title : 'Все филиалы'

  function download() {
    const rows: (string | number)[][] = [
      ['Сводка', heading, from, to], ['Филиал', 'Активные ученики', 'Уроков завершено', 'Посещено', 'Отметок в расчёте посещаемости', 'Заполнено в журнале', 'Ожидается в журнале', 'Заявки периода',
        'Зачислено из заявок периода', 'Оплаты ₸', 'Просрочено сейчас ₸', 'Начислено iCoins', 'Списано iCoins'],
      ...branches.map(item => [item.title, item.active, item.completed, item.attended, item.marks, item.recordedMarks, item.expectedMarks, item.inquiries, item.converted,
        item.paid, item.overdue, item.credits, item.debits]),
      [], ['Филиал', 'Группа', 'Посещено', 'Отметок в расчёте посещаемости', 'Заполнено в журнале', 'Ожидается в журнале', 'Выполнено работ', 'Средний балл'],
      ...branches.flatMap(item => item.groups.map(group => [
        item.title, group.title, group.attended, group.marks, group.recordedMarks, group.expectedMarks, group.accepted, group.average ?? 'Нет оценок',
      ])),
      [], ['Филиал', 'Преподаватель', 'Занятия', 'Минуты', 'Проверенные работы'],
      ...branches.flatMap(item => item.teachers.map(teacher => [item.title, teacher.name, teacher.lessons, teacher.minutes, teacher.reviewed])),
    ]
    downloadFile(toCsv(rows), 'text/csv;charset=utf-8', 'istudy-network-' + from + '-' + to + '.csv')
  }

  return <>
    <div className="manager-no-print">
      <Panel title="Период и охват">
        <div className="cab-filter org-filter">
          <label className="cab-field">Отчёт с<input type="date" value={from} onChange={event => setFrom(event.target.value)} /></label>
          <label className="cab-field">Отчёт по<input type="date" value={to} onChange={event => setTo(event.target.value)} /></label>
          <label className="cab-field">Филиал отчёта
            <select value={branchId} onChange={event => setParams(event.target.value ? { branch: event.target.value } : {}, { replace: true })}>
              <option value="">Все филиалы</option>
              {data.branches.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
            </select>
          </label>
        </div>
        <div className="cab-links director-tabs">
          <button type="button" className="button button-outline" onClick={() => { setFrom(month); setTo(today) }}>Этот месяц</button>
          <button type="button" className="button button-primary" disabled={!report} onClick={download}>Скачать сводку CSV</button>
          <button type="button" className="button button-outline" disabled={!report} onClick={() => window.print()}>Печать / PDF</button>
        </div>
        {!report && <p className="cab-error" role="alert">Укажите начало и конец отчёта в правильном порядке.</p>}
      </Panel>
    </div>
    {report && <div className="manager-print">
      <Panel title={'Сравнение и финансы · ' + heading}>
        <p className="cab-muted">{dayLabel(from)} — {dayLabel(to)} · время Казахстана. Зачисление считается по заявкам этого периода. Просрочки показаны на сегодня.</p>
        <p className="cab-muted">По завершённым занятиям полнота журнала считает заполненные отметки среди всех ожидаемых. Посещаемость считается среди внесённых отметок без болезни. Опоздание входит в посещение.</p>
        <dl className="cab-stat-grid org-metrics">
          <div><dt>Активные ученики сейчас</dt><dd>{active}</dd></div>
          <div><dt>Оплаты за период</dt><dd>{moneyLabel(paid ?? 0)}</dd></div>
          <div><dt>Просрочено к оплате сейчас</dt><dd>{moneyLabel(overdue ?? 0)}</dd></div>
        </dl>
        <table className="org-table org-analytics director-report">
          <caption>Сравнение по филиалам</caption>
          <thead><tr><th scope="col">Филиал</th><th scope="col">Активные ученики</th><th scope="col">Полнота журнала</th><th scope="col">Посещаемость</th>
            <th scope="col">Конверсия заявок</th><th scope="col">Внесено</th><th scope="col">Просрочено</th></tr></thead>
          <tbody>{branches.map(item => <tr key={item.id}>
            <th scope="row">{item.title}<small className="manager-table-meta">Уроков завершено · {item.completed}</small></th>
            <DataCell label="Активные ученики">{item.active}</DataCell>
            <DataCell label="Полнота журнала">{reportRatio(item.recordedMarks, item.expectedMarks)}</DataCell>
            <DataCell label="Посещаемость">{reportRatio(item.attended, item.marks)}</DataCell>
            <DataCell label="Конверсия">{reportRatio(item.converted, item.inquiries)}</DataCell>
            <DataCell label="Внесено">{moneyLabel(item.paid)}</DataCell>
            <DataCell label="Просрочено">{moneyLabel(item.overdue)}</DataCell>
          </tr>)}</tbody>
        </table>
      </Panel>
      <Panel title="Успеваемость и нагрузка">
        <p className="cab-muted">Балл учитывает выполненные работы с оценкой. Нагрузка включает занятия в расписании без отмен и сохранённые результаты проверки преподавателем.</p>
        {branches.map(item => <section className="director-academic" key={item.id}>
          <h3>{item.title}</h3>
          {item.groups.length ? <table className="org-table org-analytics director-report">
            <caption>Успеваемость групп</caption>
            <thead><tr><th scope="col">Группа</th><th scope="col">Полнота журнала</th><th scope="col">Посещаемость</th><th scope="col">Выполнено работ</th><th scope="col">Средний балл</th></tr></thead>
            <tbody>{item.groups.map(group => <tr key={group.id}>
              <th scope="row">{group.title}</th>
              <DataCell label="Полнота журнала">{reportRatio(group.recordedMarks, group.expectedMarks)}</DataCell>
              <DataCell label="Посещаемость">{reportRatio(group.attended, group.marks)}</DataCell>
              <DataCell label="Выполнено работ">{group.accepted}</DataCell><DataCell label="Средний балл">{group.average ?? 'Нет оценок'}</DataCell>
            </tr>)}</tbody>
          </table> : <Empty>Групп пока нет.</Empty>}
          {item.teachers.length ? <table className="org-table org-analytics director-report">
            <caption>Нагрузка преподавателей</caption>
            <thead><tr><th scope="col">Преподаватель</th><th scope="col">Занятий</th><th scope="col">Минут</th><th scope="col">Проверено работ</th></tr></thead>
            <tbody>{item.teachers.map(teacher => <tr key={teacher.id}>
              <th scope="row">{teacher.name}</th><DataCell label="Занятий">{teacher.lessons}</DataCell>
              <DataCell label="Минут">{teacher.minutes}</DataCell><DataCell label="Проверено работ">{teacher.reviewed}</DataCell>
            </tr>)}</tbody>
          </table> : <Empty>Преподавателей пока нет.</Empty>}
        </section>)}
      </Panel>
    </div>}
  </>
}
