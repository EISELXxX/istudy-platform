import { useEffect, useState, type RefObject } from 'react'

const easeOut = 'cubic-bezier(.22,1,.36,1)'

export function useLandingMotion(rootRef: RefObject<HTMLDivElement | null>, hasShowcase: boolean) {
  const [nextSection, setNextSection] = useState<{ id: string; label: string } | null>(null)
  useEffect(() => {
    const root = rootRef.current
    if (!root) return

    const sections = Array.from(root.querySelectorAll<HTMLElement>(':scope > section[id]'))
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)')
    const targets = root.querySelectorAll<HTMLElement>(
      '.landing-reveal, .course-grid, .landing-companion, .landing-steps > li, .landing-prices > li, .landing-branches > li, .landing-resources > a, .landing-trial',
    )
    const animations = new Set<Animation>()
    const observer = 'IntersectionObserver' in window ? new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue
        observer?.unobserve(entry.target)
        if (reduce.matches || typeof entry.target.animate !== 'function') continue
        const motion = entry.target.animate([
          { opacity: .8, transform: 'translateY(12px)' }, { opacity: 1, transform: 'translateY(0)' },
        ], { duration: 425, easing: easeOut })
        animations.add(motion)
        const forget = () => animations.delete(motion)
        void motion.finished.then(forget, forget)
      }
    }, { threshold: .08 }) : undefined
    for (const target of targets) observer?.observe(target)

    let frame = 0
    function updateNextSection() {
      frame = 0
      const line = Math.min(window.innerHeight * .24, 176)
      const atBottom = document.documentElement.scrollHeight - window.scrollY - window.innerHeight <= 2
      const next = atBottom ? undefined : sections.find(section => section.getBoundingClientRect().top > line)
      const label = next?.querySelector('h2')?.textContent?.trim()
      setNextSection(previous => previous?.id === next?.id ? previous : next && label ? { id: next.id, label } : null)
    }
    function queueUpdate() {
      if (!frame) frame = requestAnimationFrame(updateNextSection)
    }
    function cancelMotion() {
      if (reduce.matches) for (const motion of animations) motion.cancel()
    }
    const resize = typeof ResizeObserver === 'function' ? new ResizeObserver(queueUpdate) : undefined
    resize?.observe(root)
    updateNextSection()
    window.addEventListener('scroll', queueUpdate, { passive: true })
    window.addEventListener('resize', queueUpdate)
    reduce.addEventListener('change', cancelMotion)
    return () => {
      observer?.disconnect()
      resize?.disconnect()
      for (const motion of animations) motion.cancel()
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', queueUpdate)
      window.removeEventListener('resize', queueUpdate)
      reduce.removeEventListener('change', cancelMotion)
    }
  }, [rootRef, hasShowcase])
  return nextSection
}
