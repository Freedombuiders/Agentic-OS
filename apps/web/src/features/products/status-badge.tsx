import { PRODUCT_STATUS_LABEL, type ProductStatus } from '@aios/shared'
import { Badge } from '@/components/ui/badge'

export function StatusBadge({ status }: { status: ProductStatus }) {
  if (status === 'dang-ban') return <Badge>{PRODUCT_STATUS_LABEL[status]}</Badge>
  if (status === 'sap-mo') return <Badge variant="secondary">{PRODUCT_STATUS_LABEL[status]}</Badge>
  return <Badge variant="outline" className="text-muted-foreground">{PRODUCT_STATUS_LABEL[status]}</Badge>
}
