import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

/** Khung chờ cho màn chưa làm: nói rõ màn này sẽ làm gì và nằm ở giai đoạn nào của KE-HOACH.md. */
export function PlannedScreen({ phase, items }: { phase: string; items: string[] }) {
  return (
    <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 pb-6 lg:px-6">
      <Card className="max-w-3xl">
        <CardHeader>
          <div className="flex items-center gap-2">
            <CardTitle>Sẽ làm ở giai đoạn {phase}</CardTitle>
            <Badge variant="secondary">Chưa làm</Badge>
          </div>
          <CardDescription>Chi tiết ở docs/KE-HOACH.md.</CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="list-disc space-y-1 pl-5 text-sm">
            {items.map((i) => (
              <li key={i}>{i}</li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  )
}
