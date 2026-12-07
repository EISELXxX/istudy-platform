import type { Command, Material, MaterialFile } from './model.ts'

const formats: Record<string, readonly string[]> = {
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

function newFile(file: Omit<MaterialFile, 'id'>): MaterialFile {
  const name = file.name.trim()
  const extension = name.split('.').at(-1)?.toLowerCase() ?? ''
  const types = Object.hasOwn(formats, extension) ? formats[extension] : undefined
  if (name.length > 180 || !name.includes('.') || /[\\/\u0000-\u001f]/.test(name) || !types || !(file.blob instanceof Blob)
    || (file.blob.type !== '' && !types.includes(file.blob.type))) {
    throw new Error('Формат файла недоступен. Можно приложить PDF, презентацию, изображение или аудио.')
  }
  if (!file.blob.size || file.blob.size > 5 * miB) throw new Error('Размер каждого файла должен быть от 1 байта до 5 МБ.')
  return { id: crypto.randomUUID(), name, blob: file.blob.slice(0, file.blob.size, types[0]) }
}

export function materialAssets(
  materials: Material[], command: Extract<Command, { type: 'material' }>, source?: Material, previous?: Material,
) {
  const kept = source?.files?.filter(file => !command.removeFiles?.includes(file.id)) ?? []
  const additions = command.addFiles ?? []
  if (kept.length + additions.length > 3) throw new Error('Можно приложить не больше трёх файлов.')
  const files = kept.concat(additions.map(newFile))
  const blobs = new Map<string, number>()
  for (const material of materials) {
    if (material.id !== previous?.id) for (const file of material.files ?? []) blobs.set(file.id, file.blob.size)
  }
  for (const file of files) blobs.set(file.id, file.blob.size)
  if ([...blobs.values()].reduce((total, size) => total + size, 0) > 20 * miB) {
    throw new Error('Лимит вложений демо — 20 МБ. Удалите ненужный файл и повторите публикацию.')
  }
  return {
    files: files.length || source?.files ? files : undefined,
    resourceUrl: command.resourceUrl === undefined ? source?.resourceUrl : materialWebUrl(command.resourceUrl),
  }
}
