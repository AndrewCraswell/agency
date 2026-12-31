# Draft recovery and record links

## Edit a post

Outstand keeps a working copy on this device as you type. After two seconds without edits, a draft with
a title and body can sync to the workspace. Navigating back to the planner does not cancel the pending save.
**Saved** means the workspace acknowledged the write. A draft with no title or body stays on the device.
Open **New post** and choose **Resume** under **Continue on this device** to pick it up again.

Changes to scheduled, published or reviewed content stay local until you explicitly save or submit them.
Autosave never requests a review, schedules a post or publishes content. The same rules apply to text, photos,
video and articles.

## Recover work

Reload the editor in the same tab to recover automatically. Reopen the browser with the same profile and
sign in to the same account and organization to choose a saved copy. Other tabs’ drafts never sync just
because you opened the list. **Resume as copy** keeps both versions if you already have local edits.
Use the trash button and confirm **Discard edits** to remove only the selected working copy.

The editor keeps unsynced changes in browser storage for up to 30 days after the last edit. It checks the
current workspace and access level before offering recovery. Guest reviewers have no draft recovery.
Browser storage is local to a profile. Avoid shared profiles for private work. Clearing site data removes
unsynced edits. If storage is blocked or full, the editor warns you to keep the tab open.

If connectivity drops while editing, eligible drafts resume syncing when you reconnect. Opening the app
from scratch still needs a connection to verify your access and check for a newer workspace version.

When another edit conflicts, **Use latest version** discards the working copy and fetches the saved post.
**Save as new draft** keeps the content, destinations and media under a new ID. The copy starts without
a publishing time, review decisions or delivery receipts. Someone else's change stays on the original.
An incomplete copy still needs a title and body before it can sync.

## Reopen an item

Copy the address while viewing a post, approval, report or inbox thread. Record links use one of
`post`, `report` or `conversation` on the existing page URL. A failed delivery can also specify
`channel` and `attempt`. The server still controls which records the signed-in person can see.
A linked item opens in its own workspace even if the last selected workspace differs. An invalid,
missing or inaccessible record shows an unavailable message. A draft that has not synced is available
on the device where you started it. Use the client review and report sharing controls to grant guest access.

## Check locally

With the [simulator](simulation.md) running, run `node --test tests/drafts.test.mjs`. The browser cases
exercise local D1, including a browser restart, blocked storage, two tabs editing the same post, a pending
save, offline edits and deep links.

## Restore a version

Open Version history, choose one of the last 15 revisions and select Restore as draft. The new draft includes the original title, text, destinations, labels, platform variants, first comments, media, alt text, Instagram crops and article fields. Review the draft before saving. The original post retains its schedule, discussions, decisions and delivery history. Moving a post to another client clears its earlier versions.
