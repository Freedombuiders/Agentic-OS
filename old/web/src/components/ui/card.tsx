// Source: https://ui.shadcn.com/r/styles/new-york-v4/card.json
// Local adaptations: Preact ref/class compatibility, Lucide Preact, project imports and design sizing.
import { withRef } from "./compat"
import * as React from "react"
import { cn } from "@/lib/utils"

function CardImpl({ className, class: legacyClass, ...props }: (React.ComponentProps<"div"> & { class?: string })) {
  return (
    <div
      data-slot="card"
      className={cn(
        "flex flex-col gap-6 rounded-xl border bg-card py-6 text-card-foreground shadow-sm",
        cn(className, legacyClass)
      )}
      {...props}
    />
  )
}

function CardHeaderImpl({ className, class: legacyClass, ...props }: (React.ComponentProps<"div"> & { class?: string })) {
  return (
    <div
      data-slot="card-header"
      className={cn(
        "@container/card-header grid auto-rows-min grid-rows-[auto_auto] items-start gap-2 px-6 has-data-[slot=card-action]:grid-cols-[1fr_auto] [.border-b]:pb-6",
        cn(className, legacyClass)
      )}
      {...props}
    />
  )
}

function CardTitleImpl({ className, class: legacyClass, ...props }: (React.ComponentProps<"div"> & { class?: string })) {
  return (
    <div
      data-slot="card-title"
      className={cn("leading-none font-semibold", cn(className, legacyClass))}
      {...props}
    />
  )
}

function CardDescriptionImpl({ className, class: legacyClass, ...props }: (React.ComponentProps<"div"> & { class?: string })) {
  return (
    <div
      data-slot="card-description"
      className={cn("text-sm text-muted-foreground", cn(className, legacyClass))}
      {...props}
    />
  )
}

function CardActionImpl({ className, class: legacyClass, ...props }: (React.ComponentProps<"div"> & { class?: string })) {
  return (
    <div
      data-slot="card-action"
      className={cn(
        "col-start-2 row-span-2 row-start-1 self-start justify-self-end",
        cn(className, legacyClass)
      )}
      {...props}
    />
  )
}

function CardContentImpl({ className, class: legacyClass, ...props }: (React.ComponentProps<"div"> & { class?: string })) {
  return (
    <div
      data-slot="card-content"
      className={cn("px-6", cn(className, legacyClass))}
      {...props}
    />
  )
}

function CardFooterImpl({ className, class: legacyClass, ...props }: (React.ComponentProps<"div"> & { class?: string })) {
  return (
    <div
      data-slot="card-footer"
      className={cn("flex items-center px-6 [.border-t]:pt-6", cn(className, legacyClass))}
      {...props}
    />
  )
}

const Card = withRef(CardImpl)
const CardHeader = withRef(CardHeaderImpl)
const CardFooter = withRef(CardFooterImpl)
const CardTitle = withRef(CardTitleImpl)
const CardAction = withRef(CardActionImpl)
const CardDescription = withRef(CardDescriptionImpl)
const CardContent = withRef(CardContentImpl)

export {
  Card,
  CardHeader,
  CardFooter,
  CardTitle,
  CardAction,
  CardDescription,
  CardContent,
}
