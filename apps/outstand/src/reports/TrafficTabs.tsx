import { Tabs, TabsList, TabsTrigger } from "@buildkitgg/shadcn/tabs"
import type { Traffic } from "./performance"

type TrafficTabsProps = { value: Traffic; onChange: (value: Traffic) => void; label: string }

export function TrafficTabs({ value, onChange, label }: TrafficTabsProps) {
  return (
    <Tabs
      value={value}
      onValueChange={(v) => {
        if (v === "All" || v === "Organic" || v === "Boosted") {
          onChange(v)
        }
      }}
    >
      <TabsList className="w-full [&_button]:text-[13px]" aria-label={label}>
        <TabsTrigger value="All">All</TabsTrigger>
        <TabsTrigger value="Organic">Organic</TabsTrigger>
        <TabsTrigger value="Boosted">Boosted</TabsTrigger>
      </TabsList>
    </Tabs>
  )
}
