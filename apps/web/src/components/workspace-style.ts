import { useLayoutEffect, useRef } from 'react'
import './workspace.css'

const surfaces = '.grid > :is(.bg-card,[data-slot="card"],article), [data-spa-panel], [data-metric], [data-workspace-title]'

/** Reveal each new surface once. Leave content visible until it actually intersects. */
export function useWorkspaceStyle(pathname: string) {
  const ref = useRef<HTMLDivElement>(null)
  const area = pathname.split('/')[1] || 'home'
  useLayoutEffect(() => {
    const root = ref.current
    if (!root || area === 'channels' || !window.IntersectionObserver) return
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    if (motion.matches) return
    const observer = new IntersectionObserver(entries => {
      let order = 0
      for (const { target, isIntersecting } of entries) {
        if (!isIntersecting || !(target instanceof HTMLElement)) continue
        observer.unobserve(target)
        if (target.hasAttribute('data-entered') || !target.isConnected || motion.matches) continue
        target.style.setProperty('--enter-delay', Math.min(order++, 5) * 40 + 'ms')
        target.dataset.entered = ''
      }
    }, { rootMargin: '0px 0px 36px' })
    const watch = (node: Element) => {
      if (!node.hasAttribute('data-entered')) observer.observe(node)
    }
    root.querySelectorAll(surfaces).forEach(watch)
    const changes = new MutationObserver(records => {
      for (const record of records) {
        for (const node of record.addedNodes) {
          if (!(node instanceof HTMLElement)) continue
          if (node.matches(surfaces)) watch(node)
          if (node.childElementCount) node.querySelectorAll(surfaces).forEach(watch)
        }
        for (const node of record.removedNodes) {
          if (!(node instanceof HTMLElement) || node.isConnected) continue
          observer.unobserve(node)
          if (node.childElementCount) node.querySelectorAll(surfaces).forEach(el => observer.unobserve(el))
        }
      }
    })
    changes.observe(root, { childList: true, subtree: true })
    return () => {
      changes.disconnect()
      observer.disconnect()
    }
  }, [area])
  return { ref, 'data-workspace': area }
}
