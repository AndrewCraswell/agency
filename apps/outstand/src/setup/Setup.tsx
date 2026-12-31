import { Badge } from "@buildkitgg/shadcn/badge"
import { Button } from "@buildkitgg/shadcn/button"
import { Input } from "@buildkitgg/shadcn/input"
import { Label } from "@buildkitgg/shadcn/label"
import { Separator } from "@buildkitgg/shadcn/separator"
import { Tabs, TabsList, TabsTrigger } from "@buildkitgg/shadcn/tabs"
import { Textarea } from "@buildkitgg/shadcn/textarea"
import { Check, Asterisk, Sparkles, Type, NotebookText, Users, RefreshCw, Globe } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { readLogo, importBrand } from "../adapters/brand"
import { upload, type Asset } from "../adapters/upload"
import { configureOrganization, setPostingGoals, saveBrand } from "../application/workspaces"
import { useRequestDraft } from "../connections/useRequestDraft"
import { useOrganization } from "../context"
import { sites } from "../domain/model"
import { newWorkspace } from "../domain/posts"
import type { SiteBrand } from "../domain/siteBrand"
import { AccountMenu } from "../shell/AccountMenu"
import { Choice } from "../ui/Choice"
import { Field } from "../ui/Field"
import { AccountSetup } from "./AccountSetup"
import { SetupActions } from "./SetupActions"
import { SetupPreview } from "./SetupPreview"

function stepColor(current: number, step: number) {
  if (current === step) {
    return "bg-primary text-primary-foreground"
  }

  return current > step ? "bg-secondary text-secondary-foreground" : "bg-muted"
}

const steps = ["Organization", "Brand kit", "Accounts", "First drafts"]

const formats = [
  ["Week", "Suggest a week", "Review four ideas with links to their sources.", Sparkles],
  ["Social post", "Social post", "Text, photos, a video or a link", Type],
  ["Blog article", "Blog article", new Intl.ListFormat("en", { type: "disjunction" }).format(sites), NotebookText]
] as const

