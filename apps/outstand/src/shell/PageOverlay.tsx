import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@buildkitgg/shadcn/dialog"
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@buildkitgg/shadcn/sheet"
import { MailCheck, CalendarClock } from "lucide-react"
import { lazy, Suspense, useRef, type ComponentType } from "react"
import { ArticleAction } from "../compose/ArticleAction"
import { ChannelMark } from "../compose/ChannelMark"
import { ChooseChannels } from "../compose/ChooseChannels"
import { EditAltText } from "../compose/EditAltText"
import { EditShortPost } from "../compose/EditShortPost"
import { InstagramOptions } from "../compose/InstagramOptions"
import { AccountPanel } from "../connections/AccountPanel"
import { AccountStep, LocationPanel } from "../connections/AccountStep"
import { ProviderIcon, providers } from "../connections/BlogSites"
import { ConnectPlatform } from "../connections/ConnectPlatform"
import { State, useOrganization } from "../context"
import { Budget } from "../delivery/Budget"
import { CheckTimes } from "../delivery/CheckTimes"
import { CorrectDelivery } from "../delivery/CorrectDelivery"
import { PausePublishing } from "../delivery/PausePublishing"
import { PublishNow } from "../delivery/PublishNow"
import { selectedTarget } from "../delivery/useRecovery"
import { ReviewReply } from "../inbox/ReviewReply"
import { catalog } from "../layout"
import { Library } from "../library/Library"
import { Planning } from "../planner/Planning"
import { ExportReport } from "../reports/ExportReport"
import { MetricDefinitions } from "../reports/MetricDefinitions"
import { NewReport } from "../reports/NewReport"
import { PostDetails } from "../reports/PostDetails"
import { ReportDelivery } from "../reports/ReportDelivery"
import { ReportOptions } from "../reports/ReportOptions"
import { Review } from "../review/Review"
import { ReviewLinks } from "../review/ReviewLinks"
import { ReviewPanel } from "../review/ReviewPanel"
import { reviewChannel } from "../review/reviewState"
import { Automation } from "../settings/Automation"
import { Feedback } from "../settings/Feedback"
import { Invite } from "../settings/Invite"
import { Subscription } from "../settings/Subscription"
import { Capacity } from "../setup/Capacity"
import { EditSource } from "../setup/EditSource"
import { Today } from "../today/Today"
import { Face } from "../ui/Face"
import { useSurface, type SurfaceVisibility } from "../ui/useSurface"
import { NewWorkspace } from "../workspaces/NewWorkspace"
import { OrganizationPage } from "./OrganizationPage"
import { LoadingContent } from "./WorkspaceState"

const ScheduleTime = lazy(async () => ({ default: (await import("../delivery/ScheduleTime")).ScheduleTime }))

const overlays = new Map<
  string,
  | { DialogPanel: ComponentType; parent: string }
  | {
      Panel: ComponentType<{ parent: string }>
      parent: string
      sheet: boolean
      width: number
      height?: number
      offsetY?: number
      heading: string
    }
