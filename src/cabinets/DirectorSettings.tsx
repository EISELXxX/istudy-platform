import { CenterFiles } from './CenterFiles'
import { Link, useSearchParams } from 'react-router'
import type { DemoTariff, SharedMaterial } from './admin-model'
import { courseDescription, defaultNotifications, defaultSite, demoTariffs } from './campus-settings'
import { moneyLabel } from './billing'
import { categories, defaultGroupLevels, demoCoinRules, levels, type Category, type Level, type View } from './model'
import { ActionForm, Empty, Panel, SelectField, TextField, formatDate, groupOptions, valueOf, type Run } from './ui'

const settingsTabs = [['courses', 'Учебные программы'], ['shared', 'Общая библиотека'], ['site', 'Витрина'], ['messages', 'Связь и iCoins']] as const

export function DirectorSettings({ data, run }: { data: View; run: Run }) {
  const [params] = useSearchParams()
  const tab = settingsTabs.find(([id]) => id === params.get('tab'))?.[0] ?? 'courses'
  return <>
    <nav className="cab-links director-tabs" aria-label="Настройки центра">
      {settingsTabs.map(([id, name]) => <Link className={'button ' + (id === tab ? 'button-primary' : 'button-outline')}
        key={id} to={'?tab=' + id} aria-current={id === tab ? 'page' : undefined}>{name}</Link>)}
    </nav>
    {tab === 'courses' && <AcademicSettings data={data} run={run} />}
    {tab === 'shared' && <><CenterFiles data={data} run={run} /><SharedLibrary data={data} run={run} /></>}
    {tab === 'site' && <SiteSettings data={data} run={run} />}
    {tab === 'messages' && <CommunicationSettings data={data} run={run} />}
  </>
}

function AcademicSettings({ data, run }: { data: View; run: Run }) {
  const policy = data.levelPolicy
  return <>
    <details className="staff-creation"><summary>Новый курс</summary><CourseForm run={run} /></details>
    <Panel title="Курсы и академические стандарты">
      {data.courses.map(course => <details className="cab-item" key={course.id}>
        <summary><strong>{course.title}</strong><span>{course.public === false ? 'Скрыт с сайта' : 'На сайте'}</span></summary>
        <div className="cab-detail"><CourseForm course={course} run={run} /></div>
      </details>)}
    </Panel>
    <Panel title="Уровни и переходы">
      <ActionForm run={run} button="Сохранить уровни" command={form => ({
        type: 'admin-levels', levels: form.getAll('level').map(String) as Level[], guidance: valueOf(form, 'guidance'),
      })}>
        <fieldset className="quiz-question director-checks">
          <legend>Уровни для новых групп</legend>
          {levels.map(level => <label key={level}>
            <input type="checkbox" name="level" value={level} defaultChecked={((policy?.levels ?? defaultGroupLevels) as readonly string[]).includes(level)} /> {level}
          </label>)}
        </fieldset>
        <TextField name="guidance" label="Порядок перехода между уровнями" initial={policy?.guidance} multiline required={false} />
      </ActionForm>
    </Panel>
  </>
}

function CourseForm({ course, run }: { course?: View['courses'][number]; run: Run }) {
  return <ActionForm run={run} clear={!course} button={course ? 'Сохранить курс' : 'Создать курс'} command={form => ({
    type: 'admin-course', id: course?.id, title: valueOf(form, 'title'), description: valueOf(form, 'description'),
    standard: valueOf(form, 'standard'), public: form.has('public'),
  })}>
    <TextField name="title" label="Название курса" initial={course?.title} />
    <TextField name="description" label="Описание курса для сайта" initial={course && courseDescription(course)} multiline />
    <TextField name="standard" label="Стандарт для преподавателей" initial={course?.standard} multiline required={false} />
    <label className="director-check"><input type="checkbox" name="public" defaultChecked={course?.public !== false} /> Показывать курс на сайте</label>
  </ActionForm>
}

