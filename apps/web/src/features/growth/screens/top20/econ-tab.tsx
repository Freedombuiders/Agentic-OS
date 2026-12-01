// 1. Chi phí & giá trị kinh tế: công thức + bảng tài chính theo khách (đọc từ hợp đồng).
import { useNavigate } from 'react-router'
import { useQueryClient } from '@tanstack/react-query'
import { Section } from '../../ui/common'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Badge } from '@/components/ui/badge'
import { growthApi, SETTINGS_KEY, useGrowthDb } from '../../growth-api'
import { money, pct } from '../../lib/format'
import { growthHref } from '../../routes'
import { REVENUE_BASIS } from '../../domain/ranking-data'
import { customerEcon } from '../../domain/ranking'
import { LabeledField, Pick, useCustomerName } from '../surveys/bits'

export function EconTab() {
  const db = useGrowthDb()
  const qc = useQueryClient()
  const navigate = useNavigate()
  const name = useCustomerName()
  if (!db) return null
  const rawBasis = db.settings.defaultRevenueBasis as string
  const basis = (rawBasis === 'signed' || rawBasis === 'signed-net' ? 'signed-net' : rawBasis) as 'recognized' | 'collected' | 'signed-net'
  const contracts = db.list('contract')
  const rows = db.list('customer').filter((c) => contracts.some((k) => k.customerId === c.id)).map((c) => ({ id: c.id, ec: customerEcon(c.id, contracts, basis) }))
  return (
    <div className="space-y-3">
      <Section title="Công thức">
        <p className="text-sm">
          <b>Đóng góp trước thu hút</b> = Doanh thu tư vấn (cơ sở đo đã chọn) − Chi phí tư vấn – triển khai trực tiếp − Chi phí phục vụ bổ sung.
          <br />
          <b>Đóng góp sau thu hút</b> = Đóng góp trước thu hút − Chi phí Marketing phân bổ − Chi phí Sales phân bổ.
        </p>
        <div className="mt-2 max-w-sm">
          <LabeledField label="Cơ sở đo doanh thu">
            <Pick
              value={basis}
              options={Object.entries(REVENUE_BASIS).map(([value, label]) => ({ value, label }))}
              onChange={async (v) => {
                await growthApi.saveSettings({ defaultRevenueBasis: v as 'recognized' | 'collected' | 'signed-net' })
                void qc.invalidateQueries({ queryKey: SETTINGS_KEY })
              }}
            />
          </LabeledField>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">Phân biệt: Phí đã ký (hợp đồng) · Doanh thu ghi nhận (kế toán) · Tiền thực thu (tiền về) · Công nợ (đến hạn − đã thu). Ngân sách đầu tư công nghệ – AI của doanh nghiệp không có mặt ở đây.</p>
      </Section>
      <Section title="Giá trị kinh tế theo khách" description="Chỉ đọc từ hợp đồng; thiếu dữ liệu hiện “Chưa đủ dữ liệu”, không thay bằng 0.">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                {['Khách', 'HĐ', 'Phí đã ký (net)', 'DT ghi nhận', 'Thực thu', 'Công nợ', 'Tỷ lệ thu', 'Đóng góp trước', 'Đóng góp sau', 'Thiếu'].map((h) => (
                  <TableHead key={h}>{h}</TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 && (
                <TableRow>
                  <TableCell colSpan={10} className="text-center text-muted-foreground">
                    Chưa có hợp đồng tư vấn.
                  </TableCell>
                </TableRow>
              )}
              {rows.map(({ id, ec }) => {
                const miss = [...new Set(ec.missing.map((m) => m.label))]
                return (
                  <TableRow key={id} className="cursor-pointer" onClick={() => navigate(growthHref('khach-hang', { id }))}>
                    <TableCell>{name(id)}</TableCell>
                    <TableCell>{ec.contractIds.length}</TableCell>
                    <TableCell className="text-right">{money(ec.signedNet)}</TableCell>
                    <TableCell className="text-right">{money(ec.recognized)}</TableCell>
                    <TableCell className="text-right">{money(ec.collected)}</TableCell>
                    <TableCell className="text-right">{money(ec.outstanding)}</TableCell>
                    <TableCell className="text-right">{pct(ec.collectionRate)}</TableCell>
                    <TableCell className="text-right">{money(ec.contributionBeforeAcq)}</TableCell>
                    <TableCell className="text-right font-semibold">{money(ec.contributionAfterAcq)}</TableCell>
                    <TableCell>{miss.length > 0 && <Badge variant="secondary" title={miss.join(', ')}>{miss.length} trường</Badge>}</TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </div>
      </Section>
    </div>
  )
}
