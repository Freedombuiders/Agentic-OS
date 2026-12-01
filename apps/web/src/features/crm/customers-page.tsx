import { Badge } from '@/components/ui/badge'
import { PageHeader } from '@/components/page-header'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'

type Stage = 'Mới' | 'Đang tư vấn' | 'Đã mua' | 'Chăm lại'
interface Customer { id: string; name: string; channel: string; stage: Stage; owner: string; lastContact: string }

// DỮ LIỆU MẪU — tên giả.
const SAMPLE_CUSTOMERS: Customer[] = [
  { id: '1', name: 'Khách mẫu A', channel: 'Zalo', stage: 'Mới', owner: 'Chưa gán', lastContact: 'Hôm nay' },
  { id: '2', name: 'Khách mẫu B', channel: 'Zalo', stage: 'Đang tư vấn', owner: 'Nhân viên mẫu', lastContact: 'Hôm qua' },
  { id: '3', name: 'Khách mẫu C', channel: 'Facebook', stage: 'Đã mua', owner: 'Nhân viên mẫu', lastContact: '3 ngày trước' },
  { id: '4', name: 'Khách mẫu D', channel: 'Zalo', stage: 'Chăm lại', owner: 'Chưa gán', lastContact: '2 tuần trước' },
]

const STAGE_VARIANT: Record<Stage, 'default' | 'secondary' | 'outline'> = {
  'Mới': 'default',
  'Đang tư vấn': 'secondary',
  'Đã mua': 'outline',
  'Chăm lại': 'secondary',
}

export function CustomersPage() {
  const customers = SAMPLE_CUSTOMERS
  return (
    <>
      <PageHeader title="Khách hàng" description="Dữ liệu mẫu. Sẽ nối dữ liệu thật ở P3." />
      <div className="p-6">
        {customers.length === 0 ? (
          <p className="rounded-lg border p-10 text-center text-sm text-muted-foreground">Chưa có khách nào.</p>
        ) : (
          <div className="rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Tên</TableHead>
                  <TableHead>Kênh</TableHead>
                  <TableHead>Giai đoạn</TableHead>
                  <TableHead>Người phụ trách</TableHead>
                  <TableHead>Lần cuối liên hệ</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {customers.map((c) => (
                  <TableRow key={c.id}>
                    <TableCell className="font-medium">{c.name}</TableCell>
                    <TableCell>{c.channel}</TableCell>
                    <TableCell><Badge variant={STAGE_VARIANT[c.stage]}>{c.stage}</Badge></TableCell>
                    <TableCell>{c.owner}</TableCell>
                    <TableCell>{c.lastContact}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </div>
    </>
  )
}
