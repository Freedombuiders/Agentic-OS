// Source: https://ui.shadcn.com/r/styles/new-york-v4/dropdown-menu.json
// Local adaptations: Preact ref/class compatibility, Lucide Preact, project imports and design sizing.
import { withRef } from "./compat"
"use client"

import * as React from "react"
import { cn } from "@/lib/utils"
import { CheckIcon, ChevronRightIcon, CircleIcon } from "lucide-preact"
import { DropdownMenu as DropdownMenuPrimitive } from "radix-ui"

function DropdownMenuImpl({
  ...props
}: (React.ComponentProps<typeof DropdownMenuPrimitive.Root> & { class?: string })) {
  return <DropdownMenuPrimitive.Root data-slot="dropdown-menu" {...props} />
}

function DropdownMenuPortalImpl({
  ...props
}: (React.ComponentProps<typeof DropdownMenuPrimitive.Portal> & { class?: string })) {
  return (
    <DropdownMenuPrimitive.Portal data-slot="dropdown-menu-portal" {...props} />
  )
}

function DropdownMenuTriggerImpl({
  ...props
}: (React.ComponentProps<typeof DropdownMenuPrimitive.Trigger> & { class?: string })) {
  return (
    <DropdownMenuPrimitive.Trigger
      data-slot="dropdown-menu-trigger"
      {...props}
    />
  )
}

function DropdownMenuContentImpl({
  className,
  class: legacyClass,
  sideOffset = 4,
  ...props
}: (React.ComponentProps<typeof DropdownMenuPrimitive.Content> & { class?: string })) {
  return (
    <DropdownMenuPrimitive.Portal>
      <DropdownMenuPrimitive.Content
        data-slot="dropdown-menu-content"
        sideOffset={sideOffset}
        className={cn(
          "z-50 max-h-(--radix-dropdown-menu-content-available-height) min-w-[8rem] origin-(--radix-dropdown-menu-content-transform-origin) overflow-x-hidden overflow-y-auto rounded-md border bg-popover p-1 text-popover-foreground shadow-md data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95",
          cn(className, legacyClass)
        )}
        {...props}
      />
    </DropdownMenuPrimitive.Portal>
  )
}

function DropdownMenuGroupImpl({
  ...props
}: (React.ComponentProps<typeof DropdownMenuPrimitive.Group> & { class?: string })) {
  return (
    <DropdownMenuPrimitive.Group data-slot="dropdown-menu-group" {...props} />
  )
}

function DropdownMenuItemImpl({
  className,
  class: legacyClass,
  inset,
  variant = "default",
  ...props
}: (React.ComponentProps<typeof DropdownMenuPrimitive.Item> & { class?: string }) & {
  inset?: boolean
  variant?: "default" | "destructive"
}) {
  return (
    <DropdownMenuPrimitive.Item
      data-slot="dropdown-menu-item"
      data-inset={inset}
      data-variant={variant}
      className={cn(
        "relative flex cursor-default items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-hidden select-none focus:bg-accent focus:text-accent-foreground data-[disabled]:pointer-events-none data-[disabled]:opacity-50 data-[inset]:pl-8 data-[variant=destructive]:text-destructive data-[variant=destructive]:focus:bg-destructive/10 data-[variant=destructive]:focus:text-destructive dark:data-[variant=destructive]:focus:bg-destructive/20 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4 [&_svg:not([class*='text-'])]:text-muted-foreground data-[variant=destructive]:*:[svg]:text-destructive!",
        cn(className, legacyClass)
      )}
      {...props}
    />
  )
}

function DropdownMenuCheckboxItemImpl({
  className,
  class: legacyClass,
  children,
  checked,
  ...props
}: (React.ComponentProps<typeof DropdownMenuPrimitive.CheckboxItem> & { class?: string })) {
  return (
    <DropdownMenuPrimitive.CheckboxItem
      data-slot="dropdown-menu-checkbox-item"
      className={cn(
        "relative flex cursor-default items-center gap-2 rounded-sm py-1.5 pr-2 pl-8 text-sm outline-hidden select-none focus:bg-accent focus:text-accent-foreground data-[disabled]:pointer-events-none data-[disabled]:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        cn(className, legacyClass)
      )}
      checked={checked}
      {...props}
    >
      <span className="pointer-events-none absolute left-2 flex size-3.5 items-center justify-center">
        <DropdownMenuPrimitive.ItemIndicator>
          <CheckIcon className="size-4" />
        </DropdownMenuPrimitive.ItemIndicator>
      </span>
      {children}
    </DropdownMenuPrimitive.CheckboxItem>
  )
}

function DropdownMenuRadioGroupImpl({
  ...props
}: (React.ComponentProps<typeof DropdownMenuPrimitive.RadioGroup> & { class?: string })) {
  return (
    <DropdownMenuPrimitive.RadioGroup
      data-slot="dropdown-menu-radio-group"
      {...props}
    />
  )
}