>([
  ["01.02", { Panel: Today, parent: "01.01", sheet: false, width: 610, height: 719, heading: "Posting targets" }],
  [
    "01.05",
    { Panel: NewWorkspace, parent: "01.01", sheet: false, width: 564, height: 624, heading: "Add a workspace" }
  ],
  ["01.07", { Panel: Today, parent: "01.01", sheet: true, width: 714, heading: "Posting targets" }],
  ["01.09", { Panel: Today, parent: "01.01", sheet: true, width: 757, heading: "Draft ideas" }],
  ["01.12", { Panel: Today, parent: "01.01", sheet: true, width: 591, heading: "Recent activity" }],
  ["01.15", { Panel: Today, parent: "01.08", sheet: true, width: 554, heading: "Weekly commitments" }],
  ["02.02", { Panel: Planning, parent: "02.01", sheet: false, width: 565, height: 572, heading: "Plan a post" }],
  ["02.03", { Panel: Planning, parent: "02.01", sheet: true, width: 460, heading: "Ideas from the brand kit" }],
  ["02.06", { Panel: Planning, parent: "02.01", sheet: true, width: 460, heading: "Posts at this time" }],
  ["02.09", { Panel: Planning, parent: "02.04", sheet: true, width: 460, heading: "Post details" }],
  ["02.10", { Panel: Planning, parent: "02.04", sheet: false, width: 522, height: 477, heading: "Day note" }],
  ["02.11", { Panel: Planning, parent: "02.04", sheet: true, width: 460, heading: "Weekday mornings" }],
  ["02.12", { Panel: Planning, parent: "01.03", sheet: false, width: 565, height: 538, heading: "Choose a new time" }],
  ["02.14", { Panel: Planning, parent: "02.13", sheet: true, width: 747, heading: "Posts at this time" }],
  ["03.07", { Panel: EditAltText, parent: "03.01", sheet: true, width: 460, heading: "Describe this photo" }],
  ["03.08", { Panel: EditShortPost, parent: "03.01", sheet: true, width: 460, heading: "Check before sending" }],
  ["03.09", { Panel: InstagramOptions, parent: "03.01", sheet: true, width: 460, heading: "More options" }],
  [
    "03.10",
    {
      Panel: ChooseChannels,
      parent: "03.01",
      sheet: false,
      width: 674,
      height: 785,
      offsetY: -0.5,
      heading: "Edit channels"
    }
  ],
  ["03.11", { Panel: InstagramOptions, parent: "03.02", sheet: true, width: 589, heading: "Instagram options" }],
  [
    "04.05",
    { Panel: ArticleAction, parent: "04.03", sheet: false, width: 637, height: 725, heading: "Publish article" }
  ],
  [
    "04.08",
    {
      Panel: ArticleAction,
      parent: "04.03",
      sheet: false,
      width: 672,
      height: 664,
      heading: "Share this article on LinkedIn"
    }
  ],
  [
    "05.02",
    { Panel: ConnectPlatform, parent: "05.01", sheet: false, width: 620, height: 620, heading: "Connect WordPress" }
  ],
  [
    "05.03",
    { Panel: ConnectPlatform, parent: "05.01", sheet: false, width: 620, height: 620, heading: "Connect Shopify" }
  ],
  ["05.05", { Panel: ConnectPlatform, parent: "05.01", sheet: false, width: 620, height: 620, heading: "Connect Wix" }],
  [
    "05.06",
    { Panel: ConnectPlatform, parent: "05.01", sheet: false, width: 620, height: 620, heading: "Connect Webflow" }
  ],
  ["06.01", { Panel: ScheduleTime, parent: "03.01", sheet: true, width: 460, heading: "Schedule post" }],
  ["06.02", { Panel: PublishNow, parent: "03.03", sheet: false, width: 624, height: 618, heading: "Publish now" }],
  ["06.03", { Panel: ReviewPanel, parent: "03.12", sheet: false, width: 618, height: 650, heading: "Send for review" }],
  ["06.05", { Panel: CorrectDelivery, parent: "06.04", sheet: true, width: 460, heading: "Review delivery" }],
  [
    "06.06",
    { Panel: PausePublishing, parent: "02.04", sheet: false, width: 598, height: 544, heading: "Pause publishing" }
  ],
  ["06.07", { Panel: ReviewLinks, parent: "07.02", sheet: true, width: 460, heading: "Shared links" }],
  ["06.08", { Panel: Budget, parent: "03.01", sheet: true, width: 460, heading: "Boost post" }],
  ["06.09", { Panel: ReviewReply, parent: "08.01", sheet: true, width: 460, heading: "Review a reply" }],
  ["06.12", { Panel: CheckTimes, parent: "06.11", sheet: true, width: 771, heading: "Review missed times" }],
  [
    "07.03",
    { Panel: ReviewPanel, parent: "07.02", sheet: false, width: 1108, height: 702, heading: "Request changes" }
  ],
  ["07.04", { Panel: Review, parent: "07.02", sheet: true, width: 460, heading: "Version history" }],
  [
    "07.10",
    { Panel: Review, parent: "07.08", sheet: false, width: 626, height: 623, heading: "Approve reviewed posts" }
  ],
  ["07.14", { Panel: ReviewPanel, parent: "07.08", sheet: false, width: 724, height: 776, heading: "Final sign-off" }],
  ["07.15", { Panel: ReviewPanel, parent: "06.10", sheet: true, width: 602, heading: "Review changes" }],
  ["09.06", { Panel: ExportReport, parent: "09.01", sheet: false, width: 540, height: 508, heading: "Export results" }],
  ["09.08", { Panel: NewReport, parent: "09.07", sheet: true, width: 460, heading: "New report" }],
  ["09.12", { Panel: ReportDelivery, parent: "09.07", sheet: true, width: 460, heading: "Share report" }],
  ["09.13", { Panel: ReportOptions, parent: "09.07", sheet: true, width: 596, heading: "Report options" }],
  [
    "09.15",
    {
      Panel: ReportOptions,
      parent: "09.07",
      sheet: false,
      width: 670,
      height: 633,
      offsetY: -0.5,
      heading: "Report delivery"
    }
  ],
  ["09.17", { Panel: PostDetails, parent: "09.04", sheet: true, width: 591, heading: "Published post" }],
  ["09.19", { Panel: MetricDefinitions, parent: "09.01", sheet: true, width: 568, heading: "How metrics work" }],
  ["10.05", { Panel: Library, parent: "10.04", sheet: false, width: 664, height: 591, heading: "Import files" }],
  ["11.02", { DialogPanel: AccountPanel, parent: "11.01" }],
  [
    "11.03",
    { Panel: ConnectPlatform, parent: "11.01", sheet: false, width: 540, height: 466, heading: "Platform sign-in" }
  ],
  ["11.04", { DialogPanel: LocationPanel, parent: "11.01" }],
  ["11.05", { DialogPanel: AccountPanel, parent: "11.01" }],
  ["11.06", { Panel: AccountStep, parent: "11.01", sheet: true, width: 460, heading: "Connection progress" }],
  ["11.09", { Panel: ConnectPlatform, parent: "11.10", sheet: false, width: 540, height: 395, heading: "Sign in" }],
  [
    "12.06",
    {
      Panel: Capacity,
      parent: "12.05",
      sheet: false,
      width: 565,
      height: 514,
      heading: "Ready for a second workspace?"
    }
  ],
  ["12.08", { Panel: EditSource, parent: "12.07", sheet: true, width: 683, heading: "Edit suggestion" }],
  ["13.03", { Panel: Feedback, parent: "01.03", sheet: false, width: 582, height: 577, heading: "Feedback" }],
  ["13.09", { Panel: Invite, parent: "13.07", sheet: true, width: 460, heading: "Invite people" }],
  ["13.11", { Panel: Automation, parent: "13.10", sheet: true, width: 460, heading: "MCP server" }],
  ["14.02", { Panel: Subscription, parent: "14.01", sheet: false, width: 583, height: 583, heading: "Upgrade to Pro" }],
  ["14.03", { Panel: Subscription, parent: "14.01", sheet: true, width: 460, heading: "Switch to Starter" }],
  [
    "14.04",
    { Panel: Subscription, parent: "14.01", sheet: false, width: 575, height: 533, heading: "Taking a break?" }
  ],
  [
    "14.05",
    {
      Panel: Subscription,
      parent: "14.01",
      sheet: false,
      width: 583,
      height: 552,
      heading: "Cancel your subscription?"
    }
  ]
])

