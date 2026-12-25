import { Button } from "@buildkitgg/shadcn/button"
import { Input } from "@buildkitgg/shadcn/input"
import { Copy, Lock, Sparkles, Info } from "lucide-react"
import { useOrganization } from "../context"

export function Automation() {
  const { go } = useOrganization()

  return (
    <>
      <div className="flex gap-3 items-center pt-6">
        <span className="p-3 rounded-lg bg-secondary text-secondary-foreground">
          <Copy size={16} />
        </span>
        <div>
          <h3>1. Copy the server address</h3>
          <small>Use this in your AI tool’s connection settings.</small>
        </div>
      </div>
      <div className="relative pt-4">
        <Input className="h-10 pr-10" aria-label="Server address" placeholder="Server not configured" disabled />
        <Copy size={16} className="absolute bottom-3 right-3 text-muted-foreground" />
      </div>
      <div className="flex gap-3 items-center pt-8">
        <span className="p-3 rounded-lg bg-secondary text-secondary-foreground">
          <Lock size={16} />
        </span>
        <div>
          <h3>2. Sign in from the AI tool</h3>
          <small>Choose an organization and confirm access.</small>
        </div>
      </div>
      <div className="flex gap-3 items-center pt-16">
        <span className="p-3 rounded-lg bg-secondary text-secondary-foreground">
          <Sparkles size={16} />
        </span>
        <div>
          <h3>3. Start with a draft</h3>
          <small>Ask for draft ideas and review them in the planner.</small>
        </div>
      </div>
      <p className="flex items-center text-[13px] gap-3 bg-secondary text-secondary-foreground rounded-lg p-4 mt-28">
        <Info size={16} />
        Workspace access is off until a server is configured.
      </p>
      <footer className="mt-auto border-t pt-6 flex gap-3 justify-end">
        <Button className="w-[86px]" variant="outline" onClick={() => go("13.10")}>
          Close
        </Button>
        <Button className="w-[160px]" disabled>
          Copy address
        </Button>
      </footer>
    </>
  )
}
