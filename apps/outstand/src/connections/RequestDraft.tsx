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
import type { useRequestDraft } from "./useRequestDraft"

type RequestDraftProps = {
  draft: ReturnType<typeof useRequestDraft>
  platforms: string[]
  service: ReturnType<typeof useConnection>
  onChange: (names: string[]) => void
  onBack: () => void
}

function issuedRequest(service: RequestDraftProps["service"], platforms: string[]) {
  const existing = matchingRequest(service.state.invites, platforms)

  return (
    existing ??
    (service.reading && service.result?.invite ? matchingRequest([service.result.invite], platforms) : undefined)
  )
}

export function RequestDraft(props: RequestDraftProps) {
  const heading = useRef<HTMLHeadingElement>(null)
  const issued = issuedRequest(props.service, props.platforms)

  return (
    <DialogContent
      initialFocus={heading}
      className="connection-surface max-h-[calc(100svh-2rem)] sm:max-w-[560px] gap-0 p-0 grid-rows-[auto_minmax(0,1fr)_auto]"
    >
      <DialogHeader className="px-6 pt-5 pr-12 pb-4">
        <DialogTitle
          aria-live="polite"
          tabIndex={-1}
          ref={heading}
          className="text-base leading-5 font-semibold outline-none"
        >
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

export function SetupRequest({ draft }: Pick<RequestDraftProps, "draft">) {
  const { data, workspace, settings } = useOrganization()
  const { requestable, connected } = accountChoices(data, workspace.id)
  const service = useConnection("")

  return (
    <section className="grid min-w-0">
      <RequestEditor
        service={service}
        draft={draft}
        platforms={requestable}
        connected={connected}
        onChange={(names) => settings("request-" + workspace.id, names.join(","))}
      />
    </section>
  )
}

type RequestEditorProps = Omit<RequestDraftProps, "onBack"> & {
  onBack?: () => void
  connected?: Set<string>
}

function RequestEditor({ platforms, service, onChange, onBack, draft, connected }: RequestEditorProps) {
  const { account, workspace, status } = useOrganization()
  const { error, reading, refreshError } = service
  const busy = service.busy || (account.demo && status === "Saving…")
  const issued = issuedRequest(service, platforms)

  const lifetime = account.demo
    ? "Sign in to create a link you can share."
    : "The link expires in 7 days. You can revoke it in Accounts."

  const { email, setEmail, message, setMessage, preview } = draft

  const details = requestDetails.safeParse({
    recipient: email.trim() || undefined,
    message: message.trim() || undefined
  })

  const locked = !!issued || service.busy
  const createLabel = busy ? "Creating link…" : "Create link"
  const Footer = onBack ? DialogFooter : "footer"

  function create() {
    if (locked || busy || reading || refreshError || !details.success || !platforms.length) {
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
      <div
        className={
          onBack ? "grid gap-4 text-[13px] overflow-y-auto px-6 pt-1 pb-5" : "grid gap-4 xl:gap-[30px] text-sm xl:pt-5"
        }
      >
        <div className="grid gap-1.5">
          <Label htmlFor="client-email" className="text-[13px]">
            Client email (optional)
          </Label>
          <div className="relative">
            <Mail
              size={15}
              aria-hidden="true"
              className={
                onBack
                  ? "absolute top-2 left-2.5 text-muted-foreground"
                  : "absolute right-3 top-3 text-muted-foreground"
              }
            />
            <Input
              type="email"
              id="client-email"
              className={onBack ? "h-8 pl-8 md:text-[13px]" : "h-10 pr-10 bg-background"}
              autoComplete="off"
              placeholder="name@example.com"
              readOnly={locked}
              value={issued ? (issued.recipient ?? "") : email}
              maxLength={254}
              aria-invalid={!issued && !details.success}
              aria-describedby={!issued && !details.success ? "client-email-error" : undefined}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          {!issued && !details.success && (
            <small id="client-email-error" role="alert">
              Enter a valid email address or leave it blank.
            </small>
          )}
        </div>
        <RequestPlatforms
          platforms={platforms}
          onChange={onChange}
          connected={connected}
          issued={issued}
          modal={!!onBack}
          locked={locked}
        />
        <div className="grid gap-1.5">
          <Label htmlFor="client-note" className={onBack ? "text-[13px]" : "sr-only"}>
            Message (optional)
          </Label>
          <Textarea
            id="client-note"
            className={
              onBack
                ? "min-h-18 text-[13px] leading-5"
                : "min-h-21 xl:min-h-[104px] bg-background text-sm md:text-[15px] leading-5 px-4 py-3 rounded-xl"
            }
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
              {onBack && <CopyPortalLink link={issued.inviteUrl} />}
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
          onBack && (
            <div className="grid gap-1.5">
              {account.demo && (
                <>
                  <span className="text-[13px] font-medium">Client link</span>
                  <div className="flex items-center gap-2">
                    <div className="flex items-center min-w-0 gap-2 grow text-[13px] text-muted-foreground rounded-lg border px-2.5 h-8">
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
          )
        )}
        {onBack && (
          <div className="flex items-start gap-2.5 rounded-lg p-3 sm:min-h-[54px] bg-muted/60 text-muted-foreground text-xs leading-[18px]">
            <ShieldCheck size={16} aria-hidden="true" className="text-primary shrink-0" />
            {issued
              ? "Anyone with this link can connect the requested accounts. Only share it with the client."
              : "The client sees your name and message. Their passwords stay with each platform."}
          </div>
        )}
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
      <Footer
        className={
          onBack
            ? "px-4 py-3 border-t bg-muted/50 rounded-b-xl"
            : "flex flex-wrap gap-3 xl:gap-4 mt-5 xl:mt-8 [&>button]:h-[42px] [&>a]:h-[42px] [&>button]:text-[13px] [&>a]:text-[13px] xl:[&>:first-child]:min-w-[262px] xl:[&>:nth-child(2)]:min-w-[185px]"
        }
      >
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
            aria-busy={busy || reading}
            onClick={create}
          >
            {account.demo ? <Eye /> : <Link />}
            {account.demo ? "Preview invitation" : createLabel}
          </Button>
        )}
        {!onBack && issued && <CopyPortalLink link={issued.inviteUrl} />}
        {!onBack && !issued && account.demo && (
          <Button
            variant="outline"
            disabled={busy || !platforms.length || !details.success}
            onClick={() => void preview(platforms, "11.08")}
          >
            <Eye /> Preview portal
          </Button>
        )}
      </Footer>
      {!onBack && (
        <p className="mt-5 xl:mt-10 text-sm text-muted-foreground">
          {issued ? "Anyone with the link can connect these accounts. Share it only with your client." : lifetime}
        </p>
      )}
    </>
  )
}

type RequestPlatformsProps = Pick<RequestEditorProps, "platforms" | "onChange" | "connected"> & {
  issued: ReturnType<typeof issuedRequest>
  modal: boolean
  locked: boolean
}

function RequestPlatforms({ platforms, onChange, connected, issued, modal, locked }: RequestPlatformsProps) {
  const [removed, setRemoved] = useState<{ name: string; index: number }>()
  const undo = useRef<HTMLButtonElement>(null)
  const add = useRef<HTMLButtonElement>(null)
  const displayed = issued ? issued.steps.map((step) => platformName(step.platform)) : platforms
  const more = channels.filter((name) => canRequest(name) && !platforms.includes(name) && !connected?.has(name))

  function remove(name: string) {
    setRemoved({ name, index: platforms.indexOf(name) })
    onChange(platforms.filter((p) => p !== name))
    requestAnimationFrame(() => undo.current?.focus())
  }

  function insert(name: string, index = platforms.length) {
    const next = [...platforms]
    next.splice(index, 0, name)
    onChange(next)
    setRemoved(undefined)
  }

  return (
    <fieldset className={modal ? "min-w-0" : "min-w-0 xl:mt-3"}>
      <legend className={modal ? "font-medium mb-1.5" : "font-semibold mb-3"}>
        {modal ? "Accounts to connect" : "Request access to"}
      </legend>
      <div
        className={
          modal
            ? "flex flex-wrap gap-1.5 items-center border rounded-lg px-2 py-1.5"
            : "flex flex-wrap items-center gap-2.5 min-h-[42px]"
        }
      >
        {displayed.map((name) => (
          <span
            key={name}
            className={
              modal
                ? "inline-flex items-center gap-1 rounded-md bg-muted px-1.5 min-h-6.5 text-xs font-medium [&_img]:size-3.5 [&_img]:brightness-0 dark:[&_img]:invert"
                : "inline-flex items-center justify-between gap-2 px-2 xl:px-3 text-[13px] font-semibold bg-background border rounded-lg min-h-[42px] xl:min-w-[152px]"
            }
          >
            <ChannelMark channel={name} decorative />
            {name}
            {issued?.steps.some((step) => step.connected && platformName(step.platform) === name) && (
              <span className="text-primary">Connected</span>
            )}
            {!locked && (
              <Button variant="ghost" size="icon-xs" aria-label={"Remove " + name} onClick={() => remove(name)}>
                <X />
              </Button>
            )}
          </span>
        ))}
        {!platforms.length && (
          <small>
            {more.length ? "Choose platforms to include in the request." : "All available platforms are connected."}
          </small>
        )}
        {!locked && !!more.length && (
          <DropdownMenu>
            <DropdownMenuTrigger
              ref={add}
              render={
                <Button
                  variant={modal ? "ghost" : "outline"}
                  size={modal ? "xs" : "icon-sm"}
                  aria-label={modal ? "Add" : "Add platform"}
                />
              }
            >
              <Plus />
              {modal && "Add"}
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start">
              {more.map((name) => (
                <DropdownMenuItem key={name} onClick={() => insert(name)}>
                  <ChannelMark channel={name} decorative />
                  {name}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
      {removed && !locked && more.includes(removed.name) && (
        <div className="flex items-center gap-2 mt-1">
          <output className="text-xs text-muted-foreground">{removed.name} removed</output>
          <Button
            ref={undo}
            size="xs"
            variant="link"
            onClick={() => {
              insert(removed.name, removed.index)
              add.current?.focus()
            }}
          >
            Undo
          </Button>
        </div>
      )}
    </fieldset>
  )
}

export function CopyPortalLink({ link }: { link: string }) {
  const [manual, showManual] = useState(false)
  const field = useRef<HTMLInputElement>(null)

  async function copy() {
    try {
      await navigator.clipboard.writeText(link)
      toast.add({ title: "Link copied" })
    } catch {
      showManual(true)
      requestAnimationFrame(() => field.current?.focus())
      toast.add({ title: "Select and copy the link." })
    }
  }

  if (manual) {
    return <Input ref={field} readOnly aria-label="Invitation link" onFocus={(e) => e.target.select()} value={link} />
  }

  return (
    <Button variant="outline" size="sm" className="text-[13px]" onClick={copy}>
      <Copy />
      Copy link
    </Button>
  )
}
