import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { canManageFolder, type LibraryDocument, type LibraryFolder } from './center-library'
import { materialFileAccept } from './material-assets'
import type { View } from './model'
import { ActionForm, Empty, Panel, SelectField, TextField, formatDate, groupName, groupOptions, valueOf, type Run } from './ui'
import { WorkshopIcon } from './WorkshopIcon'
import './teacher-tools.css'

export function CenterFiles({ data, run }: { data: View; run: Run }) {
  const [params] = useSearchParams()
  const id = params.get('folder')
  const folders = data.libraryFolders ?? []
  const active = folders.find(folder => folder.id === id)
  const staff = data.actor.role === 'teacher' || data.actor.role === 'manager'
  const open = (id?: string) => {
    const query = new URLSearchParams(params)
    if (id) query.set('folder', id)
    else query.delete('folder')
    return '?' + query
  }
  const files = data.libraryDocuments ?? []
  return <Panel title={active?.title ?? 'Файлы библиотеки'}>
    {id ? <>
      <Link className="text-link" to={open()}>← Все папки</Link>
      {active ? <>
        <p className="cab-muted">{active.groupId ? groupName(data, active.groupId) : (data.branches.find(branch => branch.id === active.branchId)?.title ?? 'Филиал')}
          {active.studentUploads && ' · Загрузка учениками разрешена'}</p>
        {(staff || (data.actor.role === 'student' && active.studentUploads)) && <details className="staff-creation">
          <summary>Добавить файлы</summary>
          <ActionForm clear run={run} button="Загрузить файлы" command={form => ({
            type: 'library-upload', folderId: active.id,
            files: form.getAll('files').filter((part): part is File => part instanceof File && !!part.name)
              .map(file => ({ name: file.name, blob: file })),
          })}>
            <label className="cab-field">Учебные файлы
              <input type="file" name="files" multiple required accept={materialFileAccept} />
            </label>
            <p className="cab-muted">До 5 файлов за раз, до 15 МБ на файл. Общий лимит учебных вложений — 25 МБ.</p>
          </ActionForm>
        </details>}
        {staff && canManageFolder(data.actor, active) && <details className="staff-creation">
          <summary>Настройки папки</summary><FolderForm data={data} folder={active} run={run} />
        </details>}
        <FolderFiles key={active.id} files={files.filter(file => file.folderId === active.id)} data={data} folder={active} run={run} />
      </> : <Empty>Папка недоступна.</Empty>}
    </> : <>
      <p className="cab-muted">Учебные файлы сохраняются в этом браузере.</p>
      {staff && <details className="staff-creation"><summary>Создать папку</summary><FolderForm data={data} run={run} /></details>}
      <ul className="teacher-folder-grid">{folders.map(folder => <li key={folder.id}>
        <Link to={open(folder.id)}>
          <WorkshopIcon name="library" />
          <div><strong>{folder.title}</strong><small>{folder.groupId ? groupName(data, folder.groupId) : (data.actor.role === 'admin'
            ? data.branches.find(branch => branch.id === folder.branchId)?.title : 'Филиал')}
            {' · ' + files.filter(file => file.folderId === folder.id).length + ' файлов'}</small></div>
        </Link>
      </li>)}</ul>
    </>}
  </Panel>
}

function FolderForm({ data, folder, run }: { data: View; folder?: LibraryFolder; run: Run }) {
  return <ActionForm run={run} clear={!folder} button={folder ? 'Сохранить настройки' : 'Создать папку'}
    command={form => ({ type: 'library-folder', id: folder?.id, title: valueOf(form, 'title'),
      groupId: valueOf(form, 'group') || undefined, studentUploads: form.has('studentUploads') })}>
    <TextField name="title" label="Название папки" initial={folder?.title} />
    {!folder && <SelectField name="group" label="Доступ к папке" optional="Весь филиал" options={groupOptions(data)} />}
    <label><input type="checkbox" name="studentUploads" defaultChecked={folder?.studentUploads} /> Разрешить ученикам добавлять файлы</label>
  </ActionForm>
}

function FolderFiles({ files, data, folder, run }: { files: LibraryDocument[]; data: View; folder: LibraryFolder; run: Run }) {
  const [search, setSearch] = useState('')
  if (!files.length) return <Empty>В этой папке пока нет файлов.</Empty>
  const shown = files.filter(file => file.name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()))
  return <>
    <label className="cab-field teacher-file-search">Поиск по имени<input type="search" value={search} onChange={event => setSearch(event.target.value)} /></label>
    {shown.length ? <ul className="org-lines teacher-files">{shown.map(file => {
      const canDelete = data.actor.role === 'manager' || (data.actor.role === 'teacher'
        && (folder.ownerId === data.actor.id || file.authorId === data.actor.id))
      return <li key={file.id}>
        <DownloadResource file={file} />
        {canDelete && <details><summary>Удалить</summary>
          <ActionForm run={run} button="Подтвердить удаление" command={() => ({ type: 'library-remove', documentId: file.id })}>
            <p>Файл будет удалён из папки.</p>
          </ActionForm>
        </details>}
      </li>
    })}</ul> : <Empty>Файлы по этому запросу не найдены.</Empty>}
  </>
}

function DownloadResource({ file }: { file: LibraryDocument }) {
  const [url, setUrl] = useState('')
  useEffect(() => {
    const address = URL.createObjectURL(file.blob)
    setUrl(address)
    return () => URL.revokeObjectURL(address)
  }, [file.blob])
  const image = ['image/png', 'image/jpeg', 'image/webp'].includes(file.blob.type)
  return <div className="teacher-file">
    {image && url && <img src={url} alt="" loading="lazy" width="68" height="54" />}
    <div>{url ? <a className="org-link" href={url} download={file.name}>{file.name}</a> : <strong>{file.name}</strong>}
      <small>{Math.max(1, Math.round(file.blob.size / 1024))} КБ · {formatDate(file.createdAt)}</small></div>
  </div>
}
