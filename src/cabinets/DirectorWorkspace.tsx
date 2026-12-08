import { useState } from 'react'
import { Link } from 'react-router'
import { roleContent, roles, type Role } from '../roles'
import { DataCell, DirectorReports, reportRatio } from './DirectorReports'
import { DirectorSettings } from './DirectorSettings'
import { DirectorData } from './DirectorData'
import type { Branch, SessionGrant } from './admin-model'
import { dayLabel, localDay, moneyLabel } from './billing'
import type { User, View } from './model'
import { networkReport } from './network-report'
import { ActionForm, Empty, Panel, SelectField, TextField, formatDate, userName, valueOf, type Run } from './ui'
import './director.css'

export function DirectorWorkspace({ data, section, session, run, reset, resetting }: {
  data: View; section: string; session: SessionGrant; run: Run; reset: () => void; resetting: boolean
}) {
  switch (section) {
    case 'branches': return <BranchDirectory data={data} run={run} />
    case 'accounts': return <AccountDirectory data={data} run={run} session={session} />
    case 'analytics': return <DirectorReports data={data} />
    case 'settings': return <DirectorSettings data={data} run={run} />
    case 'journal': return <AuditJournal data={data} />
    case 'data': return <DirectorData data={data} token={session.token} run={run} reset={reset} resetting={resetting} />
    default: return <DirectorHome data={data} />
  }
}

function DirectorHome({ data }: { data: View }) {
  const today = localDay()
  const from = today.slice(0, 8) + '01'
  const { branches, totals } = networkReport(data, from, today, today)
  const open = totals.expectedMarks - totals.recordedMarks
  return <div className="staff-home">
    <header className="staff-heading"><h1>Управление центром</h1><p>{data.actor.name} · Все филиалы</p></header>
    <div className="staff-desk">
      <section className="staff-feature">
        <div className="staff-feature-label">Журналы завершённых занятий</div>
        <h2>{!totals.expectedMarks ? 'Нет данных за период' : open > 0 ? 'Не хватает отметок: ' + open : 'Все отметки заполнены'}</h2>
        <p>{dayLabel(from)} — {dayLabel(today)}{totals.expectedMarks > 0 && ' · Заполнено ' + totals.recordedMarks + ' из ' + totals.expectedMarks}</p>
        <Link className="staff-feature-link" to="/cabinet/admin/analytics">Открыть отчёт сети <span aria-hidden="true">→</span></Link>
      </section>
      <section className="staff-tools director-shortcuts"><h2>Управление</h2>
        <Link to="/cabinet/admin/branches">Филиалы и ответственные <span aria-hidden="true">→</span></Link>
        <Link to="/cabinet/admin/accounts">Профили и доступ <span aria-hidden="true">→</span></Link>
        <Link to="/cabinet/admin/settings">Учебные программы и витрина <span aria-hidden="true">→</span></Link>
        <Link to="/cabinet/admin/journal">Последние действия <span aria-hidden="true">→</span></Link>
        <Link to="/cabinet/admin/data">Данные и копии <span aria-hidden="true">→</span></Link>
      </section>
    </div>
    <Panel title="Филиалы">
      <p className="cab-muted">По завершённым занятиям с начала месяца. Болезнь заполняет ячейку журнала и исключается из доли посещений.</p>
      {branches.length ? <table className="org-table org-analytics director-report">
        <caption className="sr-only">Полнота, посещаемость и текущий состав филиалов</caption>
        <thead><tr><th scope="col">Филиал</th><th scope="col">Полнота журнала</th><th scope="col">Посещаемость</th>
          <th scope="col">Активные ученики сейчас</th><th scope="col">Просрочено сейчас</th></tr></thead>
        <tbody>{branches.map(branch => <tr key={branch.id}>
          <th scope="row"><Link className="org-link" to={'/cabinet/admin/analytics?branch=' + encodeURIComponent(branch.id)}>{branch.title}</Link></th>
          <DataCell label="Полнота журнала">{reportRatio(branch.recordedMarks, branch.expectedMarks)}</DataCell>
          <DataCell label="Посещаемость">{reportRatio(branch.attended, branch.marks)}</DataCell>
          <DataCell label="Активные ученики сейчас">{branch.active}</DataCell>
          <DataCell label="Просрочено сейчас">{moneyLabel(branch.overdue)}</DataCell>
        </tr>)}</tbody>
      </table> : <Empty>Филиалов пока нет.</Empty>}
    </Panel>
  </div>
}

