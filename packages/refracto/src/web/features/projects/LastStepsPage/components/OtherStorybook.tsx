import { Body1, Button, Card, Subtitle2 } from "@fluentui/react-components"
import { Add20Regular } from "@fluentui/react-icons"
import { useFindStorybooksQuery } from "../../../../shared/api/reviewApi.ts"
import { Desk } from "../../../../shared/components/Desk/Desk.tsx"
import { StorybookLogo } from "../../../../shared/components/StorybookLogo/StorybookLogo.tsx"
import { usePageLink } from "../../../../shared/hooks/usePageLink.ts"
import { useOtherStorybookStyles } from "./OtherStorybook.styles.ts"

export interface OtherStorybookProps {
  repository: string
}

/** Offers the next Storybook in the same repository. It shows nothing until there is one, and when nobody can tell. */
export function OtherStorybook({ repository }: OtherStorybookProps) {
  const classes = useOtherStorybookStyles()
  const newProjectLink = usePageLink({ to: "/projects/new", search: { repository } })
  const { data: storybooks = [] } = useFindStorybooksQuery(repository)
  const next = storybooks.find(({ project }) => !project)

  if (!next) {
    return null
  }

  return (
    <Card className={classes.card}>
      <Desk kind="actions" height={160}>
        <StorybookLogo size={72} />
      </Desk>
      <div className={classes.footer}>
        <div className={classes.words}>
          <Subtitle2 as="h2" className={classes.name}>
            {next.name}
          </Subtitle2>
          <Body1 className={classes.text}>
            Another Storybook in {repository}
            {next.folder && `, in ${next.folder}`}
          </Body1>
        </div>
        <div>
          <Button as="a" icon={<Add20Regular />} {...newProjectLink}>
            Add as a project
          </Button>
        </div>
      </div>
    </Card>
  )
}
