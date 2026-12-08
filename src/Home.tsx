import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useLocation } from 'react-router'
import { PublicPage } from './layout'
import { IdpMeeting, StudentResults, usePublicShowcase } from './PublicShowcase'
import { useLandingMotion } from './landing-navigation'
import sculpture from './assets/signal-sculpture.jpg'
import { WorkshopIcon } from './cabinets/WorkshopIcon'
import { moneyLabel } from './cabinets/billing'
import { publicDefaults } from './cabinets/campus-settings'
import { cabinetStore, watchWorkspace } from './cabinets/store'
import bekkhozhina from './assets/branches/bekkhozhina.webp'
import chokina from './assets/branches/chokina.webp'
import malaysary from './assets/branches/malaysary.webp'
import './home.css'
import './home-landing.css'

const branchPhotos: Record<string, { src: string; alt: string }> = {
  north: { src: bekkhozhina, alt: 'Зеркальный фасад с широким крыльцом' },
  east: { src: chokina, alt: 'Синяя вывеска iStudy над входом рядом с елью' },
  west: { src: malaysary, alt: 'Вход в iStudy с красной табличкой Test Centre' },
}

const steps = [
  ['Определяем уровень', 'На пробном уроке знакомимся с форматом и определяем, какие навыки стоит подтянуть в первую очередь.'],
  ['Практикуемся в классе', 'Разбираем задания и пробуем новые стратегии на примерах вместе с преподавателем.'],
  ['Возвращаемся к материалам', 'Между занятиями можно открыть памятку, посмотреть домашнее задание и повторить то, что вызвало сложности.'],
]

const studyResources = [
  { icon: 'schedule', title: 'Расписание', detail: 'Время ближайшего занятия и прошедшие уроки' },
  { icon: 'lessons', title: 'Памятки преподавателя', detail: 'Объяснения и стратегии, к которым можно вернуться' },
  { icon: 'homework', title: 'Дневник', detail: 'Задания, сроки и комментарии после очной проверки' },
] as const

const questions = [
  ['Что будет на пробном уроке?', 'Познакомитесь с форматом, выполните короткое задание и получите рекомендацию по уровню и программе.'],
  ['Как выбрать между Pre-IELTS и IELTS Preparation?', 'Pre-IELTS подходит для укрепления общего английского. IELTS Preparation — для практики заданий в формате экзамена.'],
  ['Как проверяют домашние задания?', 'Задание и срок видны в дневнике. Работу выполняют офлайн, а преподаватель проверяет её на занятии и оставляет результат в кабинете.'],
  ['Что в этой версии демонстрационное?', 'Тарифы, расписание и учебные профили вымышлены. Форма пробного урока показывает пример записи без отправки заявки.'],
]

const sectionNames = ['course', 'steps', 'companion', 'results', 'prices', 'branches', 'idp', 'speakers', 'opportunities', 'faq', 'trial']

