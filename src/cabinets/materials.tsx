import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useLocation, useParams, useSearchParams } from 'react-router'
import { cabinetPath } from '../roles'
import { categories, type Category, type Material, type View } from './model'
import { ActionForm, SelectField, groupName, userName, valueOf, type Run } from './ui'
import { materialFileAccept } from './material-assets'
import type { MaterialFile } from './model'
import './materials.css'

const day = new Intl.DateTimeFormat('ru-KZ', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Almaty' })

function searchSuffix(params: URLSearchParams) {
  const value = params.toString()
  return value ? '?' + value : ''
}

function materialPath(data: View, id?: string) {
  const root = cabinetPath(data.actor.role) + '/library'
  return id ? root + '/' + encodeURIComponent(id) : root
}

function filterParams(search: string) {
  const source = new URLSearchParams(search)
  const filters = new URLSearchParams()
  for (const key of ['q', 'category', 'level', 'saved']) {
    const value = source.get(key)
    if (value) filters.set(key, value)
  }
  return filters
}

function BackLink({ to, label, focusId }: { to: string; label: string; focusId?: string }) {
  return <Link className="mat-back" to={to} state={{ focusMaterial: focusId }}><span aria-hidden="true">←</span> {label}</Link>
}

function FileMark() {
  return <svg className="mat-file-mark" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M5 3h9l5 5v13H5z M14 3v5h5 M8 12h8 M8 16h5"/>
  </svg>
}

export function Library({ data, run }: { data: View; run: Run }) {
  const section = useParams()['*'] ?? 'library'
  const [, id, action, ...extra] = section.split('/')
  const { search } = useLocation()
  const list = materialPath(data) + searchSuffix(filterParams(search))
  const isTeacher = data.actor.role === 'teacher'
  if (!id && !action) return <MaterialList data={data} />
  const material = data.materials.find(item => item.id === id)
  if (!extra.length && isTeacher && data.groups.length && ((id === 'new' && !action)
    || (material && (action === 'copy' || (action === 'edit' && material.authorId === data.actor.id))))) {
    return <Editor key={section} data={data} run={run} original={material} copying={action === 'copy'} list={list} />
  }
  if (material && !action && !extra.length) return <ReadingPage data={data} run={run} material={material} list={list} />
  return <section className="mat-missing">
    <h1>Материал недоступен</h1><p>Проверьте, какие публикации сейчас доступны вашему профилю.</p>
    <BackLink to={list} label="К материалам" />
  </section>
}

// Preserve keyboard position when the browser restores the previous history entry.
let lastListVisit: { key: string; materialId: string; scrollY: number } | undefined

function MaterialList({ data }: { data: View }) {
  const [params, setParams] = useSearchParams()
  const location = useLocation()
  const filters = filterParams(location.search)
  const query = params.get('q') ?? ''
  const category = params.get('category') ?? ''
  const level = params.get('level') ?? ''
  const student = data.actor.role === 'student'
  const savedOnly = student && params.get('saved') === '1'
  const saved = new Set(data.materialBookmarks?.map(item => item.materialId))
  const hasSearch = Boolean(query || category || level)
  const visible = data.materials.filter(material =>
    (!savedOnly || saved.has(material.id))
    && (!category || material.category === category)
    && (!level || data.groups.some(group => group.id === material.groupId && group.level === level))
    && [material.title, material.body, material.category, ...(material.files?.map(file => file.name) ?? [])].join(' ').toLowerCase().includes(query.trim().toLowerCase())
  ).sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
  const suffix = searchSuffix(filters)
  const isTeacher = data.actor.role === 'teacher'
  function update(key: string, value: string) {
    if (value) filters.set(key, value)
    else filters.delete(key)
    setParams(filters, { replace: true, preventScrollReset: true })
  }
  useEffect(() => {
    const previous = lastListVisit?.key === location.key ? lastListVisit : undefined
    const id = location.state?.focusMaterial ?? previous?.materialId
    if (!id) return
    const frame = requestAnimationFrame(() => {
      const row = document.getElementById('mat-row-' + id)
      if (!row) { document.getElementById('mat-list-title')?.focus(); return }
      if (previous) window.scrollTo(0, previous.scrollY)
      row?.focus({ preventScroll: true })
      row?.scrollIntoView({ block: 'nearest' })
    })
    return () => cancelAnimationFrame(frame)
  }, [location.state, location.key])
  return <section className="mat-page">
    <header className="mat-heading">
      <div><h1 id="mat-list-title" tabIndex={-1}>{student ? 'Материалы' : 'Библиотека'}</h1><p className="mat-library-group">{data.groups.length === 1 ? data.groups[0].title : isTeacher ? 'Материалы ваших групп' : 'Материалы вашей группы'}</p></div>
      {isTeacher && data.groups.length > 0 && <Link className="button button-primary" to={materialPath(data) + '/new' + suffix}>Новый материал <span aria-hidden="true">＋</span></Link>}
    </header>
    {student && <nav aria-label="Разделы библиотеки" className="cab-links mat-views">
      <button type="button" className={'button ' + (!savedOnly ? 'button-primary' : 'button-outline')} aria-pressed={!savedOnly} onClick={() => update('saved', '')}>К урокам</button>
      <button type="button" className={'button ' + (savedOnly ? 'button-primary' : 'button-outline')} aria-pressed={savedOnly} onClick={() => update('saved', '1')}>Избранное</button>
      <Link className="button button-outline" to="/cabinet/student/shared">Файлы центра</Link>
    </nav>}
    <div className="mat-browser">
      <div className="mat-filters">
        <label className="mat-search"><span>Поиск материалов</span><span className="mat-search-box">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><circle cx="10" cy="10" r="6.5"/><path d="m15 15 5 5"/></svg>
          <input type="search" placeholder="Название или фраза из текста" value={query} onChange={event => update('q', event.target.value)} />
        </span></label>
        <label className="mat-select"><span id="mat-filter-category">Категория</span><select aria-labelledby="mat-filter-category" value={category} onChange={event => update('category', event.target.value)}>
          <option value="">Все категории</option>{categories.map(c => <option key={c}>{c}</option>)}
        </select></label>
        <label className="mat-select"><span id="mat-filter-level">Уровень</span><select aria-labelledby="mat-filter-level" value={level} onChange={event => update('level', event.target.value)}>
          <option value="">Все уровни</option>{[...new Set(data.groups.map(g => g.level))].map(l => <option key={l}>{l}</option>)}
        </select></label>
      </div>
      <div className="mat-count"><p aria-live="polite">Найдено материалов <strong>{visible.length}</strong></p>
        {hasSearch && <button type="button" className="mat-clear" onClick={() => setParams(savedOnly ? { saved: '1' } : {}, { replace: true })}>Сбросить фильтры</button>}
      </div>
      {visible.length ? <ul className="mat-rows">{visible.map(material => {
        const lesson = data.lessons.find(l => l.id === material.lessonId)
        return <li key={material.id}><Link className="mat-row" id={'mat-row-' + material.id} onClick={() => { lastListVisit = { key: location.key, materialId: material.id, scrollY: window.scrollY } }} to={materialPath(data, material.id) + suffix}>
          <span className="mat-icon" aria-hidden="true"><FileMark/></span><span className="mat-row-main">
            <span className="mat-tag" lang="en">{material.category}</span>
            <strong>{material.title}</strong>
            <small>{lesson?.title ?? groupName(data, material.groupId)}</small>
          </span><time dateTime={material.publishedAt}>{day.format(new Date(material.publishedAt))}</time>
          <span className="mat-arrow" aria-hidden="true">↗</span>
        </Link></li>
      })}</ul> : <div className="mat-blank"><FileMark/><h2>{hasSearch ? 'Материалы не найдены' : savedOnly ? 'Избранное пока пусто' : 'Публикаций пока нет'}</h2>
        <p>{hasSearch ? 'Попробуйте другую фразу или сбросьте фильтры.' : savedOnly
          ? 'Откройте материал и добавьте его в избранное, чтобы вернуться к нему позже.' : 'Здесь появятся объяснения, опубликованные для вашей группы.'}</p></div>}
    </div>
  </section>
}

function ReadingPage({ data, material, run, list }: { data: View; material: Material; run: Run; list: string }) {
  const [params] = useSearchParams()
  const today = params.get('from') === 'today' && data.actor.role === 'student'
  const path = materialPath(data, material.id)
  const suffix = searchSuffix(filterParams(params.toString()))
  const lesson = data.lessons.find(item => item.id === material.lessonId)
  const group = data.groups.find(item => item.id === material.groupId)
  return <article className="mat-page">
    <BackLink to={today ? cabinetPath('student') : list} focusId={material.id} label={today ? 'К разделу «Сегодня»' : 'К материалам'} />
    <div className="mat-reader">
      <header><p className="mat-context"><span lang="en">{material.category}</span>{group && <span> · {group.level}</span>}</p>
        <h1>{material.title}</h1>
        <p className="mat-byline">{userName(data, material.authorId)} <span>·</span> <time dateTime={material.publishedAt}>{day.format(new Date(material.publishedAt))}</time></p>
        {data.actor.role === 'student' && <BookmarkButton materialId={material.id}
          saved={data.materialBookmarks?.some(item => item.materialId === material.id) ?? false} run={run} />}
      </header>
      {material.body && <div className="mat-reading-body"><h2>Объяснение преподавателя</h2><div className="mat-prose">{material.body}</div></div>}
      <MaterialResources material={material} />
      {data.actor.role === 'student' && material.practice && <Practice data={data} material={material} run={run}/>}
      <footer><div><span>Группа</span><strong>{groupName(data, material.groupId)}</strong></div>
        {lesson && <div><span>Занятие</span><strong>{lesson.title}</strong></div>}
      </footer>
    </div>
    {data.actor.role === 'teacher' && <div className="mat-actions">
      {material.authorId === data.actor.id && <Link className="button button-outline" to={path + '/edit' + suffix}>Редактировать материал</Link>}
      <Link className="mat-back" to={path + '/copy' + suffix}>Опубликовать копию для группы</Link>
    </div>}
  </article>
}

function BookmarkButton({ materialId, saved, run }: { materialId: string; saved: boolean; run: Run }) {
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState<{ text: string; error?: boolean }>()
  async function change() {
    setPending(true)
    setMessage(undefined)
    try {
      await run({ type: 'material-bookmark', materialId, saved: !saved })
      setMessage({ text: saved ? 'Убрано из избранного.' : 'Добавлено в избранное.' })
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : 'Избранное не обновилось. Попробуйте ещё раз.', error: true })
    } finally {
      setPending(false)
    }
  }
  return <div className="mat-bookmark">
    <button className="button button-outline" type="button" disabled={pending} onClick={() => void change()}>
      {saved ? 'Убрать из избранного' : 'В избранное'}
    </button>
    {message && <p className={message.error ? 'cab-error' : 'cab-muted'} role={message.error ? 'alert' : 'status'}>{message.text}</p>}
  </div>
}

