import { Button } from "@fluentui/react-components"
import { useOpenStory } from "../../hooks/useOpenStory.ts"
import { Hint } from "../Hint/Hint.tsx"
import { StorybookLogo } from "../StorybookLogo/StorybookLogo.tsx"

export interface StorybookButtonProps {
  /** The run whose Storybook it opens, or nothing on pages that show the main branch. */
  runId?: string
}

/** Opens a run's Storybook. While that isn't possible, it says why. */
export function StorybookButton({ runId }: StorybookButtonProps) {
  const { storybookProblem, openStorybook } = useOpenStory(runId)
  const hasProblem = storybookProblem !== null

  const button = (
    <Button
      icon={<StorybookLogo isMuted={hasProblem} />}
      disabledFocusable={hasProblem}
      onClick={() => openStorybook()}
    >
      Open Storybook
    </Button>
  )

  return hasProblem ? (
    <Hint isDescription label={storybookProblem}>
      {button}
    </Hint>
  ) : (
    button
  )
}
