// Source: https://ui.shadcn.com/r/styles/new-york-v4/alert-dialog.json
// Local adaptations: Preact ref/class compatibility, Lucide Preact, project imports and design sizing.
import { withRef } from "./compat"
"use client"

import * as React from "react"
import { cn } from "@/lib/utils"
import { AlertDialog as AlertDialogPrimitive } from "radix-ui"

import { Button } from "@/components/ui/button"

function AlertDialogImpl({
  ...props
}: (React.ComponentProps<typeof AlertDialogPrimitive.Root> & { class?: string })) {
  return <AlertDialogPrimitive.Root data-slot="alert-dialog" {...props} />
}

function AlertDialogTriggerImpl({
  ...props
}: (React.ComponentProps<typeof AlertDialogPrimitive.Trigger> & { class?: string })) {
  return (
    <AlertDialogPrimitive.Trigger data-slot="alert-dialog-trigger" {...props} />
  )
}

function AlertDialogPortalImpl({
  ...props
}: (React.ComponentProps<typeof AlertDialogPrimitive.Portal> & { class?: string })) {
  return (
    <AlertDialogPrimitive.Portal data-slot="alert-dialog-portal" {...props} />
  )
}

function AlertDialogOverlayImpl({
  className,
  class: legacyClass,
  ...props
}: (React.ComponentProps<typeof AlertDialogPrimitive.Overlay> & { class?: string })) {
  return (
    <AlertDialogPrimitive.Overlay
      data-slot="alert-dialog-overlay"
      className={cn(
        "fixed inset-0 z-50 bg-black/50 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0",
        cn(className, legacyClass)
      )}
      {...props}
    />
  )
}

function AlertDialogContentImpl({
  className,
  class: legacyClass,
  size = "default",
  ...props
}: (React.ComponentProps<typeof AlertDialogPrimitive.Content> & { class?: string }) & {
  size?: "default" | "sm"
}) {
  return (
    <AlertDialogPortal>
      <AlertDialogOverlay />
      <AlertDialogPrimitive.Content
        data-slot="alert-dialog-content"
        data-size={size}
        className={cn(
          "group/alert-dialog-content fixed top-[50%] left-[50%] z-50 grid w-full max-w-[calc(100%-2rem)] translate-x-[-50%] translate-y-[-50%] gap-4 rounded-lg border bg-background p-6 shadow-lg duration-200 data-[size=sm]:max-w-xs data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 data-[size=default]:sm:max-w-lg",
          cn(className, legacyClass)
        )}
        {...props}
      />
    </AlertDialogPortal>
  )
}

function AlertDialogHeaderImpl({
  className,
  class: legacyClass,
  ...props
}: (React.ComponentProps<"div"> & { class?: string })) {
  return (
    <div
      data-slot="alert-dialog-header"
      className={cn(
        "grid grid-rows-[auto_1fr] place-items-center gap-1.5 text-center has-data-[slot=alert-dialog-media]:grid-rows-[auto_auto_1fr] has-data-[slot=alert-dialog-media]:gap-x-6 sm:group-data-[size=default]/alert-dialog-content:place-items-start sm:group-data-[size=default]/alert-dialog-content:text-left sm:group-data-[size=default]/alert-dialog-content:has-data-[slot=alert-dialog-media]:grid-rows-[auto_1fr]",
        cn(className, legacyClass)
      )}
      {...props}
    />
  )
}

function AlertDialogFooterImpl({
  className,
  class: legacyClass,
  ...props
}: (React.ComponentProps<"div"> & { class?: string })) {
  return (
    <div
      data-slot="alert-dialog-footer"
      className={cn(
        "flex flex-col-reverse gap-2 group-data-[size=sm]/alert-dialog-content:grid group-data-[size=sm]/alert-dialog-content:grid-cols-2 sm:flex-row sm:justify-end",
        cn(className, legacyClass)
      )}
      {...props}
    />
  )
}

function AlertDialogTitleImpl({
  className,
  class: legacyClass,
  ...props
}: (React.ComponentProps<typeof AlertDialogPrimitive.Title> & { class?: string })) {
  return (
    <AlertDialogPrimitive.Title
      data-slot="alert-dialog-title"
      className={cn(
        "text-lg font-semibold sm:group-data-[size=default]/alert-dialog-content:group-has-data-[slot=alert-dialog-media]/alert-dialog-content:col-start-2",
        cn(className, legacyClass)
      )}
      {...props}
    />
  )
}

function AlertDialogDescriptionImpl({
  className,
  class: legacyClass,
  ...props
}: (React.ComponentProps<typeof AlertDialogPrimitive.Description> & { class?: string })) {
  return (
    <AlertDialogPrimitive.Description
      data-slot="alert-dialog-description"
      className={cn("text-sm text-muted-foreground", cn(className, legacyClass))}
      {...props}
    />
  )
}

function AlertDialogMediaImpl({
  className,
  class: legacyClass,
  ...props
}: (React.ComponentProps<"div"> & { class?: string })) {
  return (
    <div
      data-slot="alert-dialog-media"
      className={cn(
        "mb-2 inline-flex size-16 items-center justify-center rounded-md bg-muted sm:group-data-[size=default]/alert-dialog-content:row-span-2 *:[svg:not([class*='size-'])]:size-8",
        cn(className, legacyClass)
      )}
      {...props}
    />
  )
}

function AlertDialogActionImpl({
  className,
  class: legacyClass,
  variant = "default",
  size = "default",
  ...props
}: (React.ComponentProps<typeof AlertDialogPrimitive.Action> & { class?: string }) &
  Pick<(React.ComponentProps<typeof Button> & { class?: string }), "variant" | "size">) {
  return (
    <Button variant={variant} size={size} asChild>
      <AlertDialogPrimitive.Action
        data-slot="alert-dialog-action"
        className={cn(className, legacyClass)}
        {...props}
      />
    </Button>
  )
}

function AlertDialogCancelImpl({
  className,
  class: legacyClass,
  variant = "outline",
  size = "default",
  ...props
}: (React.ComponentProps<typeof AlertDialogPrimitive.Cancel> & { class?: string }) &
  Pick<(React.ComponentProps<typeof Button> & { class?: string }), "variant" | "size">) {
  return (
    <Button variant={variant} size={size} asChild>
      <AlertDialogPrimitive.Cancel
        data-slot="alert-dialog-cancel"
        className={cn(className, legacyClass)}
        {...props}
      />
    </Button>
  )
}

const AlertDialog = withRef(AlertDialogImpl)
const AlertDialogAction = withRef(AlertDialogActionImpl)
const AlertDialogCancel = withRef(AlertDialogCancelImpl)
const AlertDialogContent = withRef(AlertDialogContentImpl)
const AlertDialogDescription = withRef(AlertDialogDescriptionImpl)
const AlertDialogFooter = withRef(AlertDialogFooterImpl)
const AlertDialogHeader = withRef(AlertDialogHeaderImpl)
const AlertDialogMedia = withRef(AlertDialogMediaImpl)
const AlertDialogOverlay = withRef(AlertDialogOverlayImpl)
const AlertDialogPortal = withRef(AlertDialogPortalImpl)
const AlertDialogTitle = withRef(AlertDialogTitleImpl)
const AlertDialogTrigger = withRef(AlertDialogTriggerImpl)

export {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogOverlay,
  AlertDialogPortal,
  AlertDialogTitle,
  AlertDialogTrigger,
}
