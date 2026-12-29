import { Combobox, Dropdown, Option, Persona } from "@fluentui/react-components"
import { sortBy } from "es-toolkit"
import { useEffect, useRef, useState } from "react"
import type { RunDetails, RunSummary, Someone } from "../../../../../review/model.ts"
import { useSetReviewersMutation } from "../../../api/reviewApi.ts"
import { usePeopleSearch } from "../../../hooks/usePeopleSearch.ts"
import { useSave } from "../../../hooks/useSave.ts"
import { describeSomeone } from "../../MentionText/MentionText.utils.ts"
import { PeopleProblem, TRY_AGAIN } from "../../PeopleProblem/PeopleProblem.tsx"
import { useAddReviewerStyles } from "./AddReviewer.styles.ts"

export interface AddReviewerProps {
  run: RunDetails | RunSummary
  onDone: () => void
}

const MOST_PEOPLE = 4

/** Asks one more person. People who own what changed come first. */
export function AddReviewer({ run, onDone }: AddReviewerProps) {
  const classes = useAddReviewerStyles()
  const save = useSave()
  const field = useRef<HTMLInputElement>(null)
  const [isOpen, setIsOpen] = useState(true)
  const [search, setSearch] = useState("")
  const [isOptional, setIsOptional] = useState(true)
  const [setReviewers] = useSetReviewersMutation()
  const text = search.trim()
  const { found, isCurrent, isError, isFetching, refetch } = usePeopleSearch(text)
  const changes = "changes" in run ? run.changes : run.preview
  const ownsSome = ({ owns }: Someone) => changes.some(({ title }) => owns?.includes(title))
  const isAsked = ({ id }: Someone) => id === run.author?.id || run.reviewers.some(({ person }) => person.id === id)

  const candidates = sortBy(found?.people.filter((person) => person.canOpenProject && !isAsked(person)) ?? [], [
    (person) => (ownsSome(person) ? 0 : 1)
  ]).slice(0, MOST_PEOPLE)

  const isMissing = !isCurrent && candidates.length === 0

  useEffect(() => field.current?.focus(), [])

  function handlePick(personId: string | undefined) {
    if (personId === TRY_AGAIN) {
      void refetch()

      return
    }

    const person = candidates.find(({ id }) => id === personId)

    if (person) {
      onDone()
      void save(`${person.name} wasn’t added`, () =>
        setReviewers({ runId: run.id, choice: { personIds: [person.id], isOptional } }).unwrap()
      )
    }
  }

  return (
    <div className={classes.root}>
      <Combobox
        ref={field}
        open={isOpen}
        aria-label="Add a reviewer"
        placeholder="Type a name"
        value={search}
        selectedOptions={[]}
        className={classes.name}
        input={{ className: classes.input }}
        listbox={{ className: classes.listbox }}
        positioning={{ position: "below", align: "start", matchTargetSize: undefined }}
        onOpenChange={(_, { open }) => setIsOpen(open)}
        onChange={({ target }) => setSearch(target.value)}
        onOptionSelect={(_, { optionValue }) => handlePick(optionValue)}
      >
        {isMissing && <PeopleProblem isError={isError} isFetching={isFetching} />}
        {candidates.map((person) => (
          <Option key={person.id} value={person.id} text={person.name} checkIcon={null}>
            <Persona
              name={person.name}
              secondaryText={describeSomeone(person, { author: run.author, changes })}
              avatar={{ color: "colorful" }}
            />
          </Option>
        ))}
        {isCurrent && candidates.length === 0 && (
          <Option disabled value="" text="Nobody">
            {text ? `Nobody is called “${text}”` : "Everyone is already here"}
          </Option>
        )}
      </Combobox>
      <Dropdown
        aria-label="Their approval"
        value={isOptional ? "Optional" : "Required"}
        selectedOptions={[isOptional ? "optional" : "required"]}
        className={classes.kind}
        onOptionSelect={(_, { optionValue }) => setIsOptional(optionValue === "optional")}
      >
        <Option value="required">Required</Option>
        <Option value="optional">Optional</Option>
      </Dropdown>
    </div>
  )
}
