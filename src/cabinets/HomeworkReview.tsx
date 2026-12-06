import { useEffect, useRef } from 'react'
import { Link } from 'react-router'
import type { Review, Submission, View } from './model'
import { ActionForm, SelectField, TextField, formatDate, groupName, submissionStatuses, userName, valueOf, type Run } from './ui'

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
      <div className="review-byline">{userName(data, answer.studentId)} · Обновлено <time dateTime={answer.updatedAt}>{formatDate(answer.updatedAt)}</time></div>
      <p className="review-answer">{answer.body}</p>
      <details className="review-prompt"><summary>Условие задания</summary><p className="cab-text">{task.body}</p></details>
    </article>
    <section className="review-inspector">
      {answer.status === 'submitted' ? <><h2>Проверка ответа</h2>
        <ActionForm run={run} button="Сохранить проверку"
          command={form => ({ type: 'review', submissionId: answer.id, feedback: valueOf(form, 'feedback'), result: valueOf(form, 'result') as Review })}>
          <TextField name="feedback" label="Комментарий преподавателя" multiline />
          <SelectField name="result" label="Результат проверки" options={[[ 'accepted', 'Принять работу' ], [ 'revise', 'Вернуть на доработку' ]]} />
        </ActionForm></> : <><h2>Итог проверки</h2>
          <p role="status"><Status status={answer.status} /></p><p className="review-answer">{answer.feedback}</p>
          <Link to={reviewQueuePath} className="text-link">Вернуться к очереди</Link></>}
    </section>
  </div></>
}

export function Status({ status }: { status: Submission['status'] }) {
  return <span className={'review-status review-status-' + status}>{submissionStatuses[status]}</span>
}
