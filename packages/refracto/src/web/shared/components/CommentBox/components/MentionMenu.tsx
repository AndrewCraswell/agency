import { Body1, Button, Caption1, Listbox, OptionGroup, Skeleton, SkeletonItem } from "@fluentui/react-components"
import { PlugDisconnected20Regular, Search20Regular } from "@fluentui/react-icons"
import { roundPlaceholder } from "../../../geometry.ts"
import { Quiet } from "../../Quiet/Quiet.tsx"
import { SkeletonLine } from "../../skeletons/SkeletonLine.tsx"
import type { MentionMenuState } from "../useMentionMenu.ts"
import { useMentionMenuStyles } from "./MentionMenu.styles.ts"
import { MentionOption } from "./MentionOption.tsx"

export interface MentionMenuProps {
  id: string
  menu: MentionMenuState
}

const LOADING_WIDTHS = [62, 48, 56]

/** The people and groups that fit the letters after an @. */
export function MentionMenu({ id, menu }: MentionMenuProps) {
  const classes = useMentionMenuStyles()

  if (menu.isLoading) {
    return (
      <Skeleton aria-label="Looking for people" className={classes.loading}>
        {LOADING_WIDTHS.map((width, index) => (
          <span key={width} className={classes.loadingPerson} style={{ opacity: 1 - index / 4 }}>
            <SkeletonItem {...roundPlaceholder} size={32} />
            <span className={classes.loadingWords}>
              <SkeletonLine width={`${width}%`} />
              <SkeletonLine width={`${width + 20}%`} height={8} />
            </span>
          </span>
        ))}
      </Skeleton>
    )
  }

  if (menu.hasFailed) {
    return (
      <output className={classes.note}>
        <PlugDisconnected20Regular className={classes.failedIcon} />
        <Body1 className={classes.noteWords}>People didn’t load</Body1>
        <Button size="small" onClick={() => menu.refetch()}>
          Try again
        </Button>
      </output>
    )
  }

  if (menu.groups.length === 0) {
    return (
      <output className={classes.note}>
        <Search20Regular className={classes.nobodyIcon} />
        <span className={classes.noteWords}>
          <Body1>Nobody is called “{menu.text}”</Body1>
          <Quiet isSmall>Try a last name or an email address.</Quiet>
        </span>
      </output>
    )
  }

  return (
    <>
      {/* The box says who is active. The list would keep pointing at whoever came first when it opened. */}
      <Listbox disableAutoFocus id={id} aria-label="People to mention" className={classes.list}>
        {menu.groups.map(({ label, candidates }) => (
          <OptionGroup key={label} label={label}>
            {candidates.map((candidate) => (
              <MentionOption
                key={candidate.id}
                id={`${id}-${candidate.id}`}
                candidate={candidate}
                query={menu.text}
                isActive={candidate === menu.active}
                onPick={() => menu.pick(candidate)}
              />
            ))}
          </OptionGroup>
        ))}
      </Listbox>
      {menu.count !== null && (
        <Caption1 className={classes.more}>{menu.count} people fit. Keep typing to narrow it down.</Caption1>
      )}
    </>
  )
}
