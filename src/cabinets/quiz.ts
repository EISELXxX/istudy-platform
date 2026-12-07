import type { QuizQuestion } from './model.ts'

const normalize = (value: string) => value.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase()

export function validateQuiz(questions: readonly QuizQuestion[]): QuizQuestion[] {
  if (!questions.length || questions.length > 10) throw new Error('В тесте должно быть от 1 до 10 вопросов.')
  return questions.map((item, index) => {
    const prefix = 'Вопрос ' + (index + 1)
    const prompt = item.prompt.trim()
    const answers = item.answers?.map(answer => answer.trim()) ?? []
    if (!prompt || prompt.length > 500) throw new Error(prefix + ': формулировка должна занимать от 1 до 500 символов.')
    if (!answers.length || answers.length > 5 || answers.some(answer => !answer || answer.length > 180)) {
      throw new Error(prefix + ': укажите от 1 до 5 правильных ответов длиной до 180 символов.')
    }
    if (item.kind === 'text') return { kind: 'text', prompt, answers }
    if (item.kind !== 'choice') throw new Error(prefix + ': выберите вид вопроса.')
    const choices = item.choices?.map(choice => choice.trim()) ?? []
    if (choices.length < 2 || choices.length > 5 || choices.some(choice => !choice || choice.length > 180)
      || new Set(choices.map(normalize)).size !== choices.length) {
      throw new Error(prefix + ': добавьте от 2 до 5 разных вариантов длиной до 180 символов.')
    }
    if (answers.length !== 1 || !choices.includes(answers[0])) {
      throw new Error(prefix + ': правильный ответ должен совпадать с одним вариантом.')
    }
    return { kind: 'choice', prompt, choices, answers }
  })
}

export function gradeQuiz(questions: readonly QuizQuestion[], answers: string[]) {
  if (questions.length !== answers.length || answers.some(answer => typeof answer !== 'string' || !answer.trim() || answer.length > 180)) {
    throw new Error('Ответьте на все вопросы. Максимум 180 символов на ответ.')
  }
  const quizResponses = answers.map(answer => answer.trim())
  const quizResult = questions.map((item, index) => {
    const response = quizResponses[index]
    if (item.kind === 'choice' && !item.choices?.includes(response)) throw new Error('Выберите ответ из предложенных вариантов.')
    return item.answers?.some(answer => normalize(answer) === normalize(response)) ?? false
  })
  return { quizResponses, quizResult, score: Math.round(100 * quizResult.filter(Boolean).length / questions.length) }
}