function Editor({ data, run, original, copying, list }: { data: View; run: Run; original?: Material; copying: boolean; list: string }) {
  const location = useLocation()
  const params = new URLSearchParams(location.search)
  const linkedLessonId = params.get('lesson')
  const linkedGroup = data.groups.find(item => item.id === params.get('group'))
  const linkedLesson = !original && data.lessons.find(lesson => lesson.id === linkedLessonId &&
    (lesson.status === 'scheduled' || lesson.status === 'completed'))
  const initialGroup = original && !copying ? original.groupId : linkedLesson ? linkedLesson.groupId : linkedGroup?.id ?? ''
  const [group, setGroup] = useState(initialGroup)
  const [pending, setPending] = useState(false)
  const lock = useRef(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState<Material>()
  const success = useRef<HTMLHeadingElement>(null)
  useEffect(() => { if (saved) success.current?.focus() }, [saved])
  const editing = Boolean(original && !copying)
  const suffix = searchSuffix(filterParams(location.search))
  const action = editing ? 'Сохранить изменения' : copying ? 'Опубликовать копию' : 'Опубликовать материал'
  const lessons = data.lessons.filter(item => item.groupId === group && (item.status === 'scheduled' || item.status === 'completed'))
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (lock.current) return
    const fields = new FormData(event.currentTarget)
    lock.current = true
    setPending(true)
    setError('')
    try {
      const view = await run({ type: 'material', id: editing ? original?.id : undefined, groupId: group,
        title: valueOf(fields, 'title'), body: valueOf(fields, 'body'), category: valueOf(fields, 'category') as Category,
        lessonId: valueOf(fields, 'lesson') || undefined, copyFromId: copying ? original?.id : undefined,
        resourceUrl: valueOf(fields, 'resourceUrl'),
        addFiles: fields.getAll('materialFiles').flatMap(value => value instanceof File && value.name ? [{ name: value.name, blob: value }] : []),
        removeFiles: fields.getAll('removeFile').map(String) })
      // The command prepends new records. This view is the return value of this write transaction.
      const record = editing ? view.materials.find(item => item.id === original?.id) : view.materials[0]
      if (!record) throw new Error('Запись сохранена. Проверьте список доступных материалов.')
      setSaved(record)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Не удалось сохранить материал. Попробуйте ещё раз.')
    } finally {
      lock.current = false
      setPending(false)
    }
  }
  if (saved) return <section className="mat-page"><BackLink to={list} label="К материалам"/>
    <div className="mat-reader mat-published"><p className="mat-context">Материалы группы</p>
      <h1 ref={success} tabIndex={-1}>{editing ? 'Изменения сохранены' : 'Материал опубликован'}</h1>
      <p role="status">«{saved.title}» доступен группе {groupName(data, saved.groupId)}.</p>
      <Link className="button button-primary" to={materialPath(data, saved.id) + suffix}>Открыть материал <span aria-hidden="true">→</span></Link></div>
  </section>
  return <section className="mat-page"><BackLink to={original ? materialPath(data, original.id) + suffix : list} label={original ? 'К материалу' : 'К материалам'}/>
    <header className="mat-heading"><div><p className="mat-context">Библиотека преподавателя</p>
      <h1>{editing ? 'Редактировать материал' : copying ? 'Копия материала' : 'Новый материал'}</h1></div></header>
    <form onSubmit={submit} onChange={() => setError('')} className="mat-editor" aria-busy={pending}>
      <div className="mat-editor-fields"><label className="cab-field">Название материала<input name="title" required maxLength={120} defaultValue={original?.title} /></label>
        <label className="cab-field">Объяснение<textarea name="body" rows={6} maxLength={6000} defaultValue={original?.body} placeholder="Запишите правило, разбор или стратегию с урока." /></label>
        <label className="cab-field">Ссылка к материалу<input name="resourceUrl" type="url" maxLength={2000} defaultValue={original?.resourceUrl} /></label>
        <label className="cab-field">Прикрепить файлы<input name="materialFiles" type="file" accept={materialFileAccept} multiple /></label>
        <p className="cab-muted">PDF, презентации, изображения и аудио. До 3 файлов на материал и до 5 МБ на файл. Файлы сохраняются в этом браузере.</p>
        {!!original?.files?.length && <fieldset className="mat-existing-files"><legend>Прикреплённые файлы</legend>
          {original.files.map(file => <label key={file.id}><input type="checkbox" name="removeFile" value={file.id} /> Исключить {file.name}</label>)}
        </fieldset>}
      </div>
      <div className="mat-editor-options">
        <label className="cab-field">Группа получателей<select required value={group} onChange={e => setGroup(e.target.value)}>
          <option value="" disabled>Выберите группу</option>{data.groups.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}</select></label>
        <SelectField name="category" label="Категория материала" options={categories.map(c => [c, c])} initial={original?.category}/>
        <SelectField key={group} name="lesson" label="Привязать к занятию" optional="Без привязки" options={lessons.map(l => [l.id, l.title])} initial={editing && group === original?.groupId ? original?.lessonId : linkedLesson && group === linkedLesson.groupId ? linkedLesson.id : undefined}/>
      </div>
      <div className="mat-editor-submit"><p>{group ? 'Для группы · ' + groupName(data, group) : 'Выберите группу для публикации'}</p>
        <button className="button button-primary" disabled={pending}>{pending ? (editing ? 'Сохраняем…' : 'Публикуем…') : action}</button></div>
      {error && <p role="alert" className="cab-error">{error}</p>}
    </form>
  </section>
}

