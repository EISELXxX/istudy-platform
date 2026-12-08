import { useState, type ChangeEvent } from 'react'
import { dataRequestKinds, type DataRequest, type DataRequestKind } from './admin-model'
import { backupSizeLimit, verifyBackup } from './backup'
import { downloadFile } from './download'
import type { View } from './model'
import { cabinetStore } from './store'
import { ActionForm, Empty, Panel, SelectField, TextField, formatDate, userName, valueOf, type Run } from './ui'

const requestStatuses = { pending: 'На рассмотрении', done: 'Выполнен', declined: 'Отклонён' } as const

export function DirectorData({ data, token, run, reset, resetting }: {
  data: View; token: string; run: Run; reset: () => void; resetting: boolean
}) {
  const [status, setStatus] = useState<{ text: string; error?: boolean }>()
  const [busy, setBusy] = useState(false)

  async function perform(action: () => Promise<string>) {
    setBusy(true)
    setStatus(undefined)
    try {
      setStatus({ text: await action() })
    } catch (error) {
      setStatus({ text: error instanceof Error ? error.message : 'Не удалось выполнить операцию.', error: true })
    } finally {
      setBusy(false)
    }
  }

  async function checkFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    await perform(async () => {
      if (file.size > backupSizeLimit) throw new Error('Размер резервной копии превышает 40 МБ.')
      const copy = await verifyBackup(await file.text())
      return 'Копия от ' + formatDate(copy.createdAt) + ' прошла проверку. Филиалов · ' + copy.branches
        + ', материалов · ' + copy.materials + ', вложений · ' + copy.files + '.'
    })
  }

  function saveCopy() {
    void perform(async () => {
      const backup = await cabinetStore.backup(token)
      downloadFile(JSON.stringify(backup), 'application/json', 'istudy-backup-' + backup.createdAt.slice(0, 10) + '.json')
      return 'Резервная копия подготовлена.'
    })
  }

  function exportFor(request: DataRequest) {
    void perform(async () => {
      const copy = await cabinetStore.exportStudent(token, request.id)
      downloadFile(JSON.stringify(copy, null, 2), 'application/json', 'istudy-student-' + copy.profile.id + '.json')
      return 'Копия данных ученика подготовлена.'
    })
  }

  const pending = data.dataRequests?.filter(item => item.status === 'pending') ?? []
  const closed = data.dataRequests?.filter(item => item.status !== 'pending') ?? []
  return <>
    {status && <p className={status.error ? 'cab-error' : 'cab-success'} role={status.error ? 'alert' : 'status'}>{status.text}</p>}
    <Panel title="Резервная копия">
      <p className="cab-muted">Копия включает учебные записи и вложения. Проверка сверяет контрольную сумму и состав файла. Импорт данных из копии в демо недоступен.</p>
      <button className="button button-primary" type="button" onClick={saveCopy} disabled={busy}>Скачать резервную копию</button>
      <label className="cab-field director-file">Проверить копию JSON
        <input type="file" accept=".json,application/json" onChange={event => void checkFile(event)} disabled={busy} />
      </label>
    </Panel>
    <Panel title="Запросы по данным учеников">
      {pending.length ? pending.map(item => <details key={item.id} className="cab-item">
        <summary><strong>{dataRequestKinds[item.kind]}</strong><span>{item.studentId ? userName(data, item.studentId) : 'Демопрофиль'} · {formatDate(item.createdAt)}</span></summary>
        <div className="cab-detail">
          {item.reason && <p className="director-copy">{item.reason}</p>}
          {item.kind === 'export' ? <button className="button button-primary" type="button" disabled={busy} onClick={() => exportFor(item)}>Выгрузить данные ученика</button>
            : <ActionForm run={run} button={item.kind === 'erase' ? 'Удалить локальные данные' : 'Исправить имя'}
              command={form => ({ type: 'admin-privacy-decision', requestId: item.id, approve: true, value: valueOf(form, 'value') })}>
              {item.kind === 'erase' && <p className="cab-muted">Удаление завершит сеансы ученика и уберёт его записи об обучении, оплатах и iCoins из этого браузера.</p>}
              <TextField name="value" label={item.kind === 'erase' ? 'Точное имя для подтверждения' : 'Исправленное имя'} />
            </ActionForm>}
          <ActionForm run={run} button="Отклонить запрос"
            command={() => ({ type: 'admin-privacy-decision', requestId: item.id, approve: false, value: '' })}>{null}</ActionForm>
        </div>
      </details>) : <Empty>Открытых запросов пока нет.</Empty>}
      {closed.length > 0 && <details className="cab-item"><summary><strong>Обработанные запросы</strong><span>{closed.length}</span></summary>
        <ul className="org-lines">{closed.map(item => <li key={item.id}>
          <strong>{dataRequestKinds[item.kind]}</strong><span>{requestStatuses[item.status]} · {item.resolvedAt && formatDate(item.resolvedAt)}</span>
        </li>)}</ul>
      </details>}
    </Panel>
    <Panel title="Сброс демобазы">
      <p className="cab-muted">Удаляет локальные изменения и загружает исходный пример для всех филиалов. Открытые демосеансы завершаются.</p>
      <button className="button button-outline" type="button" onClick={reset} disabled={resetting}>
        {resetting ? 'Сбрасываем…' : 'Сбросить демобазу'}
      </button>
    </Panel>
  </>
}

export function StudentDataRequests({ data, run }: { data: View; run: Run }) {
  return <Panel title="Мои данные">
    <ActionForm run={run} clear button="Отправить запрос руководителю" command={form => ({
      type: 'data-request', kind: valueOf(form, 'kind') as DataRequestKind, reason: valueOf(form, 'reason'),
    })}>
      <SelectField name="kind" label="Тип запроса" options={Object.entries(dataRequestKinds)} />
      <TextField name="reason" label="Пояснение к запросу" multiline required={false} />
    </ActionForm>
    {data.dataRequests?.length ? <ul className="org-lines">{data.dataRequests.map(item => <li key={item.id}>
      <strong>{dataRequestKinds[item.kind]}</strong><span>{requestStatuses[item.status]} · {formatDate(item.createdAt)}</span>
    </li>)}</ul> : null}
  </Panel>
}
