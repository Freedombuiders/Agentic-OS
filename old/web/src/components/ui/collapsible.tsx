// Source: https://ui.shadcn.com/r/styles/new-york-v4/collapsible.json
// Local adaptations: Preact ref/class compatibility, Lucide Preact, project imports and design sizing.
import { withRef } from "./compat"
"use client"

import { Collapsible as CollapsiblePrimitive } from "radix-ui"

function CollapsibleImpl({
  ...props
}: (React.ComponentProps<typeof CollapsiblePrimitive.Root> & { class?: string })) {
  return <CollapsiblePrimitive.Root data-slot="collapsible" {...props} />
}

function CollapsibleTriggerImpl({
  ...props
}: (React.ComponentProps<typeof CollapsiblePrimitive.CollapsibleTrigger> & { class?: string })) {
  return (
    <CollapsiblePrimitive.CollapsibleTrigger
      data-slot="collapsible-trigger"
      {...props}
    />
  )
}

function CollapsibleContentImpl({
  ...props
}: (React.ComponentProps<typeof CollapsiblePrimitive.CollapsibleContent> & { class?: string })) {
  return (
    <CollapsiblePrimitive.CollapsibleContent
      data-slot="collapsible-content"
      {...props}
    />
  )
}

const Collapsible = withRef(CollapsibleImpl)
const CollapsibleTrigger = withRef(CollapsibleTriggerImpl)
const CollapsibleContent = withRef(CollapsibleContentImpl)

export { Collapsible, CollapsibleTrigger, CollapsibleContent }
