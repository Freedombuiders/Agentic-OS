// Trang tự khai thứ nó đang mở (khách, đơn, thẻ… kèm id) để bot đọc qua công cụ ui_read_screen.
// Chữ trên màn hình chỉ cho tên; id giúp bot gọi đúng công cụ mà không phải đoán.
//
//   useScreenContext([c && { kind: 'spa.customer', id: c.id, label: `${c.full_name} (${c.code})` }])
//
// Nhiều component cùng khai thì gộp lại; component gỡ ra thì phần của nó tự bỏ. JarvisProvider báo lên server.
import { useEffect } from 'react'
import type { JarvisScreenEntity } from '@aios/shared'

type EntityIn = Omit<JarvisScreenEntity, 'label'> & { label?: string }

const MAX = 20
const entries = new Map<number, JarvisScreenEntity[]>()
const listeners = new Set<() => void>()
let seq = 0

const notify = () => {
  for (const fn of [...listeners]) fn()
}

/** Mọi thứ các trang đang khai, tối đa 20. */
export function currentScreenEntities(): JarvisScreenEntity[] {
  return [...entries.values()].flat().slice(0, MAX)
}

export function subscribeScreenEntities(fn: () => void): () => void {
  listeners.add(fn)
  return () => void listeners.delete(fn)
}

/** Khai thứ trang đang mở. Phần tử rỗng/false bị bỏ qua, nên truyền thẳng `data && {...}` khi dữ liệu chưa tải xong. */
export function useScreenContext(list: (EntityIn | null | undefined | false | '')[]): void {
  const key = JSON.stringify(
    list.filter((e): e is EntityIn => !!e && !!e.id).map((e) => ({ kind: e.kind, id: e.id, label: e.label ?? '', ...(e.facts ? { facts: e.facts } : {}) })),
  )
  useEffect(() => {
    const parsed = JSON.parse(key) as JarvisScreenEntity[]
    if (!parsed.length) return
    const id = ++seq
    entries.set(id, parsed)
    notify()
    return () => {
      entries.delete(id)
      notify()
    }
  }, [key])
}
