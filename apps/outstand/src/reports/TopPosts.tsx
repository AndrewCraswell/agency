import { Button } from "@buildkitgg/shadcn/button"
import { FileText, Type } from "lucide-react"
import { useOrganization } from "../context"
import { count } from "./performance"

type TopPostsProps = {
  posts: {
    title: string
    owner?: string
    format: string
    asset: string
    reach: number
    workspaceId: string
    onOpen?: () => void
  }[]
}

export function TopPosts({ posts }: TopPostsProps) {
  const { data } = useOrganization()

  return (
    <section className="space-y-[17px] pt-[35px] min-w-0">
      <header className="flex items-center justify-between">
        <h2>Top posts</h2>
        <small className="pr-8">By reach</small>
      </header>
      {posts.map((post, index) => {
        const image = data.media.find((m) => m.id === post.asset && m.workspaceId === post.workspaceId)

        const summary = (
          <>
            {image ? (
              <img src={image.src} alt={image.alt} className="w-[52px] h-[49px] shrink-0 rounded-lg object-cover" />
            ) : (
              <span className="w-[52px] h-[49px] shrink-0 rounded-lg grid place-items-center bg-secondary text-secondary-foreground">
                {post.format === "Text" ? <Type size={16} /> : <FileText size={16} />}
              </span>
            )}
            <span className="grow grid gap-1 font-semibold text-left min-w-0">
              <span className="truncate">{post.title}</span>
              <small className="font-medium truncate">
                {post.owner && post.owner + " / "}
                {post.format}
              </small>
            </span>
            <b title={post.reach.toLocaleString()}>{count(post.reach)}</b>
          </>
        )

        const classes = "flex gap-3.5 items-center pr-2 w-full"

        return post.onOpen ? (
          <Button
            key={post.title + index}
            className={classes + " h-auto py-0 pl-0 border-0"}
            variant="ghost"
            onClick={post.onOpen}
          >
            {summary}
          </Button>
        ) : (
          <div key={post.title + index} className={classes}>
            {summary}
          </div>
        )
      })}
    </section>
  )
}
