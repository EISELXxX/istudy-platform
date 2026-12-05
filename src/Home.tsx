import { useEffect } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Brand, Page } from './layout'

const skills = [
  ['Reading', 'Найдите в тексте доказательство ответа.'],
  ['Listening', 'Предугадайте, какие слова или числа нужно услышать.'],
  ['Writing', 'Постройте абзац вокруг одной мысли.'],
  ['Speaking', 'Разверните ответ с помощью примера.'],
]

export function Home() {
  const [searchParams] = useSearchParams()
  const sectionName = searchParams.get('section')

  useEffect(() => {
    if (sectionName !== 'course' && sectionName !== 'skills') return
    const section = document.getElementById(sectionName)
    section?.focus({ preventScroll: true })
    section?.scrollIntoView({ block: 'start' })
  }, [sectionName])

  return (
    <>
      <header className="site-header">
        <div className="container header-inner">
          <Brand />
          <nav className="public-nav" aria-label="Разделы главной страницы">
            <Link to="/?section=course">О курсе</Link>
            <Link to="/?section=skills">Навыки IELTS</Link>
          </nav>
          <Link className="button button-primary" to="/login">Войти</Link>
        </div>
      </header>
      <Page title="Подготовка к IELTS">
        <section className="container hero" aria-labelledby="hero-title">
          <div className="hero-copy">
            <p className="overline">Английский и IELTS</p>
            <h1 id="hero-title">Подготовка к IELTS<span className="accent">.</span></h1>
            <p>На занятиях разбираем задания, а между уроками возвращаемся к объяснениям и пробуем стратегии на коротких примерах.</p>
            <div className="hero-actions">
              <Link className="button button-primary" to="/login">Открыть личный кабинет</Link>
              <Link to="/?section=course" className="text-link">Посмотреть курс</Link>
            </div>
          </div>
          <aside className="lesson-sample" aria-labelledby="sample-title">
            <div className="sample-header">
              <span className="sample-label">Reading</span>
              <span>Пример урока</span>
            </div>
            <h2 id="sample-title">False или Not Given?</h2>
            <p>Сначала найдите, что именно сказано в тексте.</p>
            <blockquote lang="en">The study room opens at nine <mark>on weekdays.</mark></blockquote>
            <details>
              <summary>А что известно о воскресенье?</summary>
              <p><strong lang="en">Not Given.</strong> В тексте упоминаются только будни.</p>
            </details>
          </aside>
        </section>
        <section className="course-section" id="course" tabIndex={-1} aria-labelledby="course-title">
          <div className="container course-grid">
            <div>
              <p className="overline">О курсе</p>
              <h2 id="course-title">От основы к формату экзамена</h2>
            </div>
            <div className="course-list">
              <article>
                <h3 lang="en">Pre-IELTS</h3>
                <p>Укрепляем грамматику и словарный запас. Учимся извлекать смысл из текстов и аудио и увереннее отвечать по-английски.</p>
              </article>
              <article>
                <h3 lang="en">IELTS Preparation</h3>
                <p>Знакомимся с типами заданий, применяем стратегии и разбираем ошибки, которые стоит исправить в следующей попытке.</p>
              </article>
            </div>
          </div>
        </section>
        <section className="container skills-section" id="skills" tabIndex={-1} aria-labelledby="skills-title">
          <h2 id="skills-title">Четыре навыка IELTS</h2>
          <ul className="skill-grid">
            {skills.map(([name, description]) => (
              <li key={name}><h3 lang="en">{name}</h3><p>{description}</p></li>
            ))}
          </ul>
        </section>
      </Page>
    </>
  )
}
