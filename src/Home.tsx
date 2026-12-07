import { useEffect, useState, type FormEvent } from 'react'
import { Link, useLocation } from 'react-router'
import { PublicPage } from './layout'
import sculpture from './assets/signal-sculpture.jpg'
import { WorkshopIcon } from './cabinets/WorkshopIcon'
import { moneyLabel } from './cabinets/billing'
import { publicDefaults } from './cabinets/campus-settings'
import { cabinetStore, watchWorkspace } from './cabinets/store'
import bekkhozhina from './assets/branches/bekkhozhina.webp'
import chokina from './assets/branches/chokina.webp'
import malaysary from './assets/branches/malaysary.webp'
import './home.css'

const branchPhotos: Record<string, { src: string; alt: string }> = {
  north: { src: bekkhozhina, alt: 'Зеркальный фасад с широким крыльцом' },
  east: { src: chokina, alt: 'Синяя вывеска iStudy над входом рядом с елью' },
  west: { src: malaysary, alt: 'Вход в iStudy с красной табличкой Test Centre' },
}

const steps = [
  ['Определяем уровень', 'На пробном уроке знакомимся с форматом и выясняем, какие навыки стоит подтянуть в первую очередь.'],
  ['Практикуемся на занятиях', 'Разбираем один тип задания за раз и сразу применяем его на примере.'],
  ['Разбираем ошибки', 'Получаем обратную связь и выбираем, что отработать самостоятельно перед следующим занятием.'],
]

const questions = [
  ['Что будет на пробном уроке?', 'Познакомитесь с форматом, выполните короткое задание и получите рекомендацию по уровню и программе.'],
  ['Как выбрать между Pre-IELTS и IELTS Preparation?', 'Pre-IELTS подходит для укрепления общего английского. IELTS Preparation — для практики заданий в формате экзамена. Начать можно с пробного урока.'],
  ['Что в этой версии демонстрационное?', 'На фотографиях показаны филиалы iStudy. Тарифы и расписание учебные. Форма демонстрирует, как могла бы выглядеть запись.'],
]

const sectionNames = ['course', 'steps', 'prices', 'branches', 'opportunities', 'faq', 'trial']

export function Home() {
  const { key, search } = useLocation()
  const [content, setContent] = useState(publicDefaults)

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
    if (!sectionNames.includes(sectionName)) return
    const section = document.getElementById(sectionName)
    section?.focus({ preventScroll: true })
    section?.scrollIntoView({ block: 'start' })
  }, [key, sectionName])

  return (
    <PublicPage title="Подготовка к IELTS" home>
      <section className="campus-hero" aria-labelledby="hero-title">
        <div className="container campus-hero-grid">
          <div className="campus-hero-copy">
            <p className="campus-eyebrow">iStudy IELTS центр</p>
            <h1 id="hero-title">Хороший урок<br/>продолжается <em>здесь.</em></h1>
            <p className="campus-lead director-copy">{content.lead}</p>
            <div className="campus-actions">
              <Link className="button campus-primary" to="/?section=trial">Записаться на пробный урок <span aria-hidden="true">→</span></Link>
              <Link className="campus-alt" to="/login">Открыть кабинет <span aria-hidden="true">↗</span></Link>
            </div>
          </div>
          <img className="hero-sculpture" src={sculpture} width="560" height="467" fetchPriority="high" alt="" />
        </div>
      </section>
      <section className="course-section" id="course" tabIndex={-1} aria-labelledby="course-title">
        <div className="container course-grid">
          <h2 id="course-title">Курсы</h2>
          <div className="course-list">
            {content.courses.length ? content.courses.map(course => (
              <article key={course.id}><span className="course-icon" aria-hidden="true"><WorkshopIcon name="lessons" /></span><div><h3>{course.title}</h3><p className="director-copy">{course.description}</p></div></article>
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
      <section className="course-section" id="prices" tabIndex={-1} aria-labelledby="prices-title">
        <div className="container landing-section">
          <h2 id="prices-title">Тарифы</h2>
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
        <h2 id="branches-title">Филиалы</h2>
        <ul className="landing-grid landing-branches">
          {content.branches.map(branch => (
            <li key={branch.id}>
              {branchPhotos[branch.id] && <img src={branchPhotos[branch.id].src} alt={branchPhotos[branch.id].alt} loading="lazy" />}
              <div className="branch-caption"><h3>{branch.title}</h3><p>{branch.address}</p></div>
            </li>
          ))}
        </ul>
        {content.contacts && <p className="director-copy">{content.contacts}</p>}
        <div className="branch-contact">
          <a className="button button-outline" href="https://wa.link/ivjzqz" target="_blank" rel="noopener noreferrer">Написать в WhatsApp <span aria-hidden="true">↗</span></a>
        </div>
      </section>
      <section className="container landing-section" id="opportunities" tabIndex={-1} aria-labelledby="opportunities-title">
        <h2 id="opportunities-title">Встречи и стажировки</h2>
        <div className="landing-resources">
          <a href="https://forms.gle/FPjkyX8v1o37PoQY7" target="_blank" rel="noopener noreferrer">
            <span className="course-icon"><WorkshopIcon name="schedule" /></span>
            <span><strong>FAM Session</strong><small>Регистрация на встречу</small></span>
            <span className="resource-arrow" aria-hidden="true">↗</span>
          </a>
          <a href="https://idp-ielts.kz/idpinternship2025" target="_blank" rel="noopener noreferrer">
            <span className="course-icon"><WorkshopIcon name="lessons" /></span>
            <span><strong>IDP Internship</strong><small>Стажировка для школьников</small></span>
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
          <p>Попробуйте запись на примере. Для демо достаточно выбрать курс и филиал.</p>
        </div>
        <form className="landing-form" onSubmit={submit} onChange={() => setSubmitted(false)}>
          <label htmlFor="trial-course">Курс</label>
          <select id="trial-course" required defaultValue="">
            <option value="" disabled>Выберите курс</option>
            {courses.length ? courses.map(course => <option key={course.id}>{course.title}</option>) : <option>Определюсь на пробном уроке</option>}
          </select>
          <label htmlFor="trial-branch">Филиал</label>
          <select id="trial-branch" required defaultValue="">
            <option value="" disabled>Выберите филиал</option>
            {branches.map(branch => <option key={branch.id}>{branch.title} · {branch.address}</option>)}
          </select>
          <button className="button button-primary" type="submit">Подтвердить демозапись</button>
          <p className="landing-success" role="status">
            {submitted && 'Готово! Вы записались на пробный урок в деморежиме.'}
          </p>
        </form>
      </div>
    </section>
  )
}
