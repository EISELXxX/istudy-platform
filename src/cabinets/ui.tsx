import { useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import type { Command, View } from './model'

export type Run = (command: Command) => Promise<View>
export type Option = readonly [value: string, label: string]
const dateFormat = new Intl.DateTimeFormat('ru-KZ', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Almaty' })
const appClock = new Intl.DateTimeFormat('sv-SE', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Almaty' })
export const formatDate = (value: string) => dateFormat.format(new Date(value))
export const localDate = (value: string) => appClock.format(new Date(value)).replace(' ', 'T')
export const inputDate = (value: string) => `${value}:00+05:00`
export const groupName = (data: View, id: string) => (data.groups.find(group => group.id === id)
  ?? data.lessonGroups?.find(group => group.id === id))?.title ?? 'Учебная группа'
export const userName = (data: View, id: string) => data.users.find(user => user.id === id)?.name ?? 'Демопрофиль'
export const groupOptions = (data: View): Option[] => data.groups.map(group => [group.id, group.title])
export const valueOf = (data: FormData, key: string) => String(data.get(key) ?? '')
export const upcoming = (data: View) => data.lessons.filter(lesson => lesson.status === 'scheduled' && Date.parse(lesson.startsAt) >= Date.now()).sort((a, b) => a.startsAt.localeCompare(b.startsAt))
export const lessonStatuses = { draft: 'Черновик', scheduled: 'Запланировано', completed: 'Завершено', cancelled: 'Отменено' } as const
export const submissionStatuses = { submitted: 'Задано', revise: 'Требуется доработка', accepted: 'Выполнено', incomplete: 'Не выполнено' } as const

export function Panel({ title, children }: { title: string; children: ReactNode }) {
  return <section className="cab-panel"><h2>{title}</h2>{children}</section>
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="cab-muted">{children}</p>
}

export function TextField({ name, label, initial, multiline = false, required = true, type = 'text' }: {
  name: string; label: string; initial?: string | number; multiline?: boolean; required?: boolean; type?: 'text' | 'date' | 'datetime-local' | 'number'
}) {
  const id = useId()
  return <div className="cab-field">
    <label htmlFor={id}>{label}</label>
    {multiline ? <textarea id={id} name={name} defaultValue={initial} rows={3} maxLength={6000} required={required} />
      : <input id={id} name={name} defaultValue={initial} type={type} required={required} maxLength={type === 'text' ? 180 : undefined} step={type === 'number' ? 1 : undefined} />}
  </div>
}

export function SelectField({ name, label, options, initial, optional, disabled }: {
  name: string; label: string; options: readonly Option[]; initial?: string; optional?: string; disabled?: boolean
}) {
  const id = useId()
  return <div className="cab-field">
    <label htmlFor={id}>{label}</label>
    <select id={id} name={name} defaultValue={initial ?? (optional ? '' : options[0]?.[0])} required={!optional} disabled={disabled}>
      {optional && <option value="">{optional}</option>}
      {options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
    </select>
  </div>
}

export function ActionForm({ children, button, run, command, clear = false, onSaved }: {
  children: ReactNode; button: string; run: Run; command: (data: FormData, requestId: string, submitter: HTMLButtonElement | null) => Command; clear?: boolean; onSaved?: () => void
}) {
  const id = useId()
  const locked = useRef(false)
  const requestId = useRef('')
  const [status, setStatus] = useState<{ message: string; error?: boolean }>()
  const [pending, setPending] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (locked.current) return
    const form = event.currentTarget
    const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null
    locked.current = true
    setPending(true)
    setStatus(undefined)
    requestId.current ||= crypto.randomUUID()
    try {
      await run(command(new FormData(form), requestId.current, submitter))
      requestId.current = ''
      if (clear) form.reset()
      onSaved?.()
      setStatus({ message: 'Сохранено.' })
    } catch (error) {
      setStatus({ message: error instanceof Error ? error.message : 'Запись не сохранена. Попробуйте ещё раз.', error: true })
    } finally {
      locked.current = false
      setPending(false)
    }
  }

  return (
    <form className="cab-form" onSubmit={submit} aria-describedby={status ? id : undefined}>
      {children}
      <button type="submit" className="button button-primary" disabled={pending}>{pending ? 'Сохраняем…' : button}</button>
      {status && <p id={id} className={status.error ? 'cab-error' : 'cab-success'} role={status.error ? 'alert' : 'status'}>{status.message}</p>}
    </form>
  )
}
