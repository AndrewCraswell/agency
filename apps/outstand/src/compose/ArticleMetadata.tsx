import { Input } from "@buildkitgg/shadcn/input"
import { Label } from "@buildkitgg/shadcn/label"
import { Textarea } from "@buildkitgg/shadcn/textarea"
import { useId } from "react"
import { useOrganization } from "../context"
import { supportsSeo } from "../domain/article"
import { Field } from "../ui/Field"

type ArticleMetadataProps = { change: (key: string, value: string) => void }

export function ArticleMetadata({ change }: ArticleMetadataProps) {
  const { draft, data } = useOrganization()
  const site = draft.channels[0]
  const { slug, category, authorId, excerpt, seoTitle, seoDescription } = draft.variants
  const id = useId()

  const categories = new Set(
    data.posts
      .filter((post) => post.workspaceId === draft.workspaceId && post.format === "Article")
      .map((post) => post.variants.category)
      .filter(Boolean)
  )

  return (
    <div className="grid gap-4">
      <Field label="URL slug" value={slug || ""} onChange={(value) => change("slug", value)} />
      <div className="grid gap-2">
        <Label htmlFor={id}>Category</Label>
        <Input
          id={id}
          list={id + "-categories"}
          placeholder="Choose or enter a category"
          value={category || ""}
          maxLength={120}
          onChange={(event) => change("category", event.target.value)}
        />
        <datalist id={id + "-categories"}>
          {Array.from(categories, (name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </datalist>
        <small>Categories organize articles in Outstand. Use tags on your site.</small>
      </div>
      <Label className="grid gap-2">
        Excerpt
        <Textarea
          value={excerpt || ""}
          maxLength={site === "Wix" ? 500 : 2000}
          onChange={(event) => change("excerpt", event.target.value)}
        />
      </Label>
      {site !== "Shopify" && (
        <Field
          label={site === "Wix" ? "Wix member ID" : site + " author ID"}
          value={authorId || ""}
          onChange={(value) => change("authorId", value.trim())}
        />
      )}
      {supportsSeo(site) && (
        <>
          <Field label="Search title" value={seoTitle || ""} onChange={(value) => change("seoTitle", value)} />
          <Field
            label="Search description"
            value={seoDescription || ""}
            onChange={(value) => change("seoDescription", value)}
          />
        </>
      )}
    </div>
  )
}