export function Home() {
  const { key, search } = useLocation()
  const [content, setContent] = useState(publicDefaults)
  const landing = useRef<HTMLDivElement>(null)
  const showcase = usePublicShowcase()
  const hasShowcase = showcase !== null
  const nextSection = useLandingMotion(landing, hasShowcase)

  useEffect(() => {
    let current = true
    function refresh() {
      void cabinetStore.readPublic().then(data => { if (current) setContent(data) }, () => {})
    }
    refresh()
    const stop = watchWorkspace(refresh)
    return () => { current = false; stop() }
  }, [])
  const sectionName = new URLSearchParams(search).get('section')

  useEffect(() => {
    if (!sectionName) {
      window.scrollTo(0, 0)
      return
    }
  }, [key, sectionName])

  useEffect(() => {
    if (!sectionName || !sectionNames.includes(sectionName)) return
    const section = document.getElementById(sectionName)
    if (!section) return
    const frame = requestAnimationFrame(() => {
      section.focus({ preventScroll: true })
      section.scrollIntoView({
        block: 'start',
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
      })
    })
    return () => cancelAnimationFrame(frame)
  }, [key, sectionName, hasShowcase])

  return (
    <PublicPage title="Подготовка к IELTS" home>
      <div className="campus-home" ref={landing}>
        <section className="campus-hero" aria-labelledby="hero-title">
          <div className="container campus-hero-grid">
            <div className="campus-hero-copy">
              <p className="campus-eyebrow">iStudy IELTS центр · Павлодар</p>
              <h1 id="hero-title">Английский, который становится <em>твоим.</em></h1>
              <p className="campus-lead">Очные занятия Pre-IELTS и IELTS Preparation. Укрепляйте английский и готовьтесь к заданиям в формате экзамена.</p>
              <div className="campus-actions">
                <Link className="button campus-primary" to="/?section=trial">Записаться на пробный урок <span aria-hidden="true">→</span></Link>
                <Link className="campus-alt" to="/login">Открыть кабинет <span aria-hidden="true">↗</span></Link>
              </div>
              <p className="campus-hero-note">Форма на сайте показывает пример записи.</p>
            </div>
            <div className="campus-hero-art">
              <img className="hero-sculpture" src={sculpture} width="560" height="467" fetchPriority="high" alt="" />
            </div>
          </div>
        </section>
        <section className="course-section" id="course" tabIndex={-1} aria-labelledby="course-title">
          <div className="container course-grid">
            <div className="landing-section-title">
              <h2 id="course-title">Курсы</h2>
              <p>От уверенного английского к формату IELTS.</p>
            </div>
            <div className="course-list">
              {content.courses.length ? content.courses.map(course => (
                <article key={course.id}>
                  <span className="course-icon" aria-hidden="true"><WorkshopIcon name="lessons" /></span>
                  <div><h3>{course.title}</h3><p className="director-copy">{course.description}</p></div>
                </article>
              )) : <p>Опубликованных курсов пока нет.</p>}
            </div>
          </div>
        </section>
        <section className="container landing-section" id="steps" tabIndex={-1} aria-labelledby="steps-title">
          <h2 id="steps-title">Как проходит обучение</h2>
          <ol className="landing-grid landing-steps">
            {steps.map(([title, description], index) => (
              <li key={title}>
                <span className="landing-step-number" aria-hidden="true">{index + 1}</span>
                <h3>{title}</h3><p>{description}</p>
              </li>
            ))}
          </ol>
        </section>
        <section className="container landing-section landing-companion-section" id="companion" tabIndex={-1} aria-labelledby="companion-title">
          <div className="landing-companion">
            <div className="landing-companion-copy">
              <h2 id="companion-title">Хороший урок продолжается здесь.</h2>
              <p className="director-copy">{content.lead}</p>
              <Link className="campus-text-link" to="/login">Посмотреть демо кабинетов <span aria-hidden="true">↗</span></Link>
            </div>
            <ul className="landing-companion-list">
              {studyResources.map(({ icon, title, detail }) => (
                <li key={title}>
                  <span className="course-icon" aria-hidden="true"><WorkshopIcon name={icon} /></span>
                  <div><h3>{title}</h3><p>{detail}</p></div>
                </li>
              ))}
            </ul>
          </div>
        </section>
        <StudentResults data={showcase} />
        <section className="course-section" id="prices" tabIndex={-1} aria-labelledby="prices-title">
          <div className="container landing-section">
            <div className="landing-section-title">
              <h2 id="prices-title">Тарифы</h2>
              <p>Примеры форматов и стоимости для демо.</p>
            </div>
            <ul className="landing-grid landing-prices">
              {content.tariffs.length ? content.tariffs.map(tariff => (
                <li key={tariff.id} className="landing-price">
                  <p className="overline">Пример, демо</p>
                  <h3>{tariff.title}</h3>
                  <p className="landing-price-amount"><strong>{moneyLabel(tariff.amount)}</strong> <span>/ мес.</span></p>
                  <p className="director-copy">{tariff.description}</p>
                </li>
              )) : <li>Опубликованных демо-тарифов пока нет.</li>}
            </ul>
          </div>
        </section>
        <section className="container landing-section" id="branches" tabIndex={-1} aria-labelledby="branches-title">
          <div className="landing-branch-heading">
            <div className="landing-section-title">
              <h2 id="branches-title">Филиалы</h2>
              <p>Адреса и входы в учебные центры в Павлодаре.</p>
            </div>
            <a className="button button-outline" href="https://wa.link/ivjzqz" target="_blank" rel="noopener noreferrer">Написать в WhatsApp <span aria-hidden="true">↗</span></a>
          </div>
          <ul className="landing-grid landing-branches">
            {content.branches.map(branch => (
              <li key={branch.id}>
                {branchPhotos[branch.id] && <img src={branchPhotos[branch.id].src} alt={branchPhotos[branch.id].alt} loading="lazy" />}
                <div className="branch-caption"><h3>{branch.title}</h3><p>{branch.address}</p></div>
              </li>
            ))}
          </ul>
          {content.contacts && <p className="director-copy">{content.contacts}</p>}
        </section>
        <IdpMeeting data={showcase} />
        <section className="container landing-section" id="opportunities" tabIndex={-1} aria-labelledby="opportunities-title">
          <h2 id="opportunities-title">Встречи и стажировки</h2>
          <div className="landing-resources">
            <a href="https://forms.gle/FPjkyX8v1o37PoQY7" target="_blank" rel="noopener noreferrer">
              <span className="course-icon" aria-hidden="true"><WorkshopIcon name="schedule" /></span>
              <span><strong>FAM Session</strong><small>Внешняя форма встречи</small></span>
              <span className="resource-arrow" aria-hidden="true">↗</span>
            </a>
            <a href="https://idp-ielts.kz/idpinternship2025" target="_blank" rel="noopener noreferrer">
              <span className="course-icon" aria-hidden="true"><WorkshopIcon name="lessons" /></span>
              <span><strong>IDP Internship</strong><small>Страница программы</small></span>
              <span className="resource-arrow" aria-hidden="true">↗</span>
            </a>
          </div>
        </section>
        <section className="course-section" id="faq" tabIndex={-1} aria-labelledby="faq-title">
          <div className="container course-grid landing-faq">
            <h2 id="faq-title">Частые вопросы</h2>
            <div className="landing-questions">
              {questions.map(([question, answer]) => (
                <details key={question}><summary>{question}</summary><p>{answer}</p></details>
              ))}
            </div>
          </div>
        </section>
        <TrialSignup courses={content.courses} branches={content.branches} />
        {nextSection && <Link className="landing-next" to={'/?section=' + nextSection.id} aria-label={'К разделу «' + nextSection.label + '»'}>
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 5v13m-5-5 5 5 5-5" />
          </svg>
        </Link>}
      </div>
    </PublicPage>
  )
}

