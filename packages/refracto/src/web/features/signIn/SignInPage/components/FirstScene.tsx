import { useMediaQuery } from "@mantine/hooks"
import { NARROW_QUERY } from "../layout.ts"
import { ComparisonPreview } from "./ComparisonPreview.tsx"
import { SignInScene } from "./SignInScene.tsx"

/** What Refracto does, in one picture. A narrow page has no room for it. */
export function FirstScene() {
  const isNarrow = useMediaQuery(NARROW_QUERY, false, { getInitialValueInEffect: false })

  return isNarrow ? <SignInScene /> : <ComparisonPreview />
}
