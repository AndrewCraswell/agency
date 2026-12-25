import { Button } from "@buildkitgg/shadcn/button"
import { Input } from "@buildkitgg/shadcn/input"
import { Label } from "@buildkitgg/shadcn/label"
import { NativeSelect, NativeSelectOption } from "@buildkitgg/shadcn/native-select"
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@buildkitgg/shadcn/popover"
import { Download, Globe, Images, Info, Pencil, Plus, X } from "lucide-react"
import { useState } from "react"
import { useOrganization } from "../context"
import { isVideoSource } from "../domain/media"
import type { Workspace } from "../domain/model"
import { download } from "../print"
import { Face } from "../ui/Face"
import { Field } from "../ui/Field"
import { contrast } from "./contrast"

type Props = { brand: Workspace; update: (workspace: Workspace) => void }

export function BrandIdentity({ brand, update }: Props) {
  const { data, go } = useOrganization()
  const [editing, edit] = useState(false)
  const images = data.media.filter((m) => m.workspaceId === brand.id && !isVideoSource(m.src))
  const logo = images.find((m) => m.id === brand.logo)
  const colors = brand.colors ?? []
  const accent = colors[0]
  const mark = brand.mark ? brand.name.split(" ")[0] : brand.name
  const iconColor = colors[2]

  function downloadKit() {
    const {
      name,
      site,
      voice,
      hashtags,
      hashtagSets,
      location,
      savedLocations,
      colors,
      tones,
      voiceExamples,
      writingRules,
      wording
    } = brand

    download(
      "brand-kit.json",
      JSON.stringify(
        {
          name,
          site,
          voice,
          hashtags,
          hashtagSets,
          location,
          savedLocations,
          colors,
          tones,
          voiceExamples,
          writingRules,
          wording
        },
        null,
        2
      )
    )
  }

  return (
    <div className="grid grid-cols-2 items-start gap-12 pt-[26px] pr-4">
      <section className="space-y-5 border rounded-xl p-6 [&_input]:h-10 [&_input]:font-normal [&_label]:text-[13px]">
        <Field label="Client name" value={brand.name} onChange={(name) => update({ ...brand, name })} />
        <div className="relative">
          <Field label="Website" value={brand.site} onChange={(site) => update({ ...brand, site })} />
          <Globe size={16} className="absolute bottom-3 right-3 text-muted-foreground pointer-events-none" />
        </div>
        <h3 className="pt-6">Logos</h3>
        <div className="grid grid-cols-3 gap-3 pt-2 text-muted-foreground text-xs">
          <figure className="space-y-3">
            <div
              style={accent ? { backgroundColor: accent, color: contrast(accent) } : undefined}
              className="h-[116px] bg-foreground text-background rounded-xl grid place-items-center font-serif text-2xl text-center p-2 wrap-anywhere overflow-auto"
            >
              {mark}
            </div>
            <figcaption>Dark</figcaption>
          </figure>
          <figure className="space-y-3">
            <div
              style={{ backgroundColor: colors[4], color: accent }}
              className="h-[116px] bg-muted text-foreground rounded-xl grid place-items-center font-serif text-2xl text-center p-2 wrap-anywhere overflow-auto"
            >
              {mark}
            </div>
            <figcaption>Light</figcaption>
          </figure>
          <figure className="space-y-3">
            <div
              style={iconColor ? { backgroundColor: iconColor, color: contrast(iconColor) } : undefined}
              className="h-[116px] rounded-xl bg-muted grid place-items-center [&_svg]:size-10 [&>span]:bg-transparent [&>span]:text-inherit [&>span]:size-12"
            >
              {logo ? (
                <img src={logo.src} alt={brand.name} className="h-[116px] rounded-xl w-full object-contain" />
              ) : (
                <Face name={brand.name} large />
              )}
            </div>
            <figcaption>Icon</figcaption>
          </figure>
        </div>
        <div className="flex gap-3 justify-between pt-3 [&_button]:w-[39%] [&_button]:text-[13px] [&_button]:shadow-none">
          <Popover>
            <PopoverTrigger
              render={
                <Button variant="outline" className="relative">
                  <Images className="absolute left-3" />
                  Choose logo
                </Button>
              }
            />
            <PopoverContent align="start" className="w-80 gap-5 p-5">
              <PopoverTitle>Brand images</PopoverTitle>
              {(["logo", "cover"] as const).map((key) => (
                <Label key={key} className="grid gap-2 min-w-0">
                  {key === "logo" ? "Logo from media" : "Workspace cover"}
                  <NativeSelect value={brand[key] || ""} onChange={(e) => update({ ...brand, [key]: e.target.value })}>
                    <NativeSelectOption value="">{key === "logo" ? "Client icon" : "First photo"}</NativeSelectOption>
                    {images.map((m) => (
                      <NativeSelectOption key={m.id} value={m.id}>
                        {m.name}
                      </NativeSelectOption>
                    ))}
                  </NativeSelect>
                </Label>
              ))}
              <Button variant="outline" onClick={() => go("10.04")}>
                Open media library
              </Button>
            </PopoverContent>
          </Popover>
          <Button variant="outline" className="relative" onClick={downloadKit}>
            <Download className="absolute left-3" />
            Download kit
          </Button>
        </div>
        <div className="border-t pt-8 pb-6 space-y-2">
          <h3>Workspace cover</h3>
          <p className="text-[13px] text-muted-foreground">
            {images.find((m) => m.id === brand.cover)?.name || "First photo in the library"}
          </p>
        </div>
      </section>
      <section className="space-y-8">
        <header className="flex gap-3 items-center justify-between">
          <h2>Brand colors</h2>
          <Button
            variant="outline"
            className="relative w-36 text-[13px] shadow-none"
            aria-pressed={editing}
            onClick={() => edit(!editing)}
          >
            <Pencil className="absolute left-3" />
            {editing ? "Done" : "Edit colors"}
          </Button>
        </header>
        <div className="grid grid-cols-3 gap-5 pb-6">
          {colors.map((color, i) => (
            <div className="relative" key={i}>
              <Label className="grid gap-2">
                <span
                  className="relative h-[92px] rounded-xl overflow-hidden cursor-pointer focus-within:ring-2 focus-within:ring-ring"
                  style={{ backgroundColor: color }}
                >
                  <Input
                    type="color"
                    value={color}
                    aria-label={"Color " + (i + 1)}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                    onChange={(e) => update({ ...brand, colors: colors.with(i, e.target.value) })}
                  />
                </span>
                <small className="uppercase font-normal">{color}</small>
              </Label>
              {editing && (
                <Button
                  variant="outline"
                  size="icon-sm"
                  className="absolute top-2 right-2"
                  aria-label={"Remove color " + (i + 1)}
                  onClick={() => update({ ...brand, colors: colors.filter((_, j) => j !== i) })}
                >
                  <X />
                </Button>
              )}
            </div>
          ))}
          {(!colors.length || editing) && colors.length < 6 && (
            <Button
              variant="outline"
              className="h-[92px]"
              onClick={() => update({ ...brand, colors: [...colors, "#ffffff"] })}
            >
              <Plus />
              Add color
            </Button>
          )}
        </div>
        <h2 className="pt-9 border-t">Typography</h2>
        <div className="grid grid-cols-[minmax(0,1fr)_145px] gap-3 items-center pb-3">
          <span className="font-serif text-4xl truncate">{brand.name}</span>
          <small>Newsreader</small>
        </div>
        <div className="grid grid-cols-[minmax(0,1fr)_145px] gap-3 items-center">
          <span className="truncate" title={brand.voice}>
            {brand.voice}
          </span>
          <small>Inter</small>
        </div>
        {accent && (
          <p className="flex items-center gap-3 p-4 rounded-lg text-[13px] bg-secondary text-secondary-foreground">
            <Info size={16} />
            The first color appears in the header of visual reports.
          </p>
        )}
      </section>
    </div>
  )
}
