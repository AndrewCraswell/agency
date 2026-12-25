import { Button } from "@buildkitgg/shadcn/button"
import { Input } from "@buildkitgg/shadcn/input"
import { ChevronDown, ChevronUp, Minus, Plus } from "lucide-react"

type GoalCountProps = {
  label: string
  value: number
  onChange: (v: number) => void
  compact?: boolean
  min?: number
}

export function GoalCount({ label, value, onChange, compact, min = 0 }: GoalCountProps) {
  const lower = (
    <Button
      aria-label={"Decrease " + label}
      disabled={value <= min}
      size="icon-sm"
      variant="ghost"
      onClick={() => onChange(value - 1)}
    >
      {compact ? <ChevronDown /> : <Minus />}
    </Button>
  )

  const higher = (
    <Button
      aria-label={"Increase " + label}
      disabled={value >= 100}
      size="icon-sm"
      variant="ghost"
      onClick={() => onChange(value + 1)}
    >
      {compact ? <ChevronUp /> : <Plus />}
    </Button>
  )

  return (
    <div
      className={
        "flex items-center rounded-lg border focus-within:ring-2 focus-within:ring-ring " +
        (compact ? "w-[77px] h-10 pr-2" : "w-32 h-9")
      }
    >
      {!compact && lower}
      <Input
        className={
          "min-w-0 border-0 shadow-none focus-visible:ring-0 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none " +
          (compact ? "px-3" : "px-1 font-semibold text-center")
        }
        type="number"
        min={min}
        max={100}
        aria-label={label}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      {compact ? (
        <div className="grid [&_button]:h-4 [&_button]:w-6 [&_svg]:size-3.5">
          {higher}
          {lower}
        </div>
      ) : (
        higher
      )}
    </div>
  )
}
