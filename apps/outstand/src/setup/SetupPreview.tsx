import { Button } from "@buildkitgg/shadcn/button"
import { Card, CardContent } from "@buildkitgg/shadcn/card"
import { Separator } from "@buildkitgg/shadcn/separator"
import { Check, Lock, Pencil, Plus } from "lucide-react"
import { SetupRequest } from "../connections/RequestDraft"
import type { useRequestDraft } from "../connections/useRequestDraft"
import { useOrganization } from "../context"
import { isVideoSource } from "../domain/media"
import { createPost } from "../domain/posts"
import { contrast } from "../library/contrast"
import { dollars, monthlyPrice } from "../settings/billingPreview"
import { Face } from "../ui/Face"

type SetupPreviewProps = {
  request: ReturnType<typeof useRequestDraft>
  colors?: string[]
  logo?: string
  name: string
  organizationName: string
  step: string
  voice: string
  editIdentity: () => void
}

function TemplatePreview({ name }: { name: string }) {
  const { workspace, data, edit } = useOrganization()
  const items = data.posts.filter((p) => p.workspaceId === workspace.id)

  return (
    <>
      <small className="font-semibold text-primary uppercase tracking-widest text-[11px]">Templates for {name}</small>
      <h2 className="text-[25px] font-bold mt-1">Start with your brand</h2>
      <div className="grid sm:grid-cols-2 gap-4 xl:gap-[25px] mt-2">
        {(["Social", "Article", "Text"] as const).map((format) => {
          const example = items.find((p) => p.format === format && !p.video)
          const image = data.media.find((item) => item.id === example?.asset)
          const social = format === "Social"
          const article = format === "Article"
          const subtitle = article ? "Blog article" : (example?.channels[0] ?? (social ? "Social post" : "Text post"))
          const text = example?.body.split(/(?<=[.!?])\s/)[0]

          return (
            <Card
              key={format}
              className={
                social
                  ? "sm:col-span-2 relative overflow-hidden h-[200px] xl:h-[230px] bg-primary text-primary-foreground py-0"
                  : "min-h-[230px] xl:min-h-[288px] " + (article ? "bg-[#fbf3e6] text-[#38241a]" : "bg-secondary")
              }
            >
              {social && image && (
                <>
                  <img
                    className="absolute inset-0 object-cover object-center w-full h-full"
                    src={image.src}
                    alt={image.alt}
                  />
                  <div className="absolute inset-0 bg-linear-to-t from-black/45 to-black/20" />
                </>
              )}
              <CardContent
                className={
                  social
                    ? "flex sm:flex-row flex-col items-start sm:items-end justify-between gap-3 relative grow p-4 xl:p-6 text-white"
                    : "flex flex-col grow gap-5 xl:gap-8 px-3 xl:px-4"
                }
              >
                <div className={social ? "grid gap-3 min-w-0" : "flex flex-col-reverse gap-5 xl:gap-8"}>
                  <h3
                    className={
                      social
                        ? "font-serif font-normal text-2xl xl:text-[38px] leading-tight line-clamp-2"
                        : (article
                            ? "font-serif font-normal text-[27px] leading-[38px]"
                            : "text-[21px] font-semibold leading-7") + " line-clamp-3"
                    }
                  >
                    {(format === "Text" && text) || example?.title || "Start a draft"}
                  </h3>
                  <span
                    className={
                      social ? "text-[13px] font-medium" : "uppercase tracking-widest text-[11px] font-semibold"
                    }
                  >
                    {subtitle}
                    {social && example?.gallery?.length ? " carousel" : ""}
                  </span>
                </div>
                <Button
                  className={
                    "text-foreground bg-background text-[13px] font-semibold mt-auto max-w-full xl:w-[165px] " +
                    (social ? "" : "mb-2")
                  }
                  variant="outline"
                  onClick={() => {
                    const post = createPost(format, workspace.id, example?.title, example?.body)
                    edit({
                      ...post,
                      asset: example?.asset || "",
                      alt: example?.alt || "",
                      gallery: example?.gallery,
                      channels: example?.channels ?? post.channels
                    })
                  }}
                >
                  <Plus />
                  <span className="grow">{example ? "Use template" : "Create draft"}</span>
                </Button>
              </CardContent>
            </Card>
          )
        })}
      </div>
      <p className="flex gap-3 items-center text-muted-foreground text-[13px] mt-3">
        <Lock size={16} />
        Drafts stay private until you share them.
      </p>
    </>
  )
}

