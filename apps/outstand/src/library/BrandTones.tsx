import { Button } from "@buildkitgg/shadcn/button"
import { Input } from "@buildkitgg/shadcn/input"
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@buildkitgg/shadcn/popover"
import { Plus, X } from "lucide-react"
import { useState } from "react"

type BrandTonesProps = { tones: string[]; onChange: (tones: string[]) => void }

export function BrandTones({ tones, onChange }: BrandTonesProps) {
  const [tone, setTone] = useState("")
  const next = tone.trim()
  const duplicate = tones.some((value) => next.toLowerCase() === value.toLowerCase())

  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button
            variant="ghost"
            aria-label="Edit brand tones"
            className="h-auto p-0 gap-3 flex-wrap justify-start hover:bg-transparent"
          />
        }
      >
        {tones.map((name) => (
          <span
            key={name}
            className="bg-secondary text-secondary-foreground rounded-md px-3 py-1 text-xs min-w-[123px]"
          >
            {name}
          </span>
        ))}
        {!tones.length && (
          <>
            <Plus />
            Add tone
          </>
        )}
      </PopoverTrigger>
      <PopoverContent align="start" className="gap-4 w-80 max-w-[92vw]">
        <PopoverTitle>Brand tones</PopoverTitle>
        <div className="flex gap-2 flex-wrap">
          {tones.map((name) => (
            <Button
              key={name}
              size="sm"
              variant="secondary"
              aria-label={"Remove " + name}
              onClick={() => onChange(tones.filter((t) => t !== name))}
            >
              {name}
              <X />
            </Button>
          ))}
        </div>
        {tones.length < 6 ? (
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault()

              if (!next || duplicate) {
                return
              }

              onChange([...tones, next])
              setTone("")
            }}
          >
            <Input
              aria-label="New tone"
              placeholder="Add a tone"
              maxLength={40}
              value={tone}
              onChange={(e) => setTone(e.target.value)}
            />
            <Button type="submit" disabled={!next || duplicate}>
              Add
            </Button>
          </form>
        ) : (
          <p>Remove a tone to add another.</p>
        )}
      </PopoverContent>
    </Popover>
  )
}
