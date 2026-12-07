import { Link, useSearchParams } from 'react-router'
import { leadStages, placementLevels, type Lead, type LeadStage, type PlacementLevel, type View } from './model'
import { ActionForm, Empty, Panel, SelectField, TextField, formatDate, inputDate, localDate, valueOf, type Run } from './ui'

export function ManagerAdmissions({ data, run }: { data: View; run: Run }) {
  const [params, setParams] = useSearchParams()
  const leads = data.leads ?? []
  const stage = params.get('stage') ?? ''
  const visible = leads.filter(lead => !stage || lead.stage === stage)
  const withTrial = leads.filter(lead => lead.trialAt).length
  const enrolled = leads.filter(lead => lead.stage === 'enrolled').length
  return <>
    <Panel title="Воронка зачисления">
      <dl className="cab-stat-grid org-metrics">
        <div><dt>Всего заявок</dt><dd>{leads.length}</dd></div>
        <div><dt>С пробным уроком</dt><dd>{withTrial}</dd></div>
        <div><dt>Зачислено</dt><dd>{enrolled}</dd></div>
        <div><dt>Доля зачислений</dt><dd>{leads.length ? Math.round(enrolled / leads.length * 100) + '%' : '—'}</dd></div>
      </dl>
    </Panel>
    <details className="staff-creation"><summary>Новая заявка</summary>
      <p className="cab-muted">Добавьте вымышленного кандидата. Карточки заявок ведутся вручную.</p>
      <LeadEditor data={data} run={run} />
    </details>
    <Panel title="Заявки филиала">
      <label className="cab-field">Этап заявки
        <select aria-label="Фильтр заявок по этапу" value={stage} onChange={event => setParams(event.target.value ? { stage: event.target.value } : {}, { replace: true })}>
          <option value="">Все этапы</option>
          {Object.entries(leadStages).map(([key, title]) => <option key={key} value={key}>{title}</option>)}
        </select>
      </label>
      {visible.length ? visible.map(lead => <LeadRow key={lead.id} data={data} lead={lead} run={run} />)
        : <Empty>На выбранном этапе заявок нет.</Empty>}
    </Panel>
  </>
}

function LeadRow({ data, lead, run }: { data: View; lead: Lead; run: Run }) {
  const groups = data.groups.filter(group => !lead.courseId || group.courseId === lead.courseId)
  return <details className="cab-item">
    <summary><strong>{lead.name}</strong><span>{leadStages[lead.stage]}</span></summary>
    <div className="cab-detail">
      {lead.trialAt && <p>Пробный урок · {formatDate(lead.trialAt)}</p>}
      {lead.placementLevel && <p>Вступительная оценка · {lead.placementLevel}{lead.placementScore !== undefined && ' · ' + lead.placementScore + ' из 100'}</p>}
      {lead.stage === 'enrolled'
        ? <>{lead.note && <p className="cab-text">{lead.note}</p>}
          <Link className="text-link" to={'/cabinet/manager/students?student=' + encodeURIComponent(lead.studentId ?? '')}>Открыть профиль ученика</Link>
        </>
        : <LeadEditor data={data} run={run} lead={lead} />}
      {lead.stage === 'ready' && (groups.length ? <ActionForm run={run} button="Зачислить ученика"
        command={fields => ({ type: 'lead-enroll', leadId: lead.id, groupId: valueOf(fields, 'enrollGroup') })}>
        <SelectField name="enrollGroup" label="Группа зачисления" options={groups.map(group => [group.id, group.title])} />
      </ActionForm> : <Empty>По выбранному курсу пока нет групп.</Empty>)}
    </div>
  </details>
}

function LeadEditor({ data, run, lead }: { data: View; run: Run; lead?: Lead }) {
  return <ActionForm run={run} clear={!lead} button={lead ? 'Сохранить заявку' : 'Добавить заявку'}
    command={fields => {
      const time = valueOf(fields, 'trialAt')
      const score = valueOf(fields, 'score')
      return { type: 'lead', id: lead?.id, name: valueOf(fields, 'name'), courseId: valueOf(fields, 'course') || undefined,
        stage: valueOf(fields, 'stage') as Exclude<LeadStage, 'enrolled'>, note: valueOf(fields, 'note'),
        trialAt: time ? inputDate(time) : undefined, placementLevel: valueOf(fields, 'level') as PlacementLevel || undefined,
        placementScore: score === '' ? undefined : Number(score) }
    }}>
    <TextField name="name" label="Вымышленное имя кандидата" initial={lead?.name} />
    <SelectField name="course" label="Интересующий курс" options={data.courses.map(course => [course.id, course.title])}
      optional="Курс ещё не выбран" initial={lead?.courseId} />
    <SelectField name="stage" label="Этап зачисления" initial={lead?.stage ?? 'new'}
      options={Object.entries(leadStages).filter(([value]) => value !== 'enrolled')} />
    <TextField name="trialAt" label="Дата и время пробного (Казахстан)" type="datetime-local" required={false}
      initial={lead?.trialAt && localDate(lead.trialAt)} />
    <SelectField name="level" label="Уровень по вступительному тесту" initial={lead?.placementLevel} optional="Уровень ещё не определён"
      options={placementLevels.map(level => [level, level])} />
    <TextField name="score" label="Балл вступительного теста из 100" type="number" initial={lead?.placementScore} required={false} />
    <TextField name="note" label="Комментарий по заявке" initial={lead?.note} multiline required={false} />
  </ActionForm>
}
