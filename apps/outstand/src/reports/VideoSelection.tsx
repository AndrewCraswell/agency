import { Button } from "@buildkitgg/shadcn/button"
import { Columns2 } from "lucide-react"
import { useOrganization } from "../context"
import { percent, type videoResults } from "../domain/reportSnapshot"
import { videoInsight } from "./performance"

type VideoSelectionProps = { checked: ReturnType<typeof videoResults> }

export function VideoSelection({ checked }: VideoSelectionProps) {
  const { settings, go } = useOrganization()
  const [first, second] = checked
  const rates = checked.map((v) => percent(v.engagements, v.reach).replace(".0%", "%"))

  return (
    <div className="flex items-center justify-between rounded-xl sticky bottom-3 p-6 min-h-40 mt-[38px] gap-4 bg-[#133930] text-white">
      <section className="grid gap-3">
        <span className="text-emerald-200">
          {second ? "2 videos selected" : "Select two videos to compare their results."}
        </span>
        {first && second && (
          <>
            <h2 className="text-[22px]">{videoInsight(first, second)}</h2>
            <span>
              {rates[0] === rates[1] && first.reach && second.reach
                ? "Both videos had a " + rates[0] + " engagement rate. "
                : ""}
              Compare the posts to see the captions and channel mix.
            </span>
          </>
        )}
      </section>
      <Button
        variant="outline"
        className="text-foreground px-8 text-[13px] min-w-[196px]"
        disabled={!second}
        onClick={() => {
          settings("comparedVideos", checked.map((v) => v.post.id).join(","))
          go("09.21")
        }}
      >
        <Columns2 />
        Compare videos
      </Button>
    </div>
  )
}