export function Setup() {
  const { id, go, change, data, account, workspace, create } = useOrganization()
  const step = workspace ? id : "12.01"
  const request = useRequestDraft()
  const panel = useRef<HTMLElement>(null)
  const [organizationName, nameOrganization] = useState(data.name)
  const [name, rename] = useState(workspace?.name || "")
  const [site, set] = useState(workspace?.site || "")
  const [voice, write] = useState(workspace?.voice || "")
  const [busy, wait] = useState(false)
  const [error, fail] = useState("")
  const [review, setReview] = useState<SiteBrand>()
  const [logo, setLogo] = useState<Asset>()
  const tones = review?.tones.length ? review.tones : workspace?.tones
  const [owner, chooseOwner] = useState("We manage clients")
  const [goal, setGoal] = useState(String(workspace?.goal ?? 4))
  const [format, pick] = useState("Week")

  useEffect(() => {
    panel.current?.focus({ preventScroll: true })
  }, [step])

  function start(next: string) {
    const display = owner === "We manage clients" ? name.trim() : organizationName.trim()
    const c = !workspace ? newWorkspace(display) : { ...workspace, name: display }

    if (data.workspaces.some((v) => v.id !== c.id && v.name.toLowerCase() === c.name.toLowerCase())) {
      fail("This client already has a workspace.")

      return
    }

    if (!c.name || !organizationName.trim()) {
      return
    }

    change((w) => configureOrganization(w, organizationName, c, site), (workspace ? "Updated " : "Created ") + c.name)
    go(next)
  }

  async function importSite() {
    wait(true)
    fail("")

    try {
      const result = await importBrand(site, account.session)
      setReview(result)
      setLogo(undefined)

      if (result.voice) {
        write(result.voice)
      }
    } catch {
      fail("Could not read that site. Enter the details below or try again.")
    } finally {
      wait(false)
    }
  }

  async function importLogo() {
    if (!review?.logo || busy) {
      return
    }

    wait(true)
    fail("")

    try {
      const file = await readLogo(review.logo)
      setLogo(await upload(file, workspace.id, account.session))
    } catch {
      fail("Couldn’t load the logo. Upload a JPG, WebP or PNG in the media library instead.")
    } finally {
      wait(false)
    }
  }

  const index = Number(step.slice(3)) - 1
  const ownBrand = owner === "Our own brand"

  const nameInvalid =
    !organizationName.trim() || organizationName.length > 150 || (!ownBrand && (!name.trim() || name.length > 150))

  const brandInvalid = site.length > 250 || voice.length > 60000
  const blocked = busy || (step === "12.01" && nameInvalid) || (step === "12.02" && brandInvalid)

  function saveGoal() {
    change((w) => setPostingGoals(w, [{ id: workspace.id, goal: Number(goal) }]))
  }

  function handleDraft() {
    saveGoal()

    if (format === "Week") {
      go("12.07")

      return
    }

    if (format === "Blog article") {
      create("Article")

      return
    }

    create(format === "Text post" ? "Text" : "Social")
  }

  function handleSave(next: string) {
    if (busy || brandInvalid) {
      return
    }

    change((w) => saveBrand(w, workspace.id, { site, voice, review, logo }), "Saved the brand kit")
    go(next)
  }

  function leaveStep(next: string) {
    if (blocked || next === step) {
      return
    }

    fail("")

    if (step === "12.01") {
      return start(next)
    }

    if (step === "12.02") {
      return handleSave(next)
    }

    if (step === "12.04") {
      saveGoal()
    }

    go(next)
  }

  return (
    <main className="min-h-screen">
      <header className="flex justify-between items-center xl:px-11 px-5 xl:h-[88px] h-17 border-b max-lg:px-4 max-lg:flex-wrap max-lg:h-auto max-lg:gap-3 max-lg:py-4">
        <span className="flex items-center gap-2 text-[22px] font-bold">
          <span className="inline-grid size-8 place-items-center rounded-lg bg-primary text-primary-foreground">
            <Asterisk />
          </span>
          outstand
        </span>
        <nav
          aria-label="Setup steps"
          className="flex grow max-w-[720px] mx-4 items-center max-lg:order-last max-lg:mx-0 max-lg:max-w-none max-lg:w-full max-lg:justify-between"
        >
          {steps.map((label, i) => (
            <div key={label} className="flex flex-1 items-center xl:gap-4 gap-1 max-lg:flex-none">
              <Button
                className="gap-2.5 text-[14px] px-0"
                variant="ghost"
                disabled={blocked || (!workspace && i > 0)}
                aria-current={index === i ? "step" : undefined}
                onClick={() => leaveStep("12.0" + (i + 1))}
              >
                <span
                  className={
                    "size-8 grid place-items-center rounded-full text-[13px] font-semibold " + stepColor(index, i)
                  }
                >
                  {i < index ? <Check /> : i + 1}
                </span>
                <span className={index === i ? "font-semibold" : "text-muted-foreground font-normal max-sm:sr-only"}>
                  {label}
                </span>
              </Button>
              {i < steps.length - 1 && <span className="border-b grow max-w-9 mx-auto max-lg:hidden" />}
            </div>
          ))}
        </nav>
        {workspace ? (
          <Button variant="outline" className="w-33" disabled={blocked} onClick={() => leaveStep("01.01")}>
            Save and exit
          </Button>
        ) : (
          <AccountMenu trigger={<Button variant="outline">Account</Button>} />
        )}
      </header>
      <div className="grid max-xl:px-[3vw] max-xl:gap-[3vw] max-xl:py-5 max-sm:px-4 min-[960px]:grid-cols-[minmax(0,1fr)_minmax(0,1.135fr)] gap-[5vw] pl-[6vw] pr-[3.2vw] pt-[38px] pb-[50px]">
        <section
          key={step}
          ref={panel}
          tabIndex={-1}
          aria-label={steps[index]}
          className={
            "flex flex-col min-w-0 outline-none pb-[27px] max-xl:pb-1 max-xl:pt-1 max-xl:gap-4 max-xl:[&_h1]:text-2xl max-xl:[&_h1]:leading-7 max-xl:[&>div>p]:text-sm max-xl:[&>div>p]:leading-5 motion-safe:animate-reveal [&_h1]:text-[30px] [&_h1]:leading-9 [&>div>p]:text-base [&>div>p]:leading-[22px] [&>div>p]:text-muted-foreground [&_input]:h-[42px] [&_input]:shadow-none [&_input]:font-normal [&_label]:font-semibold [&_label]:text-[13px] " +
            (step === "12.04" ? "gap-[22px] pt-[22px]" : "gap-[30px] pt-[38px]")
          }
        >
          <small className="font-bold text-primary text-[11px] tracking-widest">STEP {index + 1} OF 4</small>
          {step === "12.01" && (
            <>
              <div className="grid gap-[18px]">
                <h1>Who do you post for?</h1>
                <p>Give each client a private workspace for posts, feedback and results.</p>
              </div>
              <Tabs value={owner} onValueChange={chooseOwner}>
                <TabsList className="w-[min(100%,545px)] mt-3 min-[1281px]:mt-[38px] mb-[35px] max-xl:my-1 [&_button]:text-[13px]">
                  {["We manage clients", "Our own brand"].map((label) => (
                    <TabsTrigger key={label} value={label}>
                      {label}
                    </TabsTrigger>
                  ))}
                </TabsList>
              </Tabs>
              <div className="grid gap-4 xl:gap-10 xl:mt-1">
                <Field label="Your organization’s name" value={organizationName} onChange={nameOrganization} />
                {!ownBrand && <Field label="First workspace" value={name} onChange={rename} />}
              </div>
              <p className="xl:mt-[33px] flex items-center min-h-[46px] gap-3 px-3.5 bg-secondary text-secondary-foreground rounded-lg text-[13px]">
                <Users size={16} />
                You can invite your client after you’ve set things up.
              </p>
              <SetupActions disabled={blocked} onContinue={() => start("12.02")} label="Continue" />
            </>
          )}
          {step === "12.02" && (
            <>
              <div className="grid gap-[18px]">
                <h1>Start with a website</h1>
                <p>
                  {voice
                    ? "Review what we found for " +
                      workspace.name +
                      ". You can change any of it now or later in the brand kit."
                    : "Import your website or describe how your brand sounds."}
                </p>
              </div>
              <div className="grid gap-3 min-[1281px]:mt-3.5">
                <div className="grid sm:grid-cols-[minmax(0,1fr)_auto] items-end gap-3.5">
                  <div className="relative">
                    <Input
                      className="pr-10"
                      aria-label="Website"
                      disabled={busy}
                      value={site}
                      onChange={(event) => {
                        set(event.target.value)

                        if (review?.voice === voice) {
                          write(workspace.voice)
                        }

                        setReview(undefined)
                        setLogo(undefined)
                      }}
                    />
                    <Globe
                      aria-hidden
                      className="pointer-events-none absolute size-4 top-1/2 right-3 -translate-y-1/2 text-muted-foreground"
                    />
                  </div>
                  <Button
                    className="w-[156px] h-[42px] text-[13px]"
                    variant="outline"
                    disabled={busy || !site.trim() || account.demo}
                    onClick={importSite}
                  >
                    <RefreshCw className={busy ? "motion-safe:animate-spin" : undefined} />
                    {busy && "Reading website…"}
                    {!busy && (site && voice ? "Refresh" : "Import with Firecrawl")}
                  </Button>
                </div>
                <small>
                  {account.demo
                    ? "Sign in to import a website."
                    : "Import sends the public homepage to Firecrawl and uses your credits."}
                </small>
              </div>
              {review?.logo && !logo && (
                <div className="flex items-center gap-4">
                  <Button variant="outline" onClick={importLogo} disabled={busy}>
                    Import logo
                  </Button>
                  <small>Load the logo from {new URL(review.logo).hostname}.</small>
                </div>
              )}
              {voice && (
                <div className="flex items-center gap-3.5 xl:mb-7">
                  <span className="grid size-9 place-items-center bg-secondary rounded-lg">
                    <Check size={18} />
                  </span>
                  <div>
                    <h3>Brand kit ready</h3>
                    <small>Review logos, colors and writing examples.</small>
                  </div>
                </div>
              )}
              <Label className="grid gap-5 text-lg!">
                Brand voice
                <Textarea
                  className="min-h-[122px] max-h-[210px] md:text-base text-base leading-[22px] font-normal p-4 shadow-none rounded-xl"
                  maxLength={60000}
                  value={voice}
                  onChange={(e) => write(e.target.value)}
                />
              </Label>
              {!!tones?.length && (
                <div className="flex gap-3 flex-wrap">
                  {tones.map((tone, i) => (
                    <Badge key={i} variant="secondary" className="rounded-md h-[25px] min-w-[106px]">
                      {tone}
                    </Badge>
                  ))}
                </div>
              )}
              <SetupActions
                navigation={{ back: () => leaveStep("12.01"), skip: "12.03", busy }}
                disabled={blocked}
                onContinue={() => handleSave("12.03")}
                label="Save brand kit"
              />
            </>
          )}
          {step === "12.03" && <AccountSetup />}
          {step === "12.04" && (
            <>
              <div className="grid gap-[18px]">
                <h1 className="font-bold">How would you like to start?</h1>
                <p>
                  Plan a week from {workspace.name}’s website and brand kit, or start with one post. You can edit every
                  draft before sharing it.
                </p>
              </div>
              <div className="grid gap-[13px] mt-1">
                {formats.map(([key, label, description, Icon]) => (
                  <div key={key} className="relative flex items-stretch min-w-0">
                    <Button
                      aria-label={label}
                      aria-pressed={format === key}
                      variant={format === key ? "secondary" : "outline"}
                      className={
                        "min-w-0 h-auto grow shrink gap-2 xl:gap-3.5 xl:px-4 py-3 max-xl:min-h-19 justify-start shadow-none rounded-xl text-foreground aria-pressed:ring-1 aria-pressed:ring-primary " +
                        (key === "Week" ? "min-h-[108px]" : "min-h-[93px]")
                      }
                      onClick={() => pick(key)}
                    >
                      <span className="bg-secondary text-secondary-foreground size-[38px] shrink-0 max-sm:hidden rounded-lg grid place-items-center">
                        <Icon />
                      </span>
                      <span
                        className={"text-left grid gap-1 grow min-w-0 " + (key === "Social post" ? "pr-[88px]" : "")}
                      >
                        <span className="flex flex-wrap gap-1 xl:gap-9 items-center text-[13px] font-semibold">
                          {label}
                          {key === "Week" && (
                            <Badge variant="outline" className="bg-background text-primary rounded-md">
                              Up to 4 drafts
                            </Badge>
                          )}
                        </span>
                        <small className="font-normal text-[13px] text-wrap">{description}</small>
                      </span>
                      <span
                        className={
                          "grid place-items-center rounded-sm size-4 shrink-0 border " +
                          (format === key ? "bg-primary text-primary-foreground" : "bg-background")
                        }
                      >
                        {format === key && <Check />}
                      </span>
                    </Button>
                    {key === "Social post" && (
                      <Button
                        aria-pressed={format === "Text post"}
                        size="sm"
                        variant={format === "Text post" ? "secondary" : "ghost"}
                        className="absolute z-10 inset-y-0 my-auto right-11 aria-pressed:ring-1 aria-pressed:ring-primary text-[13px] text-primary"
                        onClick={() => pick("Text post")}
                      >
                        Text post
                      </Button>
                    )}
                  </div>
                ))}
              </div>
              <Separator />
              <div className="flex items-start justify-between gap-5 max-sm:flex-wrap [&>div:last-child]:w-[178px] [&_select]:w-full [&_select]:h-10">
                <div>
                  <h3 className="text-base">Weekly posting target</h3>
                  <small className="block mt-2 max-w-[320px] text-[13px]">
                    Count each post once, even if it goes to several channels.
                  </small>
                </div>
                <Choice
                  label="Weekly posting target"
                  options={[...new Set(["1", "2", "3", "4", "5", "6", "7", goal])].map((value) => value + " per week")}
                  value={goal + " per week"}
                  onChange={(value) => setGoal(value.split(" ")[0])}
                />
              </div>
              <small>Drafts stay private until you share them.</small>
              <SetupActions
                navigation={{ back: () => leaveStep("12.03"), skip: "12.05" }}
                onContinue={handleDraft}
                label={format === "Week" ? "Preview my week" : "Create draft"}
              />
            </>
          )}
          {error && <p role="alert">{error}</p>}
        </section>
        <SetupPreview
          request={request}
          colors={review?.colors.length ? review.colors : workspace?.colors}
          logo={logo?.src}
          editIdentity={() => handleSave("10.01")}
          name={ownBrand ? organizationName : name}
          organizationName={organizationName}
          voice={voice}
          step={step}
        />
      </div>
    </main>
  )
}
