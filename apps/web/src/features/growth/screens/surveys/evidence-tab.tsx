// 3. Mã hoá câu trả lời: bảng bằng chứng (nhóm, loại, nguồn gốc, xác minh).
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Callout, Empty, Section } from '../../ui/common'
import { useGrowthActions, useGrowthDb, useRecordEditor } from '../../growth-api'
import { EVIDENCE_AUTHORS, EVIDENCE_SOURCE_TYPES, EVIDENCE_VERIFICATION } from '../../domain/surveys-data'
import { CATEGORY_OPTIONS } from '../../domain/surveys'
import { Pick, useCustomerName } from './bits'

const toOpts = (m: Record<string, string>) => Object.entries(m).map(([value, label]) => ({ value, label }))

function ContentCell({ id }: { id: string }) {
  const { record, set } = useRecordEditor('evidence', id)
  if (!record) return null
  return <Textarea rows={2} className="min-w-56" value={record.content ?? ''} onChange={(e) => set({ content: e.target.value })} />
}

export function EvidenceTab() {
  const db = useGrowthDb()
  const act = useGrowthActions()
  const name = useCustomerName()
  const [cat, setCat] = useState('')
  const [auth, setAuth] = useState('')
  if (!db) return null
  const rows = db.list('evidence').filter((e) => (!cat || e.category === cat) && (!auth || e.author === auth))
  return (
    <div className="space-y-3">
      <Callout>
        Mỗi bằng chứng gắn với mã khách và nguồn gốc (phiếu/phỏng vấn/câu hỏi). Lời khách nguyên văn, nhận định nhân viên và đề xuất AI được tách bằng nhãn — không bao giờ coi nhận định là lời khách.
      </Callout>
      <Section
        title={`Bằng chứng (${rows.length})`}
        actions={
          <>
            <Pick className="w-48" value={cat || 'all'} onChange={(v) => setCat(v === 'all' ? '' : v)} options={[{ value: 'all', label: 'Mọi nhóm' }, ...CATEGORY_OPTIONS]} />
            <Pick className="w-44" value={auth || 'all'} onChange={(v) => setAuth(v === 'all' ? '' : v)} options={[{ value: 'all', label: 'Mọi nguồn' }, ...toOpts(EVIDENCE_AUTHORS)]} />
            <Button size="sm" onClick={() => void act.create('evidence', { sourceType: 'observation', author: 'nhan-vien-nhan-dinh', content: '' }, { summary: 'Thêm dòng bằng chứng thủ công' })}>
              + Bằng chứng thủ công
            </Button>
          </>
        }
      >
        {rows.length === 0 ? (
          <Empty>Chưa có bằng chứng. Ghi từ phiếu khảo sát / phỏng vấn bằng nút “→ Bằng chứng”.</Empty>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Mã</TableHead>
                  <TableHead>Khách</TableHead>
                  <TableHead>Nhóm</TableHead>
                  <TableHead>Nội dung</TableHead>
                  <TableHead>Loại</TableHead>
                  <TableHead>Nguồn gốc</TableHead>
                  <TableHead>Xác minh</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((e) => (
                  <TableRow key={e.id}>
                    <TableCell>
                      <code className="text-xs">{e.id}</code>
                    </TableCell>
                    <TableCell>
                      <Pick className="w-44" value={e.customerId} onChange={(v) => void act.patch('evidence', e.id, { customerId: v })} options={db.list('customer').map((c) => ({ value: c.id, label: name(c.id) }))} placeholder="—" />
                    </TableCell>
                    <TableCell>
                      <Pick className="w-44" value={e.category} onChange={(v) => void act.patch('evidence', e.id, { category: v })} options={CATEGORY_OPTIONS} />
                    </TableCell>
                    <TableCell>
                      <ContentCell id={e.id} />
                    </TableCell>
                    <TableCell>
                      <Pick
                        className="w-44"
                        value={e.author}
                        onChange={(v) => void act.patch('evidence', e.id, { author: v })}
                        options={toOpts(EVIDENCE_AUTHORS).filter((o) => o.value !== 'ai-de-xuat' || e.author === 'ai-de-xuat')}
                      />
                    </TableCell>
                    <TableCell className="text-xs">
                      {EVIDENCE_SOURCE_TYPES[e.sourceType]} {e.sourceId && <code>{e.sourceId}</code>}
                      <br />
                      {e.sourceField}
                    </TableCell>
                    <TableCell>
                      <Pick
                        className="w-36"
                        value={e.verification}
                        onChange={(v) => void act.patch('evidence', e.id, { verification: v, verifiedBy: v === 'da-xac-minh' ? db.settings.userName : e.verifiedBy })}
                        options={toOpts(EVIDENCE_VERIFICATION)}
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </Section>
    </div>
  )
}
