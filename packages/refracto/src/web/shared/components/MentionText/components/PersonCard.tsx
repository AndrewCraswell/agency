import { Avatar, Body1, Body1Strong, Button, Subtitle1 } from "@fluentui/react-components"
import { PersonAdd20Regular } from "@fluentui/react-icons"
import type { RunDetails } from "../../../../../review/model.ts"
import { useGetPersonQuery, useSetReviewersMutation } from "../../../api/reviewApi.ts"
import { inSentence } from "../../../format.ts"
import { useAge } from "../../../hooks/useAge.ts"
import { useNotify } from "../../../hooks/useNotify.tsx"
import { useSave } from "../../../hooks/useSave.ts"
import { firstNameOf, joinNames } from "../../../names.ts"
import { Quiet } from "../../Quiet/Quiet.tsx"
import { StatusIcon } from "../../StatusIcon/StatusIcon.tsx"
import { Thumbnail } from "../../Thumbnail/Thumbnail.tsx"
import { describeJob } from "../MentionText.utils.ts"
import { CardPlaceholder } from "./CardPlaceholder.tsx"
import { usePersonCardStyles } from "./PersonCard.styles.ts"

export interface PersonCardProps {
  id: string
  run: RunDetails
}

const MOST_PICTURES = 4

/** Who someone is, what they own, and the way to ask them for a review. */
export function PersonCard({ id, run }: PersonCardProps) {
  const classes = usePersonCardStyles()
  const ageOf = useAge()
  const notify = useNotify()
  const save = useSave()
  const { data: person, isError, isFetching, refetch } = useGetPersonQuery(id)
  const [setReviewers] = useSetReviewersMutation()

  if (!person) {
    return <CardPlaceholder hasFailed={isError && !isFetching} onRetry={refetch} />
  }

  const { name, components } = person
  const review = run.reviewers.find((reviewer) => reviewer.person.id === id)
  const canAsk = run.outcome === "review" && !review && run.author?.id !== id

  async function handleAsk() {
    const choice = { personIds: [id], isOptional: true }

    if (await save(`${name} wasn’t added`, () => setReviewers({ runId: run.id, choice }).unwrap())) {
      notify({ title: `Asked ${firstNameOf(name)} to review` })
    }
  }

  return (
    <div>
      <div className={classes.cover} />
      <div className={classes.body}>
        <div className={classes.who}>
          <span className={classes.picture}>
            <Avatar aria-hidden name={name} size={56} color="colorful" />
          </span>
          <span className={classes.words}>
            <Subtitle1 as="h3" className={classes.name}>
              {name}
            </Subtitle1>
            <Quiet>{describeJob(person)}</Quiet>
          </span>
        </div>
        {review && review.state !== "waiting" && (
          <span className={classes.answer}>
            <StatusIcon status={review.state === "approved" ? "passed" : "failed"} />
            <Body1>
              {review.state === "approved" ? "Approved this run" : "Asked for changes"}
              {review.answeredAt && ` ${inSentence(ageOf(review.answeredAt))}`}
            </Body1>
          </span>
        )}
        {components.length > 0 && (
          <div className={classes.owned}>
            <Body1Strong>Owns</Body1Strong>
            <span className={classes.pictures}>
              {components.slice(0, MOST_PICTURES).map((component) => (
                <Thumbnail
                  key={component.id}
                  picture={component.picture}
                  kind={component.kind}
                  width={66}
                  height={48}
                />
              ))}
            </span>
            <Quiet isSmall>
              {joinNames(
                components.map((component) => component.name),
                { most: 3, rest: "more" }
              )}
            </Quiet>
          </div>
        )}
        {canAsk && (
          <Button icon={<PersonAdd20Regular />} className={classes.ask} onClick={handleAsk}>
            Ask to review
          </Button>
        )}
      </div>
    </div>
  )
}
