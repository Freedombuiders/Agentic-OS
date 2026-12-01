// Source: https://ui.shadcn.com/r/styles/new-york-v4/sheet.json
// Local adaptations: Preact ref/class compatibility, Lucide Preact, project imports and design sizing.
import { withRef } from "./compat"
"use client"

import * as React from "react"
import { cn } from "@/lib/utils"
import { XIcon } from "lucide-preact"
import { Dialog as SheetPrimitive } from "radix-ui"

function SheetImpl({ ...props }: (React.ComponentProps<typeof SheetPrimitive.Root> & { class?: string })) {
  return <SheetPrimitive.Root data-slot="sheet" {...props} />
}

function SheetTriggerImpl({
  ...props
}: (React.ComponentProps<typeof SheetPrimitive.Trigger> & { class?: string })) {
  return <SheetPrimitive.Trigger data-slot="sheet-trigger" {...props} />
}

function SheetCloseImpl({
  ...props
}: (React.ComponentProps<typeof SheetPrimitive.Close> & { class?: string })) {
  return <SheetPrimitive.Close data-slot="sheet-close" {...props} />
}

function SheetPortal({
  ...props
}: (React.ComponentProps<typeof SheetPrimitive.Portal> & { class?: string })) {
  return <SheetPrimitive.Portal data-slot="sheet-portal" {...props} />
}

function SheetOverlay({
  className,
  class: legacyClass,
  ...props
}: (React.ComponentProps<typeof SheetPrimitive.Overlay> & { class?: string })) {
  return (
    <SheetPrimitive.Overlay
      data-slot="sheet-overlay"
      className={cn(
        "fixed inset-0 z-50 bg-black/50 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0",
        cn(className, legacyClass)
      )}
      {...props}
    />
  )
}

function SheetContentImpl({
  className,
  class: legacyClass,
  children,
  side = "right",
  showCloseButton = true,
  ...props
}: (React.ComponentProps<typeof SheetPrimitive.Content> & { class?: string }) & {
  side?: "top" | "right" | "bottom" | "left"
  showCloseButton?: boolean
}) {
  return (
    <SheetPortal>
      <SheetOverlay />
      <SheetPrimitive.Content
        data-slot="sheet-content"
        className={cn(
          "fixed z-50 flex flex-col gap-4 bg-background shadow-lg transition ease-in-out data-[state=closed]:animate-out data-[state=closed]:duration-300 data-[state=open]:animate-in data-[state=open]:duration-500",
          side === "right" &&
            "inset-y-0 right-0 h-full w-3/4 border-l data-[state=closed]:slide-out-to-right data-[state=open]:slide-in-from-right sm:max-w-sm",
          side === "left" &&
            "inset-y-0 left-0 h-full w-3/4 border-r data-[state=closed]:slide-out-to-left data-[state=open]:slide-in-from-left sm:max-w-sm",
          side === "top" &&
            "inset-x-0 top-0 h-auto border-b data-[state=closed]:slide-out-to-top data-[state=open]:slide-in-from-top",
          side === "bottom" &&
            "inset-x-0 bottom-0 h-auto border-t data-[state=closed]:slide-out-to-bottom data-[state=open]:slide-in-from-bottom",
          cn(className, legacyClass)
        )}
        {...props}
      >
        {children}
        {showCloseButton && (
          <SheetPrimitive.Close className="absolute top-4 right-4 rounded-xs opacity-70 ring-offset-background transition-opacity hover:opacity-100 focus:ring-2 focus:ring-ring focus:ring-offset-2 focus:outline-hidden disabled:pointer-events-none data-[state=open]:bg-secondary">
            <XIcon className="size-4" />
            <span className="sr-only">Close</span>
          </SheetPrimitive.Close>
        )}
      </SheetPrimitive.Content>
    </SheetPortal>
  )
}

function SheetHeaderImpl({ className, class: legacyClass, ...props }: (React.ComponentProps<"div"> & { class?: string })) {
  return (
    <div
      data-slot="sheet-header"
      className={cn("flex flex-col gap-1.5 p-4", cn(className, legacyClass))}
      {...props}
    />
  )
}

function SheetFooterImpl({ className, class: legacyClass, ...props }: (React.ComponentProps<"div"> & { class?: string })) {
  return (
    <div
      data-slot="sheet-footer"
      className={cn("mt-auto flex flex-col gap-2 p-4", cn(className, legacyClass))}
      {...props}
    />
  )
}

function SheetTitleImpl({
  className,
  class: legacyClass,
  ...props
}: (React.ComponentProps<typeof SheetPrimitive.Title> & { class?: string })) {
  return (
    <SheetPrimitive.Title
      data-slot="sheet-title"
      className={cn("font-semibold text-foreground", cn(className, legacyClass))}
      {...props}
    />
  )
}

function SheetDescriptionImpl({
  className,
  class: legacyClass,
  ...props
}: (React.ComponentProps<typeof SheetPrimitive.Description> & { class?: string })) {
  return (
    <SheetPrimitive.Description
      data-slot="sheet-description"
      className={cn("text-sm text-muted-foreground", cn(className, legacyClass))}
      {...props}
    />
  )
}

const Sheet = withRef(SheetImpl)
const SheetTrigger = withRef(SheetTriggerImpl)
const SheetClose = withRef(SheetCloseImpl)
const SheetContent = withRef(SheetContentImpl)
const SheetHeader = withRef(SheetHeaderImpl)
const SheetFooter = withRef(SheetFooterImpl)
const SheetTitle = withRef(SheetTitleImpl)
const SheetDescription = withRef(SheetDescriptionImpl)

export {
  Sheet,
  SheetTrigger,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetFooter,
  SheetTitle,
  SheetDescription,
}
