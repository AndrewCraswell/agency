import { Alert, AlertDescription } from "@buildkitgg/shadcn/alert"
import { Badge } from "@buildkitgg/shadcn/badge"
import { Button, buttonVariants } from "@buildkitgg/shadcn/button"
import { Card, CardContent } from "@buildkitgg/shadcn/card"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from "@buildkitgg/shadcn/dropdown-menu"
import { Input } from "@buildkitgg/shadcn/input"
import { Label } from "@buildkitgg/shadcn/label"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@buildkitgg/shadcn/table"
import { Tabs, TabsList, TabsTrigger } from "@buildkitgg/shadcn/tabs"
import {
  Activity,
  Search,
  BookOpen,
  Clock,
  Send,
  Link,
  Lock,
  Ellipsis,
  ExternalLink,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Unlink,
  ShieldCheck
} from "lucide-react"
import { useRef, useState, type ReactNode } from "react"
import { ChannelMark } from "../compose/ChannelMark"
import { useOrganization } from "../context"
import { invitePlatforms, platformName } from "../domain/connections"
import { platformByName, channels, sites, type Organization } from "../domain/model"
import { createPost } from "../domain/posts"
import { searchMatch } from "../shell/searchMatch"
import { Choice } from "../ui/Choice"
import { Initials } from "../ui/Face"
import { WorkspacePicker } from "../ui/WorkspacePicker"
import { DestinationList } from "./DestinationList"
import { accountActivity, connectionHealth } from "./health"
import { PendingRequest } from "./PendingRequest"
import { PlatformIcon } from "./PlatformIcon"
import { accountType, expiryDate, invitationPath, validStoreDomain } from "./request"
import { CopyPortalLink } from "./RequestDraft"
import { RequestProgress } from "./RequestProgress"
import { useConnection } from "./useConnection"

type Service = ReturnType<typeof useConnection>

type Account = Organization["accounts"][number]

export function Feedback({ service }: { service: Service }) {
  const { state, result, error, reading } = service

  const issue =
    error ||
    state.warning ||
    (["failed", "expired"].includes(state.status ?? "")
      ? "Connection expired or declined. Start a new connection."
      : "")

  const code = result?.code
  const report = result?.health

  return (
    <>
      {issue && (
        <Alert variant="destructive">
          <AlertDescription>
            {issue}
            {service.refreshError && (
              <Button size="sm" variant="outline" onClick={service.reload}>
                Try again
              </Button>
            )}
          </AlertDescription>
        </Alert>
      )}
      {reading && <output>Refreshing accounts…</output>}
      {state.status === "awaiting_authorization" && (
        <output>Waiting for sign-in. This page checks for updates automatically.</output>
      )}
      {code && state.status !== "connected" && (
        <Card>
          <CardContent>
            <strong>Telegram / @{code.botUsername}</strong>
            {code.instructions.map((line) => (
              <p key={line}>{line}</p>
            ))}
          </CardContent>
        </Card>
      )}
      {report && (
        <Card>
          <CardContent className="grid gap-2">
            <h3 className="flex items-center gap-2">
              <ShieldCheck />
              {state.accounts.find((a) => a.id === report.id)?.name} / {report.status}
            </h3>
            <p>
              Publishing {report.canPost ? "available" : "unavailable"} / Analytics{" "}
              {report.canFetchAnalytics ? "available" : "unavailable"}
            </p>
            {report.tokenExpiresAt && <p>Token expires {new Date(report.tokenExpiresAt).toLocaleString()}</p>}
            {report.needsReconnect && <strong>Reconnect this account to restore access.</strong>}
            {report.issues.map((issue) => (
              <p key={issue}>{issue}</p>
            ))}
          </CardContent>
        </Card>
      )}
    </>
  )
}

type OptionsProps = { service: Service; onSelected?: () => void }

export function Options({ service, onSelected }: OptionsProps) {
  const {
    state: { connection, options },
    perform,
    busy
  } = service

  const [selection, choose] = useState<string[]>([])
  const ids = selection.filter((id) => options.some((o) => o.id === id && !o.connected))

  if (!connection || !options.length) {
    return null
  }

  return (
    <Card>
      <CardContent className="grid gap-4">
        <h2>Choose accounts to connect</h2>
        <DestinationList options={options} ids={ids} choose={choose} busy={busy} />
        <Button
          disabled={busy || service.reading || !!service.refreshError || !ids.length}
          aria-busy={busy}
          onClick={async () => {
            const response = await perform({ action: "select", connection, options: ids })

            if (response?.ok) {
              onSelected?.()
            }
          }}
        >
          {busy ? "Connecting…" : "Connect selected (" + ids.length + ")"}
        </Button>
      </CardContent>
    </Card>
  )
}

