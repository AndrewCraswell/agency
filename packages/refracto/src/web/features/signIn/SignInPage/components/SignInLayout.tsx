import { Body1, Caption1, Subtitle2, Title1 } from "@fluentui/react-components"
import { useDocumentTitle } from "@mantine/hooks"
import type { ReactNode } from "react"
import { Logo } from "../../../../shared/components/Logo/Logo.tsx"
import { CANVAS } from "../../../../shared/surfaces.ts"
import { useSignInLayoutStyles } from "./SignInLayout.styles.ts"

export interface SignInLayoutProps {
  title: string
  intro?: ReactNode
  /** The picture beside the words. It never says how signing in goes, because the words already do. */
  scene: ReactNode
  footer?: ReactNode
  children: ReactNode
}

/** Every step of signing in: what to do on one side, and a picture on the other. */
export function SignInLayout({ title, intro, scene, footer, children }: SignInLayoutProps) {
  const classes = useSignInLayoutStyles()
  useDocumentTitle(`${title} - Refracto`)

  return (
    <div className={classes.page} style={{ background: CANVAS }}>
      <main className={classes.main}>
        <div className={classes.brand}>
          <Logo size={28} />
          <Subtitle2>Refracto</Subtitle2>
        </div>
        <div className={classes.middle}>
          <div className={classes.words}>
            <Title1 as="h1" className={classes.title}>
              {title}
            </Title1>
            {intro && <Body1 className={classes.intro}>{intro}</Body1>}
          </div>
          <div className={classes.content}>{children}</div>
        </div>
        {footer && <Caption1 className={classes.footer}>{footer}</Caption1>}
      </main>
      {scene}
    </div>
  )
}
