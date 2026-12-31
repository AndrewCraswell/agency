import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { test } from "node:test"
import { media } from "../src/adapters/server/media.server.ts"
import { validUploads } from "../src/adapters/server/uploadGrants.server.ts"
import { connectSource, importSourceFiles, stageSourceFiles } from "../src/application/cloudImports.ts"
import { applyPhotoEdits, matchesMedia } from "../src/application/library.ts"
import { merge, project } from "../src/domain/access.ts"
import { cloudChangesAllowed } from "../src/domain/cloudMedia.ts"
import { emptyOrganization, hasValidReferences, organizationSchema } from "../src/domain/model.ts"
import { createPost, newWorkspace } from "../src/domain/posts.ts"
import { database } from "./database.mjs"

const when = "2026-05-18T14:00:00.000Z"

function setup() {
  const doc = emptyOrganization("Editor")
  const coffee = newWorkspace("Coffee")
  const books = newWorkspace("Books")
  doc.workspaces.push(coffee, books)

  function upload(name, src) {
    return { id: crypto.randomUUID(), name, src, workspaceId: coffee.id, folder: "Launch" }
  }

  const original = upload("Brew.png", "/art/HRNI6.png")
  const update = upload("Iced.png", "/art/SMwdX.png")

  return { doc, coffee, books, original, update }
}

await test("imports are workspace-scoped and immutable across updates, duplicate selections and stale requests", () => {
  const { doc, coffee, books, original, update } = setup()
  assert.match(stageSourceFiles(books, "Google Drive", [original]).error, /workspace/)
  assert.match(stageSourceFiles(coffee, "Canva", [original]).error, /workspace/)
  connectSource(coffee, "Canva")
  const [source] = stageSourceFiles(coffee, "Canva", [original, original]).files
  const first = structuredClone(source)
  assert.equal(coffee.cloudLibrary.files.length, 1)
  assert.equal(importSourceFiles(doc, books.id, [source], when), undefined)
  const [copy] = importSourceFiles(doc, coffee.id, [source, source], when)
  assert.deepEqual(importSourceFiles(doc, coffee.id, [source], when), [])
  copy.name = "Cold brew"
  copy.tags = ["Menu"]
  copy.pinned = true
  copy.alt = "Cold brew over ice"
  const post = createPost("Social", coffee.id, "Summer")
  post.asset = copy.id
  doc.posts.push(post)
  const prior = structuredClone(copy)
  assert.match(stageSourceFiles(coffee, "Canva", [original], first).error, /hasn’t changed/)
  const [next] = stageSourceFiles(coffee, "Canva", [update], first).files
  assert.equal(next.version, 2)
  assert.match(stageSourceFiles(coffee, "Canva", [original], first).error, /source changed/)
  assert.equal(importSourceFiles(doc, coffee.id, [next, first], when), undefined)
  assert.deepEqual(doc.media, [prior])
  const [second] = importSourceFiles(doc, coffee.id, [next], when)
  assert.equal(doc.media.length, 2)
  assert.equal(second.name, "Cold brew (v2)")
  assert.notEqual(second.id, copy.id)
  assert.equal(second.src, update.src)
  assert.equal(second.pinned, false)
  assert.equal(second.alt, prior.alt)
  assert.equal(second.folder, prior.folder)
  assert.deepEqual(second.tags, prior.tags)
  assert.equal(matchesMedia(second, "Canva Iced.png Menu"), true)
  assert.deepEqual(doc.media[1], prior)
  assert.equal(post.asset, prior.id)
  assert.ok(hasValidReferences(organizationSchema.parse(doc)))
  second.workspaceId = books.id
  assert.equal(hasValidReferences(doc), false)
  second.workspaceId = coffee.id
  second.src = original.src
  assert.equal(hasValidReferences(doc), false)
})

