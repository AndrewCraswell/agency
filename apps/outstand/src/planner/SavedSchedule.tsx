import { Button } from "@buildkitgg/shadcn/button"
import { Checkbox } from "@buildkitgg/shadcn/checkbox"
import { Input } from "@buildkitgg/shadcn/input"
import { Label } from "@buildkitgg/shadcn/label"
import { NativeSelect, NativeSelectOption } from "@buildkitgg/shadcn/native-select"
import { Popover, PopoverContent, PopoverTrigger } from "@buildkitgg/shadcn/popover"
import { Plus, Clock, X } from "lucide-react"
import { useState } from "react"
import { saveSettings } from "../application/preferences"
import { useOrganization } from "../context"
import { workspaceZone } from "../domain/clock.ts"
import { zoneName } from "../domain/dates"
import { scheduleKey, dayTimes, weekdays } from "../domain/postingTimes"
import { Choice } from "../ui/Choice"

export function SavedSchedule({ parent }: { parent: string }) {
  const { data, draft, go, change, edit, now, nameOf } = useOrganization()

  const workspaceId =
    parent === "01.15" && data.preferences.goalWorkspace ? data.preferences.goalWorkspace : draft.workspaceId

  const channels = [
    ...new Set([
      ...data.accounts.filter((a) => a.workspaceId === workspaceId).map((a) => a.platform),
      ...(workspaceId === draft.workspaceId ? draft.channels : [])
    ])
  ]

  const [platform, setPlatform] = useState(channels[0] ?? "")
  const [changes, setChanges] = useState<Record<string, string>>({})
  const [open, setOpen] = useState(false)
  const [extraDay, setExtraDay] = useState("Mon")
  const [extraTime, setExtraTime] = useState("14:00")
  const times = (day: string) => dayTimes({ ...data.preferences, ...changes }, workspaceId, platform, day)

  const update = (day: string, list: string[]) =>
    setChanges({ ...changes, [scheduleKey(workspaceId, platform, day)]: [...new Set(list)].sort().join(",") })

  return (
    <>
      <div className="grid gap-10 pt-6">
        <Label className="grid gap-2 text-[13px] [&>div]:w-full">
          Account
          <NativeSelect
            className="w-full [&_select]:h-10"
            value={platform}
            onChange={(e) => setPlatform(e.target.value)}
          >
            {channels.map((c) => (
              <NativeSelectOption key={c} value={c}>
                {nameOf(workspaceId)} on {c}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Label>
        <Label className="grid gap-2 text-[13px]">
          Time zone
          <Input
            readOnly
            className="h-10"
            value={zoneName(now, workspaceZone(data.preferences, draft.workspaceId))}
            title={Intl.DateTimeFormat().resolvedOptions().timeZone}
          />
        </Label>
      </div>
      <section className="grid gap-[17px] mt-10">
        {weekdays.map((day) => {
          const entries = times(day)

          return (
            <div key={day} className="grid grid-cols-[1fr_64%] gap-3 items-start">
              <Label className="h-10 gap-[18px] font-semibold">
                <Checkbox checked={entries.length > 0} onCheckedChange={(v) => update(day, v ? ["08:15"] : [])} />
                {day}
              </Label>
              <div className="grid gap-2">
                {!entries.length && (
                  <Button
                    variant="outline"
                    aria-label={"Set " + day + " publishing time"}
                    className="justify-between h-10 font-normal"
                    onClick={() => update(day, ["08:15"])}
                  >
                    No time set <Clock className="text-muted-foreground" />
                  </Button>
                )}
                {entries.map((time, index) => (
                  <div key={index} className="flex items-center gap-1">
                    <Input
                      className="h-10"
                      type="time"
                      aria-label={day + " publishing time" + (index ? " " + (index + 1) : "")}
                      value={time}
                      onChange={(e) => {
                        if (e.target.value) {
                          update(day, entries.with(index, e.target.value))
                        }
                      }}
                    />
                    {entries.length > 1 && (
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        aria-label={"Remove " + day + " at " + time}
                        onClick={() =>
                          update(
                            day,
                            entries.filter((t) => t !== time)
                          )
                        }
                      >
                        <X />
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )
        })}
      </section>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
          render={<Button className="mt-6 relative text-[13px]" variant="secondary" disabled={!platform} />}
        >
          <Plus className="absolute left-3" /> Add another time
        </PopoverTrigger>
        <PopoverContent align="start" className="grid grid-cols-[90px_1fr]">
          <Choice value={extraDay} options={weekdays} label="Day of week" onChange={setExtraDay} />
          <Input
            type="time"
            aria-label="Another publishing time"
            value={extraTime}
            onChange={(e) => setExtraTime(e.target.value)}
          />
          <Button
            className="col-span-2"
            disabled={!extraTime || times(extraDay).includes(extraTime)}
            onClick={() => {
              update(extraDay, [...times(extraDay), extraTime])
              setOpen(false)
            }}
          >
            Add time
          </Button>
        </PopoverContent>
      </Popover>
      {workspaceId === draft.workspaceId && (
        <Button size="sm" className="-my-2" variant="link" onClick={() => edit(draft, "06.01")}>
          Change this post’s time
        </Button>
      )}
      <div className="mt-auto border-t pt-5 flex justify-end gap-3 [&_button]:text-[13px]">
        <Button variant="outline" className="w-[86px]" onClick={() => go(parent)}>
          Cancel
        </Button>
        <Button
          className="w-40"
          disabled={!platform}
          onClick={() => {
            change((w) => saveSettings(w, changes), "Saved publishing schedule")
            go(parent)
          }}
        >
          Save schedule
        </Button>
      </div>
    </>
  )
}