export function SharedLibrary({ data, run }: { data: View; run: Run }) {
  const admin = data.actor.role === 'admin'
  const standards = data.courses.filter(course => course.standard)
  return <>
    {admin && <details className="staff-creation"><summary>Новый материал центра</summary><SharedMaterialForm run={run} /></details>}
    {!admin && (standards.length > 0 || data.levelPolicy?.guidance) && <Panel title="Стандарты центра">
      {standards.map(course => <article className="cab-record" key={course.id}>
        <h3>{course.title}</h3><p className="director-copy">{course.standard}</p>
      </article>)}
      {data.levelPolicy?.guidance && <p className="director-copy">{data.levelPolicy.guidance}</p>}
    </Panel>}
    <Panel title="Материалы центра">
      {data.sharedMaterials?.length ? data.sharedMaterials.map(item => <details className="cab-item" key={item.id}>
        <summary><strong>{item.title}</strong><span>{item.category} · {formatDate(item.updatedAt)}</span></summary>
        <div className="cab-detail">
          {admin ? <SharedMaterialForm run={run} item={item} /> : <>
            <p className="director-copy">{item.body}</p>
            {item.resourceUrl && <p><a className="text-link director-copy" href={item.resourceUrl} target="_blank" rel="noreferrer">Открыть ресурс</a></p>}
            {data.groups.length > 0 ? <ActionForm run={run} button="Опубликовать в группе" command={form => ({
              type: 'publish-shared', sourceId: item.id, groupId: valueOf(form, 'group'),
            })}>
              <SelectField name="group" label="Группа" options={groupOptions(data)} />
            </ActionForm> : <Empty>Назначьте преподавателю группу, чтобы опубликовать материал.</Empty>}
          </>}
        </div>
      </details>) : <Empty>Общая библиотека пока пуста.</Empty>}
    </Panel>
  </>
}

function SharedMaterialForm({ run, item }: { run: Run; item?: SharedMaterial }) {
  return <ActionForm run={run} clear={!item} button={item ? 'Сохранить шаблон' : 'Добавить в библиотеку'} command={form => ({
    type: 'admin-library', id: item?.id, title: valueOf(form, 'title'), body: valueOf(form, 'body'),
    category: valueOf(form, 'category') as Category, resourceUrl: valueOf(form, 'url'),
  })}>
    <TextField name="title" label="Название материала центра" initial={item?.title} />
    <SelectField name="category" label="Раздел материала центра" initial={item?.category} options={categories.map(name => [name, name])} />
    <TextField name="body" label="Текст материала центра" initial={item?.body} multiline />
    <TextField name="url" label="Ссылка на учебный ресурс" initial={item?.resourceUrl} required={false} />
  </ActionForm>
}

function SiteSettings({ data, run }: { data: View; run: Run }) {
  const site = data.site ?? defaultSite
  return <>
    <Panel title="Публичная страница">
      <p className="cab-muted">Изменения действуют в локальном предпросмотре главной в этом браузере.</p>
      <ActionForm run={run} button="Сохранить тексты сайта" command={form => ({
        type: 'admin-site', lead: valueOf(form, 'lead'), contacts: valueOf(form, 'contacts'),
      })}>
        <TextField name="lead" label="Вступление на главной" initial={site.lead} multiline />
        <TextField name="contacts" label="Информация о связи с центром" initial={site.contacts} multiline required={false} />
      </ActionForm>
      <p><Link className="text-link" to="/cabinet/admin/branches">Названия и адреса филиалов</Link></p>
    </Panel>
    <details className="staff-creation"><summary>Новый тариф</summary><TariffForm run={run} /></details>
    <Panel title="Демо-тарифы">
      {(data.tariffs ?? demoTariffs).map(item => <details className="cab-item" key={item.id}>
        <summary><strong>{item.title}</strong><span>{moneyLabel(item.amount)} · {item.active ? 'На сайте' : 'Скрыт'}</span></summary>
        <div className="cab-detail"><TariffForm run={run} tariff={item} /></div>
      </details>)}
    </Panel>
  </>
}

