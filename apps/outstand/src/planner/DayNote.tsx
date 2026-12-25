import { Button } from "@buildkitgg/shadcn/button"
import { Input } from "@buildkitgg/shadcn/input"
import { Popover, PopoverTrigger, PopoverContent } from "@buildkitgg/shadcn/popover"
import { RadioGroup, RadioGroupItem } from "@buildkitgg/shadcn/radio-group"
import { Tabs, TabsList, TabsTrigger } from "@buildkitgg/shadcn/tabs"
import { Textarea } from "@buildkitgg/shadcn/textarea"
import { Sparkles } from "lucide-react"
import { useState } from "react"
import { saveDayNote } from "../application/planning"
import { useOrganization } from "../context"
import { canManage } from "../domain/identity"
import { createPost, localDate } from "../domain/posts"
import { Field } from "../ui/Field"

const colors = [
  ["Teal", "bg-primary data-checked:bg-primary"],
  ["Green", "bg-emerald-700 data-checked:bg-emerald-700"],
  ["Amber", "bg-amber-400 data-checked:bg-amber-400"],
  ["Rose", "bg-rose-500 data-checked:bg-rose-500"],
  ["Blue", "bg-indigo-700 data-checked:bg-indigo-700"]
] as const

export function DayNote() {
  const { data, now, change, go, edit, workspace, account } = useOrganization()

  const owner =
    data.workspaces.find((c) => c.calendarNotes?.some((n) => n.id === data.preferences.editNote)) ?? workspace

  const current = owner.calendarNotes?.find((n) => n.id === data.preferences.editNote)
  const [date, setDate] = useState(current?.date ?? localDate(now))
  const [title, setTitle] = useState(current?.title ?? "")
  const [note, setNote] = useState(current?.body ?? "")
  const [color, setColor] = useState(current?.color ?? "Amber")
  const [visibility, setVisibility] = useState(current?.shared ? "Client can see" : "Team only")
  const invalid = !date || !title.trim() || title.length > 150 || note.length > 60000

  if (!canManage(account.session)) {
    return (
      <>
        <h2>{current?.title ?? "Day note"}</h2>
        <p>{current?.body ?? "Only an admin can edit day notes."}</p>
        <Button variant="outline" onClick={() => go("02.01")}>
          Back to planner
        </Button>
      </>
    )
  }

  return (
    <>
      <Popover>
        <PopoverTrigger
          render={
            <Button
              variant="ghost"
              className="text-[22px] px-0 self-start font-semibold h-8"
              aria-description={"Change the note date for " + owner.name}
            />
          }
        >
          {date
            ? new Date(date + "T12:00").toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })
            : "Choose a date"}
        </PopoverTrigger>
        <PopoverContent align="start">
          <b>{owner.name}</b>
          <Field label="Date" type="date" value={date} onChange={setDate} />
        </PopoverContent>
      </Popover>
      <Input
        className="h-10 mt-1"
        aria-label="Title"
        placeholder="Note title"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
      />
      <Textarea
        className="h-[115px] field-sizing-fixed resize-none p-3.5"
        placeholder={"Add a note for " + owner.name}
        aria-label="Day note"
        value={note}
        onChange={(e) => setNote(e.target.value)}
      />
      <div className="grid grid-cols-[1.4fr_1fr] items-center gap-3 mt-1.5">
        <Tabs value={visibility} onValueChange={setVisibility}>
          <TabsList className="w-full [&_button]:text-[13px]" aria-label="Visibility">
            <TabsTrigger value="Client can see">Client can see</TabsTrigger>
            <TabsTrigger value="Team only">Team only</TabsTrigger>
          </TabsList>
        </Tabs>
        <Button
          variant="secondary"
          className="relative text-[13px] pl-8"
          disabled={invalid}
          onClick={() => edit({ ...createPost("Text", owner.id, title, note), date: date + "T09:00" })}
        >
          <Sparkles className="absolute left-3" /> Turn into post
        </Button>
      </div>
      <RadioGroup
        className="flex gap-2.5 mt-1.5"
        aria-label="Color"
        value={color}
        onValueChange={(value) => {
          const entry = colors.find(([name]) => name === value)

          if (entry) {
            setColor(entry[0])
          }
        }}
      >
        {colors.map(([name, style]) => (
          <RadioGroupItem
            key={name}
            aria-label={name}
            value={name}
            className={"size-[21px] border-transparent text-white data-checked:border-transparent " + style}
          />
        ))}
      </RadioGroup>
      <div className="mt-auto border-t pt-[21px] flex justify-end gap-3 [&_button]:text-[13px]">
        <Button className="w-[86px]" variant="outline" onClick={() => go("02.04")}>
          Cancel
        </Button>
        <Button
          className="w-40"
          disabled={invalid}
          onClick={() => {
            change((w) =>
              saveDayNote(w, owner.id, {
                id: current?.id ?? crypto.randomUUID(),
                date,
                title,
                body: note,
                shared: visibility === "Client can see",
                color
              })
            )
            go("02.01")
          }}
        >
          Save note
        </Button>
      </div>
    </>
  )
}
