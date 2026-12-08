import type { ReactNode } from 'react'
import './theme.css'

/** Bọc mọi màn Lenxy SMP để token màu của spa chỉ có hiệu lực bên trong module. */
export function SpaShell({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="spa-theme min-h-full rounded-xl p-5">
      <h1 className="text-xl font-bold" style={{ color: 'var(--spa-fg)' }}>{title}</h1>
      <div className="mt-4">{children}</div>
    </div>
  )
}
