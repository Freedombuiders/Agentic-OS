// Bánh xe "Hồ sơ nhu cầu khách hàng (Việc · Đau · Sướng)" — port y hệt plugin (mm, KF, pm, xd, OC, DC trong main.js):
// SVG 440×440, 3 múi 120° (Việc −60°→60°, Đau 60°→180°, Sướng 180°→300°), người ở giữa, mỗi múi tối đa 1 ý (⭐ trước).
import './needs-wheel.css'
import { cn } from '@/lib/utils'

export type NeedKind = 'job' | 'pain' | 'gain'

export interface NeedItem {
  id: string
  kind: NeedKind | string
  text: string
  star?: boolean
  weight?: number | null
  fit?: string
}

const DEFS: Record<NeedKind, { label: string; icon: string; weightLabel: string }> = {
  job: { label: 'Việc cần làm', icon: '🎯', weightLabel: 'Mức quan trọng' },
  pain: { label: 'Nỗi đau', icon: '😣', weightLabel: 'Mức nặng' },
  gain: { label: 'Sung sướng', icon: '😊', weightLabel: 'Mức quan trọng' },
}
const FIT_LABEL: Record<string, string> = { 'giai-tot': 'Giải tốt', 'giai-mot-phan': 'Giải một phần', 'chua-giai': 'Chưa giải' }

const C = 220
const R = 206
const pt = (deg: number, r = R) => {
  const a = (deg * Math.PI) / 180
  return `${(C + r * Math.cos(a)).toFixed(1)} ${(C + r * Math.sin(a)).toFixed(1)}`
}
const sector = (a0: number, a1: number) => `M ${C} ${C} L ${pt(a0)} A ${R} ${R} 0 0 1 ${pt(a1)} Z`
const SECTORS: Record<NeedKind, { a0: number; a1: number; box: { x: number; y: number; w: number; h: number }; cls: string }> = {
  job: { a0: -60, a1: 60, box: { x: 270, y: 140, w: 138, h: 160 }, cls: 'kw-nw-job' },
  pain: { a0: 60, a1: 180, box: { x: 80, y: 250, w: 158, h: 128 }, cls: 'kw-nw-pain' },
  gain: { a0: 180, a1: 300, box: { x: 80, y: 62, w: 158, h: 124 }, cls: 'kw-nw-gain' },
}

const valid = (needs: NeedItem[] | undefined | null) => (Array.isArray(needs) ? needs : []).filter((n) => n && typeof n.text === 'string')

/** Ý nổi bật của một loại: ⭐ trước, rồi mức cao, rồi thứ tự nhập (xd). */
export function topNeedsOf(needs: NeedItem[] | undefined | null, kind: NeedKind, n = 3): NeedItem[] {
  return valid(needs)
    .map((x, i) => ({ x, i }))
    .filter(({ x }) => x.kind === kind && x.text.trim())
    .sort((a, b) => Number(!!b.x.star) - Number(!!a.x.star) || (b.x.weight ?? 0) - (a.x.weight ?? 0) || a.i - b.i)
    .slice(0, n)
    .map(({ x }) => x)
}

const joinVi = (a: string[]) => (a.length <= 1 ? a.join('') : `${a.slice(0, -1).join(', ')} và ${a[a.length - 1]}`)
const lower1 = (s: string) => s.charAt(0).toLowerCase() + s.slice(1)

/** Câu tóm tắt một dòng (OC). */
export function needsSentence(needs: NeedItem[] | undefined | null): string | null {
  const pick = (k: NeedKind) => topNeedsOf(needs, k, 2).map((s) => lower1(s.text.trim().replace(/[.。]+$/, '')))
  const j = pick('job')
  const p = pick('pain')
  const g = pick('gain')
  if (!j.length && !p.length && !g.length) return null
  return `${[j.length ? `Họ cần ${joinVi(j)}` : '', p.length ? `${j.length ? 'nhưng ' : 'Họ '}sợ ${joinVi(p)}` : '', g.length ? `mong ${joinVi(g)}` : ''].filter(Boolean).join(', ')}.`.replace(/^./, (c) => c.toUpperCase())
}

