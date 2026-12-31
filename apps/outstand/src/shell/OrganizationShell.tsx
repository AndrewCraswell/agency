import { Button } from "@buildkitgg/shadcn/button"
import { Kbd } from "@buildkitgg/shadcn/kbd"
import {
  SidebarProvider,
  Sidebar,
  SidebarHeader,
  SidebarContent,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
  SidebarFooter,
  SidebarTrigger,
  SidebarInset,
  SidebarSeparator
} from "@buildkitgg/shadcn/sidebar"
import { Clock3, TriangleAlert, Plus, Asterisk, Search, ChevronRight, ChevronsUpDown, CircleHelp } from "lucide-react"
import { Suspense, useEffect, useState } from "react"
import { useOrganization } from "../context"
import { Notifications } from "../inbox/Notifications"
import { canOpen } from "../organization/access"
import { Week } from "../planner/Week"
import { Face, ProfileAvatar } from "../ui/Face"
import { AccountMenu } from "./AccountMenu"
import { Content } from "./Content"
import { sidebarSize, nav, navigationFor } from "./navigation"
import { LoadingContent } from "./WorkspaceState"
import { WorkspaceSwitcher } from "./WorkspaceSwitcher"

const compactLayout = "(max-width: 1280px)"

export function OrganizationShell() {
  const { id, account, data, go, open, workspace, select, queries, status, title, weekOffset, changeWeek } =
    useOrganization()

  const [narrow, setNarrow] = useState(() => typeof window !== "undefined" && window.matchMedia(compactLayout).matches)
  useEffect(() => {
    const compact = window.matchMedia(compactLayout)
    const resize = () => setNarrow(compact.matches)
    resize()
    compact.addEventListener("change", resize)

    return () => compact.removeEventListener("change", resize)
  }, [])
  const railPadding = narrow ? "px-0" : "px-[11px]"
  const section = id.slice(0, 2)
  const allowed = (to: string) => canOpen(to, account.session)
  const member = account.session?.role === "Member"

  const workspaceOnly =
    member ||
    id === "01.03" ||
    ["05", "11", "12"].includes(section) ||
    ["10.01", "10.02", "10.03", "10.06", "13.01", "13.02", "13.04", "13.05", "13.06", "13.10"].includes(id)

  const current = data.selected || (workspaceOnly ? workspace.id : "")
  const contextual = id === "07.02" || id === "08.01"
  const withWeek = ["01.01", "01.04", "01.13", "01.14"].includes(id)
  const wideContent = withWeek || id === "07.02"
  const disconnected = new Set(data.accounts.filter((a) => a.state === "Disconnected").map((a) => a.workspaceId))
  const pending = queries.approvals("In review").length

  const counts = new Map([
    ["07.01", pending],
    ["08.01", queries.inbox("Open").length]
  ])

  const { active, breadcrumb } = navigationFor(id, title, queries.report?.period)

  function entries(from: number, to: number, footer = false) {
    const gap = footer ? "gap-px" : "gap-[3px]"

    return (
      <SidebarMenu className={narrow ? "gap-[11px] [@media(max-height:767px)]:gap-1 [&_svg]:size-[19px]!" : gap}>
        {nav.slice(from, to).map(
          ({ label, icon: Icon, to: dest }) =>
            allowed(dest) && (
              <SidebarMenuItem key={dest}>
                {dest === "08.06" ? (
                  <Notifications />
                ) : (
                  <SidebarMenuButton
                    className={footer ? "h-[30px] gap-3.5 px-[14px] text-[13px]" : "gap-[14px] px-3 text-sm"}
                    aria-current={active?.to === dest ? "page" : undefined}
                    tooltip={label}
                    aria-label={label}
                    isActive={active?.to === dest}
                    onClick={() => go(dest)}
                  >
                    {dest === "13.03" ? (
                      <CircleHelp className="text-muted-foreground" />
                    ) : (
                      <Icon className={active?.to === dest ? "text-primary" : "text-muted-foreground"} />
                    )}
                    {!narrow && <span className="flex-1">{label}</span>}
                    {!narrow && !!counts.get(dest) && <small className="mr-2">{counts.get(dest)}</small>}
                  </SidebarMenuButton>
                )}
              </SidebarMenuItem>
            )
        )}
      </SidebarMenu>
    )
  }

  return (
    <SidebarProvider style={sidebarSize} open={!narrow} onOpenChange={(v) => setNarrow(!v)}>
      <Button
        variant="secondary"
        className="fixed z-50 top-2 left-2 -translate-y-20 focus-visible:translate-y-0 motion-safe:transition-transform"
        onClick={() => document.getElementById("workspace-content")?.focus()}
      >
        Skip to content
      </Button>
      <Sidebar
        collapsible="icon"
        className={narrow ? "[&_[data-sidebar=menu-item]]:flex [&_[data-sidebar=menu-item]]:justify-center" : undefined}
      >
        <SidebarHeader className={narrow ? "items-center gap-[22px] px-0 pt-3.5 pb-5" : "gap-3 px-3.5"}>
          <SidebarMenu>
            <SidebarMenuItem>
              <SidebarMenuButton
                className={narrow ? "" : "px-1 gap-[9px] pt-3"}
                size="lg"
                onClick={() => go("01.01")}
                aria-label="Outstand home"
                disabled={!allowed("01.01")}
              >
                <span className="grid size-8 place-items-center rounded-[10px] bg-primary text-primary-foreground">
                  <Asterisk className="size-6!" />
                </span>
                {!narrow && <span className="font-bold text-2xl tracking-tight lowercase">Outstand</span>}
              </SidebarMenuButton>
            </SidebarMenuItem>
          </SidebarMenu>
          {allowed("03.01") && (
            <Button
              onClick={() => open("format")}
              aria-label="New post"
              size={narrow ? "icon" : "default"}
              className={narrow ? "size-[38px]" : "grid grid-cols-[1rem_1fr] h-[38px] text-[13px] font-semibold"}
            >
              <Plus />
              {!narrow && <span>New post</span>}
            </Button>
          )}
          <SidebarMenu>
            <SidebarMenuItem>
              <WorkspaceSwitcher collapsed={narrow} current={current} workspaceOnly={workspaceOnly} />
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarHeader>
        <SidebarContent className="gap-0 group-data-[collapsible=icon]:overflow-y-auto">
          {narrow && <SidebarSeparator className="mx-4 data-horizontal:w-auto mb-2" />}
          <SidebarGroup className={railPadding + (narrow ? " pt-2.5 pb-0" : " pt-2.5 pb-[13px]")}>
            {entries(0, 6)}
          </SidebarGroup>
          {!narrow && <SidebarSeparator className="mx-4 data-horizontal:w-auto" />}
          {!narrow && (
            <SidebarGroup className={railPadding + " pt-2 pb-0"}>
              <SidebarGroupLabel className="h-9 text-[11px] font-bold">
                <span className="uppercase tracking-widest grow">Workspaces</span>
                {!member && allowed("01.05") && (
                  <Button variant="ghost" size="icon-xs" aria-label="Add workspace" onClick={() => go("01.05")}>
                    <Plus />
                  </Button>
                )}
              </SidebarGroupLabel>
              <SidebarMenu className="gap-[3px]">
                {data.workspaces.map((c) => (
                  <SidebarMenuItem key={c.id}>
                    <SidebarMenuButton
                      className="gap-[11px] px-2.5 text-[13px] [&>span:first-child]:size-[22px]"
                      variant={current === c.id ? "outline" : "default"}
                      aria-pressed={current === c.id}
                      disabled={!allowed("01.03")}
                      tooltip={c.name}
                      aria-label={c.name}
                      onClick={() => {
                        select(c.id)
                        go("01.03")
                      }}
                    >
                      <Face name={c.name} />
                      <span className="flex-1 truncate">{c.name}</span>
                      {disconnected.has(c.id) && (
                        <TriangleAlert className="text-destructive size-3.5" aria-label="Disconnected account" />
                      )}
                      {!disconnected.has(c.id) &&
                        data.alerts.some((a) => a.workspaceId === c.id && !a.read && a.kind === "Approvals") && (
                          <Clock3 className="text-amber-700 size-3.5" aria-label="Pending approval" />
                        )}
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroup>
          )}
          {nav.slice(6, 9).some((item) => allowed(item.to)) && (
            <SidebarGroup className={railPadding + (narrow ? " py-0" : " pt-1 pb-0")}>
              {!narrow && (
                <SidebarGroupLabel className="h-[39px] font-bold text-[11px] tracking-widest">
                  LIBRARY
                </SidebarGroupLabel>
              )}
              {entries(6, 9)}
            </SidebarGroup>
          )}
        </SidebarContent>
        <SidebarFooter className={narrow ? railPadding + " gap-3 pb-5" : "gap-1.5"}>
          <SidebarSeparator className="mx-4 data-horizontal:w-auto" />
          {entries(9, 12, true)}
          <SidebarMenu>
            <SidebarMenuItem>
              <AccountMenu
                collapsed={narrow}
                trigger={
                  <SidebarMenuButton
                    aria-label="Account"
                    size="lg"
                    className="h-[47px] gap-3 px-[11px] [&_[data-slot=avatar-fallback]]:bg-secondary [&_[data-slot=avatar-fallback]]:text-secondary-foreground [&_[data-slot=avatar-fallback]]:font-bold"
                  >
                    <ProfileAvatar name={data.displayName} />
                    {!narrow && (
                      <span className="flex-1 truncate">
                        <b className="font-semibold">{data.displayName}</b>
                        <br />
                        <small>{data.name}</small>
                      </span>
                    )}
                    {!narrow && <ChevronsUpDown />}
                  </SidebarMenuButton>
                }
              />
            </SidebarMenuItem>
          </SidebarMenu>
        </SidebarFooter>
      </Sidebar>
      <output className="sr-only" aria-atomic="true">
        {title + " / " + (current ? workspace.name : "All workspaces")}
      </output>
      <SidebarInset className="min-w-0 max-md:overflow-x-clip">
        <header className="flex items-center gap-2.5 h-[59px] min-[1281px]:h-[66px] border-b pl-[21px] pr-[22px] min-[1281px]:pl-6 min-[1281px]:pr-9 shrink-0">
          {contextual && narrow ? (
            <div className="border-r pr-4 mr-2 max-md:w-[min(42vw,198px)] max-md:pr-1 max-md:mr-0 max-md:[&_button]:max-w-full">
              <WorkspaceSwitcher header collapsed={false} current={current} workspaceOnly={workspaceOnly} />
            </div>
          ) : (
            <>
              <span className="truncate text-[15px] font-semibold min-[1281px]:text-sm min-[1281px]:font-medium min-[1281px]:text-muted-foreground">
                {current ? workspace.name : "All workspaces"}
              </span>
              <span className="min-[1281px]:hidden font-semibold">/</span>
              <ChevronRight size={14} className="text-muted-foreground shrink-0 max-[1281px]:hidden" />
            </>
          )}
          {id === "07.02" ? (
            <Button
              variant="ghost"
              className="font-semibold -mx-2 text-[15px] min-[1281px]:text-sm"
              aria-label="All approvals"
              onClick={() => go("07.01")}
            >
              Approvals
            </Button>
          ) : (
            <b className="truncate font-semibold text-[15px] min-[1281px]:text-sm">{breadcrumb}</b>
          )}
          <SidebarTrigger className="min-[1281px]:-order-1 max-md:-order-1 md:max-[1281px]:text-muted-foreground" />
          <div className="grow" />
          {withWeek && <Week offset={weekOffset} move={changeWeek} />}
          <output aria-atomic="true" className="text-muted-foreground inline-flex items-center gap-2 text-xs">
            {status === "Saving…" && (
              <>
                <span
                  aria-hidden
                  className="rounded-full border-2 border-primary border-r-transparent size-3.5 motion-safe:animate-spin"
                />
                <span className="max-sm:sr-only">{status}</span>
              </>
            )}
          </output>
          <Button
            aria-label="Search or jump to…"
            aria-keyshortcuts="Meta+K Control+K"
            variant="outline"
            className={
              "justify-start text-[13px] font-semibold shadow-none max-md:size-9 max-md:justify-center md:max-[1281px]:h-8 min-[1281px]:w-[264px] min-[1281px]:bg-muted min-[1281px]:border-transparent min-[1281px]:text-muted-foreground min-[1281px]:font-normal " +
              (withWeek ? "w-[190px]" : "w-[205px]")
            }
            onClick={() => open("search")}
          >
            <Search />
            <span className="max-md:hidden max-[1281px]:grow">Search or jump to…</span>
            <Kbd className="ml-auto max-[1281px]:hidden">⌘ K</Kbd>
          </Button>
        </header>
        <Suspense fallback={<LoadingContent />}>
          <section
            className={
              (wideContent
                ? "max-[1024px]:overflow-x-auto max-[1024px]:[&>*]:min-w-[932px] "
                : "max-md:overflow-x-auto ") +
              "min-w-0 flex-1 p-3 md:max-[1281px]:pt-[9px] min-[1281px]:px-9 motion-safe:animate-reveal " +
              (id === "09.07" || id === "09.09"
                ? "min-[1281px]:py-7 space-y-6"
                : "min-[1281px]:py-4 space-y-2 min-[1281px]:space-y-4")
            }
            tabIndex={-1}
            id="workspace-content"
            aria-label={title}
            key={id + data.selected}
          >
            <Content />
          </section>
        </Suspense>
      </SidebarInset>
    </SidebarProvider>
  )
}
