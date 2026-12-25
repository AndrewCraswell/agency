import { Button } from "@buildkitgg/shadcn/button"
import { Tabs, TabsList, TabsTrigger } from "@buildkitgg/shadcn/tabs"
import { Settings2 } from "lucide-react"
import { useOrganization } from "../context"
import { ChannelMark } from "./ChannelMark"

type PublishTabsProps = {
  tab: string
  onChange: (channel: string) => void
  onReset: () => void
}

export function PublishTabs({ tab, onChange, onReset }: PublishTabsProps) {
  const { draft: p, edit, setDraft } = useOrganization()
  const instagram = tab === "Instagram"

  return (
    <div className={instagram ? "mb-[18px]" : "mb-[25px]"}>
      <h2 className="text-base font-bold min-[1281px]:text-[17px]">Publish to</h2>
      <div className="mt-2 min-[1281px]:mt-[18px] flex gap-4 items-center">
        {p.channels.length > 0 && (
          <>
            <span className="flex gap-2.5 flex-wrap [&_img]:size-5 max-[1281px]:gap-1.5 max-[1281px]:[&>span]:size-[23px] max-[1281px]:[&_img]:size-[23px]">
              {p.channels.map((c) => (
                <ChannelMark decorative key={c} channel={c} />
              ))}
            </span>
            <span className="font-semibold truncate" title={p.channels.join(", ")}>
              {p.channels.join(", ")}
            </span>
          </>
        )}
        <Button
          variant="outline"
          className="ml-auto w-[150px] max-[1281px]:w-[149px] text-[13px] font-semibold"
          onClick={() => edit(p, "03.10")}
        >
          <Settings2 />
          <span className="grow">Edit channels</span>
        </Button>
      </div>
      <div className="flex items-center justify-between border-b mt-[18px] min-[1281px]:mt-[29px]">
        <Tabs value={tab} onValueChange={onChange} className="min-w-0 overflow-x-auto pb-px">
          <TabsList variant="line" aria-label="Channel captions" className="gap-10 max-[1281px]:gap-[50px] px-0">
            {["Shared", ...p.channels].map((c) => (
              <TabsTrigger
                value={c}
                key={c}
                className="flex-none px-0 min-w-7 text-muted-foreground data-active:font-semibold data-active:text-primary after:bg-primary first:mr-4"
              >
                {c}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        {tab !== "Shared" && (p.variants[tab] !== undefined || p.channelMedia?.[tab]) && (
          <Button
            variant="ghost"
            size="sm"
            title="Use the shared caption and media"
            className="text-primary min-[1281px]:mr-5"
            onClick={onReset}
          >
            Reset to shared
          </Button>
        )}
      </div>
      {instagram && (
        <div className="mt-5 flex items-center gap-5 flex-wrap">
          <Tabs
            value={p.variants.type || "Post"}
            onValueChange={(type) => setDraft({ ...p, variants: { ...p.variants, type } })}
          >
            <TabsList aria-label="Instagram format" className="w-[269px]">
              {["Post", "Reel", "Story"].map((type) => (
                <TabsTrigger value={type} key={type}>
                  {type}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
          <small>Reels need a video. Stories use one photo or video.</small>
        </div>
      )}
    </div>
  )
}
