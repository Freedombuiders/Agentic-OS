// Source: https://ui.shadcn.com/r/styles/new-york-v4/native-select.json
// Local adaptations: Preact ref/class compatibility, Lucide Preact, project imports and design sizing.
import { withRef } from "./compat"
import * as React from "react"
import { cn } from "@/lib/utils"
import { ChevronDownIcon } from "lucide-preact"

function NativeSelectImpl({
  className,
  class: legacyClass,
  size = "default",
  ...props
}: Omit<(React.ComponentProps<"select"> & { class?: string }), "size"> & { size?: "sm" | "default" }) {
  return (
    <div
      className="group/native-select relative w-fit has-[select:disabled]:opacity-50"
      data-slot="native-select-wrapper"
    >
      <select
        data-slot="native-select"
        data-size={size}
        className={cn(
          "h-10 w-full min-w-0 appearance-none rounded-md border border-input bg-transparent px-3 py-2 pr-9 text-sm shadow-xs transition-[color,box-shadow] outline-none selection:bg-primary selection:text-primary-foreground placeholder:text-muted-foreground disabled:pointer-events-none disabled:cursor-not-allowed data-[size=sm]:h-8 data-[size=sm]:py-1 dark:bg-input/30 dark:hover:bg-input/50",
          "focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50",
          "aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40",
          cn(className, legacyClass)
        )}
        {...props}
      />
      <ChevronDownIcon
        className="pointer-events-none absolute top-1/2 right-3.5 size-4 -translate-y-1/2 text-muted-foreground opacity-50 select-none"
        aria-hidden="true"
        data-slot="native-select-icon"
      />
    </div>
  )
}

function NativeSelectOptionImpl({
  className,
  class: legacyClass,
  ...props
}: (React.ComponentProps<"option"> & { class?: string })) {
  return (
    <option
      data-slot="native-select-option"
      className={cn("bg-[Canvas] text-[CanvasText]", cn(className, legacyClass))}
      {...props}
    />
  )
}

function NativeSelectOptGroupImpl({
  className,
  class: legacyClass,
  ...props
}: (React.ComponentProps<"optgroup"> & { class?: string })) {
  return (
    <optgroup
      data-slot="native-select-optgroup"
      className={cn("bg-[Canvas] text-[CanvasText]", cn(className, legacyClass))}
      {...props}
    />
  )
}

const NativeSelect = withRef(NativeSelectImpl)
const NativeSelectOptGroup = withRef(NativeSelectOptGroupImpl)
const NativeSelectOption = withRef(NativeSelectOptionImpl)

export { NativeSelect, NativeSelectOptGroup, NativeSelectOption }
