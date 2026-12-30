import { Button, buttonVariants } from "@buildkitgg/shadcn/button"
import {
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@buildkitgg/shadcn/dialog"
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem
} from "@buildkitgg/shadcn/dropdown-menu"
import { Input } from "@buildkitgg/shadcn/input"
import { Label } from "@buildkitgg/shadcn/label"
import { Textarea } from "@buildkitgg/shadcn/textarea"
import { toast } from "@buildkitgg/shadcn/toast"
import { Copy, Eye, Link, Mail, Plus, Send, ShieldCheck, X } from "lucide-react"
import { useRef, useState } from "react"
import { ChannelMark } from "../compose/ChannelMark"
import { useOrganization } from "../context"
import { requestDetails, platformName } from "../domain/connections"
import { channels } from "../domain/model"
import { accountChoices, canRequest, matchingRequest, expiryDate, invitationPath } from "./request"
import { useConnection } from "./useConnection"
import { useRequestDraft } from "./useRequestDraft"

type RequestDraftProps = {
  draft: ReturnType<typeof useRequestDraft>
  platforms: string[]
  service: ReturnType<typeof useConnection>
  onChange: (names: string[]) => void
  onBack: () => void
}

export function RequestDraft(props: RequestDraftProps) {
  const heading = useRef<HTMLHeadingElement>(null)
  const issued = props.service.result?.invite

  return (
    <DialogContent
      initialFocus={heading}
      className="connection-surface max-h-[calc(100svh-2rem)] sm:max-w-[560px] gap-0 p-0 grid-rows-[auto_minmax(0,1fr)_auto]"
    >
      <DialogHeader className="px-6 pt-5 pr-12 pb-4">
        <DialogTitle tabIndex={-1} ref={heading} className="text-base leading-5 font-semibold outline-none">
          {issued ? "Your connect link is ready" : "Ask the client to connect"}
        </DialogTitle>
        <DialogDescription className="text-[13px]">
          Share one private link. The client signs in on each platform’s own page.
        </DialogDescription>
      </DialogHeader>
      <RequestEditor {...props} />
    </DialogContent>
  )
}

export function SetupRequest() {
  const { data, workspace } = useOrganization()
  const { requestable } = accountChoices(data, workspace.id)
  const draft = useRequestDraft()

  return <SetupEditor key={requestable.join(",")} draft={draft} platforms={requestable} />
}

function SetupEditor({ platforms, draft }: Pick<RequestDraftProps, "platforms" | "draft">) {
  const service = useConnection("")

  return <RequestEditor service={service} draft={draft} platforms={platforms} />
}

type RequestEditorProps = Pick<RequestDraftProps, "platforms" | "service" | "draft"> &
  Partial<Pick<RequestDraftProps, "onChange" | "onBack">>

