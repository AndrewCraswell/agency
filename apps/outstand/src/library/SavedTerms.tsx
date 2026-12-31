import { Button } from "@buildkitgg/shadcn/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter
} from "@buildkitgg/shadcn/dialog"
import { Input } from "@buildkitgg/shadcn/input"
import { Label } from "@buildkitgg/shadcn/label"
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@buildkitgg/shadcn/table"
import { Textarea } from "@buildkitgg/shadcn/textarea"
import { MapPin, Plus, Search, Trash2 } from "lucide-react"
import { useState } from "react"
import { useOrganization } from "../context"
import type { Workspace } from "../domain/model"
import { Field } from "../ui/Field"
import { useSurface } from "../ui/useSurface"

type SavedTermsProps = { brand: Workspace; update: (next: Workspace) => void; locationsOnly?: boolean }

type Collection = "hashtagSets" | "savedLocations"

type Term = NonNullable<Workspace[Collection]>[number]

type Edit = Term & { collection: Collection; index?: number }

export function SavedTerms({ brand, update, locationsOnly }: SavedTermsProps) {
  const { posts } = useOrganization()
  const [query, search] = useState("")
  const [selected, edit] = useState<Edit>()
  const { item: draft, visibility } = useSurface(selected)
  const address = draft?.collection === "savedLocations"
  const action = draft?.index === undefined ? "Add" : "Edit"

  const duplicate =
    draft &&
    brand[draft.collection]?.some(
      ({ name }, i) => i !== draft.index && name.toLowerCase() === draft.name.trim().toLowerCase()
    )

  function save(item: Edit, remove = false) {
    const { name, value, collection, index } = item
    const items = [...(brand[collection] ?? [])]

    if (remove && index !== undefined) {
      items.splice(index, 1)
    } else {
      items[index ?? items.length] = { name: name.trim(), value: value.trim() }
    }

    update({ ...brand, [collection]: items })
    edit(undefined)
  }

  function section(collection: Collection) {
    const locations = collection === "savedLocations"
    const terms = brand[collection] ?? []

    const filtered = terms
      .map((item, index) => ({ ...item, index }))
      .filter(({ name, value }) => locations || (name + " " + value).toLowerCase().includes(query.trim().toLowerCase()))

    const label = locations ? "Add location" : "Add set"

    return (
      <section className="grid gap-[34px] min-w-0">
        <header className="flex items-end gap-[6%]">
          <h2 className="grow text-[21px] leading-6">{locations ? "Saved locations" : "Hashtag sets"}</h2>
          {!locations && (
            <div className="relative w-[30%]">
              <Input
                type="search"
                aria-label="Search hashtag sets"
                placeholder="Search hashtag sets"
                value={query}
                onChange={(e) => search(e.target.value)}
                className="h-10 pr-9 shadow-none"
              />
              <Search size={16} className="absolute right-3 top-3 text-muted-foreground pointer-events-none" />
            </div>
          )}
          <Button
            variant="outline"
            className="w-[196px] relative text-[13px] shadow-none"
            disabled={terms.length >= 100}
            onClick={() => edit({ collection, name: "", value: "" })}
          >
            {locations ? <MapPin className="absolute left-3" /> : <Plus className="absolute left-3" />}
            {label}
          </Button>
        </header>
        <Table className="table-fixed [&_th]:h-[46px] [&_th]:px-3 [&_th]:text-xs [&_th]:font-normal [&_th]:text-muted-foreground [&_td]:px-3 [&_td]:text-[13px]">
          <TableHeader className="bg-muted">
            <TableRow>
              <TableHead className="w-[21.5%]">{locations ? "Location" : "Name"}</TableHead>
              <TableHead>{locations ? "Address" : "Hashtags"}</TableHead>
              {locations && <TableHead className="w-[16%]">Posts</TableHead>}
              <TableHead className="w-[14.5%]">Action</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.map(({ name, value, index }) => (
              <TableRow key={name} className="h-[68px]">
                <TableCell className="font-medium whitespace-normal wrap-anywhere">{name}</TableCell>
                <TableCell className="whitespace-pre-wrap wrap-anywhere">{value}</TableCell>
                {locations && (
                  <TableCell>
                    {
                      posts.filter(
                        (p) => p.workspaceId === brand.id && (p.variants.location ?? brand.location) === value
                      ).length
                    }
                  </TableCell>
                )}
                <TableCell>
                  <Button
                    variant="ghost"
                    className="text-[13px] -ml-2 font-normal"
                    aria-label={"Edit " + name}
                    onClick={() => edit({ collection, index, name, value })}
                  >
                    {locations ? "Edit" : "Edit set"}
                  </Button>
                </TableCell>
              </TableRow>
            ))}
            {!filtered.length && (
              <TableRow>
                <TableCell className="py-6 text-muted-foreground" colSpan={locations ? 4 : 3}>
                  {terms.length ? "No matching sets." : "No saved entries yet."}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </section>
    )
  }

  return (
    <div className="grid gap-[54px] pt-4">
      {!locationsOnly && section("hashtagSets")}
      {section("savedLocations")}
      <section className="border-t pt-6 grid grid-cols-2 gap-6">
        {!locationsOnly && (
          <Field
            label="Default hashtags"
            value={brand.hashtags}
            onChange={(hashtags) => update({ ...brand, hashtags })}
          />
        )}
        <Label className="grid gap-2">
          Default location
          <Input
            maxLength={250}
            value={brand.location}
            onChange={(e) => update({ ...brand, location: e.target.value })}
          />
        </Label>
      </section>
      {draft && (
        <Dialog
          {...visibility}
          onOpenChange={(open) => {
            if (!open) {
              edit(undefined)
            }
          }}
        >
          <DialogContent>
            <DialogHeader>
              <DialogTitle>
                {action} {address ? "location" : "hashtag set"}
              </DialogTitle>
              <DialogDescription>Save changes in the brand kit to use this in the composer.</DialogDescription>
            </DialogHeader>
            <form
              className="grid gap-6"
              onSubmit={(e) => {
                e.preventDefault()

                if (draft.name.trim() && draft.value.trim() && !duplicate) {
                  save(draft)
                }
              }}
            >
              <Label className="grid gap-2">
                Name
                <Input
                  required
                  maxLength={150}
                  value={draft.name}
                  onChange={(e) => edit({ ...draft, name: e.target.value })}
                />
              </Label>
              {duplicate && (
                <p role="alert" className="text-destructive">
                  That name is already in use.
                </p>
              )}
              <Label className="grid gap-2">
                {address ? "Address" : "Hashtags"}
                <Textarea
                  required
                  maxLength={500}
                  value={draft.value}
                  onChange={(e) => edit({ ...draft, value: e.target.value })}
                />
              </Label>
              <DialogFooter>
                {draft.index !== undefined && (
                  <Button
                    className="mr-auto text-destructive"
                    variant="ghost"
                    type="button"
                    onClick={() => save(draft, true)}
                  >
                    <Trash2 />
                    Remove
                  </Button>
                )}
                <Button type="button" variant="outline" onClick={() => edit(undefined)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={!draft.name.trim() || !draft.value.trim() || duplicate}>
                  Apply
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      )}
    </div>
  )
}