export function isOverlay(id: string) {
  return overlays.has(id)
}

type PageOverlayProps = { previous: string }

export function PageOverlay({ previous }: PageOverlayProps) {
  const state = useOrganization()
  const { id, workspace } = state
  const overlay = workspace ? overlays.get(id) : undefined

  const backdropPage =
    previous && !overlays.has(previous) && !["01.04", "04.02", "01.06"].includes(previous) ? previous : overlay?.parent

  const origin = id === "06.02" && state.draft.format === "Article" ? "04.03" : backdropPage
  const background = id === "01.06" ? "01.03" : id
  const parent = (overlay || id === "01.06") && origin ? origin : background

  const backdrop =
    parent === id ? state : { ...state, id: parent, title: catalog.find((c) => c.id === parent)?.title ?? state.title }

  return (
    <>
      <State.Provider value={backdrop}>
        <div className={overlay ? "min-w-0 overflow-x-clip" : undefined}>
          <OrganizationPage />
        </div>
      </State.Provider>
      {workspace && <ActiveOverlay key={workspace.id} parent={parent} />}
    </>
  )
}

function ActiveOverlay({ parent }: { parent: string }) {
  const state = useOrganization()
  const { item, visibility } = useSurface(isOverlay(state.id) ? state : undefined)

  if (!item) {
    return null
  }

  return (
    <State.Provider value={item}>
      <RouteSurface key={item.id} parent={parent} visibility={visibility} />
    </State.Provider>
  )
}

