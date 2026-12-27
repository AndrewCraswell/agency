import type { SearchResult } from "../../../../../review/model.ts"
import { OutcomeBadge } from "../../../../shared/components/OutcomeBadge/OutcomeBadge.tsx"
import { Thumbnail } from "../../../../shared/components/Thumbnail/Thumbnail.tsx"
import { KIND_LOOKS } from "../../kindLooks.tsx"
import { nameResult } from "./nameResult.ts"
import { ResultFact } from "./ResultFact.tsx"
import { ResultLayout } from "./ResultLayout.tsx"

export interface StoryResultProps extends Omit<Extract<SearchResult, { kind: "stories" }>, "kind"> {
  text: string
  isOneKind: boolean
}

export function StoryResult({ story, picture, text, isOneKind }: StoryResultProps) {
  const { component, openChange } = story

  return (
    <ResultLayout
      picture={<Thumbnail picture={picture} kind={component.kind} width={60} height={46} />}
      name={nameResult({ kind: "stories", story, picture })}
      text={text}
      facts={
        <ResultFact isLong icon={isOneKind ? undefined : KIND_LOOKS.stories.icon}>
          {component.kind} / {component.name}
        </ResultFact>
      }
      end={openChange && <OutcomeBadge outcome="review" />}
    />
  )
}
