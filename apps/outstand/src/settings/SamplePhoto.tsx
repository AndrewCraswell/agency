import { Button } from "@buildkitgg/shadcn/button"
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@buildkitgg/shadcn/dialog"
import { Upload } from "lucide-react"
import { useState } from "react"
import { useOrganization } from "../context"
import { isVideoSource } from "../domain/media"
import { ResultPages } from "../ui/ResultPages"

export function SamplePhoto({ selected, choose }: { selected?: string; choose: (id: string) => void }) {
  const { data } = useOrganization()
  const [open, show] = useState(false)
  const photos = open ? data.media.filter((m) => !isVideoSource(m.src)) : []

  function pick(id: string) {
    choose(id)
    show(false)
  }

  return (
    <Dialog open={open} onOpenChange={show}>
      <DialogTrigger render={<Button variant="outline" className="w-48" />}>
        <Upload /> Change photo
      </DialogTrigger>
      <DialogContent className="max-h-[85svh] overflow-y-auto">
        <DialogTitle>Choose a profile photo</DialogTitle>
        <DialogDescription>Choose a photo from the sample library, then save your profile.</DialogDescription>
        {photos.length ? (
          <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
            <ResultPages items={photos} label="Profile photo pages">
              {(entries) =>
                entries.map((photo) => (
                  <Button
                    key={photo.id}
                    aria-label={photo.name}
                    aria-pressed={photo.id === selected}
                    variant="outline"
                    className="aspect-square h-auto p-1 aria-pressed:ring-2 aria-pressed:ring-primary"
                    onClick={() => pick(photo.id)}
                  >
                    <img src={photo.src} className="size-full rounded object-cover" alt="" />
                  </Button>
                ))
              }
            </ResultPages>
          </div>
        ) : (
          <p>Add a photo to Media to use it here.</p>
        )}
        <Button variant="outline" onClick={() => pick("")}>
          Use initials
        </Button>
      </DialogContent>
    </Dialog>
  )
}
