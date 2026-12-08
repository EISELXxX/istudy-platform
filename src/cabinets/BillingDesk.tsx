import { useSearchParams } from 'react-router'
import { dayLabel, localDay, moneyLabel, paymentStatuses, periodBalance, shiftDay } from './billing'
import type { BillingPeriod, View } from './model'
import { ActionForm, Empty, Panel, SelectField, TextField, userName, valueOf, type Run } from './ui'

export function BillingDesk({ data, run }: { data: View; run: Run }) {
  const [params, setParams] = useSearchParams()
  const studentId = params.get('student') ?? ''
  const statusParam = params.get('payment') ?? ''
  const paymentFilter = Object.hasOwn(paymentStatuses, statusParam) ? statusParam : ''
  function setFilter(key: 'student' | 'payment', value: string) {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value)
    else next.delete(key)
    setParams(next, { replace: true })
  }
  const periods = data.billingPeriods ?? []
  const payments = data.payments ?? []
  const today = localDay()
  const balances = periods.map(period => ({ period, ...periodBalance(period, payments, today) }))
  const visible = balances.filter(item => (!studentId || item.period.studentId === studentId) && (!paymentFilter || item.status === paymentFilter))
  const debt = balances.filter(item => item.status === 'overdue').reduce((total, item) => total + item.balance, 0)
  const candidates = data.users.filter(user => user.role === 'student' && user.status !== 'archived')
  const selectedStudent = candidates.some(user => user.id === studentId) ? studentId : undefined
  return <>
    <Panel title="Периоды обучения и оплата филиала">
      <dl className="cab-stat-grid org-metrics">
        <div><dt>Внесено</dt><dd>{moneyLabel(payments.reduce((total, payment) => total + payment.amount, 0))}</dd></div>
        <div><dt>Просрочено к оплате</dt><dd>{moneyLabel(debt)}</dd></div>
      </dl>
      <p className="cab-muted">Суммы вносятся вручную. Платежи через платформу не проводятся. Пауза периода сохраняет остаток и срок оплаты.</p>
    </Panel>
    {candidates.length > 0 && <details className="staff-creation"><summary>Добавить период обучения</summary>
      <PeriodEditor key={studentId} data={data} run={run} preferredStudent={selectedStudent} />
    </details>}
    <Panel title="Периоды и платежи">
      <div className="cab-filter org-filter">
        <label className="cab-field">Ученик
          <select aria-label="Фильтр оплаты по ученику" value={studentId} onChange={event => setFilter('student', event.target.value)}>
            <option value="">Все ученики</option>
            {data.users.filter(user => user.role === 'student').map(user => <option key={user.id} value={user.id}>{user.name}</option>)}
          </select>
        </label>
        <label className="cab-field">Оплата
          <select aria-label="Фильтр по оплате" value={paymentFilter} onChange={event => setFilter('payment', event.target.value)}>
            <option value="">Все состояния</option>
            {Object.entries(paymentStatuses).map(([status, title]) => <option key={status} value={status}>{title}</option>)}
          </select>
        </label>
      </div>
      {visible.length ? visible.map(({ period }) => <BillingRow key={period.id} period={period} data={data} run={run} />)
        : <Empty>Подходящих периодов нет.</Empty>}
    </Panel>
  </>
}

