import { Field, Tag, TagPicker, TagPickerControl, TagPickerGroup, TagPickerInput } from "@fluentui/react-components"
import { union } from "es-toolkit"
import { isAddress, splitAddresses } from "./invitedAddresses.ts"

export interface AddressFieldProps {
  addresses: readonly string[]
  text: string
  problem: string | undefined
  onTextChange: (text: string) => void
  onChange: (addresses: readonly string[]) => void
}

/** Collects email addresses. A comma, a space, or Enter ends one, and several can be pasted at once. */
export function AddressField({ addresses, text, problem, onTextChange, onChange }: AddressFieldProps) {
  function take(typed: string) {
    const found = splitAddresses(typed)

    if (found.length > 0 && found.every(isAddress)) {
      onChange(union(addresses, found))
      onTextChange("")

      return true
    }

    return false
  }

  return (
    <Field label="Email addresses" validationMessage={problem}>
      <TagPicker
        noPopover
        open={false}
        selectedOptions={[...addresses]}
        onOptionSelect={(_, { selectedOptions }) => onChange(selectedOptions)}
      >
        <TagPickerControl>
          {addresses.length > 0 && (
            <TagPickerGroup aria-label="Email addresses">
              {addresses.map((address) => (
                <Tag key={address} value={address}>
                  {address}
                </Tag>
              ))}
            </TagPickerGroup>
          )}
          <TagPickerInput
            aria-label="Email addresses"
            inputMode="email"
            autoComplete="off"
            placeholder={addresses.length > 0 ? "Add another" : undefined}
            value={text}
            onBlur={() => take(text)}
            onChange={({ target }) => {
              if (!/[\s,;]$/u.test(target.value) || !take(target.value)) {
                onTextChange(target.value)
              }
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter" && text.trim()) {
                event.preventDefault()
                take(text)
              }
            }}
            onPaste={(event) => {
              if (take(event.clipboardData.getData("text"))) {
                event.preventDefault()
              }
            }}
          />
        </TagPickerControl>
      </TagPicker>
    </Field>
  )
}