function AccountActions({ entry, service }: { entry: Account; service: Service }) {
  const { modals, now } = useOrganization()
  const { perform, busy, state } = service
  const { id: account, name, platform } = entry
  const { reconnect } = connectionHealth(entry, now)
  const disabled = busy || state.pending.includes(account)
  const reconnectUrl = "/accounts/choose-who-signs-in?reconnect=" + encodeURIComponent(account)
  const park = entry.state !== "Parked"
  const invite = invitePlatforms.safeParse(platformByName.get(platform))

  async function confirm(action: "disconnect" | "park" | "unpark") {
    const wording = {
      disconnect: ["Disconnect", "Zernio may cancel scheduled posts and remove the account after its grace period."],
      park: ["Park", "Publishing will pause. Your plan may restrict when you can reactivate this account."],
      unpark: ["Reactivate", "This account will count toward your active accounts and may increase your bill."]
    }[action]

    if (await modals.confirm({ title: wording[0] + " " + name + "?", body: wording[1] })) {
      await perform({ action, account })
    }
  }

  return (
    <div className="flex items-center justify-end gap-1">
      {reconnect && (
        <Button
          size="sm"
          variant="outline"
          disabled={disabled}
          aria-label={"Reconnect " + platform + " for " + name}
          onClick={() => location.assign(reconnectUrl)}
        >
          Reconnect
        </Button>
      )}
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              variant="ghost"
              disabled={disabled}
              size="icon-sm"
              aria-label={"Manage " + name + " on " + platform}
            >
              <Ellipsis />
            </Button>
          }
        />
        <DropdownMenuContent align="end">
          <DropdownMenuItem onClick={() => perform({ action: "check", account })}>
            <Activity />
            Check connection
          </DropdownMenuItem>
          {sites.includes(platform) && (
            <DropdownMenuItem onClick={() => perform({ action: "blogs", account })}>
              <BookOpen />
              Choose blog
            </DropdownMenuItem>
          )}
          {park && !reconnect && (
            <DropdownMenuItem onClick={() => location.assign(reconnectUrl)}>
              <RefreshCw />
              Reconnect
            </DropdownMenuItem>
          )}
          {park && invite.success && (
            <DropdownMenuItem
              onClick={async () => {
                if (
                  await modals.confirm({
                    title: "Request access to " + name + "?",
                    body: "Create a private link valid for seven days. You can copy it to share with the account owner."
                  })
                ) {
                  await perform({ action: "invite", account, platforms: [invite.data] })
                }
              }}
            >
              <Link />
              Request reconnection
            </DropdownMenuItem>
          )}
          <DropdownMenuItem onClick={() => confirm(park ? "park" : "unpark")}>
            {park ? <Pause /> : <Play />}
            {park ? "Park account" : "Reactivate"}
          </DropdownMenuItem>
          <DropdownMenuItem variant="destructive" onClick={() => confirm("disconnect")}>
            <Unlink />
            Disconnect
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}

