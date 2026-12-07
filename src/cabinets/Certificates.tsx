import { Link, useSearchParams } from 'react-router'
import { dayLabel, localDay } from './billing'
import type { Certificate, Enrollment, View } from './model'
import { ActionForm, Empty, Panel, type Run } from './ui'

export function StudentCertificates({ data, studentId, enrollments = [], run }: {
  data: View; studentId: string; enrollments?: Enrollment[]; run?: Run
}) {
  const [params] = useSearchParams()
  const certificates = data.certificates?.filter(item => item.studentId === studentId) ?? []
  const pending = enrollments.filter(entry => entry.studentId === studentId && entry.endReason === 'completed' && entry.completion
    && !certificates.some(item => item.groupId === entry.groupId && item.enrollmentStartedAt === entry.startedAt))
  if (!certificates.length && !pending.length) return null
  return <Panel title="Сертификаты">
    {certificates.length > 0 && <ul className="org-lines">{certificates.map(certificate => {
      const next = new URLSearchParams(params)
      next.set('certificate', certificate.id)
      return <li key={certificate.id}><Link className="org-link" to={{ search: next.toString() }}>Сертификат · {certificate.courseTitle}</Link>
        <span>{dayLabel(localDay(certificate.completedAt))}</span></li>
    })}</ul>}
    {run && pending.map(entry => <div className="cab-record" key={entry.groupId + entry.startedAt}>
      <p>Курс завершён · {entry.completion?.courseTitle}</p>
      <ActionForm run={run} button="Выпустить демо-сертификат"
        command={() => ({ type: 'certificate', studentId, groupId: entry.groupId, enrollmentStartedAt: entry.startedAt })}>{null}</ActionForm>
    </div>)}
  </Panel>
}

export function CertificatePreview({ certificate, back }: { certificate?: Certificate; back: string }) {
  if (!certificate) return <>
    <Link className="text-link" to={back}>← К профилю</Link>
    <Panel title="Сертификат недоступен"><Empty>Откройте сертификат из учебного профиля.</Empty></Panel>
  </>
  return <>
    <div className="cab-links manager-no-print">
      <Link className="text-link" to={back}>← К профилю</Link>
      <button className="button button-outline" type="button" onClick={() => window.print()}>Печать / PDF</button>
    </div>
    <div className="manager-print">
      <article className="cab-panel certificate-sheet">
        <p>iStudy Platform · Демо-сертификат</p>
        <h2>Сертификат о завершении курса</h2>
        <p className="certificate-student">{certificate.studentName}</p>
        <p>{certificate.courseTitle} · {certificate.groupTitle}</p>
        <p>Курс завершён {dayLabel(localDay(certificate.completedAt))}</p>
        <p className="cab-muted">Образец для демонстрации платформы</p>
      </article>
    </div>
  </>
}