function TariffForm({ run, tariff }: { run: Run; tariff?: DemoTariff }) {
  return <ActionForm run={run} clear={!tariff} button={tariff ? 'Сохранить тариф' : 'Добавить тариф'} command={form => ({
    type: 'admin-tariff', id: tariff?.id, title: valueOf(form, 'title'), description: valueOf(form, 'description'),
    amount: Number(valueOf(form, 'amount')), active: form.has('active'),
  })}>
    <TextField name="title" label="Название тарифа" initial={tariff?.title} />
    <TextField name="amount" label="Стоимость в тенге за месяц" initial={tariff?.amount} type="number" />
    <TextField name="description" label="Описание тарифа" initial={tariff?.description} multiline />
    <label className="director-check"><input type="checkbox" name="active" defaultChecked={tariff?.active !== false} /> Показывать тариф на сайте</label>
  </ActionForm>
}

function CommunicationSettings({ data, run }: { data: View; run: Run }) {
  const notifications = data.notifications ?? defaultNotifications
  const coins = data.coinRules ?? { ...demoCoinRules, guidance: '' }
  const global = data.announcements.filter(item => item.organisation)
  return <>
    <Panel title="Объявление для всей сети">
      <ActionForm run={run} clear button="Опубликовать во всех филиалах" command={form => ({
        type: 'admin-broadcast', title: valueOf(form, 'title'), body: valueOf(form, 'body'),
      })}>
        <TextField name="title" label="Заголовок объявления" />
        <TextField name="body" label="Текст объявления" multiline />
      </ActionForm>
      {global.length > 0 && <details className="cab-item">
        <summary><strong>Опубликованные объявления сети</strong><span>{global.length}</span></summary>
        {global.map(item => <article className="cab-record" key={item.id}>
          <h3>{item.title}</h3><p className="director-copy">{item.body}</p>
        </article>)}
      </details>}
    </Panel>
    <Panel title="Напоминания в кабинете ученика">
      <ActionForm run={run} button="Сохранить напоминания" command={form => ({
        type: 'admin-notifications', lessons: form.has('lessons'), billing: form.has('billing'),
        lessonLabel: valueOf(form, 'lessonLabel'), overdueLabel: valueOf(form, 'overdueLabel'), dueLabel: valueOf(form, 'dueLabel'),
      })}>
        <label className="director-check"><input type="checkbox" name="lessons" defaultChecked={notifications.lessons} /> О предстоящих занятиях</label>
        <TextField name="lessonLabel" label="Текст напоминания о занятии" initial={notifications.lessonLabel} />
        <label className="director-check"><input type="checkbox" name="billing" defaultChecked={notifications.billing} /> Об оплате</label>
        <TextField name="dueLabel" label="Текст напоминания о сроке оплаты" initial={notifications.dueLabel} />
        <TextField name="overdueLabel" label="Текст напоминания о просрочке" initial={notifications.overdueLabel} />
      </ActionForm>
    </Panel>
    <Panel title="Общие правила iCoins">
      <ActionForm run={run} button="Сохранить правила iCoins" command={form => ({
        type: 'admin-coin-rules', homeworkAward: Number(valueOf(form, 'homework')), attendanceAward: Number(valueOf(form, 'attendance')),
        guidance: valueOf(form, 'guidance'),
      })}>
        <TextField name="homework" label="Рекомендуется за домашнюю работу" initial={coins.homeworkAward} type="number" />
        <TextField name="attendance" label="Рекомендуется за посещение" initial={coins.attendanceAward} type="number" />
        <TextField name="guidance" label="Условия начисления" initial={coins.guidance} multiline required={false} />
      </ActionForm>
    </Panel>
  </>
}
