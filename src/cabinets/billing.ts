import type { BillingPeriod, Payment } from './model.ts'

const localCalendar = new Intl.DateTimeFormat('sv-SE', { dateStyle: 'short', timeZone: 'Asia/Almaty' })
export const localDay = (at: string | number | Date = Date.now()) => localCalendar.format(new Date(at))

export function dateOnly(value: string) {
  const timestamp = Date.parse(value + 'T00:00:00Z')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(timestamp) || new Date(timestamp).toISOString().slice(0, 10) !== value) {
    throw new Error('Укажите корректную дату.')
  }
  return value
}

export function shiftDay(day: string, days: number) {
  const result = new Date(day + 'T00:00:00Z')
  result.setUTCDate(result.getUTCDate() + days)
  return result.toISOString().slice(0, 10)
}

export function checkedAmount(amount: number) {
  if (!Number.isSafeInteger(amount) || amount < 1 || amount > 10_000_000) {
    throw new Error('Укажите целую сумму от 1 до 10 000 000 ₸.')
  }
  return amount
}

export function periodPaid(payments: readonly Payment[], periodId: string) {
  return payments.reduce((total, item) => item.periodId === periodId ? total + item.amount : total, 0)
}

export function periodBalance(period: BillingPeriod, payments: readonly Payment[], today: string) {
  const paid = periodPaid(payments, period.id)
  const balance = period.amount - paid
  if (balance === 0) return { paid, balance, status: 'paid' as const }
  if (today > period.dueOn) return { paid, balance, status: 'overdue' as const }
  return { paid, balance, status: 'outstanding' as const }
}
export const paymentStatuses = { paid: 'Оплачено', overdue: 'Просрочено', outstanding: 'Ожидает оплаты' } as const

const tenge = new Intl.NumberFormat('ru-KZ')
export const moneyLabel = (amount: number) => tenge.format(amount) + ' ₸'
export const dayLabel = (day: string) => day.split('-').reverse().join('.')
