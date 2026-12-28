import { Button, Tab, TabList } from "@fluentui/react-components"
import { PeopleCheckmark20Regular } from "@fluentui/react-icons"
import { useDocumentTitle } from "@mantine/hooks"
import { useNavigate } from "@tanstack/react-router"
import { parseAsStringLiteral, useQueryState } from "nuqs"
import { plural } from "../../../../plural.ts"
import { useGetCompanyTeamsQuery, useGetTeamQuery } from "../../../shared/api/reviewApi.ts"
import { Page } from "../../../shared/components/Page/Page.tsx"
import { InviteDialog } from "./components/InviteDialog.tsx"
import { ReviewsTab } from "./components/ReviewsTab.tsx"
import { TeamsTab } from "./components/TeamsTab.tsx"
import { useTeamPageStyles } from "./TeamPage.styles.ts"

const TABS = ["reviews", "teams"] as const

/** The people around a project: who reviews what, and the company's teams. */
export function TeamPage() {
  const classes = useTeamPageStyles()
  const navigate = useNavigate()
  const { data: company } = useGetCompanyTeamsQuery()
  const { data: members, isError } = useGetTeamQuery()

  const [tab, setTab] = useQueryState(
    "tab",
    parseAsStringLiteral(TABS).withDefault("reviews").withOptions({ history: "push" })
  )

  const isTeams = tab === "teams"
  const memberCount = members?.length ?? 0
  // Someone who is alone gets the invitation in the middle of the page.
  const hasReviewActions = members ? memberCount > 1 : !isError
  const memberScope = memberCount > 1 ? plural(memberCount, "person", "people") : undefined
  useDocumentTitle("Team - Refracto")

  return (
    <Page
      title="Team"
      scope={isTeams ? company?.company : memberScope}
      actions={
        <>
          {!isTeams && hasReviewActions && (
            <Button
              appearance="subtle"
              icon={<PeopleCheckmark20Regular />}
              onClick={() => navigate({ to: "/settings", search: { tab: "reviews" } })}
            >
              Review rules
            </Button>
          )}
          {(isTeams ? company?.canChange : hasReviewActions) && <InviteDialog />}
        </>
      }
    >
      {(company || isTeams) && (
        <TabList
          aria-label="Team"
          selectedValue={tab}
          className={classes.tabs}
          onTabSelect={(_, { value }) => void setTab(TABS.find((name) => name === value) ?? "reviews")}
        >
          <Tab value="reviews">Reviews</Tab>
          <Tab value="teams">Teams</Tab>
        </TabList>
      )}
      {isTeams ? <TeamsTab /> : <ReviewsTab />}
    </Page>
  )
}
