import { groupTeacherIds, wasPresent } from './model'
import { homeworkResults } from './homework-results'
import { Link } from 'react-router'
import { groupStudents, isHomeworkRecipient } from './access'
import type { GroupTopic, TopicStatus, View } from './model'
import { ActionForm, Empty, Panel, SelectField, TextField, valueOf, type Run } from './ui'

const topics: Record<TopicStatus, string> = { planned: 'Предстоит', covered: 'Пройдено' }

export function TeacherGroupTools({ data, run, groupId }: { data: View; run: Run; groupId: string }) {
  const group = data.groups.find(item => item.id === groupId && groupTeacherIds(item).includes(data.actor.id))
  const back = <Link className="text-link" to={'/cabinet/teacher/groups' + (group ? '?group=' + encodeURIComponent(group.id) : '')}>← К группе</Link>
  if (!group || data.actor.role !== 'teacher') return <>{back}<Panel title="Группа недоступна"><Empty>Выберите назначенную вам группу.</Empty></Panel></>
  const program = data.groupTopics?.filter(item => item.groupId === group.id) ?? []
  const members = groupStudents(data, group.id)
  const lessons = new Set(data.lessons.filter(item => item.groupId === group.id && item.status !== 'cancelled').map(item => item.id))
  const tasks = data.homework.filter(item => item.groupId === group.id)
  const ids = new Set(tasks.map(item => item.id))
  return <>
    <Panel title={'Учебная программа · ' + group.title}>
      {program.length ? program.map(topic => <details key={topic.id} className="cab-item">
        <summary><strong>{topic.title}</strong><span>{topics[topic.status]}</span></summary>
        <div className="cab-detail"><TopicEditor groupId={group.id} topic={topic} run={run} /></div>
      </details>) : <Empty>Тем пока нет.</Empty>}
      <details className="staff-creation"><summary>Добавить тему</summary><TopicEditor groupId={group.id} run={run} /></details>
    </Panel>
    <Panel title="Отчёт по группе">
      <p className="cab-muted">Активные ученики. Посещаемость по выставленным отметкам, баллы по принятым работам.</p>
      {members.length ? <table className="org-table org-analytics"><caption className="sr-only">Успеваемость и посещаемость</caption>
        <thead><tr><th scope="col">Ученик</th><th scope="col">Посещено</th><th scope="col">Выполнено работ</th><th scope="col">Средний балл</th></tr></thead>
        <tbody>{members.map(student => {
          const marks = data.attendance.filter(mark => mark.studentId === student.id && lessons.has(mark.lessonId))
          const accepted = homeworkResults(data.submissions).filter(answer => answer.studentId === student.id && ids.has(answer.homeworkId) && answer.status === 'accepted')
          const scores = accepted.flatMap(answer => answer.score === undefined ? [] : [answer.score])
          const assigned = tasks.filter(task => isHomeworkRecipient(task, student.id)).length
          return <tr key={student.id}>
            <th scope="row"><Link className="org-link" to={'?student=' + encodeURIComponent(student.id)}>{student.name}</Link></th>
            <td><span className="org-mobile-label">Посещено · </span>{marks.some(mark => mark.status !== 'sick') ? marks.filter(mark => wasPresent(mark.status)).length + ' / ' + marks.filter(mark => mark.status !== 'sick').length : 'Нет отметок'}</td>
            <td><span className="org-mobile-label">Принято · </span>{accepted.length} / {assigned}</td>
            <td><span className="org-mobile-label">Средний балл · </span>{scores.length ? Math.round(scores.reduce((total, score) => total + score, 0) / scores.length) + ' из 100' : 'Нет оценок'}</td>
          </tr>
        })}</tbody>
      </table> : <Empty>Активных учеников пока нет.</Empty>}
    </Panel>
  </>
}

function TopicEditor({ groupId, topic, run }: { groupId: string; topic?: GroupTopic; run: Run }) {
  return <ActionForm run={run} clear={!topic} button={topic ? 'Сохранить тему' : 'Добавить тему'}
    command={form => ({ type: 'group-topic', groupId, id: topic?.id, title: valueOf(form, 'title'), status: valueOf(form, 'status') as TopicStatus })}>
    <TextField name="title" label="Тема программы" initial={topic?.title} />
    <SelectField name="status" label="Статус темы" initial={topic?.status} options={Object.entries(topics)} />
  </ActionForm>
}
