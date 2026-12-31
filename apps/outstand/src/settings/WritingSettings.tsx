import { Badge } from "@buildkitgg/shadcn/badge"
import { Button } from "@buildkitgg/shadcn/button"
import { Input } from "@buildkitgg/shadcn/input"
import { Label } from "@buildkitgg/shadcn/label"
import { Tabs, TabsList, TabsTrigger } from "@buildkitgg/shadcn/tabs"
import { Lock, Sparkles } from "lucide-react"
import { useState, type ReactNode } from "react"
import type { BrowserModel } from "../application/writing"

type WritingSettingsProps = { children: ReactNode }

export function WritingSettings({ children }: WritingSettingsProps) {
  const [service, select] = useState("On device")
  const [status, setStatus] = useState("Not checked")
  const local = service === "On device"

  const hint =
    status === "Model unavailable" || status === "Couldn’t check model"
      ? "Check your browser’s on-device AI settings, then try again. Wording checks still work."
      : "Rewrites use an installed browser model when available. Wording checks run on this device."

  const checking = status === "Checking…"

  async function check() {
    const browser: Window & { LanguageModel?: BrowserModel } = window
    setStatus("Checking…")

    try {
      const available = await browser.LanguageModel?.availability()
      setStatus(available === "available" ? "Ready on this device" : "Model unavailable")
    } catch {
      setStatus("Couldn’t check model")
    }
  }

  return (
    <>
      <div className="flex flex-wrap gap-3 justify-between items-center pt-4 xl:pr-9">
        <h2>Writing provider</h2>
        <Badge aria-live="polite" className="w-[180px] h-[25px] rounded-md" variant="secondary">
          {local ? status : "Not connected"}
        </Badge>
      </div>
      <Tabs value={service} onValueChange={select}>
        <TabsList aria-label="Writing service" className="w-full xl:w-1/2">
          <TabsTrigger value="On device">On device</TabsTrigger>
          <TabsTrigger value="Provider key">Use my own key</TabsTrigger>
        </TabsList>
      </Tabs>
      <div className="grid gap-11 pt-6 xl:pr-8">
        <Label className="grid gap-2 xl:w-[74%]">
          Provider
          <Input className="h-10 font-normal" readOnly value={local ? "Browser" : "External provider"} />
        </Label>
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_194px] items-end">
          <Label className="grid gap-2.5">
            Provider key
            <div className="relative">
              <Input
                className="h-10 pr-10 font-normal"
                readOnly
                value={local ? "No key required" : "Key storage is unavailable in this workspace"}
              />
              <Lock size={16} className="absolute right-3 top-3" />
            </div>
          </Label>
          {local ? (
            <Button variant="outline" className="h-10" disabled={checking} onClick={() => void check()}>
              {checking ? "Checking…" : "Check availability"}
            </Button>
          ) : (
            <Button variant="outline" className="h-10" onClick={() => select("On device")}>
              Use on-device writing
            </Button>
          )}
        </div>
        <Label className="grid gap-2 xl:w-[74%]">
          Writing model
          <Input className="h-10 font-normal" readOnly value={local ? "Browser default" : "No model connected"} />
        </Label>
        <div className="xl:w-[74%]">{children}</div>
      </div>
      <p className="flex gap-2 px-4 py-3 bg-secondary rounded-lg xl:mt-20 items-center text-[13px]">
        <Sparkles size={16} className="shrink-0" />
        {!local
          ? "This workspace can’t store provider keys. Writing suggestions use the browser model when available."
          : hint}
      </p>
    </>
  )
}
