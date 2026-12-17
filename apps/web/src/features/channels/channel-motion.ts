import './channel-motion.css'

let observer: IntersectionObserver | undefined

// Stagger only cards entering together, even when scrolling deep into a feed.
export function revealChannel(node: HTMLElement | null) {
  if (!node || !window.IntersectionObserver || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  observer ??= new IntersectionObserver(entries => {
    let index = 0
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting || !(target instanceof HTMLElement) || target.dataset.channelReveal !== 'waiting') continue
      observer?.unobserve(target)
      target.style.setProperty('--channel-delay', Math.min(index++, 5) * 45 + 'ms')
      target.dataset.channelReveal = 'visible'
    }
  }, { rootMargin: '0px 0px 32px' })
  node.dataset.channelReveal = 'waiting'
  observer.observe(node)
  return () => {
    observer?.unobserve(node)
    delete node.dataset.channelReveal
    node.style.removeProperty('--channel-delay')
  }
}
