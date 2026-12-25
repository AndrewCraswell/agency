import { Button } from "@buildkitgg/shadcn/button"
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem
} from "@buildkitgg/shadcn/dropdown-menu"
import { ChevronDown } from "lucide-react"

type FilterChoiceProps = { label: string; value: string; onChange: (next: string) => void; options: string[] }

export function FilterChoice({ label, value, onChange, options }: FilterChoiceProps) {
  const title = value === options[0] ? label : value

  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger
        render={
          <Button
            size="sm"
            variant="outline"
            className="flex-auto min-w-0 gap-1 px-2 h-[34px] text-[13px] shadow-none justify-between"
            title={title}
            aria-label={label + " filter, " + value}
          />
        }
      >
        <span className="truncate">{title}</span>
        <ChevronDown />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuRadioGroup value={value} onValueChange={onChange}>
          {options.map((item) => (
            <DropdownMenuRadioItem key={item} value={item}>
              {item}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
