import { Badge } from "@buildkitgg/shadcn/badge"
import { Button } from "@buildkitgg/shadcn/button"
import { X, Plus, ArrowLeft, Check, Info, Video, Newspaper, Type, Image } from "lucide-react"
import { useState } from "react"
import { updateGoals } from "../application/planning"
import { ChannelMark } from "../compose/ChannelMark"
import { useOrganization } from "../context"
import { channels } from "../domain/model"
import { Choice } from "../ui/Choice"
import { Face } from "../ui/Face"
import { GoalCount } from "./GoalCount"

const icons = new Map([
  ["Reel", Video],
  ["Blog article", Newspaper],
  ["Text", Type],
  ["Social", Image]
])

export function GoalDetails() {
  const { data, workspace, workspaces, change, go } = useOrganization()
  const c = workspaces.find((item) => item.id === data.preferences.goalWorkspace) ?? workspace
  const [rows, setRows] = useState(c.commitments ?? [])
  const [weekly, setWeekly] = useState(c.goal)
  const [monthly, setMonthly] = useState(c.monthlyGoal ?? 0)
  const [period, setPeriod] = useState("Per week")
  const goal = period === "Per week" ? weekly : monthly
  const setGoal = period === "Per week" ? setWeekly : setMonthly
  const columns = "grid grid-cols-[1fr_128px_140px_28px] items-center gap-4"
  const options = [...channels, "Blog article", "Reel", "Text", "Social"]
  const available = options.filter((k) => !rows.some((r) => r.name === k))

  return (
    <>
      <Button variant="ghost" className="self-start mt-4 text-primary px-0 gap-3" onClick={() => go("01.02")}>
        <ArrowLeft />
        All posting targets
      </Button>
      <div className="flex gap-4 items-start pt-3 pb-5 border-b">
        <span className="[&>span]:size-[45px] [&_svg]:size-[22px]">
          <Face name={c.name} large />
        </span>
        <div className="grid gap-1">
          <h1 className="text-2xl">{c.name}</h1>
          <span className="text-muted-foreground">Posting targets</span>
        </div>
      </div>
      <section className="flex items-start gap-3 border-b pt-2 pb-7 [&_select]:w-[154px]">
        <div className="grow space-y-2">
          <h2>Overall goal</h2>
          <p className="text-muted-foreground">Count each piece of content once.</p>
        </div>
        <GoalCount label="Overall goal" value={goal} onChange={setGoal} />
        <Choice label="Overall goal period" options={["Per week", "Per month"]} value={period} onChange={setPeriod} />
      </section>
      <div className="pt-3">
        <h2 className="flex items-center gap-9">
          Additional goals{" "}
          <Badge variant="outline" className="bg-muted border-0 text-muted-foreground w-21 h-6">
            Optional
          </Badge>
        </h2>
        <p className="text-muted-foreground mt-3">Track what you promised across channels and formats.</p>
      </div>
      <div className="mt-4">
        <div className={columns + " uppercase tracking-wider text-muted-foreground font-semibold text-[11px] mb-1"}>
          <span>Channel or format</span>
          <span>Target</span>
          <span>Period</span>
        </div>
        {rows.map((r, i) => {
          const Icon = icons.get(r.name)

          function update(patch: Partial<typeof r>) {
            setRows(rows.map((row, n) => (n === i ? { ...row, ...patch } : row)))
          }

          return (
            <div
              className={
                columns + " h-[66px] [&_select]:w-full [&>div]:max-w-full [&_[data-slot=native-select-wrapper]]:w-full"
              }
              key={r.name}
            >
              <div className="relative [&>div]:w-full [&_select]:pl-12 [&_select]:h-[42px]">
                <span className="absolute z-10 left-3 top-3 pointer-events-none text-primary" aria-hidden="true">
                  {Icon ? <Icon size={18} /> : <ChannelMark channel={r.name} decorative />}
                </span>
                <Choice
                  label="Channel or format"
                  value={r.name}
                  options={[r.name, ...available]}
                  onChange={(name) => update({ name })}
                />
              </div>
              <GoalCount label={r.name + " target"} min={1} value={r.count} onChange={(count) => update({ count })} />
              <Choice
                label={r.name + " period"}
                value={r.period}
                options={["Week", "Month"]}
                onChange={(v) => update({ period: v === "Month" ? "Month" : "Week" })}
              />
              <Button
                size="icon"
                variant="ghost"
                aria-label={"Remove " + r.name}
                onClick={() => setRows(rows.filter((row) => row !== r))}
              >
                <X />
              </Button>
            </div>
          )
        })}
        <Button
          className="mt-5 w-[152px] relative [&_svg]:absolute [&_svg]:left-3"
          variant="outline"
          disabled={!available.length}
          onClick={() => setRows([...rows, { name: available[0], period: "Week", count: 1 }])}
        >
          <Plus />
          Add goal
        </Button>
      </div>
      <p className="flex gap-3 mt-2 min-h-20 bg-secondary text-secondary-foreground p-4 rounded-lg">
        <Info className="mt-0.5 shrink-0 size-4" />
        A Reel shared on Instagram and LinkedIn counts toward all three goals. It counts once toward your overall goal.
      </p>
      <div className="mt-auto flex gap-3 justify-between border-t pt-5 [&_button]:text-[13px]">
        <Button className="w-[100px]" variant="outline" onClick={() => go("01.02")}>
          Cancel
        </Button>
        <Button
          className="w-40 relative"
          disabled={
            [weekly, monthly].some((v) => !Number.isInteger(v) || v < 0 || v > 100) ||
            rows.some((r) => !Number.isInteger(r.count) || r.count < 1 || r.count > 100)
          }
          onClick={() => {
            change((w) => updateGoals(w, c.id, weekly, monthly, rows), "Updated posting targets for " + c.name)
            go("01.08")
          }}
        >
          <Check className="absolute left-3" />
          Save targets
        </Button>
      </div>
    </>
  )
}
