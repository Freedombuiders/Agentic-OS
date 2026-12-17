import { useLayoutEffect, useRef, type ReactNode } from 'react'

// Keep the chronological DOM order while letting short cards use the space below landscape posts.
export function FeedCard({ children, reveal }: { children: ReactNode; reveal?: (node: HTMLElement) => void | (() => void) }) {
  const ref = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    const card = ref.current!
    const measure = () => {
      // The grid uses 4px tracks. Reserve four extra tracks for the gap below each card.
      card.style.gridRowEnd = 'span ' + (Math.ceil(card.offsetHeight / 4) + 4)
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(card)
    const cleanup = reveal?.(card)
    return () => {
      observer.disconnect()
      cleanup?.()
    }
  }, [reveal])
  return <article ref={ref} className="flex min-w-0 flex-col self-start overflow-hidden rounded-2xl border bg-card shadow-xs transition-shadow hover:shadow-md">{children}</article>
}
