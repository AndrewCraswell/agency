import { BranchFork20Regular } from "@fluentui/react-icons"
import type { FoundRun } from "../../../../../review/model.ts"
import { OutcomeBadge } from "../../../../shared/components/OutcomeBadge/OutcomeBadge.tsx"
import { useAge } from "../../../../shared/hooks/useAge.ts"
import { Commit20Regular } from "../../kindLooks.tsx"
import { useCommitResultStyles } from "./CommitResult.styles.ts"
import { MatchedText } from "./MatchedText.tsx"
import { ResultFact } from "./ResultFact.tsx"
import { ResultLayout } from "./ResultLayout.tsx"
import { shortenCommitId } from "./shortenCommitId.ts"

export interface CommitResultProps {
  run: FoundRun
  text: string
}

/** A commit that Refracto took pictures of. */
export function CommitResult({ run, text }: CommitResultProps) {
  const classes = useCommitResultStyles()
  const ageOf = useAge()
  const { commit, author, branch, pullRequest, startedAt, outcome } = run

  return (
    <ResultLayout
      picture={
        <span aria-hidden className={classes.icon}>
          <Commit20Regular />
        </span>
      }
      name={commit.title}
      text={text}
      facts={
        <>
          {commit.id && (
            <ResultFact>
              <MatchedText value={shortenCommitId(commit.id, text)} text={text} />
            </ResultFact>
          )}
          {!pullRequest && (
            <ResultFact isLong icon={<BranchFork20Regular />}>
              <MatchedText value={branch} text={text} />
            </ResultFact>
          )}
          {author && (
            <ResultFact isLong>
              <MatchedText value={author.name} text={text} />
            </ResultFact>
          )}
          <ResultFact>{ageOf(startedAt)}</ResultFact>
        </>
      }
      end={<OutcomeBadge outcome={outcome} />}
    />
  )
}
