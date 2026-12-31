import { Button } from "@buildkitgg/shadcn/button"
import { Tabs, TabsList, TabsTrigger } from "@buildkitgg/shadcn/tabs"
import { toast } from "@buildkitgg/shadcn/toast"
import { Globe, BookOpen } from "lucide-react"
import { useState } from "react"
import { updateBrand } from "../application/workspaces"
import { useOrganization } from "../context"
import { canManage } from "../domain/identity"
import { useSurface } from "../ui/useSurface"
import { BrandIdentity } from "./BrandIdentity"
import { BrandVoice } from "./BrandVoice"
import { Media } from "./Media"
import { SavedTerms } from "./SavedTerms"
import { Templates } from "./Templates"
import { VoiceExamples } from "./VoiceExamples"

export function Library() {
  const { id, go, workspace, mediaId, change, flush, account } = useOrganization()
  const [brand, set] = useState(workspace)
  const [locationTab, setLocationTab] = useState(false)
  const [examples, setShowExamples] = useState(false)
  const { item: showExamples, visibility } = useSurface(examples || undefined)
  const canEdit = canManage(account.session)
  const tab = locationTab && id === "10.03" ? "locations" : id

  if (id === "10.04" || id === "10.05") {
    return <Media key={mediaId} />
  }

  async function save() {
    change((w) => updateBrand(w, workspace.id, brand), "Updated brand kit")

    if (await flush()) {
      toast.add({ title: "Brand kit saved" })
    }
  }

  return (
    <>
      <header className="flex gap-3 items-center pt-3">
        <h1 className="grow">Brand kit</h1>
        {id === "10.02" && (
          <Button
            variant="outline"
            className="relative w-[187px] self-end text-[13px] shadow-none"
            onClick={() => setShowExamples(true)}
          >
            <BookOpen className="absolute left-3" />
            View examples
          </Button>
        )}
        {canEdit && account.session?.role !== "Member" && (
          <Button variant="outline" className="relative w-[221px] text-[13px] shadow-none" onClick={() => go("12.02")}>
            <Globe className="absolute left-3" />
            Refresh from website
          </Button>
        )}
        {canEdit && (
          <Button className="min-w-[155px] text-[13px]" disabled={!brand.name.trim()} onClick={save}>
            Save changes
          </Button>
        )}
      </header>
      <Tabs
        value={tab}
        onValueChange={(v) => {
          setLocationTab(v === "locations")
          go(v === "locations" ? "10.03" : v)
        }}
      >
        <TabsList
          aria-label="Brand kit"
          variant="line"
          className="gap-[100px] max-lg:gap-8 mt-5 mb-2 border-b w-full justify-start px-0 h-[45px] [&_button]:flex-none [&_button]:px-0 [&_[data-active]]:text-primary"
        >
          {[
            ["10.01", "Identity"],
            ["10.02", "Voice"],
            ["10.03", "Hashtags"],
            ["locations", "Locations"],
            ["10.06", "Templates"]
          ].map(
            ([dest, name]) =>
              (canEdit || dest === "10.06") && (
                <TabsTrigger key={dest} value={dest}>
                  {name}
                </TabsTrigger>
              )
          )}
        </TabsList>
      </Tabs>
      {id === "10.06" && <Templates brand={brand} update={set} editable={canEdit} />}
      {id === "10.02" && <BrandVoice brand={brand} update={set} onExamples={() => setShowExamples(true)} />}
      {id === "10.02" && showExamples && (
        <VoiceExamples visibility={visibility} brand={brand} update={set} onClose={() => setShowExamples(false)} />
      )}
      {id === "10.03" && <SavedTerms brand={brand} update={set} locationsOnly={tab === "locations"} />}
      {id === "10.01" && <BrandIdentity brand={brand} update={set} />}
    </>
  )
}
