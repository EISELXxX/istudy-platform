import type { Command, Material, MaterialFile } from './model.ts'

const formats: Record<string, readonly string[]> = {
  doc: ['application/msword'],
  docx: ['application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
  odt: ['application/vnd.oasis.opendocument.text'],
  xls: ['application/vnd.ms-excel'],
  xlsx: ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
  ods: ['application/vnd.oasis.opendocument.spreadsheet'],
  csv: ['text/csv', 'application/vnd.ms-excel', 'text/plain'],
  txt: ['text/plain'],
  pdf: ['application/pdf'],
  ppt: ['application/vnd.ms-powerpoint'],
  pptx: ['application/vnd.openxmlformats-officedocument.presentationml.presentation'],
  png: ['image/png'],
  jpg: ['image/jpeg'],
  jpeg: ['image/jpeg'],
  webp: ['image/webp'],
  mp3: ['audio/mpeg'],
  wav: ['audio/wav', 'audio/wave', 'audio/x-wav'],
  ogg: ['audio/ogg', 'application/ogg'],
  m4a: ['audio/mp4', 'audio/x-m4a'],
}

export const materialFileAccept = Object.keys(formats).map(extension => '.' + extension).join(',')
const miB = 1024 * 1024
export const attachmentBudget = 25 * miB

export function materialWebUrl(input: string | undefined) {
  if (!input?.trim()) return undefined
  let url: URL
  try {
    url = new URL(input.trim())
  } catch {
    throw new Error('Введите полную ссылку, начиная с https:// или http://.')
  }
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || url.href.length > 2000) {
    throw new Error('Допустима ссылка HTTP или HTTPS без учётных данных, до 2000 символов.')
  }
  return url.href
}

export function newFile(file: Omit<MaterialFile, 'id'>, maxMiB = 5): MaterialFile {
  const name = file.name.trim()
  const extension = name.split('.').at(-1)?.toLowerCase() ?? ''
  const types = Object.hasOwn(formats, extension) ? formats[extension] : undefined
  if (name.length > 180 || !name.includes('.') || /[\\/\u0000-\u001f]/.test(name) || !types || !(file.blob instanceof Blob)
    || (file.blob.type !== '' && !types.includes(file.blob.type))) {
    throw new Error('Формат файла недоступен. Можно приложить PDF, документ, таблицу, презентацию, изображение или аудио.')
  }
  if (!file.blob.size || file.blob.size > maxMiB * miB) throw new Error('Размер каждого файла должен быть от 1 байта до ' + maxMiB + ' МБ.')
  return { id: crypto.randomUUID(), name, blob: file.blob.slice(0, file.blob.size, types[0]) }
}

export function materialAssets(
  materials: Material[], command: Extract<Command, { type: 'material' }>, source?: Material, previous?: Material, libraryBytes = 0,
) {
  const kept = source?.files?.filter(file => !command.removeFiles?.includes(file.id)) ?? []
  const additions = command.addFiles ?? []
  if (kept.length + additions.length > 3) throw new Error('Можно приложить не больше трёх файлов.')
  const files = kept.concat(additions.map(file => newFile(file)))
  const blobs = new Map<string, number>()
  for (const material of materials) {
    if (material.id !== previous?.id) for (const file of material.files ?? []) blobs.set(file.id, file.blob.size)
  }
  for (const file of files) blobs.set(file.id, file.blob.size)
  if ([...blobs.values()].reduce((total, size) => total + size, libraryBytes) > attachmentBudget) {
    throw new Error('Общий лимит учебных файлов демо — 25 МБ. Удалите ненужный файл и повторите публикацию.')
  }
  return {
    files: files.length || source?.files ? files : undefined,
    resourceUrl: command.resourceUrl === undefined ? source?.resourceUrl : materialWebUrl(command.resourceUrl),
  }
}
