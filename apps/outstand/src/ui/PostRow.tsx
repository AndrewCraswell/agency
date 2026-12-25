import { Button } from "@buildkitgg/shadcn/button"
import { useOrganization } from "../context"
import { type Post } from "../domain/model"
import { Artwork } from "./Artwork"
import { Status } from "./Status"

export function PostRow({ post, view, active }: { post: Post; view?: string; active?: boolean }) {
  const { edit, nameOf } = useOrganization()

  return (
    <Button
      aria-current={active}
      variant={active ? "secondary" : "ghost"}
      className="w-full h-auto min-w-0 justify-start gap-3 py-1.5"
      onClick={() => edit(post, view)}
    >
      <Artwork post={post} />
      <span className="grid min-w-0 flex-1 text-left gap-0.5">
        <span className="truncate">{post.title}</span>
        <small className="truncate">
          {nameOf(post.workspaceId)} / {post.channels.join(", ")}
        </small>
      </span>
      {active === undefined && <Status post={post} />}
    </Button>
  )
}
