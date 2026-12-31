import { Button } from "@buildkitgg/shadcn/button"
import { Checkbox } from "@buildkitgg/shadcn/checkbox"
import {
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@buildkitgg/shadcn/dialog"
import { Input } from "@buildkitgg/shadcn/input"
import { Label } from "@buildkitgg/shadcn/label"
import { RadioGroup, RadioGroupItem } from "@buildkitgg/shadcn/radio-group"
import { LogIn, Search, Send } from "lucide-react"
import { useRef, useState } from "react"
import { useOrganization } from "../context"
import { channels } from "../domain/model"
import { ConnectionPanel, Feedback, Options } from "./ManagedAccounts"
import { PlatformIcon } from "./PlatformIcon"
import { canRequest, accountChoices } from "./request"
import { RequestDraft } from "./RequestDraft"
import { useConnection } from "./useConnection"
import { useRequestDraft } from "./useRequestDraft"

export function AccountPanel() {
  const { account } = useOrganization()
  const reconnect = typeof window !== "undefined" && new URLSearchParams(window.location.search).has("reconnect")

  if (reconnect || (!account.connected && !account.demo)) {
    return (
      <DialogContent className="max-h-[calc(100svh-3rem)] overflow-y-auto sm:max-w-[540px] p-7">
        <DialogHeader className={reconnect ? "sr-only" : undefined}>
          <DialogTitle>{reconnect ? "Reconnect account" : "Connect accounts"}</DialogTitle>
        </DialogHeader>
        <ConnectionPanel />
      </DialogContent>
    )
  }

  return <AccountChooser />
}

function AccountChooser() {
  const heading = useRef<HTMLHeadingElement>(null)
  const { account, data, workspace, go, id, highlighted } = useOrganization()
  const { remaining, requestable } = accountChoices(data, workspace.id)
  const selectedAccount = data.accounts.find((a) => a.workspaceId === workspace.id && a.id === highlighted)?.platform
  const [draft, setDraft] = useState(id === "11.05")
  const [self, setSelf] = useState(!!selectedAccount && id === "11.02")
  const [search, setSearch] = useState("")
  const searchBox = useRef<HTMLInputElement>(null)
  const [expanded, setExpanded] = useState(false)

  const [selected, setSelected] = useState(
    selectedAccount && canRequest(selectedAccount) ? [selectedAccount] : requestable
  )

  const [direct, setDirect] = useState(selectedAccount ?? (remaining.length === 1 ? remaining[0] : ""))
  const service = useConnection(direct)
  const fields = useRequestDraft()
  const { state, result, busy, enabled, connect } = service

  function clearSearch() {
    setSearch("")
    searchBox.current?.focus()
  }

  const query = search.trim().toLowerCase()

  const visible = query
    ? channels.filter((name) => name.toLowerCase().includes(query))
    : channels.slice(0, expanded ? channels.length : 12)

  const count = self ? Number(!!direct) : selected.length
  const previewLocations = account.demo && self && direct === "Google Business"
  const action = self && direct ? "Connect " + direct : "Continue"
  const signIn = account.demo && self && direct && !previewLocations

  const mainAction = signIn ? "Sign in to Outstand" : action
  const submit = previewLocations ? "Preview locations" : mainAction

  if (state.options.length || result?.code) {
    return (
      <DialogContent className="connection-surface max-h-[calc(100svh-3rem)] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Finish connecting accounts</DialogTitle>
        </DialogHeader>
        <Feedback service={service} />
        <Options key={state.connection} service={service} onSelected={() => go("11.01")} />
        <DialogClose render={<Button variant="outline" />}>Back to accounts</DialogClose>
      </DialogContent>
    )
  }

  if (draft) {
    return (
      <RequestDraft
        draft={fields}
        platforms={selected}
        onChange={setSelected}
        onBack={() => setDraft(false)}
        service={service}
      />
    )
  }

  async function proceed() {
    if (!self) {
      setDraft(true)

      return
    }

    if (previewLocations) {
      go("11.04")

      return
    }

    const response = await connect()

    if (response && !response.authUrl && !response.code) {
      go("11.01")
    }
  }

  return (
    <DialogContent
      initialFocus={heading}
      className="connection-surface sm:max-w-[min(760px,calc(100vw-2rem))] max-h-[calc(100svh-2rem)] grid-rows-[auto_minmax(0,1fr)_auto] gap-0 p-0"
    >
      <DialogHeader className="px-6 pr-12 pt-5 pb-4">
        <DialogTitle tabIndex={-1} ref={heading} className="text-base leading-5 font-semibold outline-none">
          Connect accounts
        </DialogTitle>
        <DialogDescription className="text-[13px] wrap-anywhere">
          {self
            ? "Choose one platform to connect for " + workspace.name + "."
            : "Choose the accounts to add to " + workspace.name + ", then who signs in to them."}
        </DialogDescription>
      </DialogHeader>
      <div className="overflow-y-auto px-6 pt-1 pb-5 grid gap-4">
        <div className="relative">
          <Search size={16} className="absolute left-2.5 top-2 text-muted-foreground" aria-hidden="true" />
          <Input
            ref={searchBox}
            aria-label="Search platforms"
            placeholder="Search platforms"
            type="search"
            className="h-8 pl-8 text-[13px]"
            value={search}
            onKeyDown={(event) => {
              if (event.key === "Escape" && search) {
                event.preventDefault()
                event.stopPropagation()
                clearSearch()
              }
            }}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <fieldset
          aria-label={self ? "Choose one platform" : "Platforms for the client"}
          className="grid min-[420px]:grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5"
        >
          {visible.map((name, index) => {
            const disabled = busy || (!self && !canRequest(name))

            return (
              <Label
                data-motion={expanded && index >= 12 ? "reveal" : undefined}
                key={name}
                title={!self && !canRequest(name) ? "Choose I’ll sign in now to connect this platform." : undefined}
                className="group min-h-13 gap-2 sm:gap-2.5 px-2 sm:px-[11px] py-1 cursor-pointer border rounded-[10px] has-disabled:cursor-default has-disabled:opacity-50 hover:bg-muted has-checked:border-primary has-checked:ring-1 has-checked:ring-inset has-checked:ring-primary has-checked:bg-secondary text-[13px] leading-4 motion-safe:transition-colors"
              >
                <Checkbox
                  disabled={disabled}
                  checked={self ? direct === name : selected.includes(name)}
                  onCheckedChange={(checked) => {
                    if (self) {
                      setDirect(checked ? name : "")
                    } else {
                      setSelected(checked ? [...selected, name] : selected.filter((value) => value !== name))
                    }
                  }}
                />
                <PlatformIcon variant="tile" platform={name} />
                <span className="wrap-anywhere">{name}</span>
              </Label>
            )
          })}
        </fieldset>
        {!visible.length && <output>No platforms match your search.</output>}
        <div className="flex justify-between items-center text-muted-foreground text-xs">
          {query ? (
            <Button variant="link" size="xs" className="p-0 h-4" onClick={clearSearch}>
              Clear search
            </Button>
          ) : (
            <Button
              variant="link"
              size="xs"
              className="p-0 text-muted-foreground h-4"
              aria-expanded={expanded}
              onClick={() => setExpanded(!expanded)}
            >
              {expanded ? "Show fewer platforms" : "Show " + (channels.length - 12) + " more platforms"}
            </Button>
          )}
          <output className="ml-auto">{self && direct ? direct + " selected" : count + " selected"}</output>
        </div>
        {!self && (query || expanded) && visible.some((name) => !canRequest(name)) && (
          <p className="text-muted-foreground text-xs">
            For unavailable platforms, choose <strong>I’ll sign in now</strong>.
          </p>
        )}
        <fieldset className="grid gap-2 min-w-0">
          <legend className="mb-2 font-medium text-[13px]">Who signs in?</legend>
          <RadioGroup
            className="grid gap-2.5 sm:grid-cols-2"
            value={self ? "self" : "client"}
            disabled={busy}
            onValueChange={(value) => {
              if (value === "self" && selected.length === 1) {
                setDirect(selected[0])
              }

              if (value === "client" && direct && canRequest(direct) && !selected.includes(direct)) {
                setSelected([...selected, direct])
              }

              setSelf(value === "self")
            }}
          >
            {["client", "self"].map((value) => (
              <Label
                key={value}
                className="cursor-pointer items-start gap-3 rounded-[10px] border p-3 sm:min-h-[84px] has-checked:bg-secondary has-checked:border-primary has-checked:ring-1 has-checked:ring-inset has-checked:ring-primary hover:bg-muted motion-safe:transition-colors"
              >
                <RadioGroupItem className="mt-0.5" value={value} />
                <span className="grid gap-1 text-[13px]">
                  <span className="flex flex-wrap items-center gap-2 font-semibold">
                    {value === "client" ? (
                      <>
                        <Send size={14} />
                        Ask the client <span className="text-xs font-medium text-primary sm:ml-2">Recommended</span>
                      </>
                    ) : (
                      <>
                        <LogIn size={14} />
                        I’ll sign in now
                      </>
                    )}
                  </span>
                  <span className="text-muted-foreground text-xs font-normal leading-[18px]">
                    {value === "client"
                      ? "Share one private link. The client signs in on each platform without sharing any passwords."
                      : "Choose one platform at a time. Sign in on the platform’s own page."}
                  </span>
                </span>
              </Label>
            ))}
          </RadioGroup>
        </fieldset>
        {signIn && (
          <output className="text-muted-foreground text-xs">
            Sign in to Outstand to connect your own {direct} account. Your sample stays separate.
          </output>
        )}
        {(service.error || state.warning || state.status === "awaiting_authorization") && (
          <Feedback service={service} />
        )}
      </div>
      <DialogFooter className="border-t bg-muted/50 px-4 py-3 rounded-b-xl">
        <DialogClose render={<Button size="sm" variant="outline" />}>Cancel</DialogClose>
        <Button
          size="sm"
          aria-busy={busy}
          disabled={busy || (self ? !enabled && !previewLocations : !selected.length)}
          onClick={proceed}
        >
          {busy ? "Connecting…" : submit}
        </Button>
      </DialogFooter>
    </DialogContent>
  )
}
