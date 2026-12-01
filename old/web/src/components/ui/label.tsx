// Source: https://ui.shadcn.com/r/styles/new-york-v4/label.json
// Local adaptations: Preact ref/class compatibility, Lucide Preact, project imports and design sizing.
import { withRef } from "./compat"
"use client"

import * as React from "react"
import { cn } from "@/lib/utils"
import { Label as LabelPrimitive } from "radix-ui"

function LabelImpl({
  className,
  class: legacyClass,
  ...props
}: (React.ComponentProps<typeof LabelPrimitive.Root> & { class?: string })) {
  return (
    <LabelPrimitive.Root
      data-slot="label"
      className={cn(
        "flex items-center gap-2 text-sm leading-none font-medium select-none group-data-[disabled=true]:pointer-events-none group-data-[disabled=true]:opacity-50 peer-disabled:cursor-not-allowed peer-disabled:opacity-50",
        cn(className, legacyClass)
      )}
      {...props}
    />
  )
}

const Label = withRef(LabelImpl)

export { Label }
