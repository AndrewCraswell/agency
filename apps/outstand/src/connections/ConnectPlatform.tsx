import { Alert, AlertDescription } from "@buildkitgg/shadcn/alert"
import { Button } from "@buildkitgg/shadcn/button"
import { Input } from "@buildkitgg/shadcn/input"
import { Label } from "@buildkitgg/shadcn/label"
import { Tabs, TabsList, TabsTrigger } from "@buildkitgg/shadcn/tabs"
import { ExternalLink, Lock, Check, Globe, ShoppingBag, Info, NotebookText } from "lucide-react"
import { useState } from "react"
import { ChannelMark } from "../compose/ChannelMark"
import { useOrganization } from "../context"
import { defaultDraft } from "../shell/postNavigation"
import { providers } from "./BlogSites"
import { ConnectionPanel } from "./ManagedAccounts"
import { validStoreDomain } from "./request"
import { useConnection } from "./useConnection"

type ConnectPlatformProps = { parent: string }

export function ConnectPlatform({ parent }: ConnectPlatformProps) {
  const { account, workspace, id } = useOrganization()

  return account.demo ? (
    <SampleConnectPlatform parent={parent} />
  ) : (
    <ConnectionPanel
      key={workspace.id + id}
      initial={providers.find((p) => p.route === id)?.platform ?? (id === "11.09" ? "TikTok" : "Instagram")}
    />
  )
}

