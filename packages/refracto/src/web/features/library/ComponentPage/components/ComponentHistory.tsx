import { Body1Strong, Caption1, List, ListItem, mergeClasses } from "@fluentui/react-components"
import { History48Regular } from "@fluentui/react-icons"
import { useState } from "react"
import type { ComponentDetails, ComponentVersion } from "../../../../../review/model.ts"
import { Placeholder } from "../../../../shared/components/Placeholder/Placeholder.tsx"
import { Quiet } from "../../../../shared/components/Quiet/Quiet.tsx"
import { Stage } from "../../../../shared/components/Stage/Stage.tsx"
import { Thumbnail } from "../../../../shared/components/Thumbnail/Thumbnail.tsx"
import { ViewSwitch } from "../../../../shared/components/ViewSwitch/ViewSwitch.tsx"
import { inSentence } from "../../../../shared/format.ts"
import { useAge } from "../../../../shared/hooks/useAge.ts"
import { useSetting } from "../../../../shared/hooks/useSetting.ts"
import type { CompareView } from "../../../../shared/state/preferences.ts"
import { useComponentHistoryStyles } from "./ComponentHistory.styles.ts"

export interface ComponentHistoryProps {
  component: ComponentDetails
}

/** Every approved version, each compared with the one before it. */
export function ComponentHistory({ component }: ComponentHistoryProps) {
  const classes = useComponentHistoryStyles()
  const ageOf = useAge()
  const [outlinesChanges, setOutlinesChanges] = useSetting("outlinesChanges")
  const [versionId, setVersionId] = useState<string | null>(null)
  const [view, setView] = useState<CompareView>("slider")
  const { name, kind, versions, changedAt } = component
  const current = versions.find(({ id }) => id === versionId) ?? versions[0]

  if (!current) {
    return (
      <Placeholder icon={<History48Regular />} title="One version so far">
        Changes appear here once a run is approved.
        {changedAt && ` Last change was ${inSentence(ageOf(changedAt))}.`}
      </Placeholder>
    )
  }

  const { shot } = current

  return (
    <div className={classes.root}>
      <nav aria-label="Versions" className={classes.versions}>
        <List navigationMode="items" className={classes.list}>
          {versions.map(({ id, title, author, approvedAt, shot: { after } }) => (
            <ListItem
              key={id}
              aria-current={id === current.id || undefined}
              className={mergeClasses(classes.version, id === current.id && classes.current)}
              onAction={() => setVersionId(id)}
            >
              <Thumbnail picture={after} kind={kind} width={72} height={52} />
              <span className={classes.words}>
                <Body1Strong wrap={false} truncate>
                  {title}
                </Body1Strong>
                <Caption1 className={classes.quiet}>
                  {[author?.name, ageOf(approvedAt)].filter(Boolean).join(", ")}
                </Caption1>
              </span>
            </ListItem>
          ))}
        </List>
      </nav>
      <section aria-label="Compare versions" className={classes.compare}>
        <div className={classes.heading}>
          <span className={classes.words}>
            <Body1Strong>{current.title}</Body1Strong>
            <Quiet>{describeVersion(current)}</Quiet>
          </span>
          {shot.before && <ViewSwitch view={view} onChange={setView} />}
        </div>
        <Stage
          pictures={{ ...shot, ...shot.compared }}
          label={name}
          view={view}
          outlinesChanges={outlinesChanges}
          onOutlineChanges={setOutlinesChanges}
        />
      </section>
    </div>
  )
}

function describeVersion({ shot: { styles } }: ComponentVersion): string | null {
  const [first] = styles ?? []

  return first ? `${first.property} ${first.from} to ${first.to}` : null
}
