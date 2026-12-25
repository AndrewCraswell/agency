import { Alert, AlertDescription } from "@buildkitgg/shadcn/alert"
import { Badge } from "@buildkitgg/shadcn/badge"
import { Button } from "@buildkitgg/shadcn/button"
import { Card, CardContent } from "@buildkitgg/shadcn/card"
import { Checkbox } from "@buildkitgg/shadcn/checkbox"
import { Label } from "@buildkitgg/shadcn/label"
import { Table, TableHeader, TableRow, TableHead, TableBody, TableCell } from "@buildkitgg/shadcn/table"
import { CreditCard, Download, CalendarDays, RefreshCw, Check, Clock, ReceiptText } from "lucide-react"
import { useState } from "react"
import { ChannelMark } from "../compose/ChannelMark"
import { useOrganization } from "../context"
import { plusDays } from "../domain/posts"
import { download } from "../print"
import { Choice } from "../ui/Choice"
import { dollars, monthlyPrice, getBillingExample } from "./billingPreview"

type Invoice = { date: string; cents: number }

function formatDate(date: string) {
  return new Date(date + "T12:00").toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })
}

function money(cents: number) {
  return (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" })
}

function exportSamples(invoices: Invoice[]) {
  const rows = invoices.map((item) => [item.date, (item.cents / 100).toFixed(2), "Paid"].join(","))
  download("example-invoices.csv", ["Example date,Amount (USD),Status", ...rows].join("\r\n"), "text/csv")
}

function Invoices({ items, recent }: { items: Invoice[]; recent?: boolean }) {
  const { go } = useOrganization()
  const invoices = recent ? items.slice(0, 1) : items

  return (
    <section className="space-y-[30px]">
      <div className="flex justify-between items-end">
        <h2>{recent ? "Recent invoices" : "Invoices"}</h2>
        {recent ? (
          <Button variant="outline" className="w-60 text-[13px]" onClick={() => go("14.01")}>
            <ReceiptText />
            <span className="grow">View invoice history</span>
          </Button>
        ) : (
          <Button
            variant="outline"
            className="w-60 text-[13px]"
            disabled={!items.length}
            onClick={() => exportSamples(items)}
          >
            <Download />
            <span className="grow">Download all invoices</span>
          </Button>
        )}
      </div>
      <Table>
        <TableHeader className="bg-muted [&_th]:h-11 [&_th]:text-[13px] [&_th]:text-muted-foreground [&_th]:font-medium">
          <TableRow>
            <TableHead className="w-[31%]">{recent ? "Date" : "Invoice"}</TableHead>
            <TableHead className="w-[24.5%]">Total</TableHead>
            {!recent && <TableHead className="w-[20%]">Status</TableHead>}
            <TableHead>
              <span className="sr-only">Download</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {invoices.map((item) => (
            <TableRow key={item.date} className="h-[65px]">
              <TableCell className="font-medium">{formatDate(item.date)}</TableCell>
              <TableCell>{money(item.cents)}</TableCell>
              {!recent && (
                <TableCell>
                  <Badge variant="secondary" className="rounded-md h-[25px]">
                    Paid
                  </Badge>
                </TableCell>
              )}
              <TableCell>
                <Button
                  variant={recent ? "link" : "outline"}
                  className="w-[156px] text-[13px] px-2"
                  aria-label={"Download example invoice for " + formatDate(item.date)}
                  onClick={() => exportSamples([item])}
                >
                  {!recent && <Download />}
                  <span className="grow">{recent ? "Download CSV" : "Download"}</span>
                </Button>
              </TableCell>
            </TableRow>
          ))}
          {!invoices.length && (
            <TableRow>
              <TableCell colSpan={recent ? 3 : 4} className="py-7">
                Connect billing to see invoice history.
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    </section>
  )
}

function Starter() {
  const { account, workspace, data, go } = useOrganization()
  const [keep, set] = useState(workspace.name)
  const selected = data.workspaces.find((c) => c.name === keep)
  const options = data.accounts.filter((a) => a.workspaceId === selected?.id && a.state !== "Pending")
  const [accounts, retain] = useState<string[]>(() => (account.demo ? options.slice(0, 3).map((a) => a.id) : []))
  const affected = data.workspaces.length - 1

  return (
    <>
      <h2 className="mt-4">{dollars(monthlyPrice.Starter)} a month</h2>
      <div className="mt-7 grid gap-2 [&>div]:w-full [&_select]:w-full [&_select]:h-10">
        <h3 className="text-[13px]">Workspace to keep</h3>
        <Choice
          label="Workspace to keep"
          options={data.workspaces.map((c) => c.name)}
          value={keep}
          onChange={(v) => {
            set(v)
            retain([])
          }}
        />
      </div>
      <fieldset className="mt-[46px]">
        <legend className="mb-8 text-[11px] text-muted-foreground font-semibold uppercase tracking-widest">
          Keep up to 3 accounts
        </legend>
        <div className="grid gap-[35px] max-h-[min(35svh,246px)] overflow-y-auto px-1 -mx-1 py-1 -my-1">
          {options.map((a) => (
            <Label key={a.id} className="gap-4 font-normal">
              <Checkbox
                checked={accounts.includes(a.id)}
                disabled={accounts.length >= 3 && !accounts.includes(a.id)}
                onCheckedChange={(v) => retain(v ? [...accounts, a.id] : accounts.filter((k) => k !== a.id))}
              />
              <ChannelMark channel={a.platform} decorative />
              {a.platform}
            </Label>
          ))}
          {!options.length && <p>No accounts for this workspace.</p>}
        </div>
      </fieldset>
      <p className="mt-[66px] rounded-xl min-h-[130px] bg-amber-50 dark:bg-muted text-amber-900 dark:text-amber-200 border p-4 text-[15px]">
        {affected > 0 && (
          <>
            {affected} other {affected === 1 ? "workspace" : "workspaces"} would be affected.{" "}
          </>
        )}
        Billing is off. Your workspaces and connected accounts won’t change.
      </p>
      <footer className="mt-auto flex gap-3 justify-end pt-6 border-t [&_button]:text-[13px]">
        <Button className="w-[86px]" variant="outline" onClick={() => go("14.01")}>
          Cancel
        </Button>
        <Button className="w-[160px]" disabled>
          Switch to Starter
        </Button>
      </footer>
    </>
  )
}

function PausePlan() {
  const { go } = useOrganization()
  const [duration, choose] = useState("Pause for one month")
  const [reason, select] = useState("Choose a reason")

  return (
    <>
      <p className="text-muted-foreground text-[15px]">
        Pause for up to three months. Billing is off, so pause dates are unavailable.
      </p>
      <div className="grid gap-8 mt-auto [&>div]:w-full [&_select]:w-full [&_select]:h-10">
        <Choice
          label="Pause duration"
          options={["Pause for one month", "Pause for two months", "Pause for three months"]}
          value={duration}
          onChange={choose}
        />
        <Button disabled>Review pause dates</Button>
      </div>
      <div className="mt-9 grid gap-2 [&>div]:w-full [&_select]:h-10 [&_select]:w-full">
        <h3 className="text-[13px]">Why are you leaving? (optional)</h3>
        <Choice
          label="Reason"
          options={["Choose a reason", "Taking a break", "Cost", "Missing features", "Other"]}
          value={reason}
          onChange={select}
        />
      </div>
      <Button variant="destructive" className="mt-7 mb-3 text-[13px]" onClick={() => go("14.05")}>
        Continue to cancellation
      </Button>
    </>
  )
}

export function Subscription() {
  const { id, data, go, account } = useOrganization()
  const current = data.preferences.plan || "No subscription"
  const sample = account.demo ? getBillingExample(data.preferences.billingExample) : undefined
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
    return <Starter />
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
            Reconnect billing to check whether you can resume your plan.
          </p>
          <div className="flex gap-5 pt-12">
            <Button className="w-[204px] text-[13px]" disabled>
              <RefreshCw />
              <span className="grow">Resume plan</span>
            </Button>
            {downloadData}
          </div>
        </div>
        <Invoices items={examples} recent />
      </>
    )
  }

  if (id === "14.01") {
    return (
      <>
        <Card className="min-h-[206px] mb-6 py-5 shadow-none">
          <CardContent className="grid gap-3.5 px-6">
            <div className="flex items-center gap-6">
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
          <CardContent className="flex flex-row gap-4 items-center">
            <span className="p-3 rounded-lg bg-secondary text-primary">
              <CreditCard size={16} />
            </span>
            <div className="grow grid gap-1">
              <h3>{card}</h3>
              <p className="text-muted-foreground">{sample?.email ?? "Billing is disconnected."}</p>
            </div>
            <Button className="w-48 text-[13px]" variant="outline" disabled>
              Update details
            </Button>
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
        <Card className="mt-7 h-[208px] py-7 shadow-none">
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
        <footer className="mt-auto pt-5 border-t flex gap-3 justify-end [&_button]:text-[13px]">
          <Button className="w-[86px]" variant="outline" onClick={() => go("14.01")}>
            Cancel
          </Button>
          <Button className="w-40" disabled>
            {upgrade ? "Pay " + money(upgrade.cost - upgrade.credit) : "Upgrade to Pro"}
          </Button>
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
      <footer className="mt-auto flex gap-4 pb-2 [&_button]:text-[13px]">
        <Button className="grow" variant="outline" onClick={() => go("14.01")}>
          Keep my plan
        </Button>
        <Button className="grow" variant="destructive" disabled>
          Cancel subscription
        </Button>
      </footer>
    </>
  )
}