function Invitations({ service }: { service: Service }) {
  const { state, perform, busy, reading } = service
  const { modals, workspace, go, highlighted } = useOrganization()

  const pending = (status: string) => (status === "pending" ? "Waiting for the client" : "Not connected")

  return (
    <div className="grid gap-5">
      <h2 id="requests-title">{workspace.name}</h2>
      {!reading && !service.error && !state.warning && !state.invites.length && <p>No requests yet.</p>}
      {state.invites.map((item) => (
        <section
          key={item.id}
          {...searchMatch(item.id === highlighted)}
          aria-label={"Connection request for " + (item.recipient || workspace.name)}
          className="connection-surface grid gap-4 border-b pb-6 last:border-0"
        >
          <div className="flex items-center justify-between gap-2">
            <b>
              {item.steps.filter((step) => step.connected).length} of {item.steps.length} connected
            </b>
            <Badge className="capitalize" variant="outline">
              {item.status}
            </Badge>
          </div>
          <RequestProgress
            title={item.sentAt ? "Link sent " + expiryDate(item.sentAt) : "Link for " + workspace.name}
            recipient={item.recipient}
            pending={pending(item.status)}
            rows={item.steps.map((step) => ({ platform: platformName(step.platform), connected: step.connected }))}
          />
          {item.message && <p className="whitespace-pre-wrap wrap-anywhere bg-muted p-3 rounded-lg">{item.message}</p>}
          {item.inviteUrl && (
            <>
              <Alert className="bg-secondary text-secondary-foreground border-0">
                <Clock />
                <AlertDescription>
                  The link expires on{" "}
                  {new Date(item.expiresAt).toLocaleDateString("en-US", { month: "long", day: "numeric" })}.
                </AlertDescription>
              </Alert>
              <div className="grid gap-3 [&_svg]:size-4 [&_a]:text-[13px]">
                <a href={invitationPath(item.id)} target="_blank" className={buttonVariants()} rel="noreferrer">
                  <Send />
                  {item.sentAt ? "Review reminder" : "Review invitation"}
                </a>
                <CopyPortalLink link={item.inviteUrl} />
                <a
                  href={item.inviteUrl}
                  target="_blank"
                  className={buttonVariants({ variant: "ghost", size: "sm" })}
                  rel="noreferrer"
                >
                  <ExternalLink /> Preview portal
                </a>
              </div>
            </>
          )}
          {item.status === "expired" && (
            <>
              <p>
                {item.renewalRequested
                  ? "The client requested a new link."
                  : "This link expired " + expiryDate(item.expiresAt) + "."}
              </p>
              {item.renewalRequested ? (
                <Button
                  disabled={busy || reading}
                  onClick={async () => {
                    const response = await perform({
                      action: "invite",
                      replaces: item.id,
                      platforms: item.steps.filter((step) => !step.connected).map((step) => step.platform),
                      details: { recipient: item.recipient, message: item.message }
                    })

                    if (response?.invite) {
                      document.getElementById("requests-title")?.scrollIntoView()
                    }
                  }}
                >
                  Create link for remaining accounts
                </Button>
              ) : (
                <Button onClick={() => go("11.05")}>Prepare new link</Button>
              )}
            </>
          )}
          {(item.status === "pending" || item.status === "revoking") && (
            <Button
              variant="ghost"
              className="text-destructive bg-destructive/5 mt-4"
              size="sm"
              disabled={busy}
              onClick={async () => {
                if (
                  await modals.confirm({
                    title: "Revoke this link?",
                    body: "The client will need a new link to finish. Connected accounts will stay connected."
                  })
                ) {
                  await perform({ action: "revoke", invite: item.id })
                }
              }}
            >
              {item.status === "revoking" ? "Retry revocation" : "Revoke link"}
            </Button>
          )}
        </section>
      ))}
    </div>
  )
}

type AccountRowProps = {
  highlighted?: boolean
  name: string
  platform: string
  status: string
  posts?: string
  sender?: string
  children: ReactNode
}

function AccountRow({ name, platform, status, posts, sender, children, highlighted }: AccountRowProps) {
  const waiting = status === "Waiting for client"
  const reconnect = ["Reconnect", "Expired", "Disconnected"].includes(status)
  const color = status === "Connected" ? "bg-green-700" : "bg-amber-600"
  const accountColor = reconnect ? "bg-destructive" : color

  const description =
    platform === "Google Business" ? "Google Business location" : platform + " " + accountType(platform)

  return (
    <TableRow
      {...searchMatch(!!highlighted)}
      className="max-md:grid max-md:grid-cols-[1fr_auto] max-md:items-center max-md:gap-y-2 max-md:p-3"
    >
      <TableCell className="font-medium whitespace-normal wrap-anywhere max-md:col-span-2">
        <span className="flex gap-3 items-center">
          <PlatformIcon platform={platform} />
          <span className="grid gap-0.5">
            {name}
            <small className="font-normal">{waiting ? description : platform}</small>
          </span>
        </span>
      </TableCell>
      <TableCell>
        <Badge variant="outline" className="rounded-full font-normal">
          <span className={"size-1.5 rounded-full " + (waiting ? "bg-blue-600" : accountColor)} />
          {reconnect ? "Disconnected" : status}
        </Badge>
      </TableCell>
      <TableCell
        className={
          posts ? "max-md:col-span-2" + (reconnect ? " text-destructive" : "") : "text-muted-foreground max-md:hidden"
        }
      >
        <span className="md:hidden">Posts </span>
        {posts || "None"}
      </TableCell>
      <TableCell
        className={sender ? "whitespace-normal wrap-anywhere max-md:col-span-2" : "text-muted-foreground max-md:hidden"}
      >
        {sender ? (
          <span className="flex items-center gap-2">
            <span aria-hidden="true">
              <Initials name={sender} />
            </span>
            <span>
              <span className="md:hidden">Requested by </span>
              {sender}
            </span>
          </span>
        ) : (
          "—"
        )}
      </TableCell>
      <TableCell className="text-right max-md:col-start-2 max-md:row-start-2">{children}</TableCell>
    </TableRow>
  )
}

