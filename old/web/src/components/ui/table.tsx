// Source: https://ui.shadcn.com/r/styles/new-york-v4/table.json
// Local adaptations: Preact ref/class compatibility, Lucide Preact, project imports and design sizing.
import { withRef } from "./compat"
"use client"

import * as React from "react"
import { cn } from "@/lib/utils"

function TableImpl({ className, class: legacyClass, ...props }: (React.ComponentProps<"table"> & { class?: string })) {
  return (
    <div
      data-slot="table-container"
      className="relative w-full overflow-x-auto"
    >
      <table
        data-slot="table"
        className={cn("w-full caption-bottom text-sm", cn(className, legacyClass))}
        {...props}
      />
    </div>
  )
}

function TableHeaderImpl({ className, class: legacyClass, ...props }: (React.ComponentProps<"thead"> & { class?: string })) {
  return (
    <thead
      data-slot="table-header"
      className={cn("[&_tr]:border-b", cn(className, legacyClass))}
      {...props}
    />
  )
}

function TableBodyImpl({ className, class: legacyClass, ...props }: (React.ComponentProps<"tbody"> & { class?: string })) {
  return (
    <tbody
      data-slot="table-body"
      className={cn("[&_tr:last-child]:border-0", cn(className, legacyClass))}
      {...props}
    />
  )
}

function TableFooterImpl({ className, class: legacyClass, ...props }: (React.ComponentProps<"tfoot"> & { class?: string })) {
  return (
    <tfoot
      data-slot="table-footer"
      className={cn(
        "border-t bg-muted/50 font-medium [&>tr]:last:border-b-0",
        cn(className, legacyClass)
      )}
      {...props}
    />
  )
}

function TableRowImpl({ className, class: legacyClass, ...props }: (React.ComponentProps<"tr"> & { class?: string })) {
  return (
    <tr
      data-slot="table-row"
      className={cn(
        "border-b transition-colors hover:bg-muted/50 has-aria-expanded:bg-muted/50 data-[state=selected]:bg-muted",
        cn(className, legacyClass)
      )}
      {...props}
    />
  )
}

function TableHeadImpl({ className, class: legacyClass, ...props }: (React.ComponentProps<"th"> & { class?: string })) {
  return (
    <th
      data-slot="table-head"
      className={cn(
        "h-10 px-2 text-left align-middle font-medium whitespace-nowrap text-foreground [&:has([role=checkbox])]:pr-0 [&>[role=checkbox]]:translate-y-[2px]",
        cn(className, legacyClass)
      )}
      {...props}
    />
  )
}

function TableCellImpl({ className, class: legacyClass, ...props }: (React.ComponentProps<"td"> & { class?: string })) {
  return (
    <td
      data-slot="table-cell"
      className={cn(
        "p-2 align-middle whitespace-nowrap [&:has([role=checkbox])]:pr-0 [&>[role=checkbox]]:translate-y-[2px]",
        cn(className, legacyClass)
      )}
      {...props}
    />
  )
}

function TableCaptionImpl({
  className,
  class: legacyClass,
  ...props
}: (React.ComponentProps<"caption"> & { class?: string })) {
  return (
    <caption
      data-slot="table-caption"
      className={cn("mt-4 text-sm text-muted-foreground", cn(className, legacyClass))}
      {...props}
    />
  )
}

const Table = withRef(TableImpl)
const TableHeader = withRef(TableHeaderImpl)
const TableBody = withRef(TableBodyImpl)
const TableFooter = withRef(TableFooterImpl)
const TableHead = withRef(TableHeadImpl)
const TableRow = withRef(TableRowImpl)
const TableCell = withRef(TableCellImpl)
const TableCaption = withRef(TableCaptionImpl)

export {
  Table,
  TableHeader,
  TableBody,
  TableFooter,
  TableHead,
  TableRow,
  TableCell,
  TableCaption,
}
