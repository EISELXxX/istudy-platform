import { useEffect, useId, useRef, useState, type CSSProperties } from 'react'
import { WorkshopIcon } from './cabinets/WorkshopIcon'
import './public-showcase.css'

const showcaseRoot = import.meta.env.BASE_URL + 'local-showcase/'
const skillNames = ['Listening', 'Reading', 'Writing', 'Speaking'] as const
const bandFormat = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 })

type SkillBands = [number, number, number, number]

type PersonResult = {
  id: string
  name: string
  overall: number
  scores: SkillBands
  photo: string
  source: string
}

type MeetingPhoto = { photo: string; caption: string }

export type PublicShowcaseData = {
  students: PersonResult[]
  speakers: PersonResult[]
  meeting: MeetingPhoto[]
  meetingSource: string
}

type ShowcaseProps = { data: PublicShowcaseData | null }

function isBand(value: unknown): value is number {
  return typeof value === 'number' && value >= 0 && value <= 9 && Number.isInteger(value * 2)
}

function text(value: unknown) {
  return typeof value === 'string' ? value.trim() : ''
}

function record(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null ? value as Record<string, unknown> : {}
}

function filename(value: unknown) {
  const name = text(value)
  return /^[-\p{L}\p{N}_ .]+\.(webp|png|jpe?g|avif)$/iu.test(name) ? name : ''
}

function sourceLink(value: unknown) {
  try {
    const url = new URL(text(value))
    return url.protocol === 'https:' ? url.href : ''
  } catch {
    return ''
  }
}

function readPerson(value: unknown): PersonResult | undefined {
  const { id, name, overall, scores, photo, source } = record(value)
  const personId = text(id)
  const personName = text(name)
  const portrait = filename(photo)
  const citation = sourceLink(source)
  if (!personId || !personName || !portrait || !citation || !isBand(overall) ||
      !Array.isArray(scores) || scores.length !== 4 || !scores.every(isBand)) return
  const [listening, reading, writing, speaking] = scores
  return { id: personId, name: personName, overall, photo: portrait, source: citation,
    scores: [listening, reading, writing, speaking] }
}

function readPhoto(value: unknown): MeetingPhoto | undefined {
  const { photo, caption } = record(value)
  const image = filename(photo)
  const label = text(caption)
  if (image && label) return { photo: image, caption: label }
}

function readList<T>(value: unknown, parse: (item: unknown) => T | undefined): T[] {
  if (!Array.isArray(value)) return []
  return value.flatMap(item => {
    const parsed = parse(item)
    return parsed ? [parsed] : []
  })
}

