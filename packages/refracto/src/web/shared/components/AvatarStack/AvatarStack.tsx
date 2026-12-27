import { AvatarGroup, AvatarGroupItem, type AvatarSize } from "@fluentui/react-components"
import type { Person, Verdict } from "../../../../review/model.ts"
import { answerMarks } from "../MarkedAvatar/marks.tsx"
import { useAvatarStackStyles } from "./AvatarStack.styles.ts"

export interface AvatarStackProps {
  people: readonly (Pick<Person, "id" | "name"> & { mark?: Verdict })[]
  size?: AvatarSize
  /** How many people to show before the rest becomes a number. */
  most?: number
  /** How many people there are, when only some of them are known by name. */
  count?: number
  /** For people who aren't part of it yet. */
  isQuiet?: boolean
}

const LARGE = 32

/** Several people in one place. The first one lies on top, so nobody covers someone else's sign. */
export function AvatarStack(props: AvatarStackProps) {
  const { people, size = 24, most = 3, count = people.length, isQuiet = false } = props
  const classes = useAvatarStackStyles()
  const hiddenCount = count - Math.min(most, people.length)

  return (
    <AvatarGroup aria-hidden layout="stack" size={size} className={classes.stack}>
      {people.slice(0, most).map(({ id, name, mark }, index) => (
        <AvatarGroupItem
          key={id}
          name={name}
          color={isQuiet ? "neutral" : "colorful"}
          style={{ zIndex: most - index }}
          initials={mark ? { className: classes.marked } : undefined}
          badge={
            mark && {
              size: "small",
              icon: size >= LARGE ? answerMarks[mark].large : answerMarks[mark].small,
              className: classes.mark,
              style: { color: answerMarks[mark].color }
            }
          }
        />
      ))}
      {hiddenCount > 0 && <AvatarGroupItem initials={`+${hiddenCount}`} color="neutral" />}
    </AvatarGroup>
  )
}
