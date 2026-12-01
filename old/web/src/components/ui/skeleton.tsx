// Source: https://ui.shadcn.com/r/styles/new-york-v4/skeleton.json
// Local adaptations: Preact ref/class compatibility, Lucide Preact, project imports and design sizing.
import { withRef } from "./compat"
import { cn } from "@/lib/utils"

function SkeletonImpl({ className, class: legacyClass, ...props }: (React.ComponentProps<"div"> & { class?: string })) {
  return (
    <div
      data-slot="skeleton"
      className={cn("animate-pulse rounded-md bg-accent", cn(className, legacyClass))}
      {...props}
    />
  )
}

const Skeleton = withRef(SkeletonImpl)

export { Skeleton }