export function usePublicShowcase() {
  const [data, setData] = useState<PublicShowcaseData | null>(null)

  useEffect(() => {
    if (!import.meta.env.DEV || !['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname)) return
    const controller = new AbortController()
    async function load() {
      const response = await fetch(showcaseRoot + 'showcase.json', { signal: controller.signal, cache: 'no-store' })
      if (!response.ok) return
      const { students, speakers, meeting, meetingSource } = record(await response.json())
      const citation = sourceLink(meetingSource)
      if (!controller.signal.aborted) setData({
        students: readList(students, readPerson),
        speakers: readList(speakers, readPerson),
        meeting: citation ? readList(meeting, readPhoto) : [],
        meetingSource: citation,
      })
    }
    void load().catch(() => {
      // Shared builds omit the local showcase.
    })
    return () => controller.abort()
  }, [])

  return data
}

function photoUrl(name: string) {
  return showcaseRoot + encodeURIComponent(name)
}

function ResultCard({ person }: { person: PersonResult }) {
  const titleId = useId()
  const resultId = useId()
  const [flipped, setFlipped] = useState(false)

  return <article className="showcase-card" data-flipped={flipped} aria-labelledby={titleId}>
    <div className="showcase-flip">
      <div className="showcase-flip-inner">
        <div className="showcase-face showcase-card-front" aria-hidden={flipped}>
          <img src={photoUrl(person.photo)} alt="" loading="lazy" decoding="async" />
          <p className="showcase-overall"><strong>{bandFormat.format(person.overall)}</strong><span>IELTS Overall</span></p>
        </div>
        <div className="showcase-face showcase-card-back" id={resultId} aria-hidden={!flipped}>
          <p className="showcase-score-title">IELTS по навыкам</p>
          <dl className="showcase-scores">
            {skillNames.map((skill, index) => {
              const score = person.scores[index]
              const fill = { '--showcase-score': score / 9, '--showcase-skill-index': index } as CSSProperties
              return <div className="showcase-skill" key={skill} style={fill}>
                <dt lang="en">{skill}</dt>
                <dd>{bandFormat.format(score)} <span>/ 9</span></dd>
                <span className="showcase-score-track" aria-hidden="true"><span /></span>
              </div>
            })}
          </dl>
        </div>
      </div>
    </div>
    <div className="showcase-card-meta">
      <h3 id={titleId}>{person.name}</h3>
      <button
        className="showcase-flip-button"
        type="button"
        aria-expanded={flipped}
        aria-controls={resultId}
        onClick={() => setFlipped(value => !value)}
      >
        {flipped ? 'Показать портрет' : 'Баллы по навыкам'} <span aria-hidden="true">{flipped ? '↶' : '↗'}</span>
      </button>
      <a className="showcase-source" href={person.source} target="_blank" rel="noopener noreferrer">
        Публикация iStudy <span aria-hidden="true">↗</span>
      </a>
    </div>
  </article>
}

export function StudentResults({ data }: ShowcaseProps) {
  if (!data?.students.length) return null

  return <section className="container landing-section showcase-results" id="results" tabIndex={-1} aria-labelledby="results-title">
    <div className="landing-reveal">
      <div className="landing-section-title">
        <h2 id="results-title">Результаты наших учеников</h2>
        <p>Баллы из опубликованных карточек iStudy.</p>
      </div>
      <div className="showcase-card-grid">
        {data.students.map(person => <ResultCard key={person.id} person={person} />)}
      </div>
    </div>
  </section>
}

function MeetingGallery({ photos }: { photos: MeetingPhoto[] }) {
  const viewer = useRef<HTMLDialogElement>(null)
  const captionId = useId()
  const [selected, setSelected] = useState<MeetingPhoto | null>(null)

  return <>
    <div className="showcase-gallery" data-photo-count={photos.length}>
      {photos.map((item, index) => (
        <figure className="showcase-photo" key={item.photo}>
          <button
            className="showcase-photo-button"
            type="button"
            aria-label={'Увеличить фото ' + (index + 1) + ' — ' + item.caption}
            onClick={() => { setSelected(item); viewer.current?.showModal() }}
          >
            <img src={photoUrl(item.photo)} alt="" loading="lazy" decoding="async" />
            <span className="showcase-photo-open" aria-hidden="true">↗</span>
          </button>
          <figcaption>{item.caption}</figcaption>
        </figure>
      ))}
    </div>
    <dialog
      className="showcase-viewer"
      ref={viewer}
      aria-label="Фото встречи с IDP IELTS"
      aria-describedby={captionId}
      onClose={() => setSelected(null)}
    >
      <div className="showcase-viewer-content">
        <form method="dialog">
          <button type="submit" className="showcase-photo-close" aria-label="Закрыть фото"><WorkshopIcon name="close" /></button>
        </form>
        {selected && <img src={photoUrl(selected.photo)} alt="" />}
        <p id={captionId}>{selected?.caption}</p>
      </div>
    </dialog>
  </>
}

export function IdpMeeting({ data }: ShowcaseProps) {
  if (!data) return null

  return <>
    {data.meeting.length > 0 && <section className="container landing-section showcase-meeting" id="idp" tabIndex={-1} aria-labelledby="idp-title">
      <div className="landing-reveal">
        <div className="landing-section-title">
          <h2 id="idp-title">Встреча с IDP IELTS</h2>
        </div>
        <MeetingGallery photos={data.meeting} />
        <a className="showcase-source" href={data.meetingSource} target="_blank" rel="noopener noreferrer">
          Публикация о встрече <span aria-hidden="true">↗</span>
        </a>
      </div>
    </section>}
    {data.speakers.length > 0 && <section className="container landing-section showcase-speakers" id="speakers" tabIndex={-1} aria-labelledby="speakers-title">
      <div className="landing-reveal">
        <h2 id="speakers-title">Спикеры IELTS Unlocked</h2>
        <div className="showcase-card-grid">
          {data.speakers.map(person => <ResultCard key={person.id} person={person} />)}
        </div>
      </div>
    </section>}
  </>
}
