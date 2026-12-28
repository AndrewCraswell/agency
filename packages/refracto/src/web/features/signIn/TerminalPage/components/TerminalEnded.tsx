import { FirstScene } from "../../components/FirstScene.tsx"
import { SignInLayout } from "../../components/SignInLayout.tsx"
import { CommandField } from "./CommandField.tsx"

/** Why this code leads nowhere any more. */
export type TerminalEnd = "canceled" | "expired" | "used" | "stopped"

export interface TerminalEndedProps {
  end: TerminalEnd
  /** Whether the code was for connecting GitHub, and not for signing in. */
  isConnection?: boolean
}

const WORDS: Readonly<Record<TerminalEnd, { title: string; intro: string }>> = {
  canceled: { title: "Your terminal isn’t signed in", intro: "Run this to try again." },
  expired: { title: "This code has expired", intro: "Run this for a new one." },
  used: { title: "This code was already used", intro: "Run this for a new one." },
  stopped: { title: "Your terminal stopped waiting", intro: "Run this to try again." }
}

export function TerminalEnded({ end, isConnection = false }: TerminalEndedProps) {
  const { title, intro } = WORDS[end]

  return (
    <SignInLayout
      title={isConnection && end === "canceled" ? "GitHub isn’t connected" : title}
      intro={intro}
      scene={<FirstScene />}
    >
      <CommandField command={isConnection ? "refracto connect" : "refracto login"} />
    </SignInLayout>
  )
}
