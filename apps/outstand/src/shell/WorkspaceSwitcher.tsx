import { Button } from "@buildkitgg/shadcn/button"
import {
  Command,
  CommandInput,
  CommandList,
  CommandItem,
  CommandGroup,
  CommandEmpty,
  CommandShortcut
} from "@buildkitgg/shadcn/command"
import { Popover, PopoverContent, PopoverTrigger } from "@buildkitgg/shadcn/popover"
import { SidebarMenuButton } from "@buildkitgg/shadcn/sidebar"
import { Layers, ChevronsUpDown, ChevronRight, Plus, Check } from "lucide-react"
import { useState } from "react"
import { useOrganization } from "../context"
import { canOpen } from "../organization/access"
import { Face } from "../ui/Face"

export function WorkspaceSwitcher({
  collapsed,
  current,
  workspaceOnly,
  header = false
}: {
  collapsed: boolean
  current: string
  workspaceOnly: boolean
  header?: boolean
}) {
  const { workspace, id, data, select, go, account } = useOrganization()
  const [expanded, show] = useState(false)
  const preview = id === "01.04"
  const member = account.session?.role === "Member"

  function toggle(value: boolean) {
    show(value)

    if (!value && preview) {
      go("01.01")
    }
  }

  function choose(key: string) {
    show(false)
    select(key)

    if (preview || (!key && workspaceOnly)) {
      go("01.01")
    }
  }

  return (
    <Popover open={preview || expanded} onOpenChange={toggle}>
      <PopoverTrigger
        render={
          header ? (
            <Button
              variant="ghost"
              aria-label="Change workspace"
              aria-description={current ? workspace.name : "All workspaces"}
              className="w-[198px] px-0 gap-2.5 justify-start font-semibold"
            />
          ) : (
            <SidebarMenuButton
              aria-label="Choose a workspace"
              aria-description={current ? workspace.name : "All workspaces"}
              variant={collapsed && current ? "default" : "outline"}
              size="lg"
              className="h-[38px] justify-center gap-3 text-[13px] font-semibold"
            />
          )
        }
      >
        {current ? <Face name={workspace.name} large={collapsed || header} /> : <Layers className="text-primary" />}
        {!collapsed && (
          <>
            <span className="flex-1 truncate text-left">{current ? workspace.name : "All workspaces"}</span>
            <ChevronsUpDown className="text-muted-foreground" />
          </>
        )}
      </PopoverTrigger>
      <PopoverContent
        aria-label="Choose a workspace"
        align="start"
        side={collapsed ? "right" : "bottom"}
        sideOffset={5}
        className="w-[310px] max-w-[calc(100vw-2rem)] gap-6 px-[13px] pt-3 pb-[21px]"
      >
        <Command
          label="Choose a workspace"
          className="p-0 [&_[data-slot=command-input-wrapper]]:p-0 [&_[data-slot=input-group]]:h-10! [&_[data-slot=input-group]]:border-border [&_[data-slot=input-group]]:bg-background [&_[data-slot=input-group-addon]]:order-last [&_[data-slot=input-group-addon]]:pr-3"
        >
          <CommandInput className="pl-3" aria-label="Find a workspace" placeholder="Find a workspace" />
          <CommandList className="mt-1 max-h-[min(25rem,calc(100svh-21rem))]">
            <CommandEmpty>No workspaces found.</CommandEmpty>
            {!member && (
              <>
                <CommandGroup>
                  <CommandItem
                    className="min-h-16 pl-0 gap-4"
                    value="All workspaces"
                    aria-current={!current}
                    keywords={[data.name]}
                    onSelect={() => choose("")}
                  >
                    <span className="grid size-9 place-items-center rounded-lg bg-secondary text-secondary-foreground">
                      <Layers />
                    </span>
                    <span className="grid gap-1 py-1">
                      <b>All workspaces</b>
                      <small>{data.name}</small>
                    </span>
                    {!current && (
                      <CommandShortcut>
                        <Check />
                      </CommandShortcut>
                    )}
                  </CommandItem>
                </CommandGroup>
                <div aria-hidden className="h-px bg-border" />
              </>
            )}
            <CommandGroup>
              {data.workspaces.map((c) => (
                <CommandItem
                  className="min-h-[49px] gap-3.5 pl-0"
                  value={c.name + " " + c.id}
                  aria-current={current === c.id}
                  key={c.id}
                  onSelect={() => choose(c.id)}
                >
                  <Face name={c.name} large />
                  <span className="font-semibold truncate py-2">{c.name}</span>
                  <CommandShortcut>{current === c.id ? <Check /> : <ChevronRight />}</CommandShortcut>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
        {!member && canOpen("01.05", account.session) && (
          <Button
            variant="secondary"
            className="grid grid-cols-[1rem_1fr_1rem] text-[13px] font-semibold"
            onClick={() => {
              show(false)
              go("01.05")
            }}
          >
            <Plus />
            <span>Add a workspace</span>
          </Button>
        )}
      </PopoverContent>
    </Popover>
  )
}
