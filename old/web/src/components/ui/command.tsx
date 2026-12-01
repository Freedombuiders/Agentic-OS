// Source: https://ui.shadcn.com/r/styles/new-york-v4/command.json
// Local adaptations: Preact ref/class compatibility, Lucide Preact, project imports and design sizing.
import { withRef } from "./compat"
"use client"

import * as React from "react"
import { Command as CommandPrimitive } from "cmdk"
import { cn } from "@/lib/utils"
import { SearchIcon } from "lucide-preact"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

function CommandImpl({
  className,
  class: legacyClass,
  ...props
}: (React.ComponentProps<typeof CommandPrimitive> & { class?: string })) {
  return (
    <CommandPrimitive
      data-slot="command"
      className={cn(
        "flex h-full w-full flex-col overflow-hidden rounded-md bg-popover text-popover-foreground",
        cn(className, legacyClass)
      )}
      {...props}
    />
  )
}

function CommandDialogImpl({
  title = "Command Palette",
  description = "Search for a command to run...",
  children,
  className,
  class: legacyClass,
  showCloseButton = true,
  ...props
}: (React.ComponentProps<typeof Dialog> & { class?: string }) & {
  title?: string
  description?: string
  className?: string
  showCloseButton?: boolean
}) {
  return (
    <Dialog {...props}>
      <DialogHeader className="sr-only">
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{description}</DialogDescription>
      </DialogHeader>
      <DialogContent
        className={cn("overflow-hidden p-0", cn(className, legacyClass))}
        showCloseButton={showCloseButton}
      >
        <Command className="**:data-[slot=command-input-wrapper]:h-12 [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-muted-foreground [&_[cmdk-group]]:px-2 [&_[cmdk-group]:not([hidden])_~[cmdk-group]]:pt-0 [&_[cmdk-input-wrapper]_svg]:h-5 [&_[cmdk-input-wrapper]_svg]:w-5 [&_[cmdk-input]]:h-12 [&_[cmdk-item]]:px-2 [&_[cmdk-item]]:py-3 [&_[cmdk-item]_svg]:h-5 [&_[cmdk-item]_svg]:w-5">
          {children}
        </Command>
      </DialogContent>
    </Dialog>
  )
}

function CommandInputImpl({
  className,
  class: legacyClass,
  ...props
}: (React.ComponentProps<typeof CommandPrimitive.Input> & { class?: string })) {
  return (
    <div
      data-slot="command-input-wrapper"
      className="flex h-9 items-center gap-2 border-b px-3"
    >
      <SearchIcon className="size-4 shrink-0 opacity-50" />
      <CommandPrimitive.Input
        data-slot="command-input"
        className={cn(
          "flex h-10 w-full rounded-md bg-transparent py-3 text-sm outline-hidden placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50",
          cn(className, legacyClass)
        )}
        {...props}
      />
    </div>
  )
}

function CommandListImpl({
  className,
  class: legacyClass,
  ...props
}: (React.ComponentProps<typeof CommandPrimitive.List> & { class?: string })) {
  return (
    <CommandPrimitive.List
      data-slot="command-list"
      className={cn(
        "max-h-[300px] scroll-py-1 overflow-x-hidden overflow-y-auto",
        cn(className, legacyClass)
      )}
      {...props}
    />
  )
}

function CommandEmptyImpl({
  ...props
}: (React.ComponentProps<typeof CommandPrimitive.Empty> & { class?: string })) {
  return (
    <CommandPrimitive.Empty
      data-slot="command-empty"
      className="py-6 text-center text-sm"
      {...props}
    />
  )
}

function CommandGroupImpl({
  className,
  class: legacyClass,
  ...props
}: (React.ComponentProps<typeof CommandPrimitive.Group> & { class?: string })) {
  return (
    <CommandPrimitive.Group
      data-slot="command-group"
      className={cn(
        "overflow-hidden p-1 text-foreground [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-muted-foreground",
        cn(className, legacyClass)
      )}
      {...props}
    />
  )
}

function CommandSeparatorImpl({
  className,
  class: legacyClass,
  ...props
}: (React.ComponentProps<typeof CommandPrimitive.Separator> & { class?: string })) {
  return (
    <CommandPrimitive.Separator
      data-slot="command-separator"
      className={cn("-mx-1 h-px bg-border", cn(className, legacyClass))}
      {...props}
    />
  )
}

function CommandItemImpl({
  className,
  class: legacyClass,
  ...props
}: (React.ComponentProps<typeof CommandPrimitive.Item> & { class?: string })) {
  return (
    <CommandPrimitive.Item
      data-slot="command-item"
      className={cn(
        "relative flex cursor-default items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-hidden select-none data-[disabled=true]:pointer-events-none data-[disabled=true]:opacity-50 data-[selected=true]:bg-accent data-[selected=true]:text-accent-foreground [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4 [&_svg:not([class*='text-'])]:text-muted-foreground",
        cn(className, legacyClass)
      )}
      {...props}
    />
  )
}

function CommandShortcutImpl({
  className,
  class: legacyClass,
  ...props
}: (React.ComponentProps<"span"> & { class?: string })) {
  return (
    <span
      data-slot="command-shortcut"
      className={cn(
        "ml-auto text-xs tracking-widest text-muted-foreground",
        cn(className, legacyClass)
      )}
      {...props}
    />
  )
}

const Command = withRef(CommandImpl)
const CommandDialog = withRef(CommandDialogImpl)
const CommandInput = withRef(CommandInputImpl)
const CommandList = withRef(CommandListImpl)
const CommandEmpty = withRef(CommandEmptyImpl)
const CommandGroup = withRef(CommandGroupImpl)
const CommandItem = withRef(CommandItemImpl)
const CommandShortcut = withRef(CommandShortcutImpl)
const CommandSeparator = withRef(CommandSeparatorImpl)

export {
  Command,
  CommandDialog,
  CommandInput,
  CommandList,
  CommandEmpty,
  CommandGroup,
  CommandItem,
  CommandShortcut,
  CommandSeparator,
}