export function MaterialResources({ material }: { material: Material }) {
  if (!material.resourceUrl && !material.files?.length) return null
  return <section className="mat-resources" aria-label="Файлы и ссылки">
    <h3>Файлы и ссылки</h3>
    {material.resourceUrl && <a className="text-link" href={material.resourceUrl} target="_blank" rel="noopener noreferrer">
      Открыть ресурс ({new URL(material.resourceUrl).hostname})
    </a>}
    {!!material.files?.length && <ul className="staff-list">{material.files.map(file => <li key={file.id}>
      <MaterialDownload file={file} />
    </li>)}</ul>}
  </section>
}

function MaterialDownload({ file }: { file: MaterialFile }) {
  const [url, setUrl] = useState('')
  useEffect(() => {
    const objectUrl = URL.createObjectURL(file.blob)
    setUrl(objectUrl)
    return () => URL.revokeObjectURL(objectUrl)
  }, [file.blob])
  return url ? <a className="text-link" href={url} download={file.name}>Скачать {file.name}</a> : <span>{file.name}</span>
}

export function Practice({ data, material, run }: { data: View; material: Material; run: Run }) {
  const attempt = data.attempts.find(item => item.materialId === material.id)
  return <section className="mat-practice">
    <h2>Проверьте себя</h2><blockquote lang="en">The study room opens at nine on weekdays.</blockquote>
    <p><strong>Утверждение</strong><br/><span lang="en">The study room opens at nine on Sundays.</span></p>
    <ActionForm run={run} button="Проверить ответ"
      command={form => ({ type: 'attempt', materialId: material.id, answer: valueOf(form, 'answer') as 'false' | 'not-given' })}>
      <SelectField label="Ваш ответ" name="answer" optional="Выберите вариант" options={[['false', 'False'], ['not-given', 'Not Given']]} initial={attempt ? (attempt.correct ? 'not-given' : 'false') : undefined} />
    </ActionForm>
    {attempt && <p role="status" className="mat-feedback"><strong>{attempt.correct ? 'Верно.' : 'Правильный ответ — Not Given.'}</strong> В тексте указаны будни. О воскресенье ничего не сказано.</p>}
  </section>
}
