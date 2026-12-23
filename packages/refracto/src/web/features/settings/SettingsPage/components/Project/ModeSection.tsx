import { Button } from "@fluentui/react-components"
import { Code20Regular } from "@fluentui/react-icons"
import { useState } from "react"
import type { ProjectMode } from "../../../../../../review/model.ts"
import { Placeholder } from "../../../../../shared/components/Placeholder/Placeholder.tsx"
import { Section } from "../../../../../shared/components/Section/Section.tsx"
import { useOpenStory } from "../../../../../shared/hooks/useOpenStory.ts"
import { ModeCard } from "./ModeCard.tsx"
import { useModeSectionStyles } from "./ModeSection.styles.ts"

export interface ModeSectionProps {
  modes: readonly ProjectMode[]
  configFile: string | null
}

const MOST_SHOWN = 12

/** Every theme and screen size of the project. They live in its config file, next to the code. */
export function ModeSection({ modes, configFile }: ModeSectionProps) {
  const classes = useModeSectionStyles()
  const { openEditor } = useOpenStory()
  const [showsAll, setShowsAll] = useState(false)
  const hiddenCount = showsAll ? 0 : Math.max(0, modes.length - MOST_SHOWN)

  return (
    <Section
      title="Modes"
      action={
        <Button icon={<Code20Regular />} onClick={() => openEditor(configFile)}>
          Edit in VS Code
        </Button>
      }
    >
      {modes.length === 0 ? (
        <Placeholder isSmall title="Modes show up after the first run" />
      ) : (
        <ul aria-label="Modes" className={classes.list}>
          {modes.slice(0, modes.length - hiddenCount).map((mode) => (
            <li key={mode.id}>
              <ModeCard mode={mode} />
            </li>
          ))}
        </ul>
      )}
      {hiddenCount > 0 && (
        <Button className={classes.more} onClick={() => setShowsAll(true)}>
          Show {hiddenCount} more
        </Button>
      )}
    </Section>
  )
}
