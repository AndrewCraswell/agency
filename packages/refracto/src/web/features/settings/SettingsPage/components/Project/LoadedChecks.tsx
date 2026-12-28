import { Button, Spinner, Switch } from "@fluentui/react-components"
import { isEqual, uniq } from "es-toolkit"
import { useState } from "react"
import type { Checks } from "../../../../../../checks.ts"
import type { ProjectChecks } from "../../../../../../review/model.ts"
import { describeGithubProblem } from "../../../../../shared/api/describeGithubProblem.ts"
import { useOpenChecksPullRequestMutation } from "../../../../../shared/api/reviewApi.ts"
import {
  InlineMessage,
  type InlineMessageProps
} from "../../../../../shared/components/InlineMessage/InlineMessage.tsx"
import { Section } from "../../../../../shared/components/Section/Section.tsx"
import { formatPercent } from "../../../../../shared/format.ts"
import { useNotify } from "../../../../../shared/hooks/useNotify.tsx"
import { SettingChoice } from "../SettingChoice.tsx"
import { SettingRow } from "../SettingRow.tsx"
import { SettingRows } from "../SettingRows.tsx"
import { useChecksSectionStyles } from "./ChecksSection.styles.ts"
import { connectGithub } from "./connectGithub.ts"

export interface LoadedChecksProps {
  checks: ProjectChecks
}

const LIMITS = [0, 0.05, 0.1, 0.5]
const FLAKY_RUNS = [2, 3, 5]
const RECENT_RUNS = 50
const NEVER = "never"

const OPEN = { todo: "Open pull request", now: "Opening pull request" }
const UPDATE = { todo: "Update pull request", now: "Updating pull request" }

const describeLimit = (percent: number) => (percent === 0 ? "Ignore nothing" : formatPercent(percent))
const describeFlaky = (count: number | null) => (count === null ? "Never" : `${count} of ${RECENT_RUNS} runs`)
const describeBlocking = (isOn: boolean) => (isOn ? "on" : "off")

/** Lists the usual values with the ones that the project has, from the smallest. */
const sortValues = (values: readonly number[]) => uniq(values).toSorted((a, b) => a - b)

/** Collects changes until someone puts them into a pull request, because runs read the settings from the repository. */
export function LoadedChecks({ checks }: LoadedChecksProps) {
  const classes = useChecksSectionStyles()
  const notify = useNotify()
  const [draft, setDraft] = useState<Checks | null>(null)
  const [openPullRequest, opening] = useOpenChecksPullRequestMutation()
  const { settings: current, proposal, repository, refusal } = checks
  const saved = proposal?.settings ?? current
  const shown = draft ?? saved
  const isLocked = refusal !== null || opening.isLoading
  const words = proposal ? UPDATE : OPEN

  /** The last answer was about other settings. */
  function change(next: Partial<Checks>) {
    setDraft({ ...shown, ...next })
    opening.reset()
  }

  function handleDiscard() {
    setDraft(null)
    opening.reset()
  }

  async function handleOpen() {
    const { data: result } = await openPullRequest(shown)

    if (result?.kind === "opened") {
      setDraft(null)
    }
  }

  async function handleCopy(link: string) {
    await navigator.clipboard.writeText(link)
    notify({ title: "Link copied" })
  }

  function findNotice(): InlineMessageProps | null {
    if (refusal !== null) {
      return { intent: "info", children: refusal }
    }

    if (opening.error) {
      const { intent, message, help } = describeGithubProblem(opening.error)

      return { intent, children: message, action: help === "connect" ? connectGithub() : undefined }
    }

    if (opening.data?.kind === "notAllowed") {
      const { settingsUrl } = opening.data

      return {
        intent: "warning",
        children: `A GitHub admin of ${repository?.split("/")[0] ?? "the repository"} has to allow this first.`,
        action:
          settingsUrl === null
            ? undefined
            : { label: "Copy link for an admin", onClick: () => void handleCopy(settingsUrl) }
      }
    }

    if (opening.data?.kind === "branchRefused") {
      return { intent: "warning", children: `${repository ?? "The repository"} doesn’t let Refracto add a branch.` }
    }

    return (
      proposal && {
        intent: "info",
        children: "Runs use these settings once the pull request is merged.",
        action: { label: "View pull request", href: proposal.pullRequest.url, opensTab: true }
      }
    )
  }

  function renderActions() {
    if (opening.isLoading) {
      return (
        <Button
          appearance="primary"
          className={classes.button}
          icon={<Spinner size="tiny" aria-hidden />}
          disabledFocusable
        >
          {words.now}
        </Button>
      )
    }

    return isEqual(shown, saved) ? null : (
      <div className={classes.actions}>
        <Button className={classes.button} onClick={handleDiscard}>
          Discard
        </Button>
        <Button appearance="primary" className={classes.button} onClick={() => void handleOpen()}>
          {words.todo}
        </Button>
      </div>
    )
  }

  /** Says what runs use until the shown value applies. */
  function describeCurrent<Key extends keyof Checks>(key: Key, describe: (value: Checks[Key]) => string) {
    return shown[key] === current[key] ? undefined : describe(current[key])
  }

  const limits = sortValues([...LIMITS, current.ignoreBelowPercent, saved.ignoreBelowPercent])
  const counts = sortValues([...FLAKY_RUNS, current.flakyAfterRuns ?? 2, saved.flakyAfterRuns ?? 2])
  const notice = findNotice()

  return (
    <Section title="Checks" action={renderActions()}>
      {notice && (
        <div className={classes.notice}>
          <InlineMessage {...notice} />
        </div>
      )}
      <SettingRows>
        <SettingRow title="Ignore changes smaller than" current={describeCurrent("ignoreBelowPercent", describeLimit)}>
          <SettingChoice
            label="Ignore changes smaller than"
            value={String(shown.ignoreBelowPercent)}
            options={limits.map((percent) => ({ value: String(percent), label: describeLimit(percent) }))}
            isDisabled={isLocked}
            onChange={(value) => change({ ignoreBelowPercent: Number(value) })}
          />
        </SettingRow>
        <SettingRow
          title="Call a story flaky after"
          note="Flaky stories never block a pull request."
          current={describeCurrent("flakyAfterRuns", describeFlaky)}
        >
          <SettingChoice
            label="Call a story flaky after"
            value={shown.flakyAfterRuns === null ? NEVER : String(shown.flakyAfterRuns)}
            options={[
              { value: NEVER, label: describeFlaky(null) },
              ...counts.map((count) => ({ value: String(count), label: describeFlaky(count) }))
            ]}
            isDisabled={isLocked}
            onChange={(value) => change({ flakyAfterRuns: value === NEVER ? null : Number(value) })}
          />
        </SettingRow>
        <SettingRow
          title="Block new accessibility issues"
          note="Issues that are already on main don’t block."
          current={describeCurrent("blocksNewIssues", describeBlocking)}
        >
          <Switch
            aria-label="Block new accessibility issues"
            checked={shown.blocksNewIssues}
            disabled={isLocked}
            onChange={(_, { checked }) => change({ blocksNewIssues: checked })}
          />
        </SettingRow>
      </SettingRows>
    </Section>
  )
}
