// Tab "Kiểm chứng": điểm lúc nghiên cứu ↔ kết quả thật (ký hợp đồng, vào Top 20%); tiêu chí nào đoán đúng nhất; gợi ý điều chỉnh.
import { Badge } from '@/components/ui/badge'
import { Callout, Section } from '../../ui/common'
import { dateVi, money } from '../../lib/format'
import { CRITERIA, MIN_VERIFY, criteriaDiff, profileName, verifyRows } from '../../domain/market-research'
import { MR_CONVERTED_LABEL } from '../../domain/market-research-data'
import { RankBadge } from './bits'
import { useMr, useOpenProfile } from './mr-hooks'

export function VerifyTab() {
  const mr = useMr()
  const { open } = useOpenProfile()
  if (!mr) return null
  const { db, profiles } = mr
  const runs = db.list('rankingRun').filter((r) => r.status === 'da-chot')
  const run = runs.find((r) => r.id === db.meta?.activeRankingRunId) ?? [...runs].sort((a, b) => String(b.finalizedAt ?? '').localeCompare(String(a.finalizedAt ?? '')))[0]
  const rows = verifyRows(profiles, { contracts: db.list('contract'), rankingRun: run })
  const diff = criteriaDiff(profiles, new Set(rows.filter((r) => r.signed).map((r) => r.profileId)))
  const label = (k: string) => CRITERIA.find((c) => c.key === k)!.label
  return (
    <div className="space-y-4">
      <Section title="🔁 Điểm lúc nghiên cứu ↔ Kết quả thật" description="Điểm và hạng được đóng băng lúc chuyển đổi, rồi đặt cạnh việc họ có ký hợp đồng / vào Top 20% hay không.">
        {rows.length === 0 ? <p className="text-sm text-muted-foreground">Chưa có hồ sơ nào được chuyển đổi.</p> : (
          <div className="overflow-x-auto"><table className="w-full min-w-[640px] text-sm">
            <thead><tr className="border-b text-left text-xs text-muted-foreground"><th className="py-1">Người</th><th>Hạng lúc chuyển</th><th>Điểm</th><th>Ngày chuyển</th><th>Chuyển thành</th><th>Hợp đồng</th><th>Phí sau giảm trừ</th><th>Vào Top (Bước 3)?</th><th>Đoán đúng?</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.profileId} className="border-b last:border-0">
                  <td className="py-1.5"><button type="button" className="text-left font-medium underline-offset-2 hover:underline" onClick={() => open(r.profileId, 'table')}>{profileName(r.profile)}</button></td>
                  <td><RankBadge rank={(r.rank as 'A' | 'B' | 'C') || null} /></td>
                  <td className="tabular-nums">{r.score ?? '—'}</td>
                  <td className="text-xs">{dateVi(r.profile.convertedAt)}</td>
                  <td className="text-xs">{MR_CONVERTED_LABEL[r.convertedAs]}</td>
                  <td>{r.signed ? <Badge>Đã ký</Badge> : <span className="text-xs text-muted-foreground">Chưa ký</span>}</td>
                  <td className="text-xs tabular-nums">{r.contractValue === null ? '—' : money(r.contractValue)}</td>
                  <td className="text-xs">{r.inTop === null ? '—' : r.inTop ? <Badge variant="secondary">Có</Badge> : <Badge variant="outline">Không</Badge>}</td>
                  <td className="text-xs">{r.correct === null ? <span className="text-muted-foreground">chờ</span> : r.correct ? <span className="font-medium text-emerald-600">✓ Đúng</span> : <span className="font-medium text-destructive">✗ Sai</span>}</td>
                </tr>
              ))}
            </tbody>
          </table></div>
        )}
      </Section>
      <Section title="🎯 Tiêu chí nào đoán đúng nhất" actions={diff.locked ? <span className="text-xs text-muted-foreground">khoá tới khi đủ {MIN_VERIFY} người</span> : undefined}>
        {diff.locked ? (
          <Callout tone="warn"><b>Chưa đủ dữ liệu để kết luận:</b> mới có <b>{diff.successCount}/{MIN_VERIFY}</b> người đã ký hợp đồng để so sánh. Chưa tính — mẫu quá nhỏ sẽ cho kết luận sai.</Callout>
        ) : (
          <ul className="space-y-1 text-sm">
            {[...diff.rows].sort((a, b) => (b.diff ?? -99) - (a.diff ?? -99)).map((r) => (
              <li key={r.key} className="grid grid-cols-[10rem_1fr] gap-2"><span>{label(r.key)}</span><span className="tabular-nums">người ký {r.signedAvg === null ? '–' : r.signedAvg.toFixed(1)} · còn lại {r.otherAvg === null ? '–' : r.otherAvg.toFixed(1)} · <b>{r.diff === null ? '–' : `${r.diff > 0 ? '+' : ''}${r.diff.toFixed(1)}`}</b></span></li>
            ))}
          </ul>
        )}
      </Section>
      <Section title="📌 Gợi ý điều chỉnh">
        {diff.locked ? <p className="text-sm">Khi đủ dữ liệu, máy chỉ ra tiêu chí chấm cao mà không phân biệt được người mua — anh cân nhắc giảm trọng số ở Bản đồ săn → Bộ 8 tiêu chí. Anh duyệt mới đổi; bộ tiêu chí lên phiên bản mới, điểm cũ giữ nguyên.</p> : (
          <ul className="list-disc space-y-1 pl-5 text-sm">
            {diff.rows.filter((r) => r.diff !== null && r.diff <= 0).map((r) => <li key={r.key}><b>{label(r.key)}</b>: người ký chấm không cao hơn người không ký ({r.diff!.toFixed(1)}) → cân nhắc giảm trọng số.</li>)}
            {diff.rows.every((r) => r.diff === null || r.diff > 0) && <li>Cả 8 tiêu chí đều chấm cao hơn ở người đã ký.</li>}
          </ul>
        )}
        <p className="mt-2 text-xs text-muted-foreground">Dữ liệu Bước 0 <b>không</b> trộn vào phép tính Top 20% và đặc điểm chung của khách thật — chỉ đặt cạnh để so.</p>
      </Section>
    </div>
  )
}
