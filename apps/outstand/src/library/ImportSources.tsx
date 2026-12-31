import { Button } from "@buildkitgg/shadcn/button"
import { Cloud, HardDrive, Image, Palette, PenTool } from "lucide-react"
import { type ReactNode, useLayoutEffect, useRef, useState } from "react"
import { sourceConnected } from "../application/cloudImports"
import { useOrganization } from "../context"
import type { CloudProvider } from "../domain/cloudMedia"
import { canSchedule } from "../domain/identity"
import { CloudFiles } from "./CloudFiles"

const sources = [
  { name: "Google Drive", description: "Select files or a folder", Icon: HardDrive },
  { name: "Google Photos", description: "Choose photos and videos", Icon: Image },
  { name: "OneDrive", description: "Browse shared files", Icon: Cloud },
  { name: "Canva", description: "Export a finished design", Icon: Palette },
  { name: "Figma", description: "Choose a frame", Icon: PenTool }
] as const

export function ImportSources({ busy, children }: { busy: boolean; children: ReactNode }) {
  const { account, workspace } = useOrganization()
  const [provider, select] = useState<CloudProvider>()
  const [previous, remember] = useState<CloudProvider>()
  const trigger = useRef<HTMLButtonElement>(null)
  const sandbox = import.meta.env.DEV && canSchedule(account.session)

  useLayoutEffect(() => {
    if (!provider) {
      trigger.current?.focus()
    }
  }, [provider])

  if (provider && sandbox) {
    return <CloudFiles provider={provider} workspace={workspace} onBack={() => select(undefined)} />
  }

  return (
    <>
      <div className="flex flex-wrap justify-between gap-x-3 gap-y-1 text-[13px] text-muted-foreground">
        <p>
          {sandbox
            ? "Keep a local copy in " + workspace.name + "’s library."
            : "Add files to " + workspace.name + "’s media library."}
        </p>
        {sandbox && (
          <Button
            ref={previous === "Dropbox" ? trigger : undefined}
            variant="link"
            className="h-auto p-0 text-[13px]"
            disabled={busy}
            onClick={() => {
              remember("Dropbox")
              select("Dropbox")
            }}
          >
            Dropbox folder
          </Button>
        )}
        {children}
      </div>
      <div className="grid gap-[29px] pt-2">
        {sources.map(({ name, description, Icon }) => {
          const connected = sourceConnected(workspace, name)
          const action = connected ? "Choose" : "Connect"

          return (
            <div key={name} className="flex items-center gap-3 py-2">
              <span className="rounded-lg bg-secondary text-secondary-foreground size-[38px] shrink-0 grid place-items-center">
                <Icon size={16} />
              </span>
              <div className="grow grid gap-1">
                <h3>{name}</h3>
                <small>{description}</small>
              </div>
              <Button
                ref={previous === name ? trigger : undefined}
                disabled={!sandbox || busy}
                variant={name === "Google Drive" ? "default" : "outline"}
                className="sm:w-[140px] text-[13px] shadow-none"
                aria-label={(connected ? "Choose from " : "Connect ") + name}
                onClick={() => {
                  remember(name)
                  select(name)
                }}
              >
                {sandbox ? action : "Not connected"}
              </Button>
            </div>
          )
        })}
      </div>
    </>
  )
}
