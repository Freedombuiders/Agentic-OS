// Source: https://ui.shadcn.com/r/styles/new-york-v4/separator.json
// Local adaptations: Preact ref/class compatibility, Lucide Preact, project imports and design sizing.
import { withRef } from "./compat"
"use client"

import * as React from "react"
import { cn } from "@/lib/utils"
import { Separator as SeparatorPrimitive } from "radix-ui"

function SeparatorImpl({
  className,
  class: legacyClass,
  orientation = "horizontal",
  decorative = true,
  ...props
}: (React.ComponentProps<typeof SeparatorPrimitive.Root> & { class?: string })) {
  return (
    <SeparatorPrimitive.Root
      data-slot="separator"
      decorative={decorative}
      orientation={orientation}
      className={cn(
        "shrink-0 bg-border data-[orientation=horizontal]:h-px data-[orientation=horizontal]:w-full data-[orientation=vertical]:h-full data-[orientation=vertical]:w-px",
        cn(className, legacyClass)
      )}
      {...props}
    />
  )
}

const Separator = withRef(SeparatorImpl)

export { Separator }
