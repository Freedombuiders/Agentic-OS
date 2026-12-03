import type { ProductStatus } from '@aios/shared'
import { Badge } from '@/components/ui/badge'
import { productsI18n } from '@/i18n/products'
import { getLocale, useLocale, type Locale } from '@/lib/i18n'

export const STATUS_LABEL: Record<ProductStatus, string> = {
  'dang-ban': 'On sale',
  'sap-mo': 'Coming soon',
  'tam-dung': 'Paused',
  ngung: 'Discontinued',
}

export function statusLabel(status: ProductStatus, locale: Locale = getLocale()): string {
  return productsI18n.t(`products.status.${status}`, undefined, locale)
}

export function StatusBadge({ status }: { status: ProductStatus }) {
  const locale = useLocale()
  const label = statusLabel(status, locale)
  if (status === 'dang-ban') return <Badge>{label}</Badge>
  if (status === 'sap-mo') return <Badge variant="secondary">{label}</Badge>
  return <Badge variant="outline" className="text-muted-foreground">{label}</Badge>
}
