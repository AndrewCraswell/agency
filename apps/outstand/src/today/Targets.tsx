import { Button } from "@buildkitgg/shadcn/button"
import { Tabs, TabsList, TabsTrigger } from "@buildkitgg/shadcn/tabs"
import { SlidersHorizontal } from "lucide-react"
import { useState } from "react"
import { setPostingGoals } from "../application/workspaces"
import { useOrganization } from "../context"
import { Face } from "../ui/Face"
import { GoalCount } from "./GoalCount"
import { GoalDetails } from "./GoalDetails"

export function Targets() {
  const { workspaces, change, go, id, settings } = useOrganization()
  const [period, setPeriod] = useState("Weekly")
  const monthly = period === "Monthly"
  const [rows, setRows] = useState(workspaces)

  if (id === "01.07") {
    return <GoalDetails />
  }

  return (
    <>
      <p className="text-muted-foreground mb-2">
        Set a total or use Details to track channels and formats. Set zero to skip.
      </p>
      <Tabs value={period} onValueChange={setPeriod}>
        <TabsList className="w-[245px] [&_button]:text-[13px]">
          {["Weekly", "Monthly"].map((k) => (
            <TabsTrigger value={k} key={k}>
              {k}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      <div className="border-t pt-1">
        {rows.map((c) => {
          const goal = monthly ? (c.monthlyGoal ?? 0) : c.goal

          function update(value: number) {
            setRows(rows.map((r) => (r.id === c.id ? { ...c, [monthly ? "monthlyGoal" : "goal"]: value } : r)))
          }

          return (
            <div key={c.id} className="grid grid-cols-[35px_1fr_108px_77px_114px] items-center gap-4 h-16">
              <span className="[&>span]:size-[35px] [&_svg]:size-[18px]">
                <Face name={c.name} large />
              </span>
              <strong className="truncate text-[15px] font-semibold">{c.name}</strong>
              <Button
                className="gap-4 text-primary"
                variant="ghost"
                onClick={() => {
                  settings("goalWorkspace", c.id)
                  go("01.07")
                }}
              >
                <SlidersHorizontal /> Details
              </Button>
              <GoalCount compact label={"goal for " + c.name} value={goal} onChange={update} />
              <small className="text-[13px]">posts / {monthly ? "month" : "week"}</small>
            </div>
          )
        })}
      </div>
      <small className="mt-2">
        A cross-post counts once each {monthly ? "month" : "week"}. Drafts count after you send them for review.
      </small>
      <div className="mt-auto flex justify-end gap-3 pt-[22px] border-t [&_button]:text-[13px]">
        <Button className="w-[86px]" variant="outline" onClick={() => go("01.01")}>
          Cancel
        </Button>
        <Button
          className="w-40"
          disabled={rows.some((c) =>
            [c.goal, c.monthlyGoal ?? 0].some((v) => !Number.isInteger(v) || v < 0 || v > 100)
          )}
          onClick={() => {
            change((w) => setPostingGoals(w, rows), "Updated posting targets")
            go("01.01")
          }}
        >
          Save targets
        </Button>
      </div>
    </>
  )
}
