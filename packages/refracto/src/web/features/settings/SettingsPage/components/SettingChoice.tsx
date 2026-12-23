import { Dropdown, mergeClasses, Option } from "@fluentui/react-components"
import { useSettingChoiceStyles } from "./SettingChoice.styles.ts"

export interface SettingChoiceProps<Value extends string> {
  label: string
  value: Value
  options: readonly { value: Value; label: string }[]
  isDisabled?: boolean
  className?: string
  onChange: (value: Value) => void
}

export function SettingChoice<Value extends string>(props: SettingChoiceProps<Value>) {
  const { label, value, options, isDisabled = false, className, onChange } = props
  const classes = useSettingChoiceStyles()

  return (
    <Dropdown
      aria-label={label}
      disabled={isDisabled}
      value={options.find((option) => option.value === value)?.label ?? value}
      selectedOptions={[value]}
      className={mergeClasses(classes.dropdown, className)}
      onOptionSelect={(_, { optionValue }) => {
        const choice = options.find((option) => option.value === optionValue)

        if (choice) {
          onChange(choice.value)
        }
      }}
    >
      {options.map((option) => (
        <Option key={option.value} value={option.value}>
          {option.label}
        </Option>
      ))}
    </Dropdown>
  )
}
