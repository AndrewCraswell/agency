import { Body1, Button, Subtitle1, Tab, TabList } from "@fluentui/react-components"
import { DocumentSearch32Regular, History20Regular } from "@fluentui/react-icons"
import { useDocumentTitle } from "@mantine/hooks"
import { useParams } from "@tanstack/react-router"
import { pick } from "es-toolkit"
import { parseAsStringLiteral, useQueryState } from "nuqs"
import { plural } from "../../../../plural.ts"
import type { ComponentDetails } from "../../../../review/model.ts"
import { describeError } from "../../../shared/api/describeError.ts"
import { useGetComponentQuery } from "../../../shared/api/reviewApi.ts"
import { DetailHeader } from "../../../shared/components/DetailHeader/DetailHeader.tsx"
import { LoadError } from "../../../shared/components/LoadError/LoadError.tsx"
import { Placeholder } from "../../../shared/components/Placeholder/Placeholder.tsx"
import { CardsSkeleton } from "../../../shared/components/skeletons/CardsSkeleton.tsx"
import { StoryMenu } from "../../../shared/components/StoryMenu/StoryMenu.tsx"
import { Thumbnail } from "../../../shared/components/Thumbnail/Thumbnail.tsx"
import { useMe } from "../../../shared/hooks/useMe.ts"
import { usePageLink } from "../../../shared/hooks/usePageLink.ts"
import { useRecordOpened } from "../../../shared/hooks/useRecordOpened.ts"
import { useComponentPageStyles } from "./ComponentPage.styles.ts"
import { ComponentHistory } from "./components/ComponentHistory.tsx"
import { ComponentIssues } from "./components/ComponentIssues.tsx"
import { ComponentStories } from "./components/ComponentStories.tsx"

const TABS = ["stories", "history", "accessibility"] as const

/** One component: its stories, its approved versions, and its open issues. */
export function ComponentPage() {
  const classes = useComponentPageStyles()
  const { componentId = "" } = useParams({ strict: false })
  const libraryLink = usePageLink({ to: "/library" })
  const { isMe } = useMe()
  const { currentData: component, error, isFetching, refetch } = useGetComponentQuery(componentId)
  const [tab, setTab] = useQueryState("tab", parseAsStringLiteral(TABS).withDefault("stories"))
  useRecordOpened(
    component
      ? { kind: "components", component: pick(component, ["id", "kind", "name", "picture", "storyCount"]) }
      : null
  )
  useDocumentTitle(component ? `${component.name} - Refracto` : "Refracto")

  if (error && !component) {
    return describeError(error).isMissing ? (
      <Placeholder
        isPageTitle
        icon={<DocumentSearch32Regular />}
        title="This component doesn’t exist"
        actions={
          <Button as="a" appearance="primary" {...libraryLink}>
            Back to library
          </Button>
        }
      />
    ) : (
      <LoadError subject="This component" error={error} isRetrying={isFetching} onRetry={refetch} />
    )
  }

  if (!component) {
    return (
      <div className={classes.loading}>
        <CardsSkeleton label="Loading stories" />
      </div>
    )
  }

  const { name, kind, picture, issueCount, openChange, stories } = component
  const [story] = stories

  return (
    <>
      <DetailHeader
        hasTabsBelow
        back={{ to: "/library", label: "Back to the library" }}
        picture={<Thumbnail picture={picture} kind={kind} width={56} height={44} />}
        title={
          <Subtitle1 as="h1" className={classes.title}>
            {name}
          </Subtitle1>
        }
        facts={<Body1 className={classes.facts}>{describeFacts(component, isMe(component.owner))}</Body1>}
        actions={
          <>
            {openChange && <OpenReviewButton {...openChange} />}
            {story && <StoryMenu story={{ storyId: story.id, file: story.file }} name={name} />}
          </>
        }
      />
      <TabList
        selectedValue={tab}
        className={classes.tabs}
        onTabSelect={(_, { value }) => {
          const next = TABS.find((tabName) => tabName === value)

          if (next) {
            void setTab(next)
          }
        }}
      >
        <Tab value="stories">Stories</Tab>
        <Tab value="history">History</Tab>
        <Tab value="accessibility">{issueCount > 0 ? `Accessibility ${issueCount}` : "Accessibility"}</Tab>
      </TabList>
      {tab === "stories" && <ComponentStories key={component.id} component={component} />}
      {tab === "history" && <ComponentHistory key={component.id} component={component} />}
      {tab === "accessibility" && <ComponentIssues component={component} />}
    </>
  )
}

function OpenReviewButton(openChange: NonNullable<ComponentDetails["openChange"]>) {
  const link = usePageLink({ to: "/runs/$runId/$changeId", params: openChange })

  return (
    <Button as="a" {...link} icon={<History20Regular />}>
      Open the review
    </Button>
  )
}

function describeFacts({ storyCount, owner }: ComponentDetails, isMine: boolean): string {
  const ownerName = isMine ? "you" : (owner?.name ?? "nobody")

  return `${plural(storyCount, "story", "stories")}, owned by ${ownerName}`
}
