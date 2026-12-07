import { homeworkResult } from './homework-results'
import { groupStudents, isHomeworkRecipient } from './access'
import type { Homework, Review, Submission, View } from './model'
import { ActionForm, Empty, SelectField, TextField, formatDate, submissionStatuses, valueOf, type Run } from './ui'

export function ReviewFeedback({ answer }: { answer: Submission }) {
  if (answer.status === 'submitted' || !answer.reviewedBy) return null
  return <>
    {answer.reviewedAt && <p className="cab-muted">Проверено · {formatDate(answer.reviewedAt)}</p>}
    {answer.score !== undefined && <p>Баллы <strong>{answer.score} из 100</strong></p>}
    {answer.feedback && <p className="cab-text">{answer.feedback}</p>}
  </>
}

export function OfflineResults({ data, task, run }: { data: View; task: Homework; run: Run }) {
  const students = groupStudents(data, task.groupId).filter(student => isHomeworkRecipient(task, student.id))
  if (!students.length) return <Empty>В группе нет доступных получателей задания.</Empty>
  return <div className="cab-detail">
    <h3>Очная проверка</h3>
    {students.map(student => {
      const record = data.submissions.find(item => item.homeworkId === task.id && item.studentId === student.id)
      const result = homeworkResult(record)
      return <details className="cab-item" key={student.id}>
        <summary><strong>{student.name}</strong> <span>{submissionStatuses[result?.status ?? 'submitted']}</span></summary>
        <div className="cab-detail">
          {result && <ReviewFeedback answer={result} />}
          <ActionForm key={record ? record.revision ?? 1 : 0} run={run} button="Сохранить отметку" command={form => {
            const score = valueOf(form, 'score').trim()
            return {
              type: 'offline-result', homeworkId: task.id, studentId: student.id,
              expectedRevision: record ? record.revision ?? 1 : 0, result: valueOf(form, 'result') as Review,
              feedback: valueOf(form, 'comment'), score: score ? Number(score) : undefined,
            }
          }}>
            <SelectField name="result" label="Результат" optional="Выберите результат"
              options={(['accepted', 'incomplete', 'revise'] as const).map(status => [status, submissionStatuses[status]])}
              initial={result?.status === 'submitted' ? undefined : result?.status} />
            <TextField name="score" label="Баллы от 0 до 100" type="number" required={false} initial={result?.score} />
            <TextField name="comment" label="Комментарий" multiline required={false} initial={result?.feedback} />
          </ActionForm>
        </div>
      </details>
    })}
  </div>
}

export function Status({ status }: { status: Submission['status'] }) {
  return <span className={'review-status review-status-' + status}>{submissionStatuses[status]}</span>
}
