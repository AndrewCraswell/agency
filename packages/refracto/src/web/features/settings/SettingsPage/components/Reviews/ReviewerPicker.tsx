import { Combobox, Field, Option, OptionGroup } from "@fluentui/react-components"
import { PeopleProblem, TRY_AGAIN } from "../../../../../shared/components/PeopleProblem/PeopleProblem.tsx"
import type { FoundReviewer, useReviewerSearch } from "./useReviewerSearch.ts"

export interface ReviewerPickerProps {
  search: ReturnType<typeof useReviewerSearch>
}

export function ReviewerPicker({ search }: ReviewerPickerProps) {
  const { text, groups, people, reviewer, hasLoaded, isError, isFetching } = search
  const everyone = [...groups, ...people]

  function handleSelect(value: string | undefined) {
    if (value === TRY_AGAIN) {
      search.retry()

      return
    }

    const selected = everyone.find((candidate) => keyOf(candidate) === value)

    if (selected) {
      search.choose(selected)
    }
  }

  return (
    <Field label="Who is asked" hint={reviewer?.kind === "group" ? "One person from the team is enough." : undefined}>
      <Combobox
        freeform
        placeholder="A person or a team"
        value={text}
        selectedOptions={reviewer ? [keyOf(reviewer)] : []}
        onChange={({ target }) => search.type(target.value)}
        onOptionSelect={(_, { optionValue }) => handleSelect(optionValue)}
      >
        {!hasLoaded && everyone.length === 0 && <PeopleProblem isError={isError} isFetching={isFetching} />}
        {groups.length > 0 && (
          <OptionGroup label="Teams">
            {groups.map((group) => (
              <Option key={group.id} value={keyOf(group)}>
                {group.name}
              </Option>
            ))}
          </OptionGroup>
        )}
        {people.length > 0 && (
          <OptionGroup label="People">
            {people.map((person) => (
              <Option key={person.id} value={keyOf(person)}>
                {person.name}
              </Option>
            ))}
          </OptionGroup>
        )}
        {hasLoaded && everyone.length === 0 && (
          <Option disabled value="" text="Nobody">
            {`Nobody is called “${text.trim()}”`}
          </Option>
        )}
      </Combobox>
    </Field>
  )
}

function keyOf({ kind, id }: FoundReviewer): string {
  return `${kind} ${id}`
}
