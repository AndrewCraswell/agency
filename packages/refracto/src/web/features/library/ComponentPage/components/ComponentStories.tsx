import { Dropdown, Option, Subtitle2 } from "@fluentui/react-components"
import { useState } from "react"
import type { ComponentDetails } from "../../../../../review/model.ts"
import { CardGrid } from "../../../../shared/components/CardGrid/CardGrid.tsx"
import { formatMode } from "../../../../shared/format.ts"
import { useComponentStoriesStyles } from "./ComponentStories.styles.ts"
import { StoryCard } from "./StoryCard.tsx"

export interface ComponentStoriesProps {
  component: ComponentDetails
}

/** Every story of a component in one mode, as it looks on the main branch. */
export function ComponentStories({ component }: ComponentStoriesProps) {
  const classes = useComponentStoriesStyles()
  const { modes, stories } = component
  const [modeId, setModeId] = useState(modes[0]?.id ?? "")
  const mode = modes.find(({ id }) => id === modeId)

  return (
    <div className={classes.content}>
      <div className={classes.heading}>
        <Subtitle2 as="h2" className={classes.title}>
          As it looks on main
        </Subtitle2>
        {mode && (
          <Dropdown
            aria-label="Mode"
            value={formatMode(mode.name, mode)}
            selectedOptions={[modeId]}
            className={classes.modes}
            onOptionSelect={(_, { optionValue }) => setModeId(optionValue ?? modeId)}
          >
            {modes.map((option) => (
              <Option key={option.id} value={option.id} text={formatMode(option.name, option)}>
                {formatMode(option.name, option)}
              </Option>
            ))}
          </Dropdown>
        )}
      </div>
      <CardGrid minWidth={280}>
        {stories.map((story) => {
          const picture = story.pictures[modeId]

          return picture && <StoryCard key={story.id} component={component} story={story} picture={picture} />
        })}
      </CardGrid>
    </div>
  )
}