await test("refreshing a synced folder keeps stable file identity without exposing sandbox writes to other hosts", () => {
  const { doc, coffee, original, update } = setup()
  const empty = structuredClone(doc)
  const [file] = stageSourceFiles(coffee, "Dropbox", [original]).files
  const [first] = importSourceFiles(doc, coffee.id, [file], when)
  assert.equal(cloudChangesAllowed(empty, doc, false), false)
  assert.equal(cloudChangesAllowed(empty, doc, true), true)
  const before = structuredClone(doc)
  const [next] = stageSourceFiles(coffee, "Dropbox", [{ ...update, name: original.name }]).files
  assert.equal(next.id, first.origin.id)
  assert.equal(next.version, 2)
  assert.equal(cloudChangesAllowed(before, doc, true), true)
  assert.equal(cloudChangesAllowed(before, doc, false), false)
  first.src = next.src
  assert.equal(cloudChangesAllowed(before, doc, true), false)
})

await test("edits preserve a branded template, channel media, gallery alt text and earlier asset versions", () => {
  const { doc, coffee, original, update } = setup()
  const { files } = stageSourceFiles(coffee, "Google Photos", [original, update])
  const [first, last] = importSourceFiles(doc, coffee.id, files, when)
  const post = createPost("Social", coffee.id, "Opening")
  post.asset = first.id
  post.gallery = [last.id]
  post.variants["alt-" + last.id] = "Iced coffee"
  post.channelMedia = { Facebook: [{ asset: first.id, alt: "Brew" }] }
  doc.posts.push(post)
  coffee.templates = [{ ...post, branding: { name: "Coffee", color: "#005555", logo: first.id } }]
  const saved = structuredClone(doc)
  const crop = { ...update, id: crypto.randomUUID(), src: "/art/ljpu5.jpg" }
  assert.equal(
    applyPhotoEdits(
      doc,
      post,
      new Map([
        [first.id, crop],
        [last.id, crop]
      ])
    ),
    false
  )
  assert.deepEqual(doc, saved)
  const next = applyPhotoEdits(doc, post, new Map([[last.id, crop]]))
  assert.equal(next.variants["alt-" + crop.id], "Iced coffee")
  assert.deepEqual(next.gallery, [crop.id])
  assert.deepEqual(next.channelMedia, post.channelMedia)
  assert.equal(doc.media[0].origin, undefined)
  assert.deepEqual(doc.posts, saved.posts)
  assert.deepEqual(doc.workspaces, saved.workspaces)
  assert.ok(hasValidReferences(organizationSchema.parse(doc)))
})

await test("editors may stage sandbox files without changing brand settings, while reviewer projections exclude sources", () => {
  const { doc, coffee, original } = setup()
  const editor = { user: "u", role: "Member", workspaceId: coffee.id, access: "Editor" }
  const scoped = structuredClone(project(doc, editor, "Editor"))
  const [workspace] = scoped.workspaces
  stageSourceFiles(workspace, "Google Drive", [original])
  const saved = merge(doc, scoped, editor, "Editor")
  assert.equal(saved.workspaces[0].cloudLibrary.files[0].src, original.src)
  assert.equal(saved.workspaces[1].cloudLibrary, undefined)
  assert.equal(merge(doc, scoped, { ...editor, access: "Contributor" }, "Contributor"), null)
  workspace.voice = "New voice"
  assert.equal(merge(doc, scoped, editor, "Editor"), null)
  const guest = project(saved, { ...editor, access: "Reviewer" }, "Client", "", "guest")
  assert.equal(guest.workspaces[0].cloudLibrary, undefined)
})

await test("staged uploads require a grant for the exact client and organization before import", async (t) => {
  const { doc, coffee, books, original } = setup()
  const { sql, db } = database()
  t.after(() => sql.close())
  sql.exec("INSERT INTO organizations VALUES('org',0,'version','{}')")
  const body = await readFile(new URL("../public/art/BmQtU.jpg", import.meta.url))

  const result = await media(
    new Request("http://localhost/api/media", { method: "POST", headers: { "Content-Type": "image/jpeg" }, body }),
    db,
    "org",
    new Headers(),
    coffee.id
  )

  assert.equal(result.status, 200)
  const { src } = await result.json()
  stageSourceFiles(coffee, "Google Drive", [{ ...original, src }])
  assert.equal(await validUploads(db, "org", doc), true)
  assert.equal(await validUploads(db, "another", doc), false)
  books.cloudLibrary = structuredClone(coffee.cloudLibrary)
  assert.equal(await validUploads(db, "org", doc), false)
})