function RouteSurface({ parent, visibility }: { parent: string; visibility: SurfaceVisibility }) {
  const heading = useRef<HTMLHeadingElement>(null)
  const state = useOrganization()
  const { id, workspace, go } = state
  const overlay = overlays.get(id)
  const config = overlay && "Panel" in overlay ? overlay : undefined
  const DialogPanel = overlay && "DialogPanel" in overlay ? overlay.DialogPanel : undefined
  const Panel = config?.Panel
  const embeddedTitle = id === "07.03" || id === "07.14"
  const blogProvider = providers.find((provider) => provider.route === id)

  const largeTitle =
    ["01.02", "02.02", "02.10", "02.12", "10.05"].includes(id) ||
    blogProvider ||
    id.startsWith("14.") ||
    id === "12.06" ||
    ["01.05", "04.05", "04.08", "06.02", "06.03", "06.06", "07.10", "09.15"].includes(id)

  const titleSize = id === "09.15" ? "text-[28px] leading-9" : "text-2xl"

  const largeSheetTitle =
    id.startsWith("01.") ||
    id.startsWith("02.") ||
    id === "07.15" ||
    id === "12.08" ||
    id === "14.03" ||
    id.startsWith("06.") ||
    id.startsWith("09.") ||
    id === "11.06"

  let title = config?.heading

  if (id === "06.05") {
    const target = selectedTarget(state)

    if (target) {
      title = "Retry on " + target.channel
    }
  }

  if (id === "11.06" && state.account.demo && workspace) {
    const name = state.data.preferences["requestName-" + workspace.id]

    if (name) {
      title = "Waiting for " + name.split(" ")[0]
    }
  }

  if (id === "04.05" && state.draft.channels[0]) {
    title = "Publish to " + state.draft.channels[0]
  }

  if (id === "06.02") {
    title = "Publish now?"
  }

  if (id === "06.06" && workspace) {
    title =
      (state.data.preferences["paused-" + workspace.id] === "yes" ? "Resume " : "Pause ") + workspace.name + "’s posts?"
  }

  if (id === "09.12" && state.queries.report) {
    title = "Share " + state.queries.report.period.split(" ")[0] + "’s report"
  }

  if (id === "09.15" && state.queries.report?.sentAt) {
    title = state.queries.report.period.split(" ")[0] + " report sent"
  }

  if (id === "02.02" && workspace) {
    title = workspace.name
  }

  if (id === "02.03" && workspace) {
    title = "Ideas for " + workspace.name
  }

  if (id === "02.06" && state.draft.date) {
    title = new Date(state.draft.date).toLocaleString("en-US", { weekday: "long", hour: "numeric" })
  }

  if (id === "07.15" && state.draft.channels.length) {
    title = "Review " + reviewChannel(state.draft) + " changes"
  }

  const close = (open: boolean) => {
    if (!open) {
      go(parent)
    }
  }

  const inlineHeader = ["01.07", "01.09", "01.15", "02.14"].includes(id)
  const compactHeader = inlineHeader || id === "09.17" || id === "09.19"
  const reportPanel = ["09.08", "09.12", "09.13"].includes(id)
  const hiddenTitle = ["02.10", "11.03", "11.09"].includes(id)

  function sheetHeader() {
    if (inlineHeader) {
      return "sr-only"
    }

    if (compactHeader) {
      return "px-7 pt-7 pr-14 pb-0"
    }

    if (id === "07.15") {
      return "px-[30px] pt-7 pr-14 pb-6 gap-3 border-b"
    }

    if (id === "09.13") {
      return "px-8 pt-8 pr-14 pb-6 border-b"
    }

    return reportPanel ? "px-7 pt-7 pr-14 pb-6 border-b" : "px-7 pt-7 pr-14 border-b"
  }

  const minimumDialogHeight = ["04.05", "06.02", "06.03", "09.15"].includes(id) ? config?.height : undefined

  function dialogLayout() {
    if (id === "09.15") {
      return "max-h-[calc(100svh-3rem)] grid-rows-[auto_minmax(0,1fr)] gap-5 p-5 sm:p-8"
    }

    if (hiddenTitle) {
      return "max-h-[calc(100svh-3rem)] grid-rows-[minmax(0,1fr)] p-7"
    }

    if (embeddedTitle) {
      return "max-h-[calc(100svh-3rem)] grid-rows-[minmax(0,1fr)] overflow-hidden " + (id === "07.03" ? "p-0" : "p-7")
    }

    return "max-h-[calc(100svh-3rem)] grid-rows-[auto_minmax(0,1fr)] p-7 " + (id === "01.02" ? "gap-1.5 pb-6" : "gap-6")
  }

  const body = Panel && (
    <div className="flex min-w-0 min-h-full flex-col gap-5">
      <Suspense fallback={<LoadingContent />}>
        <Panel key={id} parent={parent} />
      </Suspense>
    </div>
  )

  return (
    <>
      {config?.sheet && (
        <Sheet {...visibility} onOpenChange={close}>
          <SheetContent
            initialFocus={heading}
            style={{ maxWidth: config.width, width: "100%" }}
            className={compactHeader ? "overflow-hidden gap-0" : "overflow-hidden"}
          >
            <SheetHeader className={sheetHeader()}>
              <SheetTitle
                ref={heading}
                tabIndex={-1}
                className={
                  largeSheetTitle ? "text-[22px] leading-8 font-semibold outline-none" : "text-xl outline-none"
                }
              >
                {id === "03.11" && (
                  <span className="inline-flex mr-3">
                    <ChannelMark channel="Instagram" decorative />
                  </span>
                )}
                {["02.09", "09.17"].includes(id) ? state.draft.title : title}
              </SheetTitle>
              {id === "07.15" && (
                <p className="text-muted-foreground">
                  {state.draft.title} <span className="mx-2">/</span> {state.nameOf(state.draft.workspaceId)}
                </p>
              )}
            </SheetHeader>
            <div
              className={
                "flex-1 overflow-y-auto pt-1 " +
                (id === "09.13" ? "px-8" : "px-7") +
                (id === "09.08" ? " scroll-pb-24" : " pb-7")
              }
            >
              {body}
            </div>
          </SheetContent>
        </Sheet>
      )}
      {DialogPanel && (
        <Dialog {...visibility} onOpenChange={close}>
          <DialogPanel key={workspace.id + id} />
        </Dialog>
      )}
      {config && !config.sheet && (
        <Dialog {...visibility} onOpenChange={close}>
          <DialogContent
            initialFocus={largeTitle ? heading : undefined}
            style={{
              maxWidth: config.width,
              height: minimumDialogHeight ? undefined : config.height,
              minHeight: minimumDialogHeight ? "min(" + minimumDialogHeight + "px, calc(100svh - 3rem))" : undefined,
              marginTop: config.offsetY
            }}
            className={dialogLayout()}
          >
            {!embeddedTitle && (
              <DialogHeader className={hiddenTitle ? "sr-only" : undefined}>
                {id === "09.15" && (
                  <span
                    className="inline-grid size-[52px] place-items-center rounded-lg bg-secondary text-primary mb-4"
                    aria-hidden
                  >
                    {state.queries.report?.sentAt ? <MailCheck /> : <CalendarClock />}
                  </span>
                )}
                <DialogTitle
                  ref={heading}
                  tabIndex={-1}
                  className={
                    largeTitle ? titleSize + " font-semibold flex items-center gap-[18px] outline-none" : "text-xl"
                  }
                >
                  {blogProvider && <ProviderIcon platform={blogProvider.platform} />}
                  {id === "02.02" && (
                    <span className="[&>span]:size-[42px] [&_svg]:size-[22px]">
                      <Face name={workspace.name} large />
                    </span>
                  )}
                  {title}
                </DialogTitle>
              </DialogHeader>
            )}
            <div className={id === "07.03" ? "min-h-0 overflow-y-auto" : "min-h-0 overflow-y-auto p-1 -m-1"}>
              {body}
            </div>
          </DialogContent>
        </Dialog>
      )}
    </>
  )
}
