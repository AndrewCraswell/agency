import { Button } from "@buildkitgg/shadcn/button"
import { articleBlocks, inlineParts } from "../domain/article"
import type { Post } from "../domain/model"

function formatLine(copy: string, editable: boolean) {
  return inlineParts(copy).map((part, index) => {
    if (part.href) {
      return editable ? (
        <span key={index} className="underline text-primary">
          {part.text}
        </span>
      ) : (
        <a key={index} href={part.href} target="_blank" rel="noopener noreferrer" className="underline text-primary">
          {part.text}
        </a>
      )
    }

    if (part.deleted) {
      return <del key={index}>{part.text}</del>
    }

    const value = part.italic ? <em key={index}>{part.text}</em> : part.text

    return part.bold ? <strong key={index}>{value}</strong> : value
  })
}

export function ArticleSection({ post }: { post: Post }) {
  const { blog, collection, category } = post.variants
  const section = [blog || collection || post.channels[0], category].filter(Boolean)

  return (
    <small className="flex gap-5 uppercase tracking-[0.09em] font-semibold text-[11px] leading-4 text-amber-950 dark:text-amber-200">
      {section[0]}
      {section[1] && section[1] !== section[0] && (
        <>
          <span>/</span>
          {section[1]}
        </>
      )}
    </small>
  )
}

export function ArticleBody({ post, edit }: { post: Post; edit?: (position: number) => void }) {
  const paragraphs = articleBlocks(post.body)

  return (
    <div className="grid min-w-0">
      {paragraphs.map(({ kind: Block, position, lines }, index) => {
        const heading = Block === "h2" || Block === "h3"
        const quoted = Block === "blockquote"
        const afterHeading = paragraphs[index - 1]?.kind.startsWith("h")
        const paragraphSpacing = heading ? "mt-[64px]" : "mt-[74px]"
        const spacing = afterHeading ? "mt-5" : paragraphSpacing

        const font =
          index === 0
            ? "text-[19px] leading-[26px] text-muted-foreground tracking-[-0.01em]"
            : "text-[17px] leading-[23px] tracking-[-0.01em]"

        const style = heading ? "text-[21px] leading-7 font-bold tracking-[-0.005em]" : font

        const className = [
          index ? spacing : "",
          style,
          quoted ? "border-l-2 pl-4 italic" : "",
          "whitespace-pre-wrap wrap-anywhere"
        ].join(" ")

        if (Block === "ul" || Block === "ol") {
          return (
            <Block key={position} className={className + " pl-6 " + (Block === "ul" ? "list-disc" : "list-decimal")}>
              {lines.map((line, i) => (
                <li key={i}>
                  {edit ? (
                    <Button
                      variant="ghost"
                      className="h-auto px-0 font-normal whitespace-pre-wrap text-left"
                      onClick={() => edit(position)}
                    >
                      <span className="sr-only">Edit list item {i + 1}. </span>
                      {formatLine(line, true)}
                    </Button>
                  ) : (
                    formatLine(line, false)
                  )}
                </li>
              ))}
            </Block>
          )
        }

        const value = formatLine(lines.join("\n"), !!edit)

        if (edit) {
          return (
            <Button
              key={index}
              variant="ghost"
              className={"block font-normal w-full h-auto min-h-5 text-left px-0 py-0 rounded-sm border-0 " + className}
              onClick={() => edit(position)}
            >
              <span className="sr-only">Edit paragraph {index + 1}. </span>
              {value}
            </Button>
          )
        }

        return (
          <Block key={position} className={className}>
            {value}
          </Block>
        )
      })}
      {post.variants.author && (
        <footer className="border-t mt-[44px] pt-4 text-xs text-muted-foreground">By {post.variants.author}</footer>
      )}
    </div>
  )
}
