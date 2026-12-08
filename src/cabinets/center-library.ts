import { canSeeGroup } from './access.ts'
import { attachmentBudget, newFile } from './material-assets.ts'
import type { Data, MaterialFile, User } from './model.ts'

export const libraryCategories = ['Фото', 'Книги и PDF', 'Таблицы', 'Документы', 'Презентации', 'Аудио'] as const

export interface LibraryFolder {
  id: string
  branchId: string
  title: string
  groupId?: string
  studentUploads: boolean
  ownerId?: string
}
export interface LibraryDocument extends MaterialFile {
  folderId: string
  authorId: string
  createdAt: string
}
export type LibraryCommand =
  | { type: 'library-folder'; id?: string; title: string; groupId?: string; studentUploads: boolean }
  | { type: 'library-upload'; folderId: string; files: Omit<MaterialFile, 'id'>[] }
  | { type: 'library-remove'; documentId: string }

export function libraryFolders(data: Pick<Data, 'branches' | 'libraryFolders'>) {
  return [
    ...data.branches.flatMap(branch => libraryCategories.map((title, index): LibraryFolder =>
      ({ id: 'preset-' + branch.id + '-' + index, branchId: branch.id, title, studentUploads: false }))),
    ...(data.libraryFolders ?? []),
  ]
}

export function canReadFolder(data: Data, actor: User, folder: LibraryFolder) {
  if (actor.role === 'admin') return true
  if (actor.branchId !== folder.branchId || (actor.role === 'student' && actor.status !== 'active')) return false
  if (!folder.groupId) return true
  const group = data.groups.find(group => group.id === folder.groupId && group.branchId === folder.branchId)
  return !!group && canSeeGroup(data, actor, group)
}

export function canManageFolder(actor: User, folder: LibraryFolder) {
  return !!folder.ownerId && (actor.role === 'manager' || folder.ownerId === actor.id)
}

export function executeLibrary(data: Data, actor: User, command: LibraryCommand, now: string) {
  const folders = libraryFolders(data)
  const folderFor = (id: string) => {
    const folder = folders.find(item => item.id === id)
    if (!folder || !canReadFolder(data, actor, folder)) throw new Error('Папка недоступна.')
    return folder
  }
  if (command.type === 'library-folder') {
    if (actor.role !== 'teacher' && actor.role !== 'manager') throw new Error('Управление папками доступно сотрудникам.')
    const previous = command.id ? folderFor(command.id) : undefined
    if (previous && !canManageFolder(actor, previous)) throw new Error('Папка недоступна для изменения.')
    const groupId = previous ? previous.groupId : command.groupId
    if (groupId && !data.groups.some(group => group.id === groupId && canSeeGroup(data, actor, group))) throw new Error('Группа недоступна.')
    const title = command.title.trim()
    if (!title || title.length > 100) throw new Error('Введите название от 1 до 100 символов.')
    if (folders.some(item => item.id !== previous?.id && item.branchId === actor.branchId && item.groupId === groupId
      && item.title.toLocaleLowerCase() === title.toLocaleLowerCase())) throw new Error('В этом разделе уже есть папка с таким названием.')
    if (previous) Object.assign(previous, { title, studentUploads: command.studentUploads === true })
    else (data.libraryFolders ??= []).push({ id: crypto.randomUUID(), branchId: actor.branchId, ownerId: actor.id,
      title, groupId, studentUploads: command.studentUploads === true })
    return
  }
  if (command.type === 'library-remove') {
    const entry = data.libraryDocuments?.find(item => item.id === command.documentId)
    if (!entry) throw new Error('Файл недоступен.')
    const folder = folderFor(entry.folderId)
    if (actor.role !== 'manager' && !(actor.role === 'teacher' && (folder.ownerId === actor.id || entry.authorId === actor.id))) {
      throw new Error('У вас нет прав на удаление файла.')
    }
    data.libraryDocuments = data.libraryDocuments?.filter(item => item.id !== entry.id)
    return
  }
  const folder = folderFor(command.folderId)
  if (!(actor.role === 'teacher' || actor.role === 'manager' || (actor.role === 'student' && folder.studentUploads))) {
    throw new Error('Загрузка в эту папку недоступна.')
  }
  if (!command.files.length || command.files.length > 5) throw new Error('Выберите от 1 до 5 файлов.')
  const additions = command.files.map(file => newFile(file, 15))
  const storedMaterials = new Map(data.materials.flatMap(item => (item.files ?? []).map(file => [file.id, file.blob.size] as const)))
  const documents = data.libraryDocuments ??= []
  const total = [...storedMaterials.values(), ...documents.map(file => file.blob.size), ...additions.map(file => file.blob.size)]
    .reduce((sum, size) => sum + size, 0)
  if (total > attachmentBudget) throw new Error('Общий лимит учебных файлов демо — 25 МБ.')
  documents.unshift(...additions.map(file => ({ ...file, folderId: folder.id, authorId: actor.id, createdAt: now })))
}
