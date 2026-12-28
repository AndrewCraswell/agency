import { Avatar, Body1, Combobox, Field, Option, Spinner } from "@fluentui/react-components"
import { useOptionStyles } from "../../../../shared/components/option.styles.ts"
import { Quiet } from "../../../../shared/components/Quiet/Quiet.tsx"
import { inSentence } from "../../../../shared/format.ts"
import { useAge } from "../../../../shared/hooks/useAge.ts"
import { useBranchFieldStyles } from "./BranchField.styles.ts"
import type { BranchSearch } from "./useBranchSearch.ts"

export interface BranchFieldProps {
  search: BranchSearch
  isDisabled: boolean
}

/** A branch can't be called this, because its name can't have a space. */
const TRY_AGAIN = "try again"

export function BranchField({ search, isDisabled }: BranchFieldProps) {
  const classes = useBranchFieldStyles()
  const optionClasses = useOptionStyles()
  const ageOf = useAge()
  const { branch, branches, value, text, hasLoaded, isError } = search

  function handleSelect(name: string | undefined) {
    if (name === TRY_AGAIN) {
      search.retry()

      return
    }

    search.choose(name)
  }

  return (
    <Field label="Branch">
      <Combobox
        placeholder="Find a branch"
        value={value}
        selectedOptions={branch ? [branch.name] : []}
        disabled={isDisabled}
        className={classes.field}
        input={{ className: classes.input }}
        listbox={{ className: classes.listbox }}
        onOpenChange={(_, { open }) => search.setOpen(open)}
        onChange={({ target }) => search.type(target.value)}
        onOptionSelect={(_, { optionValue }) => handleSelect(optionValue)}
      >
        {branches.map(({ name, title, author, committedAt }) => (
          <Option key={name} value={name} text={name} checkIcon={null} className={optionClasses.option}>
            <Avatar name={author?.name} color="colorful" aria-hidden />
            <span className={classes.words}>
              <Body1 wrap={false} truncate>
                {name}
              </Body1>
              <Quiet isSmall isTruncated>
                {title}, {inSentence(ageOf(committedAt))}
              </Quiet>
            </span>
          </Option>
        ))}
        {branches.length === 0 && !hasLoaded && !isError && (
          <Option disabled value="" text="Looking for branches" checkIcon={null}>
            <Spinner size="tiny" label="Looking for branches" />
          </Option>
        )}
        {isError && (
          <Option value={TRY_AGAIN} text="Try again" checkIcon={null}>
            <span className={classes.words}>
              <Body1>Branches didn’t load</Body1>
              <Quiet isSmall>Try again</Quiet>
            </span>
          </Option>
        )}
        {branches.length === 0 && hasLoaded && (
          <Option disabled value="" text="No branch" checkIcon={null}>
            {`No branch has “${text}” in its name`}
          </Option>
        )}
      </Combobox>
    </Field>
  )
}
