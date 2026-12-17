// Lenxy SMP — các biểu đồ phụ của màn Tổng quan: cơ cấu tiền thu, phương thức thanh toán,
// tuổi nợ, top dịch vụ / sản phẩm / nhân viên, thẻ liệu trình, khách hàng.
//
// Vẽ bằng HTML thay vì recharts: cột ngang xếp hạng đọc như một bảng có thanh độ dài,
// nhãn và số nằm sẵn cạnh thanh nên không cần chú giải. Màu lấy từ bảng đã kiểm ở
// parts.tsx (gross = vàng, paid = xanh); thanh xếp hạng chỉ dùng MỘT màu vì độ dài
// mới là thứ cần so, màu không mang nghĩa nhóm.
import { useState, type ReactNode } from 'react'
import { useSpaChartColors, vnd, vndShort } from './parts'

export interface RankRow {
  key: string
  label: string
  value: number
  /** Dòng phụ dưới nhãn, ví dụ "12 lượt". */
  sub?: string
}

/** Cột ngang xếp hạng, lớn → nhỏ. `limit` dòng đầu, phần còn lại gộp vào "Khác". */
export function SpaRankBars({
  rows,
  limit = 6,
  otherLabel,
  empty,
  color,
  format = vnd,
}: {
  rows: RankRow[]
  limit?: number
  otherLabel?: string
  empty: string
  color?: string
  format?: (v: number) => string
}) {
  const C = useSpaChartColors()
  const fill = color ?? C.gross
  const sorted = rows.filter((r) => r.value > 0).sort((a, b) => b.value - a.value)
  if (!sorted.length) return <Empty text={empty} />
  const head = sorted.slice(0, limit)
  const rest = sorted.slice(limit)
  if (rest.length && otherLabel)
    head.push({ key: '__other', label: otherLabel, value: rest.reduce((s, r) => s + r.value, 0), sub: `${rest.length}` })
  const max = Math.max(...head.map((r) => r.value))
  const total = sorted.reduce((s, r) => s + r.value, 0)

  return (
    <ul className="space-y-2">
      {head.map((r) => {
        const pct = total > 0 ? Math.round((r.value / total) * 100) : 0
        return (
          <li key={r.key} className="group" title={`${r.label}: ${vnd(r.value)} (${pct}%)`}>
            <div className="mb-1 flex items-baseline justify-between gap-2 text-xs">
              <span className="min-w-0 truncate" style={{ color: 'var(--spa-fg-body)' }}>
                {r.label}
                {r.sub ? <span className="ml-1.5" style={{ color: 'var(--spa-fg-muted)' }}>· {r.sub}</span> : null}
              </span>
              <span className="spa-num shrink-0 font-medium" style={{ color: 'var(--spa-fg)' }}>
                {format(r.value)}
                <span className="ml-1.5 font-normal" style={{ color: 'var(--spa-fg-muted)' }}>{pct}%</span>
              </span>
            </div>
            <div className="h-2 w-full rounded-full" style={{ background: 'var(--spa-surface-2)' }}>
              <div
                className="metric-fill h-2 rounded-full transition-[filter] group-hover:brightness-110"
                style={{
                  width: `${Math.max(2, (r.value / max) * 100)}%`,
                  background: r.key === '__other' ? C.axis : fill,
                }}
              />
            </div>
          </li>
        )
      })}
    </ul>
  )
}

export interface SplitPart {
  key: string
  label: string
  value: number
  color: string
}

/**
 * Thanh chia phần (tổng = 100%) kèm chú giải có số. Hai đến ba phần là vừa;
 * nhiều hơn thì dùng SpaRankBars.
 */
