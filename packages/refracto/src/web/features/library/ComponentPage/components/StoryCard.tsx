import { Body1Strong, Card, CardFooter } from "@fluentui/react-components"
import type { ComponentReference, ComponentStory, Picture } from "../../../../../review/model.ts"
import { useGetProjectQuery, useSetFlakyMutation } from "../../../../shared/api/reviewApi.ts"
import { Desk } from "../../../../shared/components/Desk/Desk.tsx"
import { Hint } from "../../../../shared/components/Hint/Hint.tsx"
import { PictureSheet } from "../../../../shared/components/PictureSheet/PictureSheet.tsx"
import { StatusIcon } from "../../../../shared/components/StatusIcon/StatusIcon.tsx"
import { StoryMenu } from "../../../../shared/components/StoryMenu/StoryMenu.tsx"
import { useAttempt } from "../../../../shared/hooks/useAttempt.ts"
import { useNotify } from "../../../../shared/hooks/useNotify.tsx"
import { useStoryCardStyles } from "./StoryCard.styles.ts"

export interface StoryCardProps {
  component: ComponentReference
  story: ComponentStory
  picture: Picture
}

const LARGEST_SCALE = 1.5

export function StoryCard({ component, story, picture }: StoryCardProps) {
  const classes = useStoryCardStyles()
  const attempt = useAttempt()
  const notify = useNotify()
  const { data: project } = useGetProjectQuery()
  const [setFlaky] = useSetFlakyMutation()
  const { id, name, file, isFlaky } = story
  const runId = project?.mainRunId ?? null

  const mark = async (isMarked: boolean) =>
    runId !== null && attempt(() => setFlaky({ runId, storyIds: [id], isFlaky: isMarked }).unwrap())

  async function handleToggleFlaky() {
    if (await mark(!isFlaky)) {
      notify({
        title: isFlaky ? "Not flaky any more" : "Marked as flaky",
        body: isFlaky ? "Changes to it need a review again." : "It won’t block pull requests.",
        onUndo: () => void mark(isFlaky)
      })
    }
  }

  return (
    <Card className={classes.card}>
      <Desk kind={component.kind} height={196}>
        <PictureSheet picture={picture} width={248} height={156} maxScale={LARGEST_SCALE} />
      </Desk>
      <CardFooter className={classes.footer}>
        <Body1Strong>{name}</Body1Strong>
        <span className={classes.tools}>
          {isFlaky && (
            <span className={classes.icon}>
              <Hint label="Flaky">
                <StatusIcon status="flaky" />
              </Hint>
            </span>
          )}
          <StoryMenu
            story={{ storyId: id, file }}
            name={`${component.name} ${name.toLowerCase()}`}
            isFlaky={isFlaky}
            onToggleFlaky={runId ? handleToggleFlaky : undefined}
          />
        </span>
      </CardFooter>
    </Card>
  )
}
