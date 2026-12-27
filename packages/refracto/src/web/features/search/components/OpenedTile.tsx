import { Body1Strong, Caption1, mergeClasses, Option } from "@fluentui/react-components"
import type { OpenedResult } from "../../../shared/state/recentlyOpened.ts"
import { useOpenedTileStyles } from "./OpenedTile.styles.ts"
import { TilePicture } from "./TilePicture.tsx"

export interface OpenedTileProps {
  id: string
  result: OpenedResult
  isActive: boolean
  onOpen: () => void
}

export function OpenedTile({ id, result, isActive, onOpen }: OpenedTileProps) {
  const classes = useOpenedTileStyles()
  const { name, about } = describeTile(result)

  return (
    <Option
      id={id}
      value={id}
      text={`${name} ${about}`}
      checkIcon={null}
      aria-selected={isActive}
      className={mergeClasses(classes.option, isActive && classes.active)}
      onClick={onOpen}
    >
      <span className={classes.tile}>
        <TilePicture result={result} />
        <span className={classes.words}>
          <Body1Strong wrap={false} truncate block>
            {name}
          </Body1Strong>
          <Caption1 wrap={false} truncate block className={classes.about}>
            {about}
          </Caption1>
        </span>
      </span>
    </Option>
  )
}

interface TileWords {
  name: string
  about: string
}

function describeTile(result: OpenedResult): TileWords {
  switch (result.kind) {
    case "projects":
      return { name: result.project.name, about: "Project" }
    case "teams":
      return { name: result.team.name ?? "", about: "Team" }
    case "components":
      return { name: result.component.name, about: "Component" }
    case "stories":
      return { name: result.story.component.name, about: result.story.name }
  }
}
