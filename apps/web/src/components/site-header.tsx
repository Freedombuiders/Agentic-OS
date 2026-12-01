import { useLocation } from 'react-router'
import { Breadcrumb, BreadcrumbItem, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from '@/components/ui/breadcrumb'
import { SidebarTrigger } from '@/components/ui/sidebar'
import { Separator } from '@/components/ui/separator'
import { findNavEntry } from '@/app/nav'

export function SiteHeader() {
  const { pathname, search } = useLocation()
  const current = findNavEntry(pathname)
  const tab = new URLSearchParams(search).get('tab') ?? ''
  const sub = current?.item.children?.find((c) => (new URLSearchParams(c.to.split('?')[1] ?? '').get('tab') ?? '') === tab)
  return (
    <header className="flex h-(--header-height) shrink-0 items-center gap-2 border-b transition-[width,height] ease-linear group-has-data-[collapsible=icon]/sidebar-wrapper:h-(--header-height)">
      <div className="flex w-full items-center gap-1 px-4 lg:gap-2 lg:px-6">
        <SidebarTrigger className="-ml-1" />
        <Separator orientation="vertical" className="mx-1.5 data-[orientation=vertical]:h-4" />
        <Breadcrumb>
          <BreadcrumbList className="text-xs sm:text-sm">
            {current ? (
              <>
                <BreadcrumbItem className="hidden sm:inline-flex">
                  <span>{current.group}</span>
                </BreadcrumbItem>
                <BreadcrumbSeparator className="hidden sm:list-item" />
                {sub ? (
                  <>
                    <BreadcrumbItem>
                      <span>{current.item.title}</span>
                    </BreadcrumbItem>
                    <BreadcrumbSeparator />
                    <BreadcrumbItem>
                      <BreadcrumbPage className="font-medium">{sub.title}</BreadcrumbPage>
                    </BreadcrumbItem>
                  </>
                ) : (
                  <BreadcrumbItem>
                    <BreadcrumbPage className="font-medium">{current.item.title}</BreadcrumbPage>
                  </BreadcrumbItem>
                )}
              </>
            ) : (
              <BreadcrumbItem>
                <BreadcrumbPage className="font-medium">Không tìm thấy</BreadcrumbPage>
              </BreadcrumbItem>
            )}
          </BreadcrumbList>
        </Breadcrumb>
      </div>
    </header>
  )
}
