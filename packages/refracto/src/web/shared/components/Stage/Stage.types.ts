import type { ReactNode } from "react"
import type { Box, CommentPlace, Conversation, NamedPart, Picture } from "../../../../review/model.ts"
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

/** A place that someone can talk about. The stage doesn't know which picture of which change it shows. */
export type StagePlace = Pick<CommentPlace, "area" | "part" | "x" | "y">

export interface StageComments {
  /** The conversations on this picture. */
  list: readonly Conversation[]
  /** What people can point at, with its name. */
  parts: readonly NamedPart[]
  /** The name of the person who can add a comment. Their picture is on the pin that they place. */
  writer: string
  openId: string | null
  /** The next click gives a pin that is already there a new place. */
  isMoving: boolean
  onOpen: (id: string) => void
  /** Called with null when someone changes their mind. */
  onMove: (place: StagePlace | null) => void
  /** Shows where to write about a place. */
  renderNew: (place: StagePlace, onClose: () => void) => ReactNode
}

/** An issue and its fix, in place of before and after. */
export interface StageProof {
  labels: readonly [before: string, after: string]
  evidence: readonly [before: Evidence, after: Evidence]
}

/** Something to read about a picture, such as why its test failed. */
export interface StageNoteContent {
  label: string
  content: ReactNode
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
  /** Goes below the picture. Only a single picture has room for it. */
  note?: StageNoteContent
  comments?: StageComments
  proof?: StageProof
  isLoading?: boolean
  /** Called when a picture doesn't load, and with null once people try again. */
  onPictureError?: (url: string | null) => void
  /** Decisions, next to the picture tools. */
  children?: ReactNode
}
