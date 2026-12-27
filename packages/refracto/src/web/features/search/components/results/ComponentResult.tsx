import { plural } from "../../../../../plural.ts"
import type { SearchResult } from "../../../../../review/model.ts"
import { Thumbnail } from "../../../../shared/components/Thumbnail/Thumbnail.tsx"
import { KIND_LOOKS } from "../../kindLooks.tsx"
import { ResultFact } from "./ResultFact.tsx"
import { ResultLayout } from "./ResultLayout.tsx"

export interface ComponentResultProps extends Pick<Extract<SearchResult, { kind: "components" }>, "component"> {
  text: string
  isOneKind: boolean
}

export function ComponentResult({ component, text, isOneKind }: ComponentResultProps) {
  const { name, kind, picture, storyCount } = component

  return (
    <ResultLayout
      picture={<Thumbnail picture={picture} kind={kind} width={60} height={46} />}
      name={name}
      text={text}
      facts={
        <>
          {!isOneKind && <ResultFact icon={KIND_LOOKS.components.icon}>Component</ResultFact>}
          <ResultFact>{plural(storyCount, "story", "stories")}</ResultFact>
        </>
      }
    />
  )
}
