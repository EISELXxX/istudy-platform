import { useEffect, useState, type FormEvent } from 'react'
import { Link, useLocation } from 'react-router'
import { Brand, Page } from './layout'
import { LessonCover } from './LessonCover'
import './home.css'

const courses = [
  ['Pre-IELTS', 'Укрепляем грамматику и словарный запас. Учимся понимать тексты и аудио и увереннее отвечать по-английски.'],
  ['IELTS Preparation', 'Разбираем задания Reading, Listening, Writing и Speaking. Тренируем стратегии, распределение времени и работу над ошибками.'],
] as const

const steps = [
  ['Определяем уровень', 'На пробном уроке знакомимся с форматом и выясняем, какие навыки стоит подтянуть в первую очередь.'],
  ['Практикуемся на занятиях', 'Разбираем один тип задания за раз и сразу применяем его на примере.'],
  ['Разбираем ошибки', 'Получаем обратную связь и выбираем, что отработать самостоятельно перед следующим занятием.'],
]

const prices = [
  ['Группа', '24 000 ₸', 'Два групповых занятия в неделю и материалы для самостоятельной практики.'],
  ['Группа + практика', '32 000 ₸', 'Групповые занятия и дополнительный разбор Writing или Speaking.'],
  ['Индивидуально', '48 000 ₸', 'Занятия один на один и план подготовки под вашу цель.'],
]

const branches = ['Филиал 1', 'Филиал 2', 'Филиал 3']

const questions = [
  ['Что будет на пробном уроке?', 'Познакомитесь с форматом, выполните короткое задание и получите рекомендацию по уровню и программе.'],
  ['Как выбрать между Pre-IELTS и IELTS Preparation?', 'Pre-IELTS подходит для укрепления общего английского. IELTS Preparation — для практики заданий в формате экзамена. Начать можно с пробного урока.'],
  ['Цены и филиалы настоящие?', 'Стоимость, расписание и филиалы показаны для примера. Форма демонстрирует, как могла бы выглядеть запись.'],
]

const sectionNames = ['course', 'steps', 'prices', 'branches', 'faq', 'trial']

export function Home() {
  const { key, search } = useLocation()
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
    <>
      <header className="site-header campus-public-header">
        <div className="container header-inner">
          <Brand />
          <nav className="public-nav" aria-label="Разделы главной страницы">
            <Link to="/?section=course">Курсы</Link>
            <Link to="/?section=prices">Тарифы</Link>
            <Link to="/?section=branches">Филиалы</Link>
          </nav>
          <Link className="button button-outline" to="/login">Личный кабинет</Link>
        </div>
      </header>
      <Page title="Подготовка к IELTS">
        <section className="campus-hero" aria-labelledby="hero-title">
          <div className="container campus-hero-grid">
            <div className="campus-hero-copy">
              <p className="campus-eyebrow">iStudy IELTS центр · Демо платформы</p>
              <h1 id="hero-title">Хороший урок<br/>продолжается <br/><em>здесь.</em></h1>
              <p className="campus-lead">Объяснения преподавателя, домашние задания и расписание вашей группы — в одном кабинете.</p>
              <div className="campus-actions">
                <Link className="button campus-primary" to="/login">Открыть кабинет <span aria-hidden="true">↗</span></Link>
                <Link className="campus-alt" to="/?section=trial">Записаться на пробный урок</Link>
              </div>
            </div>
            <LessonCover />
          </div>
        </section>
        <section className="course-section" id="course" tabIndex={-1} aria-labelledby="course-title">
          <div className="container course-grid">
            <h2 id="course-title">Курсы</h2>
            <div className="course-list">
              {courses.map(([name, description]) => (
                <article key={name}><h3 lang="en">{name}</h3><p>{description}</p></article>
              ))}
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
              {prices.map(([title, price, description]) => (
                <li key={title} className="landing-price">
                  <p className="overline">Пример, демо</p>
                  <h3>{title}</h3>
                  <p className="landing-price-amount"><strong>{price}</strong> <span>/ мес.</span></p>
                  <p>{description}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>
        <section className="container landing-section" id="branches" tabIndex={-1} aria-labelledby="branches-title">
          <h2 id="branches-title">Филиалы</h2>
          <ul className="landing-grid landing-branches">
            {branches.map((name) => (
              <li key={name}><h3>{name}</h3><p>Демонстрационная площадка</p></li>
            ))}
          </ul>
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
        <TrialSignup />
      </Page>
    </>
  )
}

function TrialSignup() {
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
            {courses.map(([name]) => <option key={name}>{name}</option>)}
          </select>
          <label htmlFor="trial-branch">Филиал</label>
          <select id="trial-branch" required defaultValue="">
            <option value="" disabled>Выберите филиал</option>
            {branches.map((name) => <option key={name}>{name}</option>)}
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
