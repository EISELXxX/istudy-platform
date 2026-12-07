import { useEffect, useRef } from 'react'
import { Link } from 'react-router'
import { QuizResults } from './QuizHomework'
import { groupStudents, isHomeworkRecipient } from './access'
import type { Homework, Review, Submission, View } from './model'
import { ActionForm, Empty, SelectField, TextField, formatDate, groupName, submissionStatuses, userName, valueOf, type Run } from './ui'

export const reviewQueuePath = '/cabinet/teacher/homework'
export const answerPath = (id: string) => reviewQueuePath + '?answer=' + encodeURIComponent(id)

export function ReviewQueue({ data }: { data: View }) {
  const waiting = data.submissions.filter(item => item.status === 'submitted')
    .sort((a, b) => a.updatedAt.localeCompare(b.updatedAt))
  return <section className="review-queue" aria-labelledby="queue-title">
    <header className="review-head"><h2 id="queue-title">Очередь проверки</h2><span className="review-total">{waiting.length}</span></header>
    {waiting.length ? <ul className="review-list">{waiting.map(answer => {
      const task = data.homework.find(item => item.id === answer.homeworkId)
      return <li key={answer.id}><Link to={answerPath(answer.id)}>
        <div><strong>{userName(data, answer.studentId)} · {task?.title}</strong>
          <small>{task && groupName(data, task.groupId)} · {formatDate(answer.updatedAt)}</small></div>
        <span aria-hidden="true" className="review-open">→</span></Link></li>
    })}</ul> : <p>Пока нет ответов на проверку. Отправленные учениками работы появятся здесь.</p>}
  </section>
}

export function ReviewAnswer({ data, answerId, run }: { data: View; answerId: string; run: Run }) {
  const title = useRef<HTMLHeadingElement>(null)
  useEffect(() => { title.current?.focus() }, [answerId])
  const answer = data.submissions.find(item => item.id === answerId)
  const task = data.homework.find(item => item.id === answer?.homeworkId)
  const back = <Link className="text-link review-back" to={reviewQueuePath}>← К очереди проверки</Link>
  if (!answer || !task) return <>{back}<section className="review-paper"><h2 ref={title} tabIndex={-1}>Ответ недоступен</h2>
    <p>Проверьте список работ ваших групп.</p></section></>
  return <>{back}<div className="review-spread">
    <article className="review-paper">
      <h2 ref={title} tabIndex={-1}>{task.title}</h2>
      <p className="review-byline">{groupName(data, task.groupId)} <Status status={answer.status} /></p>
      <h3>Ответ ученика</h3>
      <div className="review-byline">{userName(data, answer.studentId)} · Обновлено <time dateTime={answer.submittedAt ?? answer.updatedAt}>{formatDate(answer.submittedAt ?? answer.updatedAt)}</time></div>
      {task.mode === 'quiz' ? <QuizResults task={task} answer={answer} /> : <p className="review-answer">{answer.body}</p>}
      <AttemptHistory answer={answer} />
      <details className="review-prompt"><summary>Условие задания</summary><p className="cab-text">{task.body}</p></details>
    </article>
    <section className="review-inspector">
      {answer.status === 'submitted' ? <><h2>Проверка ответа</h2>
        <ActionForm key={answer.revision ?? 1} run={run} button="Сохранить проверку"
          command={form => ({ type: 'review', submissionId: answer.id, expectedRevision: answer.revision ?? 1, ...reviewFields(form) })}>
          <ReviewFields />
        </ActionForm></> : <><h2>Итог проверки</h2>
          <p role="status"><Status status={answer.status} /></p>
          {task.mode === 'quiz' && <p className="cab-muted">Автопроверка по ключу теста</p>}
          <ReviewFeedback answer={answer} />
          <Link to={reviewQueuePath} className="text-link">Вернуться к очереди</Link></>}
    </section>
  </div></>
}

function reviewFields(form: FormData) {
  const value = valueOf(form, 'score')
  return { feedback: valueOf(form, 'feedback'), result: valueOf(form, 'result') as Review,
    score: value === '' ? undefined : Number(value) }
}

function ReviewFields() {
  return <>
    <TextField name="feedback" label="Комментарий преподавателя" multiline />
    <TextField name="score" label="Балл из 100 (необязательно)" type="number" required={false} />
    <SelectField name="result" label="Результат проверки" options={[['accepted', 'Принять работу'], ['revise', 'Вернуть на доработку']]} />
  </>
}

export function ReviewFeedback({ answer }: { answer: Pick<Submission, 'score' | 'feedback'> }) {
  return <>
    {answer.score !== undefined && <p><strong>Балл: {answer.score} из 100</strong></p>}
    {answer.feedback && <p className="cab-text"><strong>Комментарий преподавателя</strong><br />{answer.feedback}</p>}
  </>
}

export function AttemptHistory({ answer }: { answer?: Submission }) {
  const attempts = answer?.previousAttempts
  if (!attempts?.length) return null
  return <details className="review-prompt"><summary>Предыдущие попытки ({attempts.length})</summary>
    <ol className="staff-list">{attempts.map((attempt, index) => <li key={index}>
      <p><strong>Попытка {index + 1}</strong> · <time dateTime={attempt.submittedAt ?? attempt.updatedAt}>
        {formatDate(attempt.submittedAt ?? attempt.updatedAt)}
      </time> · <Status status={attempt.status} /></p>
      {attempt.body && <p className="review-answer">{attempt.body}</p>}
      <ReviewFeedback answer={attempt} />
    </li>)}</ol>
  </details>
}

export function OfflineResults({ data, task, run }: { data: View; task: Homework; run: Run }) {
  const students = groupStudents(data, task.groupId).filter(student => isHomeworkRecipient(task, student.id))
  if (!students.length) return <Empty>В группе нет доступных получателей задания.</Empty>
  return <div className="cab-detail">
    <h3>Результаты очной сдачи</h3>
    {students.map(student => {
      const answer = data.submissions.find(item => item.homeworkId === task.id && item.studentId === student.id)
      const revision = answer ? answer.revision ?? 1 : 0
      return <details className="cab-item" key={student.id}>
        <summary><strong>{student.name}</strong> <span>{answer ? submissionStatuses[answer.status] : 'Ожидает сдачи'}</span></summary>
        <div className="cab-detail">
          {answer && <><ReviewFeedback answer={answer} /><AttemptHistory answer={answer} /></>}
          {answer?.status !== 'accepted' && <ActionForm key={revision} run={run} button="Записать результат"
            command={form => ({ type: 'offline-result', homeworkId: task.id, studentId: student.id, expectedRevision: revision, ...reviewFields(form) })}>
            <ReviewFields />
          </ActionForm>}
        </div>
      </details>
    })}
  </div>
}

export function Status({ status }: { status: Submission['status'] }) {
  return <span className={'review-status review-status-' + status}>{submissionStatuses[status]}</span>
}
