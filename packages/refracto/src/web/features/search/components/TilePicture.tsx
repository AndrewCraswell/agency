import type { Picture } from "../../../../review/model.ts"
import { AvatarStack } from "../../../shared/components/AvatarStack/AvatarStack.tsx"
import { MissingPicture } from "../../../shared/components/MissingPicture/MissingPicture.tsx"
import { PictureSheet } from "../../../shared/components/PictureSheet/PictureSheet.tsx"
import { StorybookLogo } from "../../../shared/components/StorybookLogo/StorybookLogo.tsx"
import type { OpenedResult } from "../../../shared/state/recentlyOpened.ts"
import { teamTint, tintOf } from "../../../shared/surfaces.ts"
import { useTilePictureStyles } from "./TilePicture.styles.ts"

export interface TilePictureProps {
  result: OpenedResult
}

const PICTURE_WIDTH = 116
const PICTURE_HEIGHT = 84
const LOGO_SIZE = 32

/** The large picture of something that someone opened before. */
export function TilePicture({ result }: TilePictureProps) {
  const classes = useTilePictureStyles()

  return (
    <span aria-hidden className={classes.desk} style={{ background: findTint(result) }}>
      {result.kind === "teams" ? <AvatarStack people={result.team.people} size={32} /> : showPicture(result)}
    </span>
  )
}

function showPicture(result: Exclude<OpenedResult, { kind: "teams" }>) {
  const picture = findPicture(result)

  if (picture) {
    return <PictureSheet picture={picture} width={PICTURE_WIDTH} height={PICTURE_HEIGHT} />
  }

  return result.kind === "projects" ? <StorybookLogo size={LOGO_SIZE} /> : <MissingPicture />
}

function findPicture(result: Exclude<OpenedResult, { kind: "teams" }>): Picture | null {
  switch (result.kind) {
    case "projects":
      return result.project.pictures[0] ?? null
    case "components":
      return result.component.picture
    case "stories":
      return result.picture
  }
}

function findTint(result: OpenedResult): string {
  switch (result.kind) {
    case "projects":
      return result.teams[0] ? teamTint(result.teams[0].position) : tintOf(result.project.name)
    case "teams":
      return teamTint(result.team.position)
    case "components":
      return tintOf(result.component.kind)
    case "stories":
      return tintOf(result.story.component.kind)
  }
}
