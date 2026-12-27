import { Body1, Button, Card, Subtitle2 } from "@fluentui/react-components"
import { BookOpen20Regular } from "@fluentui/react-icons"
import type { ReactNode } from "react"
import { useCodeHostCardStyles } from "./CodeHostCard.styles.ts"

export interface CodeHostCardProps {
  name: string
  logo: ReactNode
  /** The background of its picture. */
  color: string
  /** Made-up names that show how repositories look there. */
  repositories: readonly string[]
  isPrimary?: boolean
  /** Where someone connects their account. Without it, `onConnect` says why that isn't possible. */
  href?: string
  onConnect?: () => void
}

export function CodeHostCard(props: CodeHostCardProps) {
  const { name, logo, color, repositories, isPrimary = false, href, onConnect } = props
  const classes = useCodeHostCardStyles()

  return (
    <Card aria-label={name} className={classes.card}>
      <div aria-hidden className={classes.scene} style={{ background: color }}>
        {logo}
        <div className={classes.repositories}>
          {repositories.map((repository) => (
            <span key={repository} className={classes.repository}>
              <BookOpen20Regular />
              <Body1>{repository}</Body1>
            </span>
          ))}
        </div>
      </div>
      <div className={classes.footer}>
        <Subtitle2 as="h3" className={classes.name}>
          {name}
        </Subtitle2>
        <Button
          {...(href ? { as: "a", href } : { onClick: onConnect })}
          aria-label={`Connect ${name}`}
          appearance={isPrimary ? "primary" : "secondary"}
        >
          Connect
        </Button>
      </div>
    </Card>
  )
}
