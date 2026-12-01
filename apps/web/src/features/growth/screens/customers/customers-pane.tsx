import { useState } from 'react'
import { useNavigate } from 'react-router'
import { Plus, Search } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { growthHref } from '../../routes'
import { cn } from '@/lib/utils'
import { useGrowthActions, useGrowthDb } from '../../growth-api'
import { Empty, SplitView } from '../../ui/common'
import { PROGRESS_STATUS, SIGNED_STATUSES, customerName } from '../../domain/customers'
import { norm } from '../../lib/format'
import { CustomerDetail } from './customer-detail'

const ALL = '_all'
function Filter({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: { value: string; label: string }[] }) {
  return (
    <div className="flex items-center gap-1.5 text-xs">
      <span className="text-muted-foreground">{label}</span>
      <Select value={value || ALL} onValueChange={(v) => onChange(v === ALL ? '' : v)}>
        <SelectTrigger size="sm" className="h-8 w-auto min-w-24 text-xs">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>Tất cả</SelectItem>
          {options.map((o) => (
            <SelectItem key={o.value} value={o.value}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}

const tone = (s: string) => (s === 'hoan-thanh' ? 'default' : s === 'dang-thuc-hien' ? 'secondary' : 'outline')

export function CustomersPane({ selected, onOpen, onContracts }: { selected: string; onOpen: (id: string) => void; onContracts: (customerId: string) => void }) {
  const db = useGrowthDb()
  const act = useGrowthActions()
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  const [survey, setSurvey] = useState('')
  const [interview, setInterview] = useState('')
  const [contract, setContract] = useState('')
  const [source, setSource] = useState('')
  const [staff, setStaff] = useState('')
  const customers = db?.list('customer') ?? []
  const contracts = db?.list('contract') ?? []
  const signed = new Set(contracts.filter((k) => SIGNED_STATUSES.includes(k.contractStatus)).map((k) => k.customerId))
  const staffs = [...new Set(customers.map((c) => c.assignedStaff).filter(Boolean))] as string[]
  const rows = customers.filter((c) => {
    if (survey && c.surveyStatus !== survey) return false
    if (interview && c.interviewStatus !== interview) return false
    if (contract && (contract === 'ky') !== signed.has(c.id)) return false
    if (source === 'b0' && !c.sourceResearchId) return false
    if (source === 'lead' && !(c.sourceLeadId && !c.sourceResearchId)) return false
    if (source === 'khac' && (c.sourceResearchId || c.sourceLeadId)) return false
    if (staff && c.assignedStaff !== staff) return false
    if (q && !norm(`${c.fullName} ${c.anonymousName} ${c.phone} ${c.landLocation} ${c.designProblem} ${c.id}`).includes(norm(q))) return false
    return true
  })
  const progress = Object.entries(PROGRESS_STATUS).map(([value, label]) => ({ value, label }))
  const sel = db?.get('customer', selected)
  return (
    <SplitView
      list={
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-40 flex-1">
              <Search className="absolute top-2.5 left-2 size-3.5 text-muted-foreground" />
              <Input className="h-8 pl-7 text-xs" placeholder="Tìm tên, SĐT, địa điểm…" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            <Button
              size="sm"
              onClick={() =>
                void act.create('customer', { assignedStaff: db?.settings.userName ?? '' }, { summary: 'Thêm khách' }).then((r) => {
                  toast.success('Đã tạo hồ sơ — điền thông tin, hệ thống tự lưu')
                  onOpen(r.id)
                })
              }
            >
              <Plus /> Thêm khách
            </Button>
          </div>
          <div className="flex flex-wrap gap-x-3 gap-y-1.5">
            <Filter label="Hợp đồng" value={contract} onChange={setContract} options={[{ value: 'ky', label: 'Đã ký' }, { value: 'chua', label: 'Chưa ký' }]} />
            <Filter label="Nguồn" value={source} onChange={setSource} options={[{ value: 'b0', label: 'Từ Bước 0' }, { value: 'lead', label: 'Từ phễu CRM' }, { value: 'khac', label: 'Nhập trực tiếp' }]} />
            {staffs.length > 0 && <Filter label="Phụ trách" value={staff} onChange={setStaff} options={staffs.map((s) => ({ value: s, label: s }))} />}
            <Filter label="Khảo sát" value={survey} onChange={setSurvey} options={progress} />
            <Filter label="Phỏng vấn" value={interview} onChange={setInterview} options={progress} />
          </div>
          {rows.length === 0 ? (
            <Empty>Chưa có khách hàng. Bấm “+ Thêm khách” hoặc nhập từ Excel/CSV ở mục Nhập / Xuất.</Empty>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Khách</TableHead>
                  <TableHead className="hidden xl:table-cell">Nguồn</TableHead>
                  <TableHead>Khảo sát</TableHead>
                  <TableHead>Phỏng vấn</TableHead>
                  <TableHead>Hợp đồng</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((c) => {
                  const n = contracts.filter((k) => k.customerId === c.id).length
                  return (
                    <TableRow key={c.id} className={cn('cursor-pointer', selected === c.id && 'bg-muted')} onClick={() => onOpen(c.id)}>
                      <TableCell>
                        <div className="font-medium">{customerName(c)}</div>
                        <div className="text-[11px] text-muted-foreground">
                          <code>{c.id}</code>
                          {c.anonymousName && c.fullName ? ` · ${c.fullName}` : ''}
                        </div>
                      </TableCell>
                      <TableCell className="hidden text-xs xl:table-cell">
                        {c.acquisitionSource || '—'} {c.sourceResearchId && <Badge variant="outline">Bước 0</Badge>}
                      </TableCell>
                      <TableCell>
                        <Badge variant={tone(c.surveyStatus)}>{PROGRESS_STATUS[c.surveyStatus] ?? c.surveyStatus}</Badge>
                      </TableCell>
                      <TableCell>
                        <Badge variant={tone(c.interviewStatus)}>{PROGRESS_STATUS[c.interviewStatus] ?? c.interviewStatus}</Badge>
                      </TableCell>
                      <TableCell>{n ? <Badge variant={signed.has(c.id) ? 'default' : 'outline'}>{signed.has(c.id) ? 'Đã ký' : 'Nháp'}{n > 1 ? ` · ${n}` : ''}</Badge> : '—'}</TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          )}
        </div>
      }
      detail={
        selected && sel ? (
          <CustomerDetail key={selected} id={selected} onClose={() => onOpen('')} onOpen={onOpen} onContracts={onContracts} onSurvey={() => navigate(growthHref("khao-sat", { customerId: selected }))} />
        ) : selected ? (
          <Empty>Hồ sơ không còn (có thể đã ở thùng rác).</Empty>
        ) : undefined
      }
    />
  )
}