function DropdownMenuRadioItemImpl({
  className,
  class: legacyClass,
  children,
  ...props
}: (React.ComponentProps<typeof DropdownMenuPrimitive.RadioItem> & { class?: string })) {
  return (
    <DropdownMenuPrimitive.RadioItem
      data-slot="dropdown-menu-radio-item"
      className={cn(
        "relative flex cursor-default items-center gap-2 rounded-sm py-1.5 pr-2 pl-8 text-sm outline-hidden select-none focus:bg-accent focus:text-accent-foreground data-[disabled]:pointer-events-none data-[disabled]:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        cn(className, legacyClass)
      )}
      {...props}
    >
      <span className="pointer-events-none absolute left-2 flex size-3.5 items-center justify-center">
        <DropdownMenuPrimitive.ItemIndicator>
          <CircleIcon className="size-2 fill-current" />
        </DropdownMenuPrimitive.ItemIndicator>
      </span>
      {children}
    </DropdownMenuPrimitive.RadioItem>
  )
}

function DropdownMenuLabelImpl({
  className,
  class: legacyClass,
  inset,
  ...props
}: (React.ComponentProps<typeof DropdownMenuPrimitive.Label> & { class?: string }) & {
  inset?: boolean
}) {
  return (
    <DropdownMenuPrimitive.Label
      data-slot="dropdown-menu-label"
      data-inset={inset}
      className={cn(
        "px-2 py-1.5 text-sm font-medium data-[inset]:pl-8",
        cn(className, legacyClass)
      )}
      {...props}
    />
  )
}

function DropdownMenuSeparatorImpl({
  className,
  class: legacyClass,
  ...props
}: (React.ComponentProps<typeof DropdownMenuPrimitive.Separator> & { class?: string })) {
  return (
    <DropdownMenuPrimitive.Separator
      data-slot="dropdown-menu-separator"
      className={cn("-mx-1 my-1 h-px bg-border", cn(className, legacyClass))}
      {...props}
    />
  )
}

function DropdownMenuShortcutImpl({
  className,
  class: legacyClass,
  ...props
}: (React.ComponentProps<"span"> & { class?: string })) {
  return (
    <span
      data-slot="dropdown-menu-shortcut"
      className={cn(
        "ml-auto text-xs tracking-widest text-muted-foreground",
        cn(className, legacyClass)
      )}
      {...props}
    />
  )
}

function DropdownMenuSubImpl({
  ...props
}: (React.ComponentProps<typeof DropdownMenuPrimitive.Sub> & { class?: string })) {
  return <DropdownMenuPrimitive.Sub data-slot="dropdown-menu-sub" {...props} />
}

function DropdownMenuSubTriggerImpl({
  className,
  class: legacyClass,
  inset,
  children,
  ...props
}: (React.ComponentProps<typeof DropdownMenuPrimitive.SubTrigger> & { class?: string }) & {
  inset?: boolean
}) {
  return (
    <DropdownMenuPrimitive.SubTrigger
      data-slot="dropdown-menu-sub-trigger"
      data-inset={inset}
      className={cn(
        "flex cursor-default items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-hidden select-none focus:bg-accent focus:text-accent-foreground data-[inset]:pl-8 data-[state=open]:bg-accent data-[state=open]:text-accent-foreground [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4 [&_svg:not([class*='text-'])]:text-muted-foreground",
        cn(className, legacyClass)
      )}
      {...props}
    >
      {children}
      <ChevronRightIcon className="ml-auto size-4" />
    </DropdownMenuPrimitive.SubTrigger>
  )
}

function DropdownMenuSubContentImpl({
  className,
  class: legacyClass,
  ...props
}: (React.ComponentProps<typeof DropdownMenuPrimitive.SubContent> & { class?: string })) {
  return (
    <DropdownMenuPrimitive.SubContent
      data-slot="dropdown-menu-sub-content"
      className={cn(
        "z-50 min-w-[8rem] origin-(--radix-dropdown-menu-content-transform-origin) overflow-hidden rounded-md border bg-popover p-1 text-popover-foreground shadow-lg data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95",
        cn(className, legacyClass)
      )}
      {...props}
    />
  )
}

const DropdownMenu = withRef(DropdownMenuImpl)
const DropdownMenuPortal = withRef(DropdownMenuPortalImpl)
const DropdownMenuTrigger = withRef(DropdownMenuTriggerImpl)
const DropdownMenuContent = withRef(DropdownMenuContentImpl)
const DropdownMenuGroup = withRef(DropdownMenuGroupImpl)
const DropdownMenuLabel = withRef(DropdownMenuLabelImpl)
const DropdownMenuItem = withRef(DropdownMenuItemImpl)
const DropdownMenuCheckboxItem = withRef(DropdownMenuCheckboxItemImpl)
const DropdownMenuRadioGroup = withRef(DropdownMenuRadioGroupImpl)
const DropdownMenuRadioItem = withRef(DropdownMenuRadioItemImpl)
const DropdownMenuSeparator = withRef(DropdownMenuSeparatorImpl)
const DropdownMenuShortcut = withRef(DropdownMenuShortcutImpl)
const DropdownMenuSub = withRef(DropdownMenuSubImpl)
const DropdownMenuSubTrigger = withRef(DropdownMenuSubTriggerImpl)
const DropdownMenuSubContent = withRef(DropdownMenuSubContentImpl)

export {
  DropdownMenu,
  DropdownMenuPortal,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuItem,
  DropdownMenuCheckboxItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubTrigger,
  DropdownMenuSubContent,
}
