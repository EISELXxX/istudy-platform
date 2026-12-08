import type { Room, View } from './model'
import { ActionForm, Empty, Panel, TextField, groupOptions, valueOf, type Option, type Run } from './ui'

type ScheduleFilter = 'group' | 'teacher' | 'room'

export function ScheduleFilters({ data, values, change }: {
  data: View; values: Record<ScheduleFilter, string>; change: (key: ScheduleFilter, value: string) => void
}) {
  const fields: { key: ScheduleFilter; label: string; all: string; options: Option[] }[] = [
    { key: 'group', label: 'Группа', all: 'Все группы', options: groupOptions(data) },
    { key: 'teacher', label: 'Преподаватель', all: 'Все преподаватели',
      options: data.users.filter(user => user.role === 'teacher').map(user => [user.id, user.name]) },
    { key: 'room', label: 'Аудитория', all: 'Все аудитории', options: (data.rooms ?? []).map(room => [room.id, room.title]) },
  ]
  return <div className="cab-filter" aria-label="Фильтры расписания">
    {fields.map(field => <label className="cab-field" key={field.key}>{field.label}
      <select aria-label={field.label} value={values[field.key]} onChange={event => change(field.key, event.target.value)}>
        <option value="">{field.all}</option>
        {field.options.map(([value, title]) => <option key={value} value={value}>{title}</option>)}
      </select>
    </label>)}
  </div>
}

export function RoomDirectory({ data, run }: { data: View; run: Run }) {
  const rooms = data.rooms ?? []
  return <Panel title="Аудитории филиала">
    {rooms.length ? rooms.map(room => <details className="cab-item" key={room.id}>
      <summary><strong>{room.title}</strong><span>{room.capacity} мест</span></summary>
      <div className="cab-detail"><RoomEditor room={room} run={run} /></div>
    </details>) : <Empty>Аудиторий пока нет.</Empty>}
    <details className="staff-creation"><summary>Добавить аудиторию</summary><RoomEditor run={run} /></details>
  </Panel>
}

function RoomEditor({ room, run }: { room?: Room; run: Run }) {
  return <ActionForm run={run} clear={!room} button={room ? 'Сохранить аудиторию' : 'Создать аудиторию'}
    command={fields => ({ type: 'room', id: room?.id, title: valueOf(fields, 'title'), capacity: Number(valueOf(fields, 'capacity')) })}>
    <TextField name="title" label="Название аудитории" initial={room?.title} />
    <TextField name="capacity" label="Количество мест" initial={room?.capacity} type="number" />
  </ActionForm>
}