function BranchDirectory({ data, run }: { data: View; run: Run }) {
  return <>
    <details className="staff-creation"><summary>Новый филиал</summary>
      <BranchEditor data={data} run={run} />
    </details>
    <Panel title="Филиалы сети">
      {data.branches.length ? data.branches.map(branch => <details className="cab-item" key={branch.id}>
        <summary><strong>{branch.title}</strong><span>{branch.managerId ? userName(data, branch.managerId) : 'Ответственный не назначен'}</span></summary>
        <div className="cab-detail"><BranchEditor data={data} branch={branch} run={run} /></div>
      </details>) : <Empty>Филиалов пока нет.</Empty>}
    </Panel>
  </>
}

function BranchEditor({ data, branch, run }: { data: View; branch?: Branch; run: Run }) {
  const managers = branch ? data.users.filter(user => user.role === 'manager' && user.branchId === branch.id && !user.disabled) : []
  return <ActionForm run={run} clear={!branch} button={branch ? 'Сохранить филиал' : 'Создать филиал'}
    command={form => ({
      type: 'admin-branch', id: branch?.id, title: valueOf(form, 'title'), managerId: valueOf(form, 'manager') || undefined,
      publicTitle: valueOf(form, 'publicTitle'), address: valueOf(form, 'address'),
    })}>
    <TextField name="title" label="Название филиала" initial={branch?.title} />
    <TextField name="publicTitle" label="Название на сайте" initial={branch?.publicTitle} required={false} />
    <TextField name="address" label="Демонстрационный адрес" initial={branch?.address} required={false} />
    {branch && <SelectField name="manager" label="Ответственный менеджер" initial={branch.managerId}
      optional="Не назначен" options={managers.map(user => [user.id, user.name])} />}
  </ActionForm>
}

