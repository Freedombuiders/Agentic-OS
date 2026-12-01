// Source: https://ui.shadcn.com/r/styles/new-york-v4/scroll-area.json
// Local adaptations: Preact ref/class compatibility, Lucide Preact, project imports and design sizing.
import { withRef } from "./compat"
"use client"

import * as React from "react"
import { cn } from "@/lib/utils"
import { ScrollArea as ScrollAreaPrimitive } from "radix-ui"

function ScrollAreaImpl({
  className,
  class: legacyClass,
  children,
  ...props
}: (React.ComponentProps<typeof ScrollAreaPrimitive.Root> & { class?: string })) {
  return (
    <ScrollAreaPrimitive.Root
      data-slot="scroll-area"
      className={cn("relative", cn(className, legacyClass))}
      {...props}
    >
      <ScrollAreaPrimitive.Viewport
        data-slot="scroll-area-viewport"
        className="size-full rounded-[inherit] transition-[color,box-shadow] outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-1"
      >
        {children}
      </ScrollAreaPrimitive.Viewport>
      <ScrollBar />
      <ScrollAreaPrimitive.Corner />
    </ScrollAreaPrimitive.Root>
  )
}

function ScrollBarImpl({
  className,
  class: legacyClass,
  orientation = "vertical",
  ...props
}: (React.ComponentProps<typeof ScrollAreaPrimitive.ScrollAreaScrollbar> & { class?: string })) {
  return (
    <ScrollAreaPrimitive.ScrollAreaScrollbar
      data-slot="scroll-area-scrollbar"
      orientation={orientation}
      className={cn(
        "flex touch-none p-px transition-colors select-none",
        orientation === "vertical" &&
          "h-full w-2.5 border-l border-l-transparent",
        orientation === "horizontal" &&
          "h-2.5 flex-col border-t border-t-transparent",
        cn(className, legacyClass)
      )}
      {...props}
    >
      <ScrollAreaPrimitive.ScrollAreaThumb
        data-slot="scroll-area-thumb"
        className="relative flex-1 rounded-full bg-border"
      />
    </ScrollAreaPrimitive.ScrollAreaScrollbar>
  )
}

const ScrollArea = withRef(ScrollAreaImpl)
const ScrollBar = withRef(ScrollBarImpl)

export { ScrollArea, ScrollBar }