function TrialSignup({ courses, branches }: Pick<typeof publicDefaults, 'courses' | 'branches'>) {
  const [submitted, setSubmitted] = useState(false)

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    event.currentTarget.reset()
    setSubmitted(true)
  }

  return (
    <section className="container landing-section" id="trial" tabIndex={-1} aria-labelledby="trial-title">
      <div className="landing-trial">
        <div>
          <h2 id="trial-title">Пробный урок</h2>
          <p id="trial-description">Это демонстрация формы. Выберите курс и филиал. Данные не сохраняются и не отправляются в центр.</p>
        </div>
        <form className="landing-form" aria-describedby="trial-description" onSubmit={submit} onChange={() => setSubmitted(false)}>
          <label htmlFor="trial-course">Курс</label>
          <select id="trial-course" required defaultValue="">
            <option value="" disabled>Выберите курс</option>
            {courses.length ? courses.map(course => <option key={course.id} value={course.id}>{course.title}</option>) : <option value="undecided">Выберу курс позже</option>}
          </select>
          <label htmlFor="trial-branch">Филиал</label>
          <select id="trial-branch" required defaultValue="">
            <option value="" disabled>Выберите филиал</option>
            {branches.map(branch => <option key={branch.id} value={branch.id}>{branch.title} · {branch.address}</option>)}
          </select>
          <button className="button button-primary" type="submit">Подтвердить демозапись</button>
          <p className="landing-success" role="status">
            {submitted && 'Готово! Вы прошли демозапись. Данные не отправлены и не сохранены.'}
          </p>
        </form>
      </div>
    </section>
  )
}
