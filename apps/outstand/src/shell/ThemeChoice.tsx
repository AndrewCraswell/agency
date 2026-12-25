import { useTheme } from "@buildkitgg/shadcn-theme"
import {
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem
} from "@buildkitgg/shadcn/dropdown-menu"
import { Monitor, Sun, Moon } from "lucide-react"
import { themeStore } from "./theme"

const choices = [
  ["light", "Light", Sun],
  ["dark", "Dark", Moon],
  ["system", "System", Monitor]
] as const

export function ThemeChoice() {
  const { theme, setTheme } = useTheme(themeStore)

  return (
    <DropdownMenuGroup>
      <DropdownMenuLabel>Appearance</DropdownMenuLabel>
      <DropdownMenuRadioGroup
        aria-label="Appearance"
        value={theme}
        onValueChange={(value) => {
          const found = choices.find(([key]) => key === value)

          if (found) {
            setTheme(found[0])
          }
        }}
      >
        {choices.map(([value, label, Icon]) => (
          <DropdownMenuRadioItem key={value} value={value} closeOnClick={false}>
            <Icon />
            {label}
          </DropdownMenuRadioItem>
        ))}
      </DropdownMenuRadioGroup>
    </DropdownMenuGroup>
  )
}
