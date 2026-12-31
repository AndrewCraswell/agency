import { Alert, AlertDescription } from "@buildkitgg/shadcn/alert"
import { Badge } from "@buildkitgg/shadcn/badge"
import { Button } from "@buildkitgg/shadcn/button"
import { Card, CardContent } from "@buildkitgg/shadcn/card"
import { CreditCard, Download, CalendarDays, RefreshCw, Check, Clock } from "lucide-react"
import { useOrganization } from "../context"
import { plusDays } from "../domain/posts"
import { download } from "../print"
import { BillingDetails } from "./BillingDetails"
import { dollars, formatDate, money, monthlyPrice } from "./billingPreview"
import { Invoices } from "./Invoices"
import { PausePlan } from "./PausePlan"
import { StarterPlan } from "./StarterPlan"
import { useBillingPreview } from "./useBillingPreview"

export function Subscription() {
  const { id, data, go } = useOrganization()
  const { saving, error, sample, update } = useBillingPreview()
  const current = data.preferences.plan || "No subscription"
  const change = sample?.change
  const count = data.workspaces.length
  const card = sample ? sample.card + " ending in " + sample.lastFour : "Payment method"
  const examples = sample?.invoices ?? []
  const renewal = sample ? new Date(sample.renewal + "T12:00") : null
  const dayBefore = renewal ? plusDays(renewal, -1) : null
  const endDay = dayBefore?.toLocaleDateString("en-US", { month: "long", day: "numeric" })

  const downloadData = (
    <Button
      variant="outline"
      className={"text-[13px] " + (id === "14.05" ? "w-full" : "w-[214px]")}
      onClick={() => download("outstand.json", JSON.stringify(data, null, 2))}
    >
      <Download />
      <span className="grow">{id === "14.06" ? "Download data" : "Download your data"}</span>
    </Button>
  )

  if (id === "14.03") {
    return <StarterPlan />
  }

  if (id === "14.04") {
    return <PausePlan />
  }

  if (id === "14.06") {
    return (
      <>
        <Alert className="bg-amber-50 dark:bg-muted mt-14 text-amber-900 dark:text-amber-200 min-h-[46px]">
          <CalendarDays />
          <AlertDescription className="text-current">
            {sample
              ? "Example cancellation. Billing is off. Your plan and data haven’t changed."
              : "Billing is disconnected. We can’t verify your plan’s end date."}
          </AlertDescription>
        </Alert>
        <div className="pt-10 pb-[90px] space-y-7">
          <h2 className="text-2xl">{sample ? current + " ends " + endDay : "Resume your plan"}</h2>
          <p className="text-muted-foreground text-[15px]">
            {sample
              ? "Resume to keep the current plan in your sample organization."
              : "Reconnect billing to check whether you can resume your plan."}
          </p>
          <div className="flex flex-wrap gap-5 pt-12">
            {sample && (
              <Button
                className="w-[204px] text-[13px]"
                disabled={saving}
                onClick={() => void update({ change: undefined }, "Sample plan resumed")}
              >
                <RefreshCw />
                <span className="grow">Resume plan</span>
              </Button>
            )}
            {downloadData}
            {error && (
              <p role="alert" className="text-destructive">
                {error}
              </p>
            )}
          </div>
        </div>
        <Invoices items={examples} recent />
      </>
    )
  }

  if (id === "14.01") {
    return (
      <>
        {sample && change && (
          <Alert className="mb-5">
            <AlertDescription className="flex flex-wrap gap-3 items-center justify-between">
              {change.action === "pause" &&
                "Sample plan pauses on " +
                  formatDate(sample.renewal) +
                  " and resumes on " +
                  formatDate(change.resumes) +
                  "."}
              {change.action === "cancel" && "Sample plan ends " + endDay + "."}
              {change.action === "starter" &&
                "Starter preview for " +
                  (data.workspaces.find((w) => w.id === change.workspace)?.name || "your workspace") +
                  " with " +
                  change.accounts.length +
                  " selected accounts."}
              {change.action === "upgrade" && "Pro upgrade preview saved. No payment was taken."}
              {change.action === "cancel" ? (
                <Button onClick={() => go("14.06")}>Review cancellation</Button>
              ) : (
                <Button
                  variant="outline"
                  disabled={saving}
                  onClick={() => void update({ change: undefined }, "Preview cleared")}
                >
                  Undo
                </Button>
              )}
            </AlertDescription>
          </Alert>
        )}
        {error && (
          <p role="alert" className="text-destructive">
            {error}
          </p>
        )}
        <Card className="min-h-[206px] mb-6 py-5 shadow-none">
          <CardContent className="grid gap-3.5 px-6">
            <div className="flex flex-wrap items-center gap-6">
              <h2 className="text-2xl">{current}</h2>
              <Badge variant="secondary" className="rounded-md h-[26px] px-3.5">
                {sample ? "Example plan" : "Billing off"}
              </Badge>
              <Button variant="outline" className="ml-auto w-46 text-[13px]" onClick={() => go("14.02")}>
                Change plan
              </Button>
            </div>
            <h2 className="text-2xl">
              {sample ? dollars(monthlyPrice.Pro * count) + " a month" : "Price unavailable"}
            </h2>
            <div className="flex gap-4 items-center flex-wrap">
              <p className="grow text-muted-foreground">
                {count} {count === 1 ? "workspace" : "workspaces"}
                {sample
                  ? " at " + dollars(monthlyPrice.Pro) + " per workspace. Renews on " + formatDate(sample.renewal) + "."
                  : ""}
              </p>
              <Button variant="ghost" className="w-46 text-destructive text-sm" onClick={() => go("14.04")}>
                Cancel subscription
              </Button>
            </div>
          </CardContent>
        </Card>
        <Card className="min-h-30 mb-8 py-7 shadow-none">
          <CardContent className="flex flex-row flex-wrap gap-4 items-center">
            <span className="p-3 rounded-lg bg-secondary text-primary">
              <CreditCard size={16} />
            </span>
            <div className="grow grid gap-1 min-w-0 wrap-anywhere">
              <h3>{card}</h3>
              <p className="text-muted-foreground">{sample?.email ?? "Billing is disconnected."}</p>
            </div>
            {sample && <BillingDetails />}
          </CardContent>
        </Card>
        <Invoices items={examples} />
        <footer className="flex gap-4 flex-wrap pt-8">
          <Button variant="outline" onClick={() => go("14.03")}>
            Switch to Starter
          </Button>
          {downloadData}
          {sample && <p className="text-muted-foreground text-[13px]">Example invoices only. Billing is off.</p>}
        </footer>
      </>
    )
  }

  if (id === "14.02") {
    const upgrade = sample?.upgrade

    return (
      <>
        <p className="text-muted-foreground text-[15px]">
          {upgrade
            ? "Example upgrade for a second workspace. Billing is off and you won’t be charged."
            : "Review the cost of adding workspaces. Billing is off and you won’t be charged."}
        </p>
        <Card className="mt-7 min-h-[208px] py-7 shadow-none">
          <CardContent className="grid gap-10 px-4 [&>p]:flex [&>p]:justify-between [&>p]:items-center [&_b]:text-[15px]">
            <p>
              {upgrade
                ? "Two workspaces for the rest of " + dayBefore?.toLocaleDateString("en-US", { month: "long" })
                : "Pro per workspace each month"}
              <b>{upgrade ? money(upgrade.cost) : dollars(monthlyPrice.Pro)}</b>
            </p>
            <p>
              Credit for unused Starter time<b>{upgrade ? "−" + money(upgrade.credit) : "Unavailable"}</b>
            </p>
            <p className="font-semibold">
              Due today<b>{upgrade ? money(upgrade.cost - upgrade.credit) : "Unavailable"}</b>
            </p>
          </CardContent>
        </Card>
        <p className="text-muted-foreground mt-5">
          {sample && upgrade
            ? "Renews " +
              formatDate(sample.renewal) +
              " for " +
              dollars(upgrade.workspaces * monthlyPrice.Pro) +
              " a month on " +
              card +
              "."
            : "Connect billing to get your total."}
        </p>
        <footer className="mt-auto pt-5 border-t flex flex-wrap gap-3 justify-end [&_button]:text-[13px]">
          <Button className="w-[86px]" variant="outline" onClick={() => go("14.01")}>
            Cancel
          </Button>
          {upgrade && (
            <Button
              className="w-40"
              disabled={saving}
              onClick={() => void update({ change: { action: "upgrade" } }, "Upgrade preview saved")}
            >
              {saving ? "Saving…" : "Simulate " + money(upgrade.cost - upgrade.credit)}
            </Button>
          )}
          {error && (
            <p role="alert" className="text-destructive">
              {error}
            </p>
          )}
        </footer>
      </>
    )
  }

  const timeline = sample
    ? [
        ["Until " + endDay, "Everyone keeps access to all " + count + " workspaces."],
        [
          "Starting " + renewal?.toLocaleDateString("en-US", { day: "numeric", month: "long" }),
          "Your workspaces become read-only for 90 days."
        ],
        ["After 90 days", "Example only. Billing is off and your data won’t be deleted."]
      ]
    : [
        ["Billing is disconnected", "You can’t cancel your subscription here."],
        ["Check your access", "We can’t confirm an end date while billing is disconnected."],
        ["Save a copy", "Download your workspace data for your records."]
      ]

  return (
    <>
      <ol className="mt-7">
        {timeline.map(([label, body], i) => (
          <li
            key={label}
            className="relative pl-8 min-h-[92px] before:absolute before:left-[9px] before:top-3 before:h-full before:border-l last:before:hidden"
          >
            <span className="absolute left-0 top-0.5 size-5 rounded-full bg-muted text-primary grid place-items-center">
              {i === 0 ? <Clock size={14} /> : <Check size={14} />}
            </span>
            <h3>{label}</h3>
            <p className="text-muted-foreground text-[13px] mt-1">{body}</p>
          </li>
        ))}
      </ol>
      {downloadData}
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
      <footer className="mt-auto flex flex-wrap gap-4 pb-2 [&_button]:text-[13px]">
        <Button
          className="grow"
          variant="outline"
          onClick={() => (sample?.reason ? void update({ reason: undefined }, "Cancellation discarded") : go("14.01"))}
        >
          Keep my plan
        </Button>
        {sample && (
          <Button
            className="grow"
            variant="destructive"
            disabled={saving}
            onClick={() =>
              void update({ change: { action: "cancel", reason: sample.reason } }, "Sample cancellation saved", "14.06")
            }
          >
            {saving ? "Saving…" : "Cancel subscription"}
          </Button>
        )}
      </footer>
    </>
  )
}
