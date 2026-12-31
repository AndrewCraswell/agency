import { Button } from "@buildkitgg/shadcn/button"
import { Card, CardContent } from "@buildkitgg/shadcn/card"
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogTrigger,
  DialogDescription,
  DialogClose,
  DialogFooter
} from "@buildkitgg/shadcn/dialog"
import { Input } from "@buildkitgg/shadcn/input"
import { ArrowRight, Lock, Search } from "lucide-react"
import { useState } from "react"
import { useOrganization } from "../context"
import { enabled, topics } from "../domain/activity"
import { canOpen } from "../organization/access"

const tools = [
  ["MCP server", "Use your workspace from an AI tool.", "13.11"],
  ["Zapier", "Create drafts from a trigger.", ""],
  ["Make", "Connect a posting scenario.", ""],
  ["n8n", "Use a workflow to prepare a draft.", ""],
  ["API keys", "Manage programmatic access.", ""],
  ["Slack", "Post alerts to a channel.", ""],
  ["Discord", "Share channel notifications.", ""],
  ["Teams", "Send approval reminders.", ""]
]

const connectedSettings = [
  ["Zernio", "Manage social accounts.", "11.01"],
  ["Firecrawl", "Import a public website.", "12.02"],
  ["AI writing", "Check writing suggestions.", "13.06"]
]

export function Integrations() {
  const { account, go, data, workspace } = useOrganization()
  const [query, search] = useState("")
  const term = query.trim().toLowerCase()

  const results = (term ? [...tools, ...connectedSettings] : tools).filter(
    ([title, summary, page]) =>
      (!page || canOpen(page, account.session)) && (title + " " + summary).toLowerCase().includes(term)
  )

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5 -mt-1.5 mr-3">
        <h2>Automation</h2>
        <div className="relative w-full sm:w-70">
          <Input
            type="search"
            aria-label="Find an integration"
            placeholder="Find an integration"
            className="h-10 pr-9 shadow-none"
            value={query}
            onChange={(e) => search(e.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape" && query) {
                event.preventDefault()
                search("")
              }
            }}
          />
          <Search size={16} className="absolute top-3 right-3 text-muted-foreground pointer-events-none" />
        </div>
      </div>
      <div className="grid sm:grid-cols-2 gap-x-[22px] gap-y-[17px] mr-3">
        {results.map(([title, description, page]) => {
          const alerts = ["Slack", "Teams", "Discord"].includes(title)
          const details = integrationDetails(title, workspace.name, alerts)
          const preview = topics.filter((event) => enabled(data.preferences, workspace.id, event, title))
          const action = alerts ? "View alerts" : "View options"

          return (
            <Card className="py-4 min-h-32 shadow-none" key={title}>
              <CardContent className="gap-3.5 px-4 grid">
                <h3 className="text-base">{title}</h3>
                <small className="text-[13px]">{description}</small>
                {page ? (
                  <Button
                    className="justify-between text-primary px-0 h-6 text-[13px]"
                    aria-label={"Open setup guide for " + title}
                    variant="ghost"
                    onClick={() => go(page)}
                  >
                    Open setup guide <ArrowRight />
                  </Button>
                ) : (
                  <Dialog>
                    <DialogTrigger
                      render={
                        <Button
                          className="justify-between text-primary px-0 h-6 text-[13px]"
                          variant="ghost"
                          aria-label={action + " for " + title}
                        />
                      }
                    >
                      {action} <ArrowRight />
                    </DialogTrigger>
                    <DialogContent>
                      <DialogTitle>{title}</DialogTitle>
                      <DialogDescription>{details.description}</DialogDescription>
                      {alerts &&
                        title !== "Discord" &&
                        (preview.length ? (
                          <ul className="list-disc pl-5 space-y-1">
                            {preview.map((topic) => (
                              <li key={topic}>{topic}</li>
                            ))}
                          </ul>
                        ) : (
                          <p>No alerts selected.</p>
                        ))}
                      <DialogFooter>
                        <DialogClose render={<Button variant="outline" />}>Close</DialogClose>
                        <Button onClick={() => go(details.page)}>{details.button}</Button>
                      </DialogFooter>
                    </DialogContent>
                  </Dialog>
                )}
              </CardContent>
            </Card>
          )
        })}
      </div>
      {!results.length && <output>No matching integrations. Clear the search to see all integrations.</output>}
      {canOpen("13.12", account.session) && (
        <Button
          className="w-[calc(100%-12px)] justify-start h-12 mt-1 text-[13px] whitespace-normal text-left"
          variant="secondary"
          onClick={() => go("13.12")}
        >
          <Lock /> Review integration activity in the audit log
        </Button>
      )}
    </>
  )
}

function integrationDetails(title: string, workspace: string, alerts: boolean) {
  if (title === "API keys") {
    return {
      page: "13.07",
      button: "Review members",
      description: "This workspace has no external API key service. Review workspace access in Members."
    }
  }

  if (alerts) {
    const description =
      title === "Discord"
        ? "Discord delivery is unavailable. Use in-app alerts to follow changes in " + workspace + "."
        : "These are your saved " + title + " alerts for " + workspace + ". Nothing goes to a live channel."

    return { page: "13.02", button: "Edit notifications", description }
  }

  return {
    page: "02.01",
    button: "Open planner",
    description:
      title + " is unavailable in this workspace. Create a draft in the planner and review it before sharing."
  }
}
