// Source: https://ui.shadcn.com/r/styles/new-york-v4/popover.json
// Local adaptations: Preact ref/class compatibility, Lucide Preact, project imports and design sizing.
import { withRef } from "./compat"
"use client"

import * as React from "react"
import { cn } from "@/lib/utils"
import { Popover as PopoverPrimitive } from "radix-ui"

function PopoverImpl({
  ...props
}: (React.ComponentProps<typeof PopoverPrimitive.Root> & { class?: string })) {
  return <PopoverPrimitive.Root data-slot="popover" {...props} />
}

function PopoverTriggerImpl({
  ...props
}: (React.ComponentProps<typeof PopoverPrimitive.Trigger> & { class?: string })) {
  return <PopoverPrimitive.Trigger data-slot="popover-trigger" {...props} />
}

function PopoverContentImpl({
  className,
  class: legacyClass,
  align = "center",
  sideOffset = 4,
  ...props
}: (React.ComponentProps<typeof PopoverPrimitive.Content> & { class?: string })) {
  return (
    <PopoverPrimitive.Portal>
      <PopoverPrimitive.Content
        data-slot="popover-content"
        align={align}
        sideOffset={sideOffset}
        className={cn(
          "z-50 w-72 origin-(--radix-popover-content-transform-origin) rounded-md border bg-popover p-4 text-popover-foreground shadow-md outline-hidden data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95",
          cn(className, legacyClass)
        )}
        {...props}
      />
    </PopoverPrimitive.Portal>
  )
}

function PopoverAnchorImpl({
  ...props
}: (React.ComponentProps<typeof PopoverPrimitive.Anchor> & { class?: string })) {
  return <PopoverPrimitive.Anchor data-slot="popover-anchor" {...props} />
}

function PopoverHeaderImpl({ className, class: legacyClass, ...props }: (React.ComponentProps<"div"> & { class?: string })) {
  return (
    <div
      data-slot="popover-header"
      className={cn("flex flex-col gap-1 text-sm", cn(className, legacyClass))}
      {...props}
    />
  )
}

function PopoverTitleImpl({ className, class: legacyClass, ...props }: (React.ComponentProps<"h2"> & { class?: string })) {
  return (
    <div
      data-slot="popover-title"
      className={cn("font-medium", cn(className, legacyClass))}
      {...props}
    />
  )
}

function PopoverDescriptionImpl({
  className,
  class: legacyClass,
  ...props
}: (React.ComponentProps<"p"> & { class?: string })) {
  return (
    <p
      data-slot="popover-description"
      className={cn("text-muted-foreground", cn(className, legacyClass))}
      {...props}
    />
  )
}

const Popover = withRef(PopoverImpl)
const PopoverTrigger = withRef(PopoverTriggerImpl)
const PopoverContent = withRef(PopoverContentImpl)
const PopoverAnchor = withRef(PopoverAnchorImpl)
const PopoverHeader = withRef(PopoverHeaderImpl)
const PopoverTitle = withRef(PopoverTitleImpl)
const PopoverDescription = withRef(PopoverDescriptionImpl)

export {
  Popover,
  PopoverTrigger,
  PopoverContent,
  PopoverAnchor,
  PopoverHeader,
  PopoverTitle,
  PopoverDescription,
}
