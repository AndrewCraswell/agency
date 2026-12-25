import { Button } from "@buildkitgg/shadcn/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from "@buildkitgg/shadcn/dropdown-menu"
import { CalendarDays, ChevronRight, ChevronLeft } from "lucide-react"
import { useOrganization } from "../context"
import { plusDays, monday } from "../domain/posts"

export function Week({ offset, move }: { offset: number; move: (i: number) => void }) {
  const { now } = useOrganization()
  const start = plusDays(monday(now), offset * 7)

  const week = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" }).formatRange(
    start,
    plusDays(start, 6)
  )

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              variant="outline"
              className="min-[1281px]:hidden w-[174px] text-[13px] font-semibold max-md:size-9"
              aria-label={"Week of " + week}
            />
          }
        >
          <CalendarDays />
          <span className="grow max-md:hidden">{week}</span>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onClick={() => move(offset - 1)}>
            <ChevronLeft /> Previous week
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => move(0)}>
            <CalendarDays /> This week
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => move(offset + 1)}>
            <ChevronRight /> Next week
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <div className="flex gap-2 max-[1281px]:hidden [&_button]:text-[13px] [&_button]:font-semibold">
        <Button size="icon" variant="outline" aria-label="Previous week" onClick={() => move(offset - 1)}>
          <ChevronLeft />
        </Button>
        <Button variant="outline" onClick={() => move(0)}>
          <CalendarDays />
          {week}
        </Button>
        <Button size="icon" variant="outline" aria-label="Next week" onClick={() => move(offset + 1)}>
          <ChevronRight />
        </Button>
      </div>
    </>
  )
}