function RequestEditor({ platforms, service, onChange, onBack, draft }: RequestEditorProps) {
  const { account, workspace, status } = useOrganization()
  const { result, error, state, reading, refreshError } = service
  const busy = service.busy || (account.demo && status === "Saving…")
  const existing = matchingRequest(state.invites, platforms)
  const issued = existing ?? (reading ? result?.invite : undefined)
  const displayed = issued ? issued.steps.map((step) => platformName(step.platform)) : platforms
  const { email, setEmail, message, setMessage, preview } = draft

  const details = requestDetails.safeParse({
    recipient: email.trim() || undefined,
    message: message.trim() || undefined
  })

  const more = channels.filter((name) => canRequest(name) && !platforms.includes(name))
  const locked = !!issued || busy
  const createLabel = busy ? "Creating link…" : "Create link"
  const Footer = onBack ? DialogFooter : "footer"

  function create() {
    if (!details.success || !platforms.length) {
      return
    }

    if (account.demo) {
      void preview(platforms)

      return
    }

    void service.invite(platforms, details.data)
  }

  return (
    <>
      <div className={"grid gap-4 text-[13px] " + (onBack ? "overflow-y-auto px-6 pt-1 pb-5" : "pt-5")}>
        <div className="grid gap-1.5">
          <Label htmlFor="client-email" className="text-[13px]">
            Client email (optional)
          </Label>
          <div className="relative">
            <Mail size={15} aria-hidden="true" className="absolute top-2 left-2.5 text-muted-foreground" />
            <Input
              type="email"
              id="client-email"
              className="h-8 pl-8 text-[13px]"
              autoComplete="off"
              placeholder="name@example.com"
              readOnly={locked}
              value={issued ? (issued.recipient ?? "") : email}
              maxLength={254}
              aria-invalid={!issued && !details.success}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          {!issued && !details.success && <small role="alert">Enter a valid email address or leave it blank.</small>}
        </div>
        <fieldset className="min-w-0">
          <legend className="font-medium mb-1.5">Accounts to connect</legend>
          <div className="flex flex-wrap gap-1.5 items-center border rounded-lg px-2 py-1.5">
            {displayed.map((name) => (
              <span
                key={name}
                className="inline-flex items-center gap-1 rounded-md bg-muted px-1.5 min-h-6.5 text-xs font-medium"
              >
                <ChannelMark channel={name} decorative />
                {name}
                {issued?.steps.some((step) => step.connected && platformName(step.platform) === name) && (
                  <span className="text-primary">Connected</span>
                )}
                {onChange && !locked && (
                  <Button
                    variant="ghost"
                    size="icon-xs"
                    aria-label={"Remove " + name}
                    onClick={() => onChange(platforms.filter((p) => p !== name))}
                  >
                    <X />
                  </Button>
                )}
              </span>
            ))}
            {!platforms.length && !onChange && <small>Choose platforms to include in the request.</small>}
            {onChange && !locked && !!more.length && (
              <DropdownMenu>
                <DropdownMenuTrigger render={<Button variant="ghost" size="xs" className="text-muted-foreground" />}>
                  <Plus />
                  Add
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start">
                  {more.map((name) => (
                    <DropdownMenuItem key={name} onClick={() => onChange([...platforms, name])}>
                      <ChannelMark channel={name} decorative />
                      {name}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
        </fieldset>
        <div className="grid gap-1.5">
          <Label htmlFor="client-note" className="text-[13px]">
            Message (optional)
          </Label>
          <Textarea
            id="client-note"
            className="min-h-18 text-[13px] leading-5"
            placeholder={"Add a personal note for " + workspace.name}
            maxLength={1200}
            readOnly={locked}
            value={issued ? (issued.message ?? "") : message}
            onChange={(e) => setMessage(e.target.value)}
          />
        </div>
        {issued ? (
          <div className="grid gap-2">
            <Label htmlFor="client-link">Link</Label>
            <div className="flex gap-2">
              <Input
                id="client-link"
                className="h-8 min-w-0"
                readOnly
                value={issued.inviteUrl}
                onFocus={(e) => e.target.select()}
              />
              <CopyPortalLink link={issued.inviteUrl} />
            </div>
            <small>Expires {expiryDate(issued.expiresAt)}. You can revoke it in Accounts.</small>
            {["127.0.0.1", "localhost"].includes(new URL(issued.inviteUrl).hostname) && (
              <small>This local link only works on this computer.</small>
            )}
            <div className="flex flex-wrap gap-4">
              <a
                href={issued.inviteUrl}
                target="_blank"
                rel="noreferrer"
                className="text-primary underline underline-offset-2"
              >
                Preview portal
              </a>
            </div>
          </div>
        ) : (
          <div className="grid gap-1.5">
            {account.demo && onBack && (
              <>
                <strong className="text-[13px]">Client link</strong>
                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-2 grow text-[13px] text-muted-foreground rounded-lg bg-muted px-2.5 h-8">
                    <Link size={15} aria-hidden="true" />
                    <span>
                      Preview only<span className="max-sm:hidden">. No link created.</span>
                    </span>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy || !platforms.length || !details.success}
                    onClick={() => void preview(platforms, "11.08")}
                  >
                    <Eye /> Preview portal
                  </Button>
                </div>
              </>
            )}
            <small>
              {account.demo
                ? "Sign in to create a link you can share."
                : "The link expires in 7 days. You can revoke it in Accounts."}
            </small>
          </div>
        )}
        <div className="flex items-start gap-2.5 rounded-lg p-3 sm:min-h-[54px] bg-muted/60 text-muted-foreground text-xs leading-[18px]">
          <ShieldCheck size={16} aria-hidden="true" className="text-primary shrink-0" />
          {issued
            ? "Anyone with this link can connect the requested accounts. Only share it with the client."
            : "The client sees your name and message. Their passwords stay with each platform."}
        </div>
        {error && (
          <p role="alert" className="text-destructive">
            {error}
            {refreshError && (
              <Button size="sm" variant="outline" onClick={service.reload}>
                Try again
              </Button>
            )}
          </p>
        )}
      </div>
      <Footer className={onBack ? "px-4 py-3 border-t bg-muted/50 rounded-b-xl" : "flex flex-wrap gap-2 mt-4"}>
        {onBack &&
          (issued ? (
            <DialogClose render={<Button variant="outline" size="sm" />}>Done</DialogClose>
          ) : (
            <Button size="sm" variant="outline" disabled={busy} onClick={onBack}>
              Back
            </Button>
          ))}
        {issued ? (
          <a
            className={buttonVariants({ size: "sm" })}
            href={invitationPath(issued.id)}
            target="_blank"
            rel="noreferrer"
          >
            <Send />
            Review invitation
          </a>
        ) : (
          <Button
            size="sm"
            disabled={
              busy ||
              reading ||
              !!refreshError ||
              !platforms.length ||
              !details.success ||
              (!account.connected && !account.demo)
            }
            onClick={create}
          >
            {account.demo ? <Eye /> : <Link />}
            {account.demo ? "Preview invitation" : createLabel}
          </Button>
        )}
      </Footer>
    </>
  )
}

export function CopyPortalLink({ link }: { link: string }) {
  const [manual, showManual] = useState(false)

  async function copy() {
    try {
      await navigator.clipboard.writeText(link)
      toast.add({ title: "Link copied" })
    } catch {
      showManual(true)
      toast.add({ title: "Select and copy the link." })
    }
  }

  if (manual) {
    return <Input readOnly aria-label="Invitation link" onFocus={(e) => e.target.select()} value={link} />
  }

  return (
    <Button variant="outline" size="sm" className="text-[13px]" onClick={copy}>
      <Copy />
      Copy link
    </Button>
  )
}
