import type { Homework, QuizQuestion, Submission } from './model'
import { ActionForm, SelectField, TextField, valueOf, type Run } from './ui'

export interface QuizDraft {
  id: string
  kind: QuizQuestion['kind']
  prompt: string
  choices: string
  answers: string
}

export const newQuizQuestion = (): QuizDraft => ({
  id: crypto.randomUUID(), kind: 'choice', prompt: '', choices: '', answers: '',
})

export function draftQuestions(quiz?: QuizQuestion[]) {
  return quiz?.length ? quiz.map(item => ({
    ...newQuizQuestion(), kind: item.kind, prompt: item.prompt,
    choices: item.choices?.join('\n') ?? '', answers: item.answers?.join('\n') ?? '',
  })) : [newQuizQuestion()]
}

const lines = (value: string) => value.split('\n').map(line => line.trim()).filter(Boolean)

export const quizFromDraft = (questions: QuizDraft[]): QuizQuestion[] => questions.map(item => ({
  kind: item.kind, prompt: item.prompt, choices: item.kind === 'choice' ? lines(item.choices) : undefined,
  answers: lines(item.answers),
}))

export function QuizBuilder({ questions, onChange }: { questions: QuizDraft[]; onChange: (items: QuizDraft[]) => void }) {
  return <div className="quiz-builder">
    <h3>Вопросы теста</h3>
    {questions.map((question, index) => {
      function update(fields: Partial<QuizDraft>) {
        onChange(questions.map(item => item.id === question.id ? { ...item, ...fields } : item))
      }
      return <fieldset className="quiz-question" key={question.id}>
        <legend>Вопрос {index + 1}</legend>
        <label className="cab-field">Тип вопроса
          <select value={question.kind} onChange={event => update({ kind: event.target.value as QuizDraft['kind'] })}>
            <option value="choice">Один вариант из списка</option>
            <option value="text">Короткий ответ</option>
          </select>
        </label>
        <label className="cab-field">Формулировка
          <textarea rows={2} required maxLength={500} value={question.prompt} onChange={event => update({ prompt: event.target.value })} />
        </label>
        {question.kind === 'choice' && <label className="cab-field">Варианты (по одному на строку)
          <textarea rows={3} required maxLength={905} value={question.choices} onChange={event => update({ choices: event.target.value })} />
        </label>}
        <label className="cab-field">{question.kind === 'choice' ? 'Правильный вариант (точный текст)' : 'Допустимые ответы (по одному на строку)'}
          <textarea rows={2} required maxLength={905} value={question.answers} onChange={event => update({ answers: event.target.value })} />
        </label>
        {questions.length > 1 && <button type="button" className="button button-outline"
          aria-label={'Убрать вопрос ' + (index + 1)} onClick={() => onChange(questions.filter(item => item.id !== question.id))}>Убрать вопрос</button>}
      </fieldset>
    })}
    {questions.length < 10 && <button type="button" className="button button-outline"
      onClick={() => onChange([...questions, newQuizQuestion()])}>Добавить вопрос</button>}
  </div>
}

export function QuizSubmission({ task, answer, run }: { task: Homework; answer?: Submission; run: Run }) {
  if (answer) return <QuizResults task={task} answer={answer} />
  const questions = task.quiz ?? []
  return <ActionForm run={run} button="Завершить тест" command={fields => ({
    type: 'quiz-submit', homeworkId: task.id, answers: questions.map((_, index) => valueOf(fields, 'quiz-' + index)),
  })}>
    <p className="cab-muted">Одна попытка. Балл появится сразу после сдачи.</p>
    {questions.map((item, index) => {
      const label = (index + 1) + '. ' + item.prompt
      const name = 'quiz-' + index
      return item.kind === 'choice' ? <SelectField key={name} name={name} label={label}
        initial="" options={[['', 'Выберите ответ'], ...(item.choices ?? []).map(choice => [choice, choice] as const)]} />
        : <TextField key={name} name={name} label={label} />
    })}
  </ActionForm>
}

export function QuizResults({ task, answer }: { task: Homework; answer: Submission }) {
  if (!task.quiz?.length || !answer.quizResult) return null
  return <ol className="staff-list" aria-label="Результаты по вопросам">{task.quiz.map((item, index) => <li key={index}>
    <strong>{item.prompt}</strong>
    <p>{answer.quizResponses?.[index]} · {answer.quizResult?.[index] ? 'Верно' : 'Неверно'}</p>
  </li>)}</ol>
}