/** Mức "Tony Hoang giải được" các ý đau + sướng (DC); có ⭐ thì chỉ tính ý ⭐. */
export function needsFit(needs: NeedItem[] | undefined | null) {
  const all = valid(needs).filter((r) => (r.kind === 'pain' || r.kind === 'gain') && r.text.trim())
  const starred = all.filter((r) => r.star)
  const list = starred.length ? starred : all
  return {
    good: list.filter((r) => r.fit === 'giai-tot').length,
    partial: list.filter((r) => r.fit === 'giai-mot-phan').length,
    none: list.filter((r) => r.fit === 'chua-giai').length,
    unrated: list.filter((r) => !r.fit).length,
    total: list.length,
    starredOnly: starred.length > 0,
  }
}

/** Hình tròn 3 múi (mm). onPick: bấm múi để tới danh sách sửa. */
export function NeedsWheel({ needs, onPick, title }: { needs: NeedItem[] | undefined | null; onPick?: (k: NeedKind) => void; title?: string }) {
  const order: NeedKind[] = ['gain', 'pain', 'job']
  return (
    <svg className="kw-needs-wheel" viewBox="0 0 440 440" role="img" aria-label={title ?? 'Hồ sơ nhu cầu khách hàng: Việc cần làm, Nỗi đau, Sung sướng'}>
      {order.map((k) => {
        const s = SECTORS[k]
        const def = DEFS[k]
        const mine = valid(needs).filter((x) => x.kind === k && x.text.trim())
        const shown = topNeedsOf(needs, k, 1)
        return (
          <g
            key={k}
            className={cn('kw-nw-sector', s.cls, onPick && 'kw-nw-click')}
            onClick={onPick ? () => onPick(k) : undefined}
            role={onPick ? 'button' : undefined}
            tabIndex={onPick ? 0 : undefined}
            aria-label={onPick ? `${def.label}: ${mine.length} ý — bấm để tới danh sách` : undefined}
            onKeyDown={
              onPick
                ? (e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      onPick(k)
                    }
                  }
                : undefined
            }
          >
            <path d={sector(s.a0, s.a1)} />
            <foreignObject x={s.box.x} y={s.box.y} width={s.box.w} height={s.box.h}>
              <div className="kw-nw-box">
                <div className="kw-nw-head">
                  <span aria-hidden="true">{def.icon}</span>
                  <b>{def.label}</b>
                  {mine.length > 0 && <span className="kw-nw-n">{mine.length}</span>}
                </div>
                {shown.length ? (
                  <ul>
                    {shown.map((x) => (
                      <li key={x.id} title={x.text}>
                        {x.star ? '⭐ ' : ''}
                        {x.text}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className="kw-nw-empty">{onPick ? 'Chưa có — bấm để thêm' : 'Chưa có'}</div>
                )}
                {mine.length > shown.length && <div className="kw-nw-more">+{mine.length - shown.length} ý khác</div>}
              </div>
            </foreignObject>
          </g>
        )
      })}
      <circle cx={C} cy={C} r={34} className="kw-nw-center" />
      <circle cx={C} cy={C - 8} r={9} className="kw-nw-person" />
      <path d={`M ${C - 16} ${C + 18} Q ${C - 16} ${C + 2} ${C} ${C + 2} Q ${C + 16} ${C + 2} ${C + 16} ${C + 18} Z`} className="kw-nw-person" />
    </svg>
  )
}

/** Ba cột danh sách đầy đủ (KF). */
export function NeedsLists({ needs, onPick }: { needs: NeedItem[] | undefined | null; onPick?: (k: NeedKind) => void }) {
  const order: NeedKind[] = ['job', 'pain', 'gain']
  if (!valid(needs).some((n) => n.text.trim())) return null
  return (
    <div className="kw-needs-lists">
      {order.map((k) => {
        const def = DEFS[k]
        const items = topNeedsOf(needs, k, 999)
        return (
          <div key={k} className={cn('kw-nl-col', `kw-nl-${k}`)}>
            <button type="button" className="kw-nl-head" disabled={!onPick} onClick={() => onPick?.(k)} title={onPick ? 'Bấm để tới danh sách sửa' : undefined}>
              <span aria-hidden="true">{def.icon}</span>
              <b>{def.label}</b>
              <span className="kw-nl-n">{items.length}</span>
            </button>
            {items.length ? (
              <ol className="kw-nl-items">
                {items.map((a) => (
                  <li key={a.id} className={cn(a.star && 'kw-nl-star')}>
                    <span className="kw-nl-text">
                      {a.star && <span aria-label="quan trọng nhất">⭐ </span>}
                      {a.text}
                    </span>
                    {(a.weight || a.fit) && (
                      <span className="kw-nl-meta">
                        {a.weight ? (
                          <span className="kw-nl-w" aria-label={`${def.weightLabel} ${a.weight}/5`}>
                            {'★'.repeat(a.weight)}
                            <i>{'★'.repeat(Math.max(0, 5 - a.weight))}</i>
                          </span>
                        ) : null}
                        {a.fit && k !== 'job' ? <span className={cn('kw-nl-fit', `kw-nl-fit-${a.fit}`)}>{FIT_LABEL[a.fit] ?? a.fit}</span> : null}
                      </span>
                    )}
                  </li>
                ))}
              </ol>
            ) : (
              <div className="kw-needs-small">Chưa có ý.</div>
            )}
          </div>
        )
      })}
    </div>
  )
}

/** Tóm tắt một dòng + 3 cột + thanh "giải tốt" (pm). */
export function NeedsSummary({ needs, onPick }: { needs: NeedItem[] | undefined | null; onPick?: (k: NeedKind) => void }) {
  const sentence = needsSentence(needs)
  const f = needsFit(needs)
  return (
    <div className="kw-needs-summary">
      <div className="kw-needs-label">Tóm tắt một dòng</div>
      <blockquote className="kw-needs-quote">
        {sentence ?? (
          <span className="kw-needs-small">
            Chưa có ý nào. Thêm Việc cần làm, Nỗi đau, Sung sướng bên dưới — câu tóm tắt tự ghép từ các ý ⭐ / quan trọng nhất.
          </span>
        )}
      </blockquote>
      <NeedsLists needs={needs} onPick={onPick} />
      {f.total > 0 && (
        <div className="kw-needs-fit">
          <span>
            <b>
              Tony Hoang giải tốt {f.good}/{f.total}
            </b>{' '}
            ý {f.starredOnly ? '⭐ (đau + sướng)' : 'đau + sướng'}
          </span>
          <span className="kw-fit-bar" aria-hidden="true">
            <i className="kw-fit-good" style={{ width: `${(f.good / f.total) * 100}%` }} />
            <i className="kw-fit-part" style={{ width: `${(f.partial / f.total) * 100}%` }} />
            <i className="kw-fit-none" style={{ width: `${(f.none / f.total) * 100}%` }} />
          </span>
          <span className="kw-needs-small">
            một phần {f.partial} · chưa giải {f.none} · chưa đánh giá {f.unrated}
          </span>
          <span className="kw-needs-small">Dùng để chấm tiêu chí “Giải pháp giá trị” — máy không tự đổi điểm.</span>
        </div>
      )}
    </div>
  )
}

/** Khối đầu mục nhu cầu như plugin: bánh xe bên trái, tóm tắt + 3 cột bên phải. */
export function NeedsTop({ needs, onPick }: { needs: NeedItem[] | undefined | null; onPick?: (k: NeedKind) => void }) {
  return (
    <div className="kw-needs-top">
      <NeedsWheel needs={needs} onPick={onPick} />
      <NeedsSummary needs={needs} onPick={onPick} />
    </div>
  )
}
