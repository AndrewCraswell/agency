import { Avatar } from "@fluentui/react-components"
import { BranchFork20Regular, BranchRequest20Regular } from "@fluentui/react-icons"
import type { FoundRun } from "../../../../../review/model.ts"
import { splitWords } from "../../../../../review/search/rankMatch.ts"
import { OutcomeBadge } from "../../../../shared/components/OutcomeBadge/OutcomeBadge.tsx"
import { Commit20Regular } from "../../kindLooks.tsx"
import { MatchedText } from "./MatchedText.tsx"
import { ResultFact } from "./ResultFact.tsx"
import { ResultLayout } from "./ResultLayout.tsx"
import { shortenCommitId } from "./shortenCommitId.ts"

export interface PullRequestResultProps {
  run: FoundRun
  text: string
}

/** A run of a pull request, or of a branch without one. */
export function PullRequestResult({ run, text }: PullRequestResultProps) {
  const { title, branch, pullRequest, commit, author, outcome } = run
  const isFoundByCommit = splitWords(text).some((word) => word.length >= 4 && commit.id?.startsWith(word))

  return (
    <ResultLayout
      picture={<Avatar aria-hidden name={author?.name} size={32} color="colorful" />}
      name={title}
      text={text}
      facts={
        <>
          {pullRequest && (
            <ResultFact icon={<BranchRequest20Regular />}>
              <MatchedText value={`#${pullRequest.number}`} text={text} />
            </ResultFact>
          )}
          {isFoundByCommit && commit.id ? (
            <ResultFact icon={<Commit20Regular />}>
              <MatchedText value={shortenCommitId(commit.id, text)} text={text} />
            </ResultFact>
          ) : (
            <ResultFact isLong icon={<BranchFork20Regular />}>
              <MatchedText value={branch} text={text} />
            </ResultFact>
          )}
        </>
      }
      end={<OutcomeBadge outcome={outcome} />}
    />
  )
}