export function ManagedAccounts() {
  const { account, id, go, workspace, edit, data, highlighted, now } = useOrganization()
  const service = useConnection("")
  const { state, result, reload, reading, busy } = service
  const blog = id.startsWith("05.")
  const [filter, changeFilter] = useState("All accounts")
  const [query, search] = useState("")
  const searchField = useRef<HTMLInputElement>(null)
  const term = query.trim().toLowerCase()
  const matches = (name: string, platform: string) => (name + " " + platform).toLowerCase().includes(term)
  const destinations = state.accounts.filter((item) => sites.includes(item.platform) === blog)

  const issues = destinations.filter((item) => connectionHealth(item, now).reconnect)
  const disconnected = issues.filter((item) => connectionHealth(item, now).expired)
  const activity = accountActivity(data.posts, destinations, disconnected, workspace.id)
  const ready = !reading && !service.error && !state.warning
  const filtered = filter === "Needs action" ? issues : []
  const rows = filter === "All accounts" ? destinations : filtered
  const requests = blog ? [] : state.invites.filter((item) => item.status === "pending" && item.inviteUrl)

  const waiting = requests.flatMap((item) =>
    item.steps.filter((step) => !step.connected).map((step) => ({ item, platform: platformName(step.platform) }))
  )

  const results = rows.filter((entry) => matches(entry.name, entry.platform))

  const outstanding =
    filter === "Needs action" ? [] : waiting.filter(({ platform }) => matches(workspace.name, platform))

  if (!account.connected) {
    return (
      <output>
        Zernio isn’t configured for this organization. Ask the organization owner to enable account connections.
      </output>
    )
  }

  return (
    <section className="grid min-w-0 grid-cols-1 gap-5 py-3">
      <header className="flex flex-wrap items-center gap-3">
        <div className="grow">
          <h1>Accounts</h1>
          <p className="text-muted-foreground">Manage {workspace.name}’s publishing destinations.</p>
        </div>
        {account.session?.role !== "Member" && <WorkspacePicker />}
        <Button variant="outline" size="icon" disabled={busy || reading} aria-label="Refresh accounts" onClick={reload}>
          <RefreshCw className={reading ? "motion-safe:animate-spin" : ""} />
        </Button>
        <Button variant="outline" onClick={() => go("11.05")}>
          <Link />
          Request access
        </Button>
        <Button onClick={() => go(blog ? "05.02" : "11.02")}>
          <Plus />
          {blog ? "Connect a site" : "Connect an account"}
        </Button>
      </header>
      <Tabs
        value={id}
        onValueChange={(page) => {
          search("")
          changeFilter("All accounts")
          go(page)
        }}
        className="overflow-x-auto"
      >
        <TabsList
          variant="line"
          aria-label="Publishing destinations"
          className="sm:gap-8 [&_[data-active]]:text-primary [&_[data-active]]:after:bg-primary"
        >
          <TabsTrigger value="11.01">Social accounts</TabsTrigger>
          <TabsTrigger value="05.01">Blog sites</TabsTrigger>
          <TabsTrigger value="11.06">Access requests</TabsTrigger>
        </TabsList>
      </Tabs>
      <Feedback service={service} />
      <Options key={state.connection} service={service} />
      {disconnected.length > 0 && (
        <Alert className="flex flex-wrap gap-3 items-center bg-destructive/5 border-none text-destructive">
          <Unlink />
          <AlertDescription className="block grow text-inherit">
            <b>
              {disconnected.map((a) => a.platform).join(", ")} {disconnected.length === 1 ? "is" : "are"} disconnected.
            </b>{" "}
            {activity.held
              ? activity.held + (activity.held === 1 ? " post is on hold." : " posts are on hold.")
              : "Reconnect to resume publishing."}
          </AlertDescription>
          {filter !== "Needs action" && (
            <Button size="sm" variant="outline" onClick={() => changeFilter("Needs action")}>
              Review accounts
            </Button>
          )}
        </Alert>
      )}
      {requests.map((item) => (
        <PendingRequest key={item.id} item={item} />
      ))}
      {!blog && state.invites.some((item) => item.renewalRequested && item.status === "expired") && (
        <Button variant="outline" onClick={() => go("11.06")}>
          Review requests for new links
        </Button>
      )}
      {result?.blogs && (
        <Card>
          <CardContent className="grid gap-3">
            <h2>Choose a blog for your article</h2>
            {!result.blogs.length && <p>No blogs available on this site.</p>}
            {result.blogs.map((b) => (
              <Button
                variant="outline"
                key={b.id}
                disabled={busy || !destinations.some((a) => a.id === b.accountId)}
                onClick={() => {
                  const destination = destinations.find((a) => a.id === b.accountId)

                  if (!destination) {
                    return
                  }

                  const p = createPost("Article", workspace.id)
                  edit({
                    ...p,
                    channels: [destination.platform],
                    variants: { blog: b.title, blogId: b.id, accountId: b.accountId }
                  })
                }}
              >
                <BookOpen />
                {b.title}
              </Button>
            ))}
          </CardContent>
        </Card>
      )}
      <div className="connection-surface flex items-center justify-between flex-wrap gap-2 border-b">
        <Tabs value={filter} onValueChange={changeFilter} className="overflow-x-auto">
          <TabsList
            variant="line"
            aria-label="Account status"
            className="[&_[data-active]]:text-primary [&_[data-active]]:after:bg-primary [&_[role=tab]]:text-[13px] max-sm:[&_[role=tab]]:text-xs max-sm:[&_[role=tab]]:px-1"
          >
            <TabsTrigger value="All accounts">
              All <small>{destinations.length + waiting.length}</small>
            </TabsTrigger>
            <TabsTrigger value="Needs action">
              Needs action {issues.length > 0 && <small>{issues.length}</small>}
            </TabsTrigger>
            {!blog && (
              <TabsTrigger value="Waiting for client">
                Waiting for client <small>{waiting.length}</small>
              </TabsTrigger>
            )}
          </TabsList>
        </Tabs>
        <div className="relative mb-1 max-sm:w-full">
          <Search className="absolute top-1/2 -translate-y-1/2 left-3 size-4 text-muted-foreground pointer-events-none" />
          <Input
            type="search"
            onKeyDown={(event) => {
              if (event.key === "Escape" && query) {
                event.preventDefault()
                event.stopPropagation()
                search("")
              }
            }}
            ref={searchField}
            aria-label="Search accounts"
            placeholder="Search accounts"
            className="pl-9 sm:w-52"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </div>
      </div>
      <div className="connection-surface rounded-xl border overflow-hidden">
        <Table
          aria-label={blog ? "Blog sites" : "Social accounts"}
          aria-busy={reading}
          className="max-md:block max-md:[&_td]:p-0 md:[&_td]:px-4 [&_th]:px-4 md:[&_td]:h-14 [&_th]:text-xs [&_th]:text-muted-foreground text-[13px]"
        >
          <TableHeader className="max-md:sr-only">
            <TableRow className="bg-muted/50">
              <TableHead>Account</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Posts</TableHead>
              <TableHead>Requested by</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody className="max-md:block">
            {results.map((item) => (
              <AccountRow
                key={item.id}
                highlighted={item.id === highlighted}
                name={item.name}
                platform={item.platform}
                status={connectionHealth(item, now).label}
                posts={activity.label(item.id)}
              >
                <AccountActions entry={item} service={service} />
              </AccountRow>
            ))}
            {outstanding.map(({ item, platform }) => (
              <AccountRow
                key={item.id + platform}
                name={workspace.name}
                platform={platform}
                status="Waiting for client"
                sender={item.sender}
              >
                {item.inviteUrl && (
                  <a
                    href={invitationPath(item.id)}
                    target="_blank"
                    rel="noreferrer"
                    className={buttonVariants({ variant: "outline", size: "sm" })}
                  >
                    {item.sentAt ? "Review reminder" : "Review invitation"}
                  </a>
                )}
              </AccountRow>
            ))}
          </TableBody>
        </Table>
      </div>
      {term && ready && (
        <output className="flex gap-3 items-center">
          {results.length + outstanding.length === 0
            ? "No matching accounts."
            : "Matching accounts " + (results.length + outstanding.length)}
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              search("")
              searchField.current?.focus()
            }}
          >
            Clear search
          </Button>
        </output>
      )}
      {!term && ready && filter === "Needs action" && !rows.length && <p>No accounts need attention.</p>}
      {!term && ready && filter === "Waiting for client" && !waiting.length && <p>No pending accounts.</p>}
      {!term && ready && filter === "All accounts" && !destinations.length && !waiting.length && (
        <p className="text-muted-foreground">
          No {blog ? "sites" : "social accounts"} connected for {workspace.name}.
        </p>
      )}
    </section>
  )
}