export function SetupPreview({
  request,
  name,
  organizationName,
  step,
  voice,
  editIdentity,
  colors,
  logo
}: SetupPreviewProps) {
  const { workspace, data } = useOrganization()
  const images = data.media.filter((item) => item.workspaceId === workspace?.id && !isVideoSource(item.src))
  const logoSrc = logo ?? images.find((m) => m.id === workspace?.logo)?.src
  const image = images.find((item) => item.id === workspace?.cover) ?? images[0]
  const heading = name || "Your first workspace"
  const identity = step === "12.02"

  const padding = step === "12.03" ? "bg-muted border p-[34px] pt-[36px]" : "bg-muted border p-[31px]"
  const defaultStyle = step === "12.04" ? "p-[27px] pt-[36px] bg-muted border" : padding

  const plan = data.preferences.plan === "Pro" ? "Pro" : "Starter"
  const example = workspace?.voiceExamples?.[0]?.split(/(?<=[.!?])\s+/)

  return (
    <aside
      key={step}
      data-motion="panel"
      className={
        "grid grid-cols-1 content-start gap-4 xl:gap-6 rounded-[20px] overflow-hidden xl:min-h-[min(784px,calc(100svh-154px))] min-w-0 max-xl:p-5 max-sm:p-4 wrap-anywhere " +
        (identity ? "bg-[#fbf3e6] text-[#38241a] p-8 pt-0 max-xl:pt-0" : defaultStyle)
      }
    >
      {step === "12.03" && (
        <>
          <div className="flex items-center gap-4 [&>span]:size-11 [&_svg]:size-6">
            <Face name={workspace.name} large />
            <div>
              <h2>{workspace.name}</h2>
              <small>Account access</small>
            </div>
          </div>
          <h2 className="text-xl xl:text-2xl xl:mt-6">Does your client own the accounts?</h2>
          <p className="text-sm xl:text-base leading-[22px] text-muted-foreground">
            Send a private link so they can sign in on each platform without sharing passwords.
          </p>
          <SetupRequest draft={request} />
        </>
      )}
      {step === "12.04" && <TemplatePreview name={name} />}
      {(identity || step === "12.01") && (
        <>
          {!identity && (
            <small className="font-semibold tracking-widest text-[11px] mb-3.5">YOUR FIRST WORKSPACE</small>
          )}
          <div
            className={
              identity
                ? "relative -mx-8 h-[193px] bg-primary"
                : "relative h-[254px] overflow-hidden rounded-xl bg-primary"
            }
          >
            {image && <img className="w-full h-full object-cover" src={image.src} alt={image.alt} />}
            {(identity || !image) && (
              <div className="absolute inset-0 flex px-9 items-end pb-[45px] font-serif font-normal text-5xl text-white bg-black/40">
                <span className="line-clamp-2 wrap-anywhere">{heading}</span>
              </div>
            )}
          </div>
          {identity ? (
            <section className="grid gap-5 pt-4 min-w-0">
              <h3 className="text-[11px] font-bold tracking-widest">LOGOS</h3>
              <div className="grid grid-cols-3 gap-3.5">
                {[true, false].map((dark) => (
                  <div
                    key={String(dark)}
                    style={{
                      backgroundColor: dark ? colors?.[0] || "#38241a" : "#fff",
                      color: dark ? contrast(colors?.[0] || "#38241a") : "#38241a"
                    }}
                    className="h-[86px] rounded-lg grid place-items-center border border-black/10 px-2 text-center font-serif font-normal text-[23px] wrap-anywhere"
                  >
                    <span className={heading.length > 13 ? "line-clamp-2 text-[18px] leading-tight" : "line-clamp-2"}>
                      {heading}
                    </span>
                  </div>
                ))}
                <div className="h-[86px] rounded-lg grid place-items-center bg-[#dfc0a1] [&>span]:bg-transparent [&>span]:text-current [&_svg]:size-9">
                  {logoSrc ? (
                    <img className="h-[86px] w-full object-contain" alt={heading} src={logoSrc} />
                  ) : (
                    <Face name={heading} large />
                  )}
                </div>
              </div>
              {!!colors?.length && (
                <>
                  <h3 className="text-[11px] font-bold tracking-widest mt-[19px]">COLORS</h3>
                  <div className="flex gap-3.5 flex-wrap">
                    {colors.map((color, i) => (
                      <div className="grid gap-3 grow min-w-[62px]" key={i}>
                        <div
                          className="h-[50px] rounded-md border border-black/10"
                          style={{ backgroundColor: color }}
                        />
                        <span className="text-[11px] font-medium uppercase tabular-nums">{color}</span>
                      </div>
                    ))}
                  </div>
                </>
              )}
              <Separator className="mt-2.5 bg-black/10" />
              <p className="font-serif font-normal text-[32px] leading-10 line-clamp-2 pt-2">
                {example?.[0] || voice || "Describe your brand’s voice."}
              </p>
              {!!example?.length && <p className="text-base line-clamp-2">{example.slice(1).join(" ")}</p>}
              <div className="flex flex-wrap items-center justify-between mt-4 gap-3">
                <span className="font-medium text-[13px]">
                  Newsreader <span className="mx-2">/</span> Inter
                </span>
                <Button className="w-44 text-foreground text-[13px]" variant="outline" onClick={editIdentity}>
                  <Pencil />
                  <span className="grow">Edit identity</span>
                </Button>
              </div>
            </section>
          ) : (
            <>
              <Card className="relative -mt-[80px] sm:mx-4 xl:mx-7 px-4 xl:px-5 h-[118px] justify-center rounded-xl">
                <CardContent className="flex flex-row gap-5 px-0 items-center [&>span]:size-16 [&_svg]:size-9 [&>span]:rounded-2xl">
                  {logoSrc ? (
                    <img className="size-16 shrink-0 object-contain" alt={heading} src={logoSrc} />
                  ) : (
                    <Face name={heading} large />
                  )}
                  <div className="grid gap-2 min-w-0">
                    <h2 className="text-[23px] truncate">{heading}</h2>
                    <p className="text-muted-foreground truncate">
                      Managed by {organizationName || "your organization"}
                    </p>
                  </div>
                </CardContent>
              </Card>
              <div className="flex justify-between items-center gap-4 xl:mt-7 xl:pr-10">
                <h2 className="text-xl">{plan}</h2>
                <h3 className="text-base">
                  {dollars(monthlyPrice[plan])} a month{plan === "Pro" ? " per workspace" : ""}
                </h3>
              </div>
              <section className="grid gap-5 mt-1">
                {[
                  plan === "Pro" ? "A private calendar for each client" : "One workspace with 3 connected accounts",
                  "Feedback and approval history",
                  "Approvals, inbox, analytics and reports"
                ].map((item) => (
                  <p key={item} className="flex gap-3.5 text-[15px] items-center">
                    <Check size={18} className="text-primary" />
                    {item}
                  </p>
                ))}
              </section>
              <Separator className="mt-3" />
              <p className="text-muted-foreground text-[15px] leading-5 mt-1">
                You can add more workspaces after setup. Prices are estimates. Billing is off.
              </p>
            </>
          )}
        </>
      )}
    </aside>
  )
}