function PeriodEditor({ data, run, period, renewal, preferredStudent }: {
  data: View; run: Run; period?: BillingPeriod; renewal?: BillingPeriod; preferredStudent?: string
}) {
  const startsOn = renewal ? shiftDay(renewal.endsOn, 1) : period?.startsOn
  const days = renewal ? (Date.parse(renewal.endsOn) - Date.parse(renewal.startsOn)) / 86_400_000 : 0
  const endsOn = renewal && startsOn ? shiftDay(startsOn, days) : period?.endsOn
  const fixedStudent = period?.studentId ?? renewal?.studentId
  return <ActionForm run={run} clear={!period} button={period ? 'Сохранить период' : renewal ? 'Подтвердить продление' : 'Создать период'}
    command={fields => ({ type: 'billing-period', id: period?.id, studentId: fixedStudent ?? valueOf(fields, 'student'),
      startsOn: valueOf(fields, 'starts'), endsOn: valueOf(fields, 'ends'), dueOn: valueOf(fields, 'due'),
      amount: Number(valueOf(fields, 'amount')), paused: valueOf(fields, 'pause') === 'paused' })}>
    {!fixedStudent && <SelectField name="student" label="Ученик для периода" initial={preferredStudent}
      options={data.users.filter(user => user.role === 'student' && user.status !== 'archived').map(user => [user.id, user.name])} />}
    <TextField name="starts" label="Начало периода" type="date" initial={startsOn} />
    <TextField name="ends" label="Конец периода" type="date" initial={endsOn} />
    <TextField name="due" label="Срок оплаты" type="date" initial={renewal ? startsOn : period?.dueOn} />
    <TextField name="amount" label="Стоимость периода (₸)" type="number" initial={period?.amount ?? renewal?.amount} />
    <SelectField name="pause" label="Состояние периода" initial={period?.paused ? 'paused' : 'active'}
      options={[['active', 'Без паузы'], ['paused', 'Приостановлен']]} />
  </ActionForm>
}

function BillingRow({ period, data, run }: { period: BillingPeriod; data: View; run?: Run }) {
  const payments = (data.payments ?? []).filter(item => item.periodId === period.id)
  const today = localDay()
  const balance = periodBalance(period, payments, today)
  const lifecycle = period.paused ? 'Приостановлен' : today < period.startsOn ? 'Запланирован' : today > period.endsOn ? 'Завершён' : 'Действует'
  const range = dayLabel(period.startsOn) + ' — ' + dayLabel(period.endsOn)
  const locked = data.users.find(user => user.id === period.studentId)?.status === 'archived'
  return <details className="cab-item">
    <summary><strong>{run ? userName(data, period.studentId) + ' · ' : ''}{range}</strong><span>{paymentStatuses[balance.status]}</span></summary>
    <div className="cab-detail">
      <dl className="org-facts">
        <div><dt>Состояние периода</dt><dd>{lifecycle}</dd></div>
        <div><dt>Оплатить до</dt><dd>{dayLabel(period.dueOn)}</dd></div>
        <div><dt>Внесено</dt><dd>{moneyLabel(balance.paid)} из {moneyLabel(period.amount)}</dd></div>
        <div><dt>Остаток</dt><dd>{moneyLabel(balance.balance)}</dd></div>
      </dl>
      {payments.length > 0 && <ul className="org-lines" aria-label="История оплаты">{payments.map(item => <li key={item.id}>
        <time dateTime={item.receivedOn}>{dayLabel(item.receivedOn)}</time><strong>{moneyLabel(item.amount)}</strong>
      </li>)}</ul>}
      {run && <>
        {balance.balance > 0 && <details className="staff-creation"><summary>Записать оплату</summary>
          <ActionForm run={run} clear button="Сохранить оплату" command={(fields, id) => ({
            type: 'billing-payment', id, periodId: period.id, amount: Number(valueOf(fields, 'payment')), receivedOn: valueOf(fields, 'receivedOn'),
          })}>
            <TextField name="payment" label="Внесённая сумма (₸)" type="number" />
            <TextField name="receivedOn" label="Дата оплаты" type="date" initial={today} />
          </ActionForm>
        </details>}
        <details className="staff-creation"><summary>Изменить период</summary><PeriodEditor data={data} period={period} run={run} /></details>
        {!locked && <details className="staff-creation"><summary>Продлить обучение</summary><PeriodEditor data={data} renewal={period} run={run} /></details>}
      </>}
    </div>
  </details>
}

export function StudentBilling({ data }: { data: View }) {
  if (!data.billingPeriods?.length) return null
  return <Panel title="Мои периоды обучения">
    {data.billingPeriods.map(period => <BillingRow key={period.id} data={data} period={period} />)}
  </Panel>
}