export function ConnectionPanel({ initial = "" }: { initial?: string }) {
  const { id, workspace, go, account, data } = useOrganization()
  const blog = id.startsWith("05.")
  const choices = blog ? sites : channels
  const reconnect = typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("reconnect")

  const existing = reconnect
    ? data.accounts.find((a) => a.id === reconnect && a.workspaceId === workspace.id)
    : undefined

  const [choice, set] = useState(initial || choices[0])
  const platform = existing?.platform ?? choice
  const connectLabel = existing ? "Reconnect" : "Connect " + platform
  const [shop, write] = useState("")
  const needsDomain = platform === "Shopify"
  const invalidShop = needsDomain && !validStoreDomain(shop)
  const service = useConnection(platform)
  const { result, busy, enabled, connect, state } = service
  const back = blog || sites.includes(platform) ? "05.01" : "11.01"

  if (!account.connected) {
    return <p>Zernio isn’t enabled for this organization.</p>
  }

  if (reconnect && !existing) {
    return service.reading ? (
      <output>Loading account…</output>
    ) : (
      <p>Choose the account again from the current client’s accounts.</p>
    )
  }

  if (id === "11.06") {
    return (
      <>
        <Feedback service={service} />
        <Invitations service={service} />
      </>
    )
  }

  if (id === "11.04" || result?.code || state.options.length) {
    return (
      <>
        <Feedback service={service} />
        <Options key={state.connection} service={service} onSelected={() => go(back)} />
        {!service.reading && !state.options.length && !service.error && !result?.code && (
          <output>No accounts are waiting for selection.</output>
        )}
        <Button onClick={() => go(back)}>Back to accounts</Button>
      </>
    )
  }

  async function start() {
    const response = await connect(undefined, {
      account: existing?.id,
      shop: platform === "Shopify" ? shop : undefined
    })

    if (response && !response.authUrl && !response.code) {
      go(back)
    }
  }

  if (existing && !sites.includes(platform)) {
    return (
      <div className="flex flex-col gap-5 sm:min-h-[398px]">
        <span className="[&_img]:size-7 [&_svg]:size-7">
          <ChannelMark channel={platform} decorative />
        </span>
        <h2 className="text-[22px] mt-3">Reconnect {platform}</h2>
        <p className="text-muted-foreground wrap-anywhere">
          Sign in to reconnect {existing.name} for {workspace.name}. Return here to confirm the connection.
        </p>
        <Feedback service={service} />
        <Alert className="bg-secondary text-secondary-foreground border-none mt-auto [&_div]:text-inherit">
          <Lock />
          <AlertDescription>Your password stays with {platform}.</AlertDescription>
        </Alert>
        <Button
          className="mb-5 mt-6 grid grid-cols-[1rem_1fr]"
          disabled={!enabled || busy || service.reading}
          onClick={start}
        >
          <ExternalLink />
          Reconnect
        </Button>
      </div>
    )
  }

  return (
    <div className="grid gap-5">
      <h2>{workspace.name}</h2>
      <p>Sign in with the provider to grant Outstand access. Your password stays with the provider.</p>
      {existing ? (
        <b>
          {existing.name} / {platform}
        </b>
      ) : (
        <Label>
          Platform
          <Choice options={choices} label="Platform" value={platform} onChange={set} />
        </Label>
      )}
      {platform === "Shopify" && (
        <div className="grid gap-2">
          <Label htmlFor="shop-domain">Store domain</Label>
          <Input
            id="shop-domain"
            placeholder="your-store.myshopify.com"
            required
            value={shop}
            onChange={(e) => write(e.target.value)}
            aria-invalid={invalidShop && !!shop}
            aria-describedby="shop-instructions"
            autoComplete="off"
          />
          <small id="shop-instructions" className={invalidShop && shop ? "text-destructive" : "text-muted-foreground"}>
            Enter your store name followed by .myshopify.com without https:// or a path.
          </small>
        </div>
      )}
      <Feedback service={service} />
      <div className="flex flex-wrap gap-3 justify-end">
        <Button variant="outline" onClick={() => go(back)}>
          Cancel
        </Button>
        <Button disabled={!enabled || busy || invalidShop || service.reading} aria-busy={busy} onClick={start}>
          <ExternalLink />
          {busy ? "Connecting…" : connectLabel}
        </Button>
      </div>
    </div>
  )
}
