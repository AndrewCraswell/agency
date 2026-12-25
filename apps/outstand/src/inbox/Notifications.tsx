import { Badge } from "@buildkitgg/shadcn/badge"
import { Button } from "@buildkitgg/shadcn/button"
import { Popover, PopoverTrigger, PopoverContent, PopoverTitle } from "@buildkitgg/shadcn/popover"
import { SidebarMenuButton } from "@buildkitgg/shadcn/sidebar"
import { Bell } from "lucide-react"
import { useRef, useState } from "react"
import { useOrganization } from "../context"
import { age } from "../domain/activity"
import { TestMailbox } from "../shell/TestMailbox"
import { NotificationIcon } from "./NotificationIcon"
import { readNotification } from "./openNotification"

export function Notifications() {
  const { id, queries, go, change, nameOf, now, edit, data, account } = useOrganization()
  const [open, toggle] = useState(id === "08.05")
  const heading = useRef<HTMLHeadingElement>(null)
  const unread = queries.alerts.filter((a) => !a.read)

  const preview = [...unread, ...queries.alerts.filter((a) => a.read)].slice(0, 3)

  return (
    <Popover open={open} onOpenChange={toggle}>
      <PopoverTrigger
        render={
          <SidebarMenuButton
            className="h-[30px] gap-3.5 px-[14px] text-[13px]"
            aria-label="Notifications"
            tooltip="Notifications"
            isActive={id === "08.06"}
          />
        }
      >
        <Bell className="text-muted-foreground" />
        <span className="flex-1 group-data-[collapsible=icon]:hidden">Notifications</span>
        {!!unread.length && (
          <span className="group-data-[collapsible=icon]:hidden mr-2 size-[7px] shrink-0 rounded-full bg-primary">
            <span className="sr-only">{unread.length} unread</span>
          </span>
        )}
      </PopoverTrigger>
      <PopoverContent
        initialFocus={heading}
        side="right"
        sideOffset={8}
        align="end"
        alignOffset={-13}
        className="w-[456px] max-w-[calc(100vw-2rem)] max-h-[80svh] overflow-y-auto px-5 pt-[22px] pb-[34px] gap-5 rounded-2xl shadow-xl"
      >
        <PopoverTitle
          ref={heading}
          tabIndex={-1}
          className="outline-none flex items-center gap-3 sm:gap-10 font-bold text-[19px]"
        >
          Notifications{" "}
          <Badge className="rounded-md h-[25px]" variant="secondary">
            {unread.length} unread
          </Badge>
        </PopoverTitle>
        <div className="grid grid-cols-1 content-start overflow-y-auto max-h-[50svh] min-h-24 sm:mb-14">
          {preview.map((a) => (
            <Button
              key={a.id}
              variant="ghost"
              className="min-h-[98px] min-w-0 h-auto py-4 px-0 gap-3.5 text-left"
              onClick={() => {
                if (change((w) => readNotification(w, a.id))) {
                  toggle(false)
                  const post = data.posts.find((p) => p.id === a.post && p.workspaceId === a.workspaceId)

                  if (post) {
                    edit(post, a.destination)
                  } else {
                    go(a.post ? "02.07" : a.destination, a.thread ? { conversation: a.thread } : null)
                  }
                }
              }}
            >
              <NotificationIcon kind={a.kind} preview />
              <span className="grid gap-1 grow min-w-0 leading-5">
                <span className="whitespace-normal wrap-anywhere text-[13px] font-semibold">{a.title}</span>
                <small className="whitespace-normal wrap-anywhere text-[13px] font-normal">
                  {!data.selected && nameOf(a.workspaceId) + " / "}
                  {age(a, now)}
                </small>
              </span>
            </Button>
          ))}
          {!queries.alerts.length && (
            <output className="text-muted-foreground py-5 text-center">No notifications yet.</output>
          )}
        </div>
        <Button
          className="text-[13px] shrink-0"
          variant="secondary"
          onClick={() => {
            toggle(false)
            go("08.06")
          }}
        >
          See all notifications
        </Button>
        <div className="absolute top-5 right-4 max-sm:static max-sm:empty:hidden">
          <TestMailbox key={account.session?.organizationId ?? "sample"} account={account} />
        </div>
      </PopoverContent>
    </Popover>
  )
}
