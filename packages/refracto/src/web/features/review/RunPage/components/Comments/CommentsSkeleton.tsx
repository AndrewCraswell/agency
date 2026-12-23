import { SidePanel } from "../../../../../shared/components/SidePanel/SidePanel.tsx"
import { ListSkeleton } from "../../../../../shared/components/skeletons/ListSkeleton.tsx"
import { CommentsHeading } from "./CommentsHeading.tsx"

export function CommentsSkeleton() {
  return (
    <SidePanel label="Comments">
      <CommentsHeading />
      <ListSkeleton label="Loading comments" count={6} />
    </SidePanel>
  )
}
