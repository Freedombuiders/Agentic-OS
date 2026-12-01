// Source: https://ui.shadcn.com/r/styles/new-york-v4/avatar.json
// Local adaptations: Preact ref/class compatibility, Lucide Preact, project imports and design sizing.
import { withRef } from "./compat"
"use client"

import * as React from "react"
import { cn } from "@/lib/utils"
import { Avatar as AvatarPrimitive } from "radix-ui"

function AvatarImpl({
  className,
  class: legacyClass,
  size = "default",
  ...props
}: (React.ComponentProps<typeof AvatarPrimitive.Root> & { class?: string }) & {
  size?: "default" | "sm" | "lg"
}) {
  return (
    <AvatarPrimitive.Root
      data-slot="avatar"
      data-size={size}
      className={cn(
        "group/avatar relative flex size-8 shrink-0 overflow-hidden rounded-full select-none data-[size=lg]:size-10 data-[size=sm]:size-6",
        cn(className, legacyClass)
      )}
      {...props}
    />
  )
}

function AvatarImageImpl({
  className,
  class: legacyClass,
  ...props
}: (React.ComponentProps<typeof AvatarPrimitive.Image> & { class?: string })) {
  return (
    <AvatarPrimitive.Image
      data-slot="avatar-image"
      className={cn("aspect-square size-full", cn(className, legacyClass))}
      {...props}
    />
  )
}

function AvatarFallbackImpl({
  className,
  class: legacyClass,
  ...props
}: (React.ComponentProps<typeof AvatarPrimitive.Fallback> & { class?: string })) {
  return (
    <AvatarPrimitive.Fallback
      data-slot="avatar-fallback"
      className={cn(
        "flex size-full items-center justify-center rounded-full bg-muted text-sm text-muted-foreground group-data-[size=sm]/avatar:text-xs",
        cn(className, legacyClass)
      )}
      {...props}
    />
  )
}

function AvatarBadgeImpl({ className, class: legacyClass, ...props }: (React.ComponentProps<"span"> & { class?: string })) {
  return (
    <span
      data-slot="avatar-badge"
      className={cn(
        "absolute right-0 bottom-0 z-10 inline-flex items-center justify-center rounded-full bg-primary text-primary-foreground ring-2 ring-background select-none",
        "group-data-[size=sm]/avatar:size-2 group-data-[size=sm]/avatar:[&>svg]:hidden",
        "group-data-[size=default]/avatar:size-2.5 group-data-[size=default]/avatar:[&>svg]:size-2",
        "group-data-[size=lg]/avatar:size-3 group-data-[size=lg]/avatar:[&>svg]:size-2",
        cn(className, legacyClass)
      )}
      {...props}
    />
  )
}

function AvatarGroupImpl({ className, class: legacyClass, ...props }: (React.ComponentProps<"div"> & { class?: string })) {
  return (
    <div
      data-slot="avatar-group"
      className={cn(
        "group/avatar-group flex -space-x-2 *:data-[slot=avatar]:ring-2 *:data-[slot=avatar]:ring-background",
        cn(className, legacyClass)
      )}
      {...props}
    />
  )
}

function AvatarGroupCountImpl({
  className,
  class: legacyClass,
  ...props
}: (React.ComponentProps<"div"> & { class?: string })) {
  return (
    <div
      data-slot="avatar-group-count"
      className={cn(
        "relative flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-sm text-muted-foreground ring-2 ring-background group-has-data-[size=lg]/avatar-group:size-10 group-has-data-[size=sm]/avatar-group:size-6 [&>svg]:size-4 group-has-data-[size=lg]/avatar-group:[&>svg]:size-5 group-has-data-[size=sm]/avatar-group:[&>svg]:size-3",
        cn(className, legacyClass)
      )}
      {...props}
    />
  )
}

const Avatar = withRef(AvatarImpl)
const AvatarImage = withRef(AvatarImageImpl)
const AvatarFallback = withRef(AvatarFallbackImpl)
const AvatarBadge = withRef(AvatarBadgeImpl)
const AvatarGroup = withRef(AvatarGroupImpl)
const AvatarGroupCount = withRef(AvatarGroupCountImpl)

export {
  Avatar,
  AvatarImage,
  AvatarFallback,
  AvatarBadge,
  AvatarGroup,
  AvatarGroupCount,
}
