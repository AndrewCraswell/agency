import { Button } from "@buildkitgg/shadcn/button"
import { Blend, Crop, SlidersHorizontal, Type, Palette, Sticker, Sparkles } from "lucide-react"

const tools = [
  { Icon: Crop, label: "Crop" },
  { Icon: SlidersHorizontal, label: "Adjust" },
  { Icon: Blend, label: "Filters" },
  { Icon: Type, label: "Text" },
  { Icon: Palette, label: "Brand" },
  { Icon: Sticker, label: "Stickers" },
  { Icon: Sparkles, label: "AI tools" }
]

type MediaToolsProps = {
  media: "Video" | "Photo"
  tool: string
  onSelect: (tool: string) => void
}

export function MediaTools({ media, tool, onSelect: choose }: MediaToolsProps) {
  return (
    <nav aria-label={media + " editing tools"} className="flex flex-col gap-[18px] items-center px-2.5 pt-[23px]">
      {tools.map(({ Icon, label }) => (
        <Button
          key={label}
          aria-pressed={tool === label}
          variant={tool === label ? "secondary" : "ghost"}
          className="flex-col gap-3 w-full h-[72px] text-xs"
          onClick={() => choose(label)}
        >
          <Icon className="size-[22px]" />
          {label}
        </Button>
      ))}
    </nav>
  )
}