export function SpaSplitMeter({
  parts,
  empty,
  format = vnd,
  caption,
}: {
  parts: SplitPart[]
  empty: string
  format?: (v: number) => string
  caption?: ReactNode
}) {
  const [hover, setHover] = useState<string | null>(null)
  const total = parts.reduce((s, p) => s + Math.max(0, p.value), 0)
  if (total <= 0) return <Empty text={empty} />
  return (
    <div>
      {caption ? <div className="mb-2">{caption}</div> : null}
      {/* Khe 2px màu nền giữa các phần để hai màu không dính vào nhau. */}
      <div className="flex h-3 w-full gap-[2px] overflow-hidden rounded-full" style={{ background: 'var(--spa-surface)' }}>
        {parts
          .filter((p) => p.value > 0)
          .map((p) => (
            <div
              key={p.key}
              title={`${p.label}: ${format(p.value)}`}
              onMouseEnter={() => setHover(p.key)}
              onMouseLeave={() => setHover(null)}
              className="h-3 transition-opacity"
              style={{ width: `${(p.value / total) * 100}%`, background: p.color, opacity: hover && hover !== p.key ? 0.45 : 1 }}
            />
          ))}
      </div>
      <ul className="mt-3 space-y-1.5">
        {parts.map((p) => (
          <li
            key={p.key}
            className="flex items-center justify-between gap-2 text-xs"
            onMouseEnter={() => setHover(p.key)}
            onMouseLeave={() => setHover(null)}
          >
            <span className="flex min-w-0 items-center gap-2" style={{ color: 'var(--spa-fg-body)' }}>
              <span className="size-2.5 shrink-0 rounded-sm" style={{ background: p.color }} aria-hidden />
              <span className="truncate">{p.label}</span>
            </span>
            <span className="spa-num shrink-0 font-medium" style={{ color: 'var(--spa-fg)' }}>
              {format(p.value)}
              <span className="ml-1.5 font-normal" style={{ color: 'var(--spa-fg-muted)' }}>
                {Math.round((Math.max(0, p.value) / total) * 100)}%
              </span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

/**
 * Cột đứng cho dãy có thứ tự (tuổi nợ 0-30 → trên 90). Một sắc, đậm dần theo thứ tự
 * để mắt đọc được "càng về phải càng nặng" mà không cần chú giải.
 */
export function SpaStepColumns({
  cols,
  color,
  empty,
}: {
  cols: Array<{ key: string; label: string; value: number; sub?: string }>
  color: string
  empty: string
}) {
  const max = Math.max(0, ...cols.map((c) => c.value))
  if (max <= 0) return <Empty text={empty} />
  const n = cols.length
  return (
    <div className="flex h-36 items-end gap-3 pt-4">
      {cols.map((c, i) => {
        const h = c.value > 0 ? Math.max(4, (c.value / max) * 100) : 0
        const strength = 35 + Math.round((65 * i) / Math.max(1, n - 1))
        return (
          <div key={c.key} className="group flex h-full min-w-0 flex-1 flex-col items-center justify-end" title={`${c.label}: ${vnd(c.value)}`}>
            <span className="spa-num mb-1 text-[11px] font-medium" style={{ color: 'var(--spa-fg)' }}>
              {c.value > 0 ? vndShort(c.value) : '—'}
            </span>
            <div
              className="w-full max-w-12 rounded-t-[4px] transition-[filter] group-hover:brightness-110"
              style={{ height: `${h}%`, background: `color-mix(in oklab, ${color} ${strength}%, transparent)` }}
            />
            <div className="mt-1.5 h-px w-full" style={{ background: 'var(--spa-border)' }} />
            <span className="mt-1 truncate text-[11px]" style={{ color: 'var(--spa-fg-muted)' }}>{c.label}</span>
            {c.sub ? <span className="text-[10px]" style={{ color: 'var(--spa-fg-muted)' }}>{c.sub}</span> : null}
          </div>
        )
      })}
    </div>
  )
}

/** Vòng tiến độ một con số (tỷ lệ buổi đã dùng, tỷ lệ khách mới…). */
export function SpaRing({ value, total, label, color }: { value: number; total: number; label: ReactNode; color: string }) {
  const pct = total > 0 ? Math.min(1, value / total) : 0
  const r = 34
  const c = 2 * Math.PI * r
  return (
    <div className="flex items-center gap-3">
      <svg width="84" height="84" viewBox="0 0 84 84" role="img" aria-label={`${Math.round(pct * 100)}%`}>
        <circle cx="42" cy="42" r={r} fill="none" stroke="var(--spa-surface-2)" strokeWidth="8" />
        <circle
          cx="42"
          cy="42"
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={`${pct * c} ${c}`}
          transform="rotate(-90 42 42)"
        />
        <text x="42" y="47" textAnchor="middle" className="spa-num" fontSize="15" fontWeight="600" fill="var(--spa-fg)">
          {Math.round(pct * 100)}%
        </text>
      </svg>
      <div className="min-w-0 text-xs leading-snug" style={{ color: 'var(--spa-fg-muted)' }}>{label}</div>
    </div>
  )
}

function Empty({ text }: { text: string }) {
  return <p className="py-6 text-center text-xs" style={{ color: 'var(--spa-fg-muted)' }}>{text}</p>
}
