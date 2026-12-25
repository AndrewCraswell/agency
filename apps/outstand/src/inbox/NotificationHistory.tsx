import { Button } from "@buildkitgg/shadcn/button"
import { Tabs, TabsList, TabsTrigger } from "@buildkitgg/shadcn/tabs"
import { Bell, CheckCheck, Settings } from "lucide-react"
import { useState } from "react"
import { markRead } from "../application/conversations"
import { useOrganization } from "../context"
import { age } from "../domain/activity"
import { EmptyState } from "../ui/EmptyState"
import { NotificationIcon } from "./NotificationIcon"
import { readNotification } from "./openNotification"

export function NotificationHistory() {
  const { queries, go, nameOf, change, data, now, edit } = useOrganization()
  const [tab, choose] = useState("All")
  const [limit, show] = useState(7)

  const empty = {
    title: "No notifications yet",
    description: "Updates about posts, reviews and accounts will appear here."
  }

  if (tab === "Unread") {
    empty.title = "You’re caught up"
    empty.description = "You’ve read all your notifications."
  } else if (tab === "Mentions") {
    empty.title = "No mentions yet"
    empty.description = "When someone mentions you, you’ll see it here."
  }

  const alerts = queries.alerts.filter(
    (a) => tab === "All" || (tab === "Unread" && !a.read) || (tab === "Mentions" && a.kind === "Mentions")
  )

  return (
    <>
      <header className="flex flex-wrap items-center gap-3 pt-2.5 pb-2.5 max-sm:[&_button]:flex-1">
        <h1 className="grow">Notifications</h1>
        <Button
          variant="outline"
          className="w-41 mt-2 text-[13px] shadow-none"
          disabled={!queries.alerts.some((a) => !a.read)}
          onClick={() => change((w) => markRead(w, queries.alerts))}
        >
          <CheckCheck />
          Mark all as read
        </Button>
        <Button variant="outline" className="w-49 mt-2 text-[13px] shadow-none" onClick={() => go("13.02")}>
          <Settings />
          Delivery settings
        </Button>
      </header>
      <Tabs
        value={tab}
        onValueChange={(v) => {
          choose(v)
          show(7)
        }}
      >
        <TabsList variant="line" className="gap-6 sm:gap-16 text-primary" aria-label="Notification filter">
          {["All", "Unread", "Mentions"].map((name) => (
            <TabsTrigger key={name} value={name} className="data-active:text-primary">
              {name}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      <section key={tab} className="motion-safe:animate-reveal divide-y border-t pt-[10px] mt-2">
        {alerts.slice(0, limit).map((a) => {
          return (
            <div
              key={a.id}
              className="grid grid-cols-[auto_minmax(0,1fr)] sm:grid-cols-[auto_minmax(0,1fr)_auto] min-h-[95px] py-5 px-[5px] gap-3.5 items-center"
            >
              <NotificationIcon kind={a.kind} />
              <div className="min-w-0 wrap-anywhere grid gap-1">
                <p className={a.read ? "text-[13px] font-medium" : "text-[13px] font-semibold"}>{a.title}</p>
                <small>
                  {age(a, now)}
                  {!data.selected && " / " + nameOf(a.workspaceId)}
                </small>
              </div>
              <Button
                variant="outline"
                className="max-sm:col-start-2 w-[169px] text-[13px] shadow-none"
                onClick={() => {
                  if (change((w) => readNotification(w, a.id))) {
                    const post = data.posts.find((p) => p.id === a.post && p.workspaceId === a.workspaceId)

                    if (post) {
                      edit(post, a.destination)
                    } else {
                      go(a.post ? "02.07" : a.destination, a.thread ? { conversation: a.thread } : null)
                    }
                  }
                }}
              >
                {a.action}
              </Button>
            </div>
          )
        })}
        {limit < alerts.length && (
          <div className="flex justify-center pt-5">
            <Button variant="outline" onClick={() => show(limit + 7)}>
              Show more notifications
            </Button>
          </div>
        )}
        {!alerts.length && (
          <EmptyState
            icon={Bell}
            {...empty}
            action={tab === "All" ? "Delivery settings" : "See all notifications"}
            onClick={() => (tab === "All" ? go("13.02") : choose("All"))}
          />
        )}
      </section>
    </>
  )
}
