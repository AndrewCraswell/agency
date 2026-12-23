import { Body1, Combobox, Dropdown, Option, Persona, Spinner } from "@fluentui/react-components"
import { sortBy } from "es-toolkit"
import { useEffect, useRef, useState } from "react"
import type { RunDetails, RunSummary, Someone } from "../../../../../review/model.ts"
import { useSetReviewerMutation } from "../../../api/reviewApi.ts"
import { usePeopleSearch } from "../../../hooks/usePeopleSearch.ts"
import { useSave } from "../../../hooks/useSave.ts"
import { describeSomeone } from "../../MentionText/MentionText.utils.ts"
import { Quiet } from "../../Quiet/Quiet.tsx"
import { useAddReviewerStyles } from "./AddReviewer.styles.ts"

export interface AddReviewerProps {
  run: RunDetails | RunSummary
  onDone: () => void
}

const MOST_PEOPLE = 4
const TRY_AGAIN = "try-again"

/** Asks one more person. People who own what changed come first. */
export function AddReviewer({ run, onDone }: AddReviewerProps) {
  const classes = useAddReviewerStyles()
  const save = useSave()
  const field = useRef<HTMLInputElement>(null)
  const [isOpen, setIsOpen] = useState(true)
  const [search, setSearch] = useState("")
  const [isOptional, setIsOptional] = useState(true)
  const [setReviewer] = useSetReviewerMutation()
  const text = search.trim()
  const { found, isCurrent, isError, isFetching, refetch } = usePeopleSearch(text)
  const changes = "changes" in run ? run.changes : run.preview
  const ownsSome = ({ owns }: Someone) => changes.some(({ title }) => owns.includes(title))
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
        setReviewer({ runId: run.id, choice: { personId: person.id, isOptional } }).unwrap()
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
        {isMissing && !isError && (
          <Option disabled value="" text="Looking for people" checkIcon={null} className={classes.busy}>
            <Spinner size="tiny" label="Looking for people" />
          </Option>
        )}
        {isMissing && isError && (
          <Option value={TRY_AGAIN} text="Try again" checkIcon={null} disabled={isFetching}>
            <span className={classes.problem}>
              <Body1 className={classes.problemText}>People didn’t load</Body1>
              <Quiet isSmall>{isFetching ? "Trying again" : "Try again"}</Quiet>
            </span>
          </Option>
        )}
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
