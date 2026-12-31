import { Button } from "@buildkitgg/shadcn/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from "@buildkitgg/shadcn/dropdown-menu"
import { AtSign, Bold, Braces, Hash, Heading2, Image, Italic, Link2, List, Quote, Smile, Undo2 } from "lucide-react"
import { useOrganization } from "../context"
import { numberedList, toggleBlock, type Emphasis } from "./formatting"
import { WritingPopover } from "./WritingPopover"

type PostToolbarProps = {
  article?: { cover: () => void; undo?: () => void }
  text: string
  tab: string
  onWrite: (value: string) => void
  onInsert: (value: string, preserve?: boolean) => void
  onEmphasis: (style: Emphasis) => void
  linking: boolean
  onLink: (trigger: HTMLButtonElement) => void
  selection: () => [number, number]
}

export function PostToolbar({
  article,
  text,
  tab,
  onWrite,
  onInsert,
  onEmphasis,
  linking,
  onLink,
  selection
}: PostToolbarProps) {
  const { draft, data, nameOf } = useOrganization()
  const brand = data.workspaces.find((c) => c.id === draft.workspaceId)

  const fields = [
    ["Client name", nameOf(draft.workspaceId)],
    ["Website", brand?.site],
    ["Location", brand?.location],
    ["Hashtags", brand?.hashtags],
    ...(brand?.savedLocations ?? []).map((item) => ["Location / " + item.name, item.value]),
    ...(brand?.hashtagSets ?? []).map((item) => ["Hashtags / " + item.name, item.value])
  ]

  function list() {
    const [start, end] = selection()
    const selected = text.slice(start, end)
    const prefix = start && text[start - 1] !== "\n" ? "\n" : ""
    onInsert(prefix + numberedList(selected), !!selected)
  }

  function prefix(marker: string) {
    const [start, end] = selection()
    const breakBefore = start > 0 && text[start - 1] !== "\n" ? "\n" : ""
    const breakAfter = end > start && end < text.length && text[end] !== "\n" ? "\n" : ""
    onInsert(breakBefore + toggleBlock(text.slice(start, end), marker) + breakAfter, end > start)
  }

  return (
    <fieldset
      className={
        article
          ? "flex gap-[5px] items-center border-b pb-4 min-[1281px]:pr-[78px]"
          : "flex flex-wrap items-center gap-1 px-2 min-[1281px]:pl-4 pr-3 min-[1281px]:pr-[30px] min-h-[57px] pt-2.5 min-[1281px]:pt-[15px] min-[1281px]:min-h-[63px] border-b"
      }
      aria-label="Writing tools"
    >
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Bold selection"
        title="Bold selection"
        onClick={() => onEmphasis("bold")}
      >
        <Bold />
      </Button>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Italic selection"
        title="Italic selection"
        onClick={() => onEmphasis("italic")}
      >
        <Italic />
      </Button>
      {article ? (
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label="Start list" />}>
            <List />
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuItem onClick={() => prefix("- ")}>Bulleted list</DropdownMenuItem>
            <DropdownMenuItem onClick={list}>Numbered list</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      ) : (
        <Button variant="ghost" size="icon-sm" aria-label="Start list" onClick={list}>
          <List />
        </Button>
      )}
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Insert link"
        aria-expanded={linking}
        onClick={(event) => onLink(event.currentTarget)}
      >
        <Link2 />
      </Button>
      {article ? (
        <>
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label="Add a heading" />}>
              <Heading2 />
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuItem onClick={() => prefix("## ")}>Heading</DropdownMenuItem>
              <DropdownMenuItem onClick={() => prefix("### ")}>Subheading</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <Button variant="ghost" size="icon-sm" aria-label="Quote" onClick={() => prefix("> ")}>
            <Quote />
          </Button>
          <Button variant="ghost" size="icon-sm" aria-label="Choose a cover image" onClick={article.cover}>
            <Image />
          </Button>
          <Button variant="ghost" size="icon-sm" aria-label="Undo edit" onClick={article.undo} disabled={!article.undo}>
            <Undo2 />
          </Button>
        </>
      ) : (
        <>
          <Button variant="ghost" size="icon-sm" aria-label="Insert smile" onClick={() => onInsert("🙂")}>
            <Smile />
          </Button>
          <Button variant="ghost" size="icon-sm" aria-label="Mention someone" onClick={() => onInsert("@")}>
            <AtSign />
          </Button>
          <Button variant="ghost" size="icon-sm" aria-label="Insert hashtag" onClick={() => onInsert("#")}>
            <Hash />
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className="max-[1281px]:hidden"
                  aria-label="Insert workspace details"
                />
              }
            >
              <Braces />
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              {fields.map(([label, value]) => (
                <DropdownMenuItem key={label} disabled={!value} onClick={() => value && onInsert(value)}>
                  {label}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </>
      )}
      <span className="grow" />
      <WritingPopover key={tab} text={text} apply={onWrite} channel={tab} selection={selection} />
    </fieldset>
  )
}
