import type { SVGProps } from 'react'

const paths: Record<string, string> = {
  today: 'M3 10 12 3l9 7v10H5V10 M9 20v-7h6v7',
  library: 'M3 4h4v16H3z M9 4h4v16H9z M15 5l3-1 4 15-3 1z',
  schedule: 'M3 6h18v15H3z M7 3v6 M17 3v6 M3 11h18 M7 15h3',
  homework: 'M5 3h11l4 4v14H5z M15 3v5h5 M8 14l2 2 5-5',
  progress: 'M4 20h17 M7 16v-4 M12 16V8 M17 16V4',
  coins: 'M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0 M13 8h-2v8h2',
  announcements: 'M4 9h5l10-5v15l-10-5H4z M7 14l1 5h3l-1-5',
  profile: 'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M4 21v-2a8 6 0 0 1 16 0v2',
  groups: 'M13 8a3 3 0 1 1-6 0 3 3 0 1 1 6 0 M3 20v-2a7 5 0 0 1 14 0v2 M16 5a3 3 0 0 1 0 6 M18 14q4 1 3 6',
  lessons: 'M12 6Q7 3 3 4v15q5-1 9 2 4-3 9-2V4q-5-1-9 2v15',
  attendance: 'M8 5H4v16h16V5h-4 M8 3h8v5H8z M8 14l3 3 5-6',
  shield: 'M12 22s7-3 7-10V6l-7-3-7 3v6c0 7 7 10 7 10Zm-3-10 2 2 4-4',
  branches: 'M4 21V7l10-4v18 M14 10h6v11 M2 21h20 M8 9h2 M8 13h2 M8 17h2',
  menu: 'M4 6h16 M4 12h16 M4 18h16',
  more: 'M4 12h2 M11 12h2 M18 12h2',
  exit: 'M11 4H4v16h7 M9 12h12 M17 8l4 4-4 4',
  close: 'M5 5l14 14 M19 5 5 19',
}
export function WorkshopIcon({ name, ...props }: {name: string} & SVGProps<SVGSVGElement>) {
  return <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}><path d={paths[name] ?? paths.lessons} /></svg>
}
