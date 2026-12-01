// Source: https://ui.shadcn.com/r/styles/new-york-v4/textarea.json
// Local adaptations: Preact ref/class compatibility, Lucide Preact, project imports and design sizing.
import { withRef } from "./compat"
import * as React from "react"
import { cn } from "@/lib/utils"

function TextareaImpl({ className, class: legacyClass, ...props }: (React.ComponentProps<"textarea"> & { class?: string })) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        "flex field-sizing-content min-h-16 w-full rounded-md border border-input bg-transparent px-3 py-2 text-base shadow-xs transition-[color,box-shadow] outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 md:text-sm dark:bg-input/30 dark:aria-invalid:ring-destructive/40",
        cn(className, legacyClass)
      )}
      {...props}
    />
  )
}

const Textarea = withRef(TextareaImpl)

export { Textarea }
