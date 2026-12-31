import { Button } from "@buildkitgg/shadcn/button"
import { Label } from "@buildkitgg/shadcn/label"
import { Textarea } from "@buildkitgg/shadcn/textarea"
import { Copy, Lock, Sparkles, Info } from "lucide-react"
import { useState } from "react"
import { useOrganization } from "../context"

export function Automation() {
  const { go } = useOrganization()
  const [message, setMessage] = useState("")

  const [prompt, edit] = useState(
    "Suggest three post ideas for this week. Include one text-only post. Ask me about the audience and any missing details first."
  )

  async function copy() {
    try {
      await navigator.clipboard.writeText(prompt)
      setMessage("Request copied.")
    } catch {
      setMessage("Select the request above and copy it manually.")
    }
  }

  return (
    <>
      <div className="flex gap-3 items-center pt-6">
        <span className="p-3 rounded-lg bg-secondary text-secondary-foreground">
          <Copy size={16} />
        </span>
        <div>
          <h3>1. Review a writing request</h3>
          <small>This workspace has no MCP server. Use a request without sharing account access.</small>
        </div>
      </div>
      <Label className="grid gap-2 pt-4">
        Draft request
        <Textarea
          value={prompt}
          rows={5}
          className="font-normal"
          onChange={(event) => {
            edit(event.target.value)
            setMessage("")
          }}
        />
      </Label>
      <div className="flex gap-3 items-center pt-8">
        <span className="p-3 rounded-lg bg-secondary text-secondary-foreground">
          <Lock size={16} />
        </span>
        <div>
          <h3>2. Paste it into your AI tool</h3>
          <small>Leave out private client details and credentials.</small>
        </div>
      </div>
      <div className="flex gap-3 items-center pt-12">
        <span className="p-3 rounded-lg bg-secondary text-secondary-foreground">
          <Sparkles size={16} />
        </span>
        <div>
          <h3>3. Start with a draft</h3>
          <small>Add your chosen idea to the planner for review.</small>
        </div>
      </div>
      <p className="flex items-center text-[13px] gap-3 bg-secondary text-secondary-foreground rounded-lg p-4 mt-14">
        <Info size={16} className="shrink-0" />
        Copying the request doesn’t connect an AI tool to your workspace.
      </p>
      <output>{message}</output>
      <footer className="mt-auto border-t pt-6 flex flex-wrap gap-3 justify-end">
        <Button className="w-[86px]" variant="outline" onClick={() => go("13.10")}>
          Close
        </Button>
        <Button className="w-[160px]" disabled={!prompt.trim()} onClick={() => void copy()}>
          Copy request
        </Button>
      </footer>
    </>
  )
}