function SampleConnectPlatform({ parent }: ConnectPlatformProps) {
  const { id, account, workspace, data, go, settings, edit, posts, retrySave } = useOrganization()
  const provider = providers.find((p) => p.route === id)
  const platform = provider?.platform ?? (id === "11.09" ? "TikTok" : "Instagram")
  const { connect, busy, enabled, error } = useConnection(platform, { load: false })
  const [mode, set] = useState("Self-hosted")
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)
  const key = platform + "-site-" + workspace.id

  const [site, write] = useState(
    data.preferences[key] || (platform === "WordPress" && workspace.site ? workspace.site : "")
  )

  if (id === "11.09") {
    return (
      <>
        <span className="[&_img]:size-7 [&_svg]:size-7">
          <ChannelMark channel={platform} decorative />
        </span>
        <h2 className="text-[22px] mt-3">Sign in on {platform}</h2>
        <p className="max-w-[320px] text-muted-foreground">
          Choose the business profile you want {data.name} to use. Come back here when you finish.
        </p>
        <Button className="mt-auto grid grid-cols-[1rem_1fr]" disabled={!enabled || busy} onClick={() => connect()}>
          <ExternalLink />
          Sign in to Outstand
        </Button>
        {error ? <p role="alert">{error}</p> : <small>Sign in to connect your own {platform} account.</small>}
      </>
    )
  }

  if (provider) {
    const wordpress = platform === "WordPress"
    const shop = platform === "Shopify"
    const wix = platform === "Wix"

    const valid = shop
      ? validStoreDomain(site)
      : /^([a-z0-9-]+\.)+[a-z]{2,}$/i.test(
          site
            .trim()
            .replace(/^https?:\/\//i, "")
            .replace(/\/$/, "")
        )

    const invalid = !!site && !valid

    const save = async (form: HTMLFormElement) => {
      if (!valid || saving) {
        return
      }

      setSaving(true)
      setFailed(false)

      try {
        settings(key, site.trim())
        const saved = await retrySave()

        if (saved && form.isConnected) {
          go(parent)
        } else if (!saved) {
          setFailed(true)
        }
      } finally {
        setSaving(false)
      }
    }

    const address = (
      <form
        id="site-address"
        className="grid gap-2"
        onSubmit={(event) => {
          event.preventDefault()
          void save(event.currentTarget)
        }}
      >
        <Label className="grid gap-2 text-[13px]">
          {shop ? "Store domain" : "Site URL"}
          <span className="relative">
            <Input
              value={site}
              disabled={saving}
              aria-invalid={invalid}
              aria-describedby={invalid ? "address-hint" : undefined}
              placeholder={shop ? "your-store.myshopify.com" : workspace.site || "https://"}
              onChange={(e) => write(e.target.value)}
              maxLength={250}
              className="h-10 pr-10 font-normal shadow-none"
              autoComplete="off"
            />
            {shop ? (
              <ShoppingBag className="absolute right-3 top-3 size-4 text-muted-foreground" />
            ) : (
              <Globe className="absolute right-3 top-3 size-4 text-muted-foreground" />
            )}
          </span>
        </Label>
        {invalid && (
          <output id="address-hint" className="text-destructive">
            {shop
              ? "Enter a store domain such as your-store.myshopify.com."
              : "Enter the site’s domain without a path, such as example.com."}
          </output>
        )}
        {failed && (
          <small className="text-destructive" role="alert">
            Couldn’t save this address. Check your connection and try again.
          </small>
        )}
      </form>
    )

    return (
      <>
        <p className="text-[15px] leading-5 text-muted-foreground mt-3 min-h-10">
          {provider.detail} Save the address for this client. Direct publishing is off.
        </p>
        {wordpress && (
          <>
            <Tabs value={mode} onValueChange={set} className="mt-5">
              <TabsList className="w-full" aria-label="WordPress hosting">
                <TabsTrigger value="WordPress.com">WordPress.com</TabsTrigger>
                <TabsTrigger value="Self-hosted">Self-hosted</TabsTrigger>
              </TabsList>
            </Tabs>
            <div className="grid gap-6 mt-1">
              {address}
              {mode === "Self-hosted" ? (
                <>
                  <Label className="grid gap-2 text-[13px]">
                    Username
                    <Input disabled placeholder="Unavailable in preview" className="h-10 shadow-none" />
                  </Label>
                  <Label className="grid gap-2 text-[13px]">
                    Application password
                    <span className="relative">
                      <Input disabled placeholder="Don’t enter credentials in preview" className="h-10 shadow-none" />
                      <Lock className="absolute top-3 right-3 text-muted-foreground size-4" />
                    </span>
                  </Label>
                </>
              ) : (
                <p className="text-muted-foreground">Use your public WordPress.com address.</p>
              )}
            </div>
          </>
        )}
        {wix && (
          <div className="grid gap-10 mt-10">
            <div className="flex gap-3.5">
              <span className="grid place-items-center size-[38px] bg-secondary text-primary rounded-lg">
                <Check size={16} />
              </span>
              <div className="grid gap-1">
                <h3>Check that Wix Blog is installed</h3>
                <small>Ask the site owner to install Wix Blog if needed.</small>
              </div>
            </div>
            <div className="flex gap-3.5">
              <span className="grid place-items-center size-[38px] bg-secondary text-primary rounded-lg">
                <ExternalLink size={16} />
              </span>
              <div className="grid gap-1">
                <h3>Check that the owner can install apps</h3>
                <small>Only the site address is saved here.</small>
              </div>
            </div>
            {address}
          </div>
        )}
        {!wordpress && !wix && (
          <div className={"grid gap-[50px] " + (shop ? "mt-[62px]" : "mt-12")}>
            {address}
            {shop ? (
              <Button
                variant="secondary"
                className="justify-start text-[13px] h-[46px] gap-3"
                onClick={() => edit(defaultDraft("05.04", posts, workspace), "05.04")}
              >
                <NotebookText /> Choose a blog
              </Button>
            ) : (
              <>
                <p className="flex gap-3 items-center text-[13px] rounded-lg bg-secondary text-secondary-foreground px-4 h-[46px]">
                  <Info size={16} /> Use your site address. Don’t enter a token.
                </p>
                <p className="text-muted-foreground">Choose a published site with access to its CMS collections.</p>
              </>
            )}
          </div>
        )}
        <footer className="flex flex-wrap mt-auto border-t pt-[22px] gap-3 justify-end [&>button]:text-[13px]">
          <Button variant="outline" className="w-[86px]" disabled={saving} onClick={() => go(parent)}>
            Cancel
          </Button>
          <Button className="w-40" disabled={!valid || saving} aria-busy={saving} form="site-address" type="submit">
            {saving ? "Saving…" : "Save site address"}
          </Button>
        </footer>
      </>
    )
  }

  return (
    <>
      <span className="[&_img]:size-7 [&_svg]:size-7">
        <ChannelMark channel={platform} decorative />
      </span>
      <h2 className="text-[22px] mt-3">Continue to {platform}</h2>
      <p>Choose the business profile you want to use for {workspace.name}. Return here after signing in.</p>
      {account.demo && <small>Sign in to Outstand to connect your own account.</small>}
      {error && <p role="alert">{error}</p>}
      <Alert className="bg-secondary text-secondary-foreground border-none mt-auto [&_div]:text-inherit">
        <Lock />
        <AlertDescription>Your password stays with {platform}.</AlertDescription>
      </Alert>
      <Button className="mb-5 mt-6 grid grid-cols-[1rem_1fr]" disabled={!enabled || busy} onClick={() => connect()}>
        <ExternalLink />
        {account.demo ? "Sign in to Outstand" : "Continue to " + platform}
      </Button>
    </>
  )
}
