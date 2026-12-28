import { Button, Tab, TabList } from "@fluentui/react-components"
import { PeopleCheckmark20Regular } from "@fluentui/react-icons"
import { useDocumentTitle } from "@mantine/hooks"
import { useNavigate } from "@tanstack/react-router"
import { parseAsStringLiteral, useQueryState } from "nuqs"
import { plural } from "../../../../plural.ts"
import { useGetOrganizationTeamsQuery, useGetTeamQuery } from "../../../shared/api/reviewApi.ts"
import { Page } from "../../../shared/components/Page/Page.tsx"
import { InviteDialog } from "./components/InviteDialog.tsx"
import { PeopleTab } from "./components/PeopleTab.tsx"
import { ReviewsTab } from "./components/ReviewsTab.tsx"
import { TeamsTab } from "./components/TeamsTab.tsx"
import { useTeamPageStyles } from "./TeamPage.styles.ts"

const TABS = ["reviews", "people", "teams"] as const

/** The people around a project: who reviews what, everyone in the organization, and its teams. */
export function TeamPage() {
  const classes = useTeamPageStyles()
  const navigate = useNavigate()
  const { data: organization } = useGetOrganizationTeamsQuery()
  const { data: members, isError } = useGetTeamQuery()

  const [tab, setTab] = useQueryState(
    "tab",
    parseAsStringLiteral(TABS).withDefault("reviews").withOptions({ history: "push" })
  )

  const isReviews = tab === "reviews"
  const memberCount = members?.length ?? 0
  // Someone who is alone gets the invitation in the middle of the page.
  const hasReviewActions = members ? memberCount > 1 : !isError
  const memberScope = memberCount > 1 ? plural(memberCount, "person", "people") : undefined
  useDocumentTitle("Team - Refracto")

  return (
    <Page
      title="Team"
      scope={isReviews ? memberScope : organization?.organization}
      actions={
        <>
          {isReviews && hasReviewActions && (
            <Button
              appearance="subtle"
              icon={<PeopleCheckmark20Regular />}
              onClick={() => navigate({ to: "/settings", search: { tab: "reviews" } })}
            >
              Review rules
            </Button>
          )}
          {organization?.canChange && (!isReviews || hasReviewActions) && <InviteDialog />}
        </>
      }
    >
      {(organization || !isReviews) && (
        <TabList
          aria-label="Team"
          selectedValue={tab}
          className={classes.tabs}
          onTabSelect={(_, { value }) => void setTab(TABS.find((name) => name === value) ?? "reviews")}
        >
          <Tab value="reviews">Reviews</Tab>
          <Tab value="people">People</Tab>
          <Tab value="teams">Teams</Tab>
        </TabList>
      )}
      {isReviews && <ReviewsTab canInvite={organization?.canChange ?? false} />}
      {tab === "people" && <PeopleTab />}
      {tab === "teams" && <TeamsTab />}
    </Page>
  )
}