function AccountDirectory({ data, run, session }: { data: View; run: Run; session: SessionGrant }) {
  const [query, setQuery] = useState('')
  const [branch, setBranch] = useState('')
  const [role, setRole] = useState('')
  const matches = data.users.filter(item => (!role || item.role === role)
    && (!branch || item.role !== 'admin' && item.branchId === branch)
    && item.name.toLowerCase().includes(query.trim().toLowerCase()))
  return <>
    <details className="staff-creation"><summary>Новый демопрофиль</summary><AccountEditor data={data} run={run} /></details>
    <Panel title="Профили сети">
      <div className="cab-filter org-filter">
        <label className="cab-field">Поиск по имени<input value={query} type="search" onChange={event => setQuery(event.target.value)} /></label>
        <label className="cab-field">Роль<select aria-label="Фильтр по роли" value={role} onChange={event => setRole(event.target.value)}>
          <option value="">Все роли</option>
          {roles.map(item => <option key={item} value={item}>{roleContent[item].label}</option>)}
        </select></label>
        <label className="cab-field">Филиал<select aria-label="Фильтр по филиалу" value={branch} onChange={event => setBranch(event.target.value)}>
          <option value="">Все филиалы</option>
          {data.branches.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
        </select></label>
      </div>
      {matches.length ? matches.map(item => <details className="cab-item" key={item.id}>
        <summary><strong>{item.name}</strong><span>{roleContent[item.role].label} · {item.disabled ? 'Заблокирован' : branchName(data, item)}</span></summary>
        <div className="cab-detail">
          <AccountEditor key={item.role + item.branchId} data={data} account={item} run={run} />
          {item.id !== data.actor.id && <ActionForm run={run} button={item.disabled ? 'Восстановить доступ' : 'Заблокировать доступ'}
            command={() => ({ type: 'admin-access', userId: item.id, disabled: !item.disabled })}>{null}</ActionForm>}
        </div>
      </details>) : <Empty>По выбранным условиям профилей нет.</Empty>}
    </Panel>
    <Panel title="Открытые демосеансы">
      <p className="cab-muted">Демосеанс действует до выхода, отзыва или истечения 24 часов.</p>
      {data.sessions?.length ? <ul className="org-lines">{data.sessions.map(item => <li key={item.id}>
        <div><strong>{userName(data, item.userId)}</strong><small>{roleContent[item.role].label} · Вход {formatDate(item.openedAt)}</small></div>
        {item.id === session.id ? <span>Текущий</span> : <ActionForm run={run} button="Завершить сеанс"
          command={() => ({ type: 'admin-revoke', sessionId: item.id })}>{null}</ActionForm>}
      </li>)}</ul> : <Empty>Открытых сеансов пока нет.</Empty>}
    </Panel>
  </>
}

function branchName(data: View, account: User) {
  return account.role === 'admin' ? 'Все филиалы' : data.branches.find(item => item.id === account.branchId)?.title ?? 'Филиал'
}

function AccountEditor({ data, account, run }: { data: View; account?: User; run: Run }) {
  const [role, setRole] = useState<Role>(account?.role ?? 'manager')
  const ownProfile = account?.id === data.actor.id
  return <ActionForm run={run} clear={!account} button={account ? 'Сохранить профиль' : 'Создать профиль'}
    command={form => ({ type: 'admin-account', id: account?.id, name: valueOf(form, 'name'), role,
      branchId: valueOf(form, 'branch') || undefined })}>
    <TextField name="name" label="Вымышленное имя профиля" initial={account?.name} />
    {ownProfile ? <p className="cab-muted">Роль · Руководитель. Доступ ко всем филиалам.</p> : <label className="cab-field">Роль профиля
      <select aria-label="Роль профиля" value={role} onChange={event => setRole(event.target.value as Role)}>
        {roles.map(item => <option key={item} value={item}>{roleContent[item].label}</option>)}
      </select>
    </label>}
    {role !== 'admin' && <SelectField name="branch" label="Филиал профиля" initial={account?.branchId}
      options={data.branches.map(item => [item.id, item.title])} />}
  </ActionForm>
}

const actionLabels: Record<string, string> = {
  'sign-in': 'Вход в кабинет', 'sign-out': 'Выход из кабинета',
  'admin-branch': 'Обновлён филиал', 'admin-account': 'Сохранён демопрофиль', 'admin-access': 'Изменён доступ к профилю',
  'admin-course': 'Сохранён курс', 'admin-levels': 'Сохранены уровни', 'admin-library': 'Обновлена библиотека центра',
  'admin-tariff': 'Сохранён тариф', 'admin-site': 'Обновлены тексты сайта', 'admin-notifications': 'Изменены напоминания',
  'admin-coin-rules': 'Изменены правила iCoins', 'admin-broadcast': 'Опубликовано объявление для всей сети',
  'publish-shared': 'Материал центра опубликован в группе',
  'data-request': 'Запрос по данным ученика', 'admin-privacy-decision': 'Рассмотрен запрос по данным',
  'admin-privacy-export': 'Подготовлена копия данных ученика',
  'admin-revoke': 'Завершён демосеанс', student: 'Обновлён профиль ученика', group: 'Обновлена группа',
  lesson: 'Сохранено занятие', room: 'Обновлена аудитория', attendance: 'Отмечена посещаемость', material: 'Сохранён материал',
  'library-folder': 'Сохранена папка библиотеки', 'library-upload': 'Загружены файлы', 'library-remove': 'Удалён файл',
  'group-check': 'Создан зачёт', 'group-check-results': 'Сохранены отметки зачёта', 'attendance-sheet': 'Обновлён журнал посещаемости',
  homework: 'Сохранено задание', 'homework-delete': 'Удалено задание', review: 'Проверена работа', 'offline-result': 'Записан результат очной работы',
  announce: 'Объявление', announcement: 'Опубликовано объявление', coin: 'Операция iCoins', redeem: 'Обмен награды',
  reward: 'Изменён каталог наград', lead: 'Обновлена заявка', 'lead-enroll': 'Зачислен ученик',
  'billing-period': 'Изменён учебный период', 'billing-payment': 'Записана оплата',
  certificate: 'Выпущен демо-сертификат', feedback: 'Оставлен отзыв', 'feedback-reviewed': 'Рассмотрен отзыв',
  'material-bookmark': 'Обновлено избранное', 'homework-draft': 'Обновлён черновик задания',
  submit: 'Сдана работа', 'quiz-submit': 'Сдан тест', attempt: 'Выполнено упражнение', 'teacher-note': 'Изменена личная заметка',
  'group-topic': 'Обновлена учебная программа', preferences: 'Изменены настройки профиля',
}

function AuditJournal({ data }: { data: View }) {
  const [branch, setBranch] = useState('')
  const [limit, setLimit] = useState(25)
  const entries = (data.audit ?? []).filter(item => !branch || (branch === 'network' ? !item.branchId : item.branchId === branch))
  return <Panel title="Действия в демо">
    <label className="cab-field">Область журнала
      <select aria-label="Область журнала" value={branch} onChange={event => { setBranch(event.target.value); setLimit(25) }}>
        <option value="">Все действия</option><option value="network">Управление сетью</option>
        {data.branches.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
      </select>
    </label>
    {entries.length ? <ul className="org-lines">{entries.slice(0, limit).map(item => <li key={item.id}>
      <div><strong>{actionLabels[item.action] ?? 'Обновлены данные'}</strong><small>{item.actorName} · {roleContent[item.role].label}</small></div>
      <span>{formatDate(item.createdAt)}</span>
    </li>)}</ul> : <Empty>Для выбранной области действий пока нет.</Empty>}
    {entries.length > limit && <button className="button button-outline" type="button" onClick={() => setLimit(count => count + 25)}>Показать ещё</button>}
  </Panel>
}
