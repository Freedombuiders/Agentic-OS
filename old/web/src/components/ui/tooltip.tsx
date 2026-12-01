// Source: https://ui.shadcn.com/r/styles/new-york-v4/tooltip.json
// Local adaptations: Preact ref/class compatibility, Lucide Preact, project imports and design sizing.
import { withRef } from "./compat"
"use client"

import * as React from "react"
import { cn } from "@/lib/utils"
import { Tooltip as TooltipPrimitive } from "radix-ui"

function TooltipProviderImpl({
  delayDuration = 0,
  ...props
}: (React.ComponentProps<typeof TooltipPrimitive.Provider> & { class?: string })) {
  return (
    <TooltipPrimitive.Provider
      data-slot="tooltip-provider"
      delayDuration={delayDuration}
      {...props}
    />
  )
}

function TooltipImpl({
  ...props
}: (React.ComponentProps<typeof TooltipPrimitive.Root> & { class?: string })) {
  return <TooltipPrimitive.Root data-slot="tooltip" {...props} />
}

function TooltipTriggerImpl({
  ...props
}: (React.ComponentProps<typeof TooltipPrimitive.Trigger> & { class?: string })) {
  return <TooltipPrimitive.Trigger data-slot="tooltip-trigger" {...props} />
}

function TooltipContentImpl({
  className,
  class: legacyClass,
  sideOffset = 0,
  children,
  ...props
}: (React.ComponentProps<typeof TooltipPrimitive.Content> & { class?: string })) {
  return (
    <TooltipPrimitive.Portal>
      <TooltipPrimitive.Content
        data-slot="tooltip-content"
        sideOffset={sideOffset}
        className={cn(
          "z-50 w-fit origin-(--radix-tooltip-content-transform-origin) animate-in rounded-md bg-foreground px-3 py-1.5 text-xs text-balance text-background fade-in-0 zoom-in-95 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95",
          cn(className, legacyClass)
        )}
        {...props}
      >
        {children}
        <TooltipPrimitive.Arrow className="z-50 size-2.5 translate-y-[calc(-50%_-_2px)] rotate-45 rounded-[2px] bg-foreground fill-foreground" />
      </TooltipPrimitive.Content>
    </TooltipPrimitive.Portal>
  )
}

const Tooltip = withRef(TooltipImpl)
const TooltipTrigger = withRef(TooltipTriggerImpl)
const TooltipContent = withRef(TooltipContentImpl)
const TooltipProvider = withRef(TooltipProviderImpl)

export { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider }
