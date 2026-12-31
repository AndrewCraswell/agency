import { Badge } from "@buildkitgg/shadcn/badge"
import { Button } from "@buildkitgg/shadcn/button"
import { Card, CardContent } from "@buildkitgg/shadcn/card"
import { Plus, PenLine } from "lucide-react"
import { useOrganization } from "../context"
import { sites } from "../domain/model"
import { searchMatch } from "../shell/searchMatch"

export const providers = [
  { platform: "WordPress", route: "05.02", color: "bg-[#19719f]", detail: "WordPress.com or a self-hosted site" },
  { platform: "Shopify", route: "05.03", color: "bg-[#487824]", detail: "Choose a store and one of its blogs." },
  { platform: "Wix", route: "05.05", color: "bg-zinc-900", detail: "Choose a site with Wix Blog installed." },
  { platform: "Webflow", route: "05.06", color: "bg-[#3555ff]", detail: "Use a collection with a rich text field." }
]

export function ProviderIcon({ platform }: { platform: string }) {
  const brand = providers.find((p) => p.platform === platform)

  return (
    <span
      aria-hidden
      className={
        "grid shrink-0 size-11 place-items-center text-white rounded-lg font-bold " +
        (platform === "Wix" ? "text-[13px] " : "text-[19px] ") +
        (brand?.color ?? "bg-primary")
      }
    >
      {platform === "Wix" ? "WIX" : platform[0]}
    </span>
  )
}

export function BlogSites() {
  const { data, workspace, create, go, highlighted } = useOrganization()
  const connected = data.accounts.filter((a) => a.workspaceId === workspace.id && sites.includes(a.platform))

  return (
    <section className="space-y-7 pt-[11px]">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="grow text-[19px] font-bold pt-3">Connected sites</h2>
        <Badge className="w-[148px] rounded-md h-6 lg:mr-[15%]" variant="secondary">
          {connected.length} connected {connected.length === 1 ? "site" : "sites"}
        </Badge>
        <Button className="w-56 text-[13px]" onClick={() => create("Article")}>
          <PenLine />
          <span className="grow">Write an article</span>
        </Button>
      </div>
      {connected.map((site) => (
        <Card
          key={site.id}
          {...searchMatch(site.id === highlighted)}
          className="min-h-[108px] justify-center py-[19px] data-[state=selected]:ring-primary"
        >
          <CardContent className="flex flex-row max-sm:flex-wrap gap-5 max-sm:gap-3 items-center pl-5 pr-[25px] py-2">
            <ProviderIcon platform={site.platform} />
            <div className="grow min-w-0 grid gap-2 wrap-anywhere">
              <h3 className="text-[17px] font-semibold">
                {data.posts.find(
                  (p) => p.workspaceId === workspace.id && p.channels.includes(site.platform) && p.variants.blog
                )?.variants.blog || site.name}
              </h3>
              <p className="text-muted-foreground">
                {data.preferences[site.platform + "-site-" + workspace.id] || workspace.site || site.platform}
              </p>
            </div>
            <Badge className="w-20 lg:mr-[8%] h-6 rounded-md" variant="secondary">
              {site.state}
            </Badge>
            <Button
              className="w-33 text-[13px]"
              variant="outline"
              aria-label={"Manage " + site.platform + " site"}
              onClick={() => go(providers.find((p) => p.platform === site.platform)?.route ?? "05.01")}
            >
              Manage
            </Button>
          </CardContent>
        </Card>
      ))}
      <h2 className="pt-9 mb-[34px] text-xl font-bold">Connect a blog</h2>
      <div className="grid lg:grid-cols-2 gap-[18px]">
        {providers.map((p) => {
          const saved = data.preferences[p.platform + "-site-" + workspace.id]

          return (
            <Card key={p.platform}>
              <CardContent className="flex flex-row max-sm:flex-wrap items-start gap-[18px] min-h-[91px] px-[19px]">
                <ProviderIcon platform={p.platform} />
                <div className="grow min-w-0 grid gap-3 wrap-anywhere">
                  <h3 className="text-[17px] font-bold">{p.platform}</h3>
                  <p className="text-muted-foreground">{saved ? "Saved address — " + saved : p.detail}</p>
                </div>
                <Button
                  variant="outline"
                  aria-label={saved ? "Edit " + p.platform + " address" : "Connect " + p.platform}
                  className="w-33 sm:mt-6 text-[13px]"
                  onClick={() => go(p.route)}
                >
                  {saved ? <PenLine /> : <Plus />}
                  <span className="grow">{saved ? "Edit address" : "Connect"}</span>
                </Button>
              </CardContent>
            </Card>
          )
        })}
      </div>
      <p className="text-muted-foreground pt-5 text-xs">
        You can prepare articles here. Direct publishing to blog sites is off.
      </p>
    </section>
  )
}
