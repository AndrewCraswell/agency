import { Body1, Caption1, Skeleton, Title1 } from "@fluentui/react-components"
import { useDocumentTitle } from "@mantine/hooks"
import type { ReactNode } from "react"
import { SkeletonLine } from "../../../shared/components/skeletons/SkeletonLine.tsx"
import { CANVAS } from "../../../shared/surfaces.ts"
import { Brand } from "./Brand.tsx"
import { useSignInLayoutStyles } from "./SignInLayout.styles.ts"

export interface SignInLayoutProps {
  /** Null while nobody knows yet which step comes next. */
  title: string | null
  intro?: ReactNode
  /** Stands above the title, and says the same without words. */
  icon?: ReactNode
  /** The picture beside the words. It never says how it goes, because the words already do. */
  scene: ReactNode
  footer?: ReactNode
  /** Left out where there is nothing to do but wait. */
  children?: ReactNode
}

/** Every step until someone can start: what to do on one side, and a picture on the other. */
export function SignInLayout({ title, intro, icon, scene, footer, children }: SignInLayoutProps) {
  const classes = useSignInLayoutStyles()
  useDocumentTitle(title ? `${title} - Refracto` : "Refracto")

  return (
    <div className={classes.page} style={{ background: CANVAS }}>
      <main className={classes.main}>
        <Brand />
        <div className={classes.middle}>
          <div className={classes.words}>
            {icon && <span className={classes.icon}>{icon}</span>}
            {title ? (
              <Title1 as="h1" className={classes.title}>
                {title}
              </Title1>
            ) : (
              <Skeleton aria-hidden>
                <SkeletonLine width="62%" height={36} />
              </Skeleton>
            )}
            {intro && <Body1 className={classes.intro}>{intro}</Body1>}
          </div>
          {children && <div className={classes.content}>{children}</div>}
        </div>
        {footer && <Caption1 className={classes.footer}>{footer}</Caption1>}
      </main>
      {scene}
    </div>
  )
}
