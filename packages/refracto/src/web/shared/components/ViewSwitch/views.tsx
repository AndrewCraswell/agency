import {
  ArrowRepeatAll20Regular,
  LayerDiagonal20Regular,
  LayoutColumnTwo20Regular,
  ShapeExclude20Regular,
  SplitVertical20Regular
} from "@fluentui/react-icons"
import type { ReactElement } from "react"
import type { CompareView } from "../../state/preferences.ts"

export interface ViewChoice {
  view: CompareView
  label: string
  icon: ReactElement
  key: string
  description: string
}

/** Every way to compare two pictures, with the key that picks it. */
export const views: readonly ViewChoice[] = [
  {
    view: "side",
    label: "Side by side",
    icon: <LayoutColumnTwo20Regular />,
    key: "1",
    description: "Before on the left, after on the right."
  },
  {
    view: "slider",
    label: "Slider",
    icon: <SplitVertical20Regular />,
    key: "2",
    description: "Drag a divider across one picture."
  },
  {
    view: "overlay",
    label: "Overlay",
    icon: <LayerDiagonal20Regular />,
    key: "3",
    description: "Fade one picture into the other."
  },
  {
    view: "difference",
    label: "Difference",
    icon: <ShapeExclude20Regular />,
    key: "4",
    description: "Colors only the pixels that changed."
  },
  {
    view: "blink",
    label: "Blink",
    icon: <ArrowRepeatAll20Regular />,
    key: "5",
    description: "Swaps before and after in place, so small shifts stand out."
  }
]
