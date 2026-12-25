import { Button, SearchBox, Tab, TabList } from "@fluentui/react-components"
import { DocumentSearch32Regular } from "@fluentui/react-icons"
import { useNavigate } from "@tanstack/react-router"
import { parseAsString, parseAsStringLiteral, useQueryStates } from "nuqs"
import type { RunSummary } from "../../../../../review/model.ts"
import { DataTable } from "../../../../shared/components/DataTable/DataTable.tsx"
import { Placeholder } from "../../../../shared/components/Placeholder/Placeholder.tsx"
import { Section } from "../../../../shared/components/Section/Section.tsx"
import { useAllRunsStyles } from "./AllRuns.styles.ts"
import { runColumns } from "./runColumns.tsx"

export interface AllRunsProps {
  runs: readonly RunSummary[]
}

type Show = "all" | "finished" | "main" | "review"

const TABS: readonly { value: Show; label: string; includes: (run: RunSummary) => boolean }[] = [
  { value: "all", label: "All", includes: () => true },
  { value: "review", label: "Needs review", includes: ({ outcome }) => outcome === "review" },
  {
    value: "finished",
    label: "Finished",
    includes: ({ outcome }) => outcome !== "review" && outcome !== "capturing"
  },
  { value: "main", label: "On main", includes: ({ isOnMain }) => isOnMain }
]

const params = {
  show: parseAsStringLiteral(TABS.map(({ value }) => value)).withDefault("all"),
  filter: parseAsString.withDefault("")
}

export function AllRuns({ runs }: AllRunsProps) {
  const classes = useAllRunsStyles()
  const navigate = useNavigate()
  const [{ show, filter }, setParams] = useQueryStates(params)
  const tab = TABS.find(({ value }) => value === show)
  const text = filter.trim().toLowerCase()
  const shown = runs.filter((run) => tab?.includes(run) && describeForFilter(run).includes(text))

  return (
    <Section
      title="All runs"
      action={
        <SearchBox
          placeholder="Filter by title, branch or person"
          aria-label="Filter runs"
          value={filter}
          className={classes.filter}
          onChange={(_, { value }) => setParams({ filter: value || null })}
        />
      }
    >
      <TabList
        selectedValue={show}
        className={classes.tabs}
        onTabSelect={(_, { value }) => {
          const tab = TABS.find((option) => option.value === value)

          if (tab) {
            void setParams({ show: tab.value })
          }
        }}
      >
        {TABS.map(({ value, label }) => (
          <Tab key={value} value={value}>
            {label}
          </Tab>
        ))}
      </TabList>
      {shown.length > 0 ? (
        <DataTable
          label="Runs"
          rows={shown}
          columns={runColumns}
          getId={({ id }) => id}
          sort={{ sortColumn: "started", sortDirection: "ascending" }}
          onOpen={({ id }) => navigate({ to: "/runs/$runId", params: { runId: id } })}
        />
      ) : (
        <Placeholder
          isSmall
          icon={<DocumentSearch32Regular />}
          title={filter ? `No runs match “${filter}”` : "No runs here"}
          actions={<Button onClick={() => setParams(null)}>Show all runs</Button>}
        />
      )}
    </Section>
  )
}

function describeForFilter({ title, branch, author, pullRequest }: RunSummary): string {
  return `${title} ${branch} ${author?.name ?? ""} ${pullRequest?.number ?? ""}`.toLowerCase()
}
