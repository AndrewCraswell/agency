import type { ReactNode } from "react"
import type { Box, Comment, Picture } from "../../../../review/model.ts"
import type { CompareView } from "../../state/preferences.ts"
import type { Evidence } from "../Rings/Rings.tsx"

/** What the stage shows: a comparison, or one picture when there is nothing to compare it with. */
export type StageMode = CompareView | "one"

export type StageTool = "comment" | "magnifier"

/** A place on the picture, as shares of its width and height. */
export interface Spot {
  x: number
  y: number
}

export interface Mark {
  number: number
  color: string
  isActive: boolean
  boxes: readonly Box[]
}

export interface StagePictures {
  after: Picture | null
  before: Picture | null
  /** Set when there is a picture before this one, but it isn't on this computer. */
  isBeforeMissing?: boolean
  /** The changed parts to outline. */
  areas: readonly Box[]
}

export interface StageComments {
  list: readonly Comment[]
  onAdd: (spot: Spot, text: string) => Promise<boolean>
  onResolve: (id: string) => void
}

/** An issue and its fix, in place of before and after. */
export interface StageProof {
  labels: readonly [before: string, after: string]
  evidence: readonly [before: Evidence, after: Evidence]
}

export interface StageProps {
  pictures: StagePictures
  /** What the pictures show, for people who can't see them. */
  label: string
  view: CompareView
  outlinesChanges: boolean
  onOutlineChanges: (isOn: boolean) => void
  marks?: readonly Mark[]
  /** Show only the newest picture, under this label. */
  singleLabel?: string
  comments?: StageComments
  onIgnoreArea?: (area: Box) => void
  proof?: StageProof
  isLoading?: boolean
  /** Called when a picture doesn't load, and with null once people try again. */
  onPictureError?: (url: string | null) => void
  /** Decisions, next to the picture tools. */
  children?: ReactNode
}
