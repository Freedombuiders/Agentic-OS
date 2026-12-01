// Source: https://ui.shadcn.com/r/styles/new-york-v4/alert.json
// Local adaptations: Preact ref/class compatibility, Lucide Preact, project imports and design sizing.
import { withRef } from "./compat"
import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/lib/utils"

const alertVariants = cva(
  "relative grid w-full grid-cols-[0_1fr] items-start gap-y-0.5 rounded-lg border px-4 py-3 text-sm has-[>svg]:grid-cols-[calc(var(--spacing)*4)_1fr] has-[>svg]:gap-x-3 [&>svg]:size-4 [&>svg]:translate-y-0.5 [&>svg]:text-current",
  {
    variants: {
      variant: {
        default: "bg-card text-card-foreground",
        destructive:
          "bg-card text-destructive *:data-[slot=alert-description]:text-destructive/90 [&>svg]:text-current",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

function AlertImpl({
  className,
  class: legacyClass,
  variant,
  ...props
}: (React.ComponentProps<"div"> & { class?: string }) & VariantProps<typeof alertVariants>) {
  return (
    <div
      data-slot="alert"
      role="alert"
      className={cn(alertVariants({ variant }), cn(className, legacyClass))}
      {...props}
    />
  )
}

function AlertTitleImpl({ className, class: legacyClass, ...props }: (React.ComponentProps<"div"> & { class?: string })) {
  return (
    <div
      data-slot="alert-title"
      className={cn(
        "col-start-2 line-clamp-1 min-h-4 font-medium tracking-tight",
        cn(className, legacyClass)
      )}
      {...props}
    />
  )
}

function AlertDescriptionImpl({
  className,
  class: legacyClass,
  ...props
}: (React.ComponentProps<"div"> & { class?: string })) {
  return (
    <div
      data-slot="alert-description"
      className={cn(
        "col-start-2 grid justify-items-start gap-1 text-sm text-muted-foreground [&_p]:leading-relaxed",
        cn(className, legacyClass)
      )}
      {...props}
    />
  )
}

const Alert = withRef(AlertImpl)
const AlertTitle = withRef(AlertTitleImpl)
const AlertDescription = withRef(AlertDescriptionImpl)

export { Alert, AlertTitle, AlertDescription }
