// Source: https://ui.shadcn.com/r/styles/new-york-v4/breadcrumb.json
// Local adaptations: Preact ref/class compatibility, Lucide Preact, project imports and design sizing.
import { withRef } from "./compat"
import * as React from "react"
import { cn } from "@/lib/utils"
import { ChevronRight, MoreHorizontal } from "lucide-preact"
import { Slot } from "radix-ui"

function BreadcrumbImpl({ ...props }: (React.ComponentProps<"nav"> & { class?: string })) {
  return <nav aria-label="breadcrumb" data-slot="breadcrumb" {...props} />
}

function BreadcrumbListImpl({ className, class: legacyClass, ...props }: (React.ComponentProps<"ol"> & { class?: string })) {
  return (
    <ol
      data-slot="breadcrumb-list"
      className={cn(
        "flex flex-wrap items-center gap-1.5 text-sm break-words text-muted-foreground sm:gap-2.5",
        cn(className, legacyClass)
      )}
      {...props}
    />
  )
}

function BreadcrumbItemImpl({ className, class: legacyClass, ...props }: (React.ComponentProps<"li"> & { class?: string })) {
  return (
    <li
      data-slot="breadcrumb-item"
      className={cn("inline-flex items-center gap-1.5", cn(className, legacyClass))}
      {...props}
    />
  )
}

function BreadcrumbLinkImpl({
  asChild,
  className,
  class: legacyClass,
  ...props
}: (React.ComponentProps<"a"> & { class?: string }) & {
  asChild?: boolean
}) {
  const Comp: React.ElementType = asChild ? Slot.Root : "a"

  return (
    <Comp
      data-slot="breadcrumb-link"
      className={cn("transition-colors hover:text-foreground", cn(className, legacyClass))}
      {...props}
    />
  )
}

function BreadcrumbPageImpl({ className, class: legacyClass, ...props }: (React.ComponentProps<"span"> & { class?: string })) {
  return (
    <span
      data-slot="breadcrumb-page"
      role="link"
      aria-disabled="true"
      aria-current="page"
      className={cn("font-normal text-foreground", cn(className, legacyClass))}
      {...props}
    />
  )
}

function BreadcrumbSeparatorImpl({
  children,
  className,
  class: legacyClass,
  ...props
}: (React.ComponentProps<"li"> & { class?: string })) {
  return (
    <li
      data-slot="breadcrumb-separator"
      role="presentation"
      aria-hidden="true"
      className={cn("[&>svg]:size-3.5", cn(className, legacyClass))}
      {...props}
    >
      {children ?? <ChevronRight />}
    </li>
  )
}

function BreadcrumbEllipsisImpl({
  className,
  class: legacyClass,
  ...props
}: (React.ComponentProps<"span"> & { class?: string })) {
  return (
    <span
      data-slot="breadcrumb-ellipsis"
      role="presentation"
      aria-hidden="true"
      className={cn("flex size-9 items-center justify-center", cn(className, legacyClass))}
      {...props}
    >
      <MoreHorizontal className="size-4" />
      <span className="sr-only">More</span>
    </span>
  )
}

const Breadcrumb = withRef(BreadcrumbImpl)
const BreadcrumbList = withRef(BreadcrumbListImpl)
const BreadcrumbItem = withRef(BreadcrumbItemImpl)
const BreadcrumbLink = withRef(BreadcrumbLinkImpl)
const BreadcrumbPage = withRef(BreadcrumbPageImpl)
const BreadcrumbSeparator = withRef(BreadcrumbSeparatorImpl)
const BreadcrumbEllipsis = withRef(BreadcrumbEllipsisImpl)

export {
  Breadcrumb,
  BreadcrumbList,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbPage,
  BreadcrumbSeparator,
  BreadcrumbEllipsis,
}
