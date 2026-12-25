import { Badge, Body1, Button, Subtitle1 } from "@fluentui/react-components"
import { ChevronLeft20Regular, ChevronRight20Regular, Copy20Regular } from "@fluentui/react-icons"
import { useClipboard } from "@mantine/hooks"
import { useNavigate } from "@tanstack/react-router"
import { useState } from "react"
import { plural } from "../../../../../plural.ts"
import type { OpenIssue, Problem } from "../../../../../review/model.ts"
import { CompareLayout } from "../../../../shared/components/CompareLayout/CompareLayout.tsx"
import { useDetailsPanel } from "../../../../shared/components/CompareLayout/useDetailsPanel.ts"
import { DetailHeader } from "../../../../shared/components/DetailHeader/DetailHeader.tsx"
import { Hint } from "../../../../shared/components/Hint/Hint.tsx"
import { levels } from "../../../../shared/components/IssueLevel/levels.tsx"
import { StoryMenu } from "../../../../shared/components/StoryMenu/StoryMenu.tsx"
import { views } from "../../../../shared/components/ViewSwitch/views.tsx"
import { ViewSwitch } from "../../../../shared/components/ViewSwitch/ViewSwitch.tsx"
import { useKeys } from "../../../../shared/hooks/useKeys.ts"
import { useNotify } from "../../../../shared/hooks/useNotify.tsx"
import { useOpenStory } from "../../../../shared/hooks/useOpenStory.ts"
import type { CompareView } from "../../../../shared/state/preferences.ts"
import { describeFixes } from "../../describeIssues.ts"
import { IssueDetails } from "./IssueDetails.tsx"
import { IssueList } from "./IssueList.tsx"
import { IssueStage } from "./IssueStage.tsx"
import { useIssueWorkspaceStyles } from "./IssueWorkspace.styles.ts"

export interface IssueWorkspaceProps {
  problems: readonly Problem[]
  problem: Problem
  issue: OpenIssue
}

/** An issue and its fix side by side, like a change in a review. */
export function IssueWorkspace({ problems, problem, issue }: IssueWorkspaceProps) {
  const classes = useIssueWorkspaceStyles()
  const navigate = useNavigate()
  const clipboard = useClipboard()
  const notify = useNotify()
  const panel = useDetailsPanel()
  const { openEditor, openStorybook } = useOpenStory()
  const [view, setView] = useState<CompareView>("side")
  const places = problems.flatMap((other) => other.issues.map((place) => ({ problem: other, issue: place })))
  const canCompare = issue.fix?.isVisible ?? false
  const canCopyAll = problem.issues.length > 1 && !problem.isShared

  const open = (problemId: string, issueId: string) =>
    navigate({ to: "/accessibility/$problemId", params: { problemId }, search: { issue: issueId } })

  function move(step: number) {
    const position = places.findIndex((place) => place.issue === issue)
    const next = places[(position + step + places.length) % places.length]

    if (next) {
      void open(next.problem.id, next.issue.id)
    }
  }

  function copy(issues: readonly OpenIssue[]) {
    clipboard.copy(describeFixes(problem, issues))
    notify({ title: describeCopied(issues), body: "Paste it into your coding agent." })
  }

  useKeys((key) => {
    const choice = views.find((candidate) => candidate.key === key)

    const handlers = new Map(
      Object.entries({
        j: () => move(1),
        k: () => move(-1),
        s: () => openStorybook(issue.storyId),
        v: () => openEditor(issue.file),
        i: panel.toggle
      } satisfies Record<string, () => void>)
    )

    if (choice && canCompare) {
      setView(choice.view)
    } else {
      handlers.get(key)?.()
    }
  })

  return (
    <>
      <DetailHeader
        back={{ to: "/accessibility", label: "Back to accessibility" }}
        title={
          <span className={classes.name}>
            <Subtitle1 as="h1" wrap={false} truncate className={classes.title}>
              {problem.title}
            </Subtitle1>
            <Badge appearance="tint" size="large" color={levels[problem.level].badgeColor} className={classes.level}>
              {problem.level}
            </Badge>
          </span>
        }
        facts={
          <Body1 className={classes.facts}>
            {problem.issues.length === places.length
              ? plural(places.length, "open issue")
              : `${problem.issues.length} of ${places.length} open issues`}
          </Body1>
        }
        actions={
          canCopyAll && (
            <Button icon={<Copy20Regular />} onClick={() => copy(problem.issues)}>
              Copy all
            </Button>
          )
        }
      />
      <CompareLayout
        title={issue.component.name}
        subtitle={issue.story}
        panel={panel}
        list={<IssueList problems={problems} current={issue} onOpen={open} />}
        details={<IssueDetails problem={problem} issue={issue} onOpen={(other) => open(problem.id, other.id)} />}
        views={canCompare && <ViewSwitch view={view} onChange={setView} />}
        menu={<StoryMenu hasShortcuts story={issue} name={`${issue.component.name} ${issue.story}`} />}
      >
        <IssueStage problem={problem} issue={issue} view={canCompare ? view : "side"}>
          <Hint label="Previous (K)">
            <Button appearance="subtle" icon={<ChevronLeft20Regular />} onClick={() => move(-1)} />
          </Hint>
          <Hint label="Next (J)">
            <Button appearance="subtle" icon={<ChevronRight20Regular />} onClick={() => move(1)} />
          </Hint>
          <Button
            appearance="primary"
            size={panel.isRoomy ? "large" : "medium"}
            icon={<Copy20Regular />}
            className={classes.copy}
            onClick={() => copy([issue])}
          >
            {issue.fix ? "Copy fix" : "Copy issue"}
          </Button>
        </IssueStage>
      </CompareLayout>
    </>
  )
}

function describeCopied(issues: readonly OpenIssue[]): string {
  const subject = issues.every(({ fix }) => fix) ? "fix" : "issue"

  return issues.length > 1 ? `Every ${subject} copied` : `${subject === "fix" ? "Fix" : "Issue"} copied`
}
