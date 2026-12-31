import { Avatar, AvatarFallback } from "@buildkitgg/shadcn/avatar"
import { Lock, ShieldCheck } from "lucide-react"
import type { ReactNode } from "react"

type ConnectionPageProps = { preview?: boolean; workspaceName?: string; children: ReactNode }

export function WorkspaceMark({ workspaceName, compact = false }: { workspaceName: string; compact?: boolean }) {
  return (
    <Avatar className={compact ? "size-7 rounded-md" : "rounded-lg"} aria-hidden="true">
      <AvatarFallback className="rounded-[inherit] bg-cyan-800 text-white font-serif font-semibold">
        {Array.from(workspaceName)[0]?.toUpperCase()}
      </AvatarFallback>
    </Avatar>
  )
}

export function ConnectionPage({ workspaceName, children, preview }: ConnectionPageProps) {
  return (
    <main className="connection-surface flex min-h-svh flex-col bg-stone-50 text-foreground dark:bg-muted">
      <header className="flex items-center justify-between min-h-13 gap-3 px-4 sm:px-6 lg:px-8 sm:min-h-16 border-b sm:border-0">
        <div className="flex min-w-0 items-center gap-2.5 font-semibold text-[13px] sm:text-sm">
          <WorkspaceMark compact workspaceName={workspaceName || "Outstand"} />
          <span className="wrap-anywhere">{workspaceName || "Outstand"}</span>
        </div>
        <span className="flex shrink-0 items-center gap-1.5 text-xs sm:text-[13px] text-muted-foreground">
          <Lock size={14} aria-hidden="true" />
          {preview ? "Private preview" : "Secure sign-in"}
        </span>
      </header>
      <div className="grow px-5 pt-6 pb-8 sm:pt-28 lg:pt-22 [@media(min-width:640px)_and_(max-height:760px)]:pt-10">
        <div data-motion="reveal" className="mx-auto grid max-w-150 gap-5 sm:gap-7 wrap-anywhere">
          {children}
        </div>
      </div>
      <footer className="flex min-h-14 items-center justify-center gap-1.5 px-5 text-xs text-muted-foreground">
        <ShieldCheck size={14} aria-hidden="true" />
        Outstand never sees your passwords.
      </footer>
    </main>
  )
}
