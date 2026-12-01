// Source: https://ui.shadcn.com/r/styles/new-york-v4/progress.json
// Local adaptations: Preact ref/class compatibility, Lucide Preact, project imports and design sizing.
import { withRef } from "./compat"
"use client"

import * as React from "react"
import { cn } from "@/lib/utils"
import { Progress as ProgressPrimitive } from "radix-ui"

function ProgressImpl({
  className,
  class: legacyClass,
  value,
  ...props
}: (React.ComponentProps<typeof ProgressPrimitive.Root> & { class?: string })) {
  return (
    <ProgressPrimitive.Root
      data-slot="progress"
      className={cn(
        "relative h-2 w-full overflow-hidden rounded-full bg-primary/20",
        cn(className, legacyClass)
      )}
      {...props}
    >
      <ProgressPrimitive.Indicator
        data-slot="progress-indicator"
        className="h-full w-full flex-1 bg-primary transition-all"
        style={{ transform: `translateX(-${100 - (value || 0)}%)` }}
      />
    </ProgressPrimitive.Root>
  )
}

const Progress = withRef(ProgressImpl)

export { Progress }
