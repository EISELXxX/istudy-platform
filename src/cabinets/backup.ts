import type { Data } from './model.ts'

const format = 'istudy-workspace'
export const backupSizeLimit = 40 * 1024 * 1024

interface Backup {
  format: typeof format
  version: 1
  createdAt: string
  payload: string
  sha256: string
}

interface StoredBlob { type: string; bytes: string }

async function checksum(value: string) {
  const bytes = new TextEncoder().encode(value)
  if (bytes.byteLength > backupSizeLimit) throw new Error('Размер резервной копии превышает 40 МБ.')
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('')
}

async function encodeBlob(blob: Blob): Promise<StoredBlob> {
  const bytes = new Uint8Array(await blob.arrayBuffer())
  let raw = ''
  for (let offset = 0; offset < bytes.length; offset += 8192) {
    raw += String.fromCharCode(...bytes.subarray(offset, offset + 8192))
  }
  return { type: blob.type, bytes: btoa(raw) }
}

export async function createBackup(data: Data, createdAt: string): Promise<Backup> {
  const { sessions, materials, libraryDocuments, ...records } = data
  const originals = new Map(materials.flatMap(material => (material.files ?? []).map(file => [file.id, file.blob] as const)))
  for (const document of libraryDocuments ?? []) originals.set(document.id, document.blob)
  const files: Record<string, StoredBlob> = {}
  await Promise.all([...originals].map(async ([id, blob]) => { files[id] = await encodeBlob(blob) }))
  const payload = JSON.stringify({
    ...records,
    materials: materials.map(material => ({
      ...material, files: material.files?.map(({ id, name }) => ({ id, name })),
    })),
    libraryDocuments: libraryDocuments?.map(({ blob, ...document }) => document),
    files,
  })
  const copy: Backup = { format, version: 1, createdAt, payload, sha256: await checksum(createdAt + '\n' + payload) }
  if (new TextEncoder().encode(JSON.stringify(copy)).byteLength > backupSizeLimit) throw new Error('Размер резервной копии превышает 40 МБ.')
  return copy
}

const requiredCollections = ['users', 'branches', 'courses', 'groups', 'enrollments', 'lessons', 'materials', 'homework',
  'submissions', 'attendance', 'coins', 'rewards', 'announcements', 'attempts', 'activity']

function object(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

function parseJSON(value: string): unknown {
  try {
    return JSON.parse(value)
  } catch {
    throw new Error('Файл не содержит корректную резервную копию JSON.')
  }
}

export async function verifyBackup(input: string) {
  if (input.length > backupSizeLimit) throw new Error('Размер резервной копии превышает 40 МБ.')
  const copy = parseJSON(input)
  if (!object(copy) || copy.format !== format || copy.version !== 1 || typeof copy.createdAt !== 'string'
    || !Number.isFinite(Date.parse(copy.createdAt)) || typeof copy.payload !== 'string' || typeof copy.sha256 !== 'string') {
    throw new Error('Формат или версия резервной копии не поддерживается.')
  }
  if (await checksum(copy.createdAt + '\n' + copy.payload) !== copy.sha256) throw new Error('Контрольная сумма не совпадает. Файл изменён или повреждён.')
  const data = parseJSON(copy.payload)
  if (!object(data) || !requiredCollections.every(name => Array.isArray(data[name])) || !object(data.files)
    || !Array.isArray(data.materials) || !Array.isArray(data.branches) || Object.hasOwn(data, 'sessions')) {
    throw new Error('В копии отсутствуют обязательные разделы.')
  }
  const files = data.files
  for (const file of Object.values(files)) {
    if (!object(file) || typeof file.type !== 'string' || typeof file.bytes !== 'string'
      || file.bytes.length === 0 || file.bytes.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(file.bytes)) {
      throw new Error('В копии обнаружено повреждённое вложение.')
    }
  }
  for (const material of data.materials) {
    if (!object(material) || (material.files !== undefined && (!Array.isArray(material.files)
      || !material.files.every((file: unknown) => object(file) && typeof file.name === 'string'
        && typeof file.id === 'string' && Object.hasOwn(files, file.id))))) {
      throw new Error('Одно из вложений учебного материала отсутствует.')
    }
  }
  if (data.libraryDocuments !== undefined && (!Array.isArray(data.libraryDocuments)
    || !data.libraryDocuments.every((file: unknown) => object(file) && typeof file.name === 'string'
      && typeof file.id === 'string' && Object.hasOwn(files, file.id)))) throw new Error('Одно из вложений библиотеки отсутствует.')
  return { createdAt: copy.createdAt, branches: data.branches.length, materials: data.materials.length, files: Object.keys(files).length }
}
