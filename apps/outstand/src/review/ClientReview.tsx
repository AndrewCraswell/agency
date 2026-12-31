import { Button } from "@buildkitgg/shadcn/button"
import { Tabs, TabsList, TabsTrigger } from "@buildkitgg/shadcn/tabs"
import { History } from "lucide-react"
import { lazy, Suspense, useRef, useState } from "react"
import { workspaceQueue } from "../application/reviewQueue"
import { useOrganization } from "../context"
import { isGuest, exitGuest } from "../guest/session"
import { VerificationCard } from "../guest/VerificationCard"
import { AccountMenu } from "../shell/AccountMenu"
import { Face } from "../ui/Face"
import { type CalendarView, ClientCalendar } from "./ClientCalendar"
import { ClientDecisions } from "./ClientDecisions"
import { reviewMoment } from "./reviewState"
import { ReviewWorkspace } from "./ReviewWorkspace"

const ClientResults = lazy(async () => ({ default: (await import("./ClientResults")).ClientResults }))

export function ClientReview() {
  const { id, draft, workspace, nameOf, queries, data, go, edit, account } = useOrganization()
  const reviewer = account.session?.access === "Reviewer"
  const subject = reviewer ? workspace.id : draft.workspaceId
  const name = nameOf(subject)
  const queue = workspaceQueue(queries.posts, subject)
  const verification = !reviewer && id === "07.05"
  const guest = isGuest() || verification || (!reviewer && id === "07.06")
  const [calendar, setCalendar] = useState<CalendarView>({ period: "Week", channel: "All channels" })
  const [reviewChannel, setReviewChannel] = useState("")
  const [browsing, showHistory] = useState(false)
  const approvals = guest || !["07.07", "07.12"].includes(id)
  const historyButtonRef = useRef<HTMLButtonElement>(null)
  const history = browsing && approvals

  const decisions = reviewer
    ? queries.posts.filter(
        (p) =>
          p.workspaceId === subject &&
          (p.status === "Changes requested" || p.approvals?.some((v) => v.role === "Reviewer"))
      )
    : []

  const historyButton = approvals && !!decisions.length && !!queue.length && (
    <Button
      ref={historyButtonRef}
      variant="ghost"
      size="sm"
      aria-pressed={history}
      onClick={() => showHistory(!history)}
    >
      <History /> {history ? "Back to approvals" : "Review history"}
    </Button>
  )

  return (
    <main className="min-h-screen">
      <header
        className={
          "items-center gap-3 " +
          (verification
            ? "flex h-[106px] px-[42px] max-sm:px-4 bg-muted [&_span]:first:size-[42px]"
            : "border-b bg-card min-h-20 px-[34px] grid grid-cols-[minmax(0,1fr)_auto_1fr] max-lg:px-4 max-lg:grid-cols-[minmax(0,1fr)_auto] max-lg:pt-3 max-lg:[&>[data-slot=tabs]]:col-span-2 max-lg:[&>[data-slot=tabs]]:order-last")
        }
      >
        <div className="flex min-w-0 items-center gap-[14px] [&>span]:size-[38px] [&_svg]:size-5">
          <Face name={name} large />
          <h2 className={verification ? "text-xl truncate" : "grow truncate font-bold"}>{name}</h2>
        </div>
        {!guest && (
          <Tabs
            value={["07.07", "07.12"].includes(id) ? id : "07.08"}
            onValueChange={(value) => {
              showHistory(false)
              setReviewChannel("")
              go(value)
            }}
          >
            <TabsList
              variant="line"
              aria-label="Client navigation"
              className="h-12 gap-[78px] mr-[74px] max-xl:gap-12 max-xl:mr-0 max-lg:w-full max-lg:gap-2 [&_[data-active]]:text-primary [&_[data-active]]:after:bg-primary"
            >
              <TabsTrigger value="07.07">Calendar</TabsTrigger>
              <TabsTrigger value="07.08">Approvals</TabsTrigger>
              {(!reviewer ||
                data.reports.some(
                  (report) => report.workspaceId === subject && report.sentAt && report.clientCopy
                )) && <TabsTrigger value="07.12">Results</TabsTrigger>}
            </TabsList>
          </Tabs>
        )}
        {!verification && !guest && (
          <div className="justify-self-end flex items-center gap-3">
            {historyButton}
            <AccountMenu
              trigger={
                <Button
                  aria-label={reviewer ? "Reviewer account" : "Private preview account"}
                  variant="secondary"
                  className="rounded-full"
                  size="icon-lg"
                >
                  {data.displayName
                    .split(" ")
                    .map((s) => s[0])
                    .join("")
                    .slice(0, 2)}
                </Button>
              }
            />
          </div>
        )}
        {guest && !verification && (
          <div className="col-span-2 min-w-0 flex flex-wrap justify-end items-center gap-4 max-lg:pb-3 max-lg:justify-start max-sm:gap-2">
            {historyButton}
            {account.guestExpires && <small>Link expires {reviewMoment(account.guestExpires)}</small>}
            <small className="truncate">{reviewer ? account.email : "Private preview"}</small>
            <Button size="sm" variant="outline" onClick={() => (reviewer ? exitGuest() : go("07.01"))}>
              {reviewer ? "Exit review" : "Exit preview"}
            </Button>
          </div>
        )}
      </header>
      {verification && (
        <VerificationCard
          count={queue.length}
          organizationName={data.name}
          preview={() => go("07.06")}
          exit={() => go("07.01")}
        />
      )}
      {!guest && id === "07.07" && (
        <ClientCalendar
          workspaceId={subject}
          view={calendar}
          onChange={setCalendar}
          onReview={(post, channel) => {
            setReviewChannel(channel)
            edit(post, "07.08")
          }}
        />
      )}
      {!guest && id === "07.12" && (
        <Suspense fallback={<output className="block p-10">Opening results…</output>}>
          <ClientResults key={subject} workspaceId={subject} />
        </Suspense>
      )}
      {(reviewer ? approvals : ["07.06", "07.08", "07.09", "07.13"].includes(id)) &&
        (reviewer && (!queue.length || history) ? (
          <ClientDecisions
            posts={decisions}
            guest={guest}
            pending={!!queue.length}
            onReview={(post) => {
              showHistory(false)
              setReviewChannel("")
              edit(post, "07.08")
            }}
            onReturn={() => {
              showHistory(false)
              historyButtonRef.current?.focus()

              if (!guest) {
                go(queue.length ? "07.08" : "07.07")
              } else if (!queue.length) {
                void exitGuest()
              }
            }}
          />
        ) : (
          <div className="px-[21px] max-sm:px-0">
            <ReviewWorkspace clientView initialChannel={reviewChannel} />
          </div>
        ))}
    </main>
  )
}
