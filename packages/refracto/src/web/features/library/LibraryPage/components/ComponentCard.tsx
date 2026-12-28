import { useNavigate } from "@tanstack/react-router"
import { plural } from "../../../../../plural.ts"
import type { ComponentSummary } from "../../../../../review/model.ts"
import { PictureCard } from "../../../../shared/components/PictureCard/PictureCard.tsx"
import { ComponentHealth } from "./ComponentHealth.tsx"

export interface ComponentCardProps {
  component: ComponentSummary
}

export function ComponentCard({ component }: ComponentCardProps) {
  const navigate = useNavigate()
  const { id, name, kind, picture, storyCount } = component

  return (
    <PictureCard
      name={name}
      kind={kind}
      picture={picture}
      fact={plural(storyCount, "story", "stories")}
      onOpen={() => void navigate({ to: "/library/$componentId", params: { componentId: id } })}
    >
      <ComponentHealth component={component} />
    </PictureCard>
  )
}
