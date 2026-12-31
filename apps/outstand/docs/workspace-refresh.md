# Planner and workspace refresh

## Move around the calendar

The comfortable week starts with the next five days when they fit in the current week. Other weeks open on Monday. Use the arrows beside the date range to reveal hidden days. **Today** returns to this week and reveals today.

Focus a calendar card. Up and Down move through posts in the day. Left and Right move to the nearest populated day in the same row. Press Enter to preview a post or open a stack. Press M on an editable post to review a new time. Dragging and keyboard moves both require confirmation.

**Exact times** groups posts in the same clock hour. The detail panel shows individual posting times. A card near the next booking shrinks to keep the later booking in place.

## Working with long lists

The post list, feed, writing schedule, unscheduled drafts and posts outside the week show up to 24 at a time.
Search and filters run before pagination. The list keeps checked posts when you turn a page or search.
The counter and bulk actions include checked posts across all pages that match the current search. Clearing
the search shows the full selection again. Changing a filter, month or workspace clears the selection.
The master checkbox applies to every eligible draft in the filtered list.

## Checking for changes

A signed-in editor checks the workspace every 15 seconds while online and visible, and again on focus or
reconnection. Requests pause during a pending or failed save. A guest session must also revalidate its
invitation. A revoked link returns the reviewer to the guest access screen.

The first `GET /api/organization` returns the authorized document. Background reads send its weak ETag
in `If-None-Match`. The server checks the directory and session again, reads the current revision and
scoped provider accounts, and checks the time of the next reminder. If all still match, a `304` skips
loading post, media, inbox, report and analytics rows. An expired reminder deadline forces a fresh read.
The tag covers access, workspace choices and provider data even when the document revision stays the same.

The first visit and explicit reloads fetch a full authorized snapshot. On a background refresh the client
sends its cached revision in `X-Outstand-Base`. If the validator matches that revision and the current
owner or admin, the response includes changed posts, media, conversations and metrics. The server returns
ordered IDs for each affected collection so the client can remove deleted rows and restore the order.
If access or account connections changed, the server sends the full authorized view. Scoped members and
guest reviewers always get a fresh projection when the data changes. See the [local API](local-api.md)
for narrower resource reads.

## Saving

Editor saves copy the posts array and changed record. A preference or workspace selection copies the
preferences it changes. The session queues those operations alongside multi-resource edits. Unchanged
collections and shared rows skip serialization during diffing. When another edit lands before a write,
the server can merge unrelated resources. A conflicting edit leaves the working copy available for
[recovery](drafts.md). Error responses use the server's message or a safe retry prompt for unreadable bodies.

After an interruption, choose **Review unsaved changes** and **Retry save**. If your session expired,
sign in in another tab first. A conflict blocks retries. Download the local copy before choosing
**Discard edits and reload**. A failed reload keeps your edits available.

Run `node --test tests/scale.test.mjs` with the [local simulator](simulation.md) running. The suite checks
a 5,000-post edit in memory, conditional requests across organizations, error handling and multi-page
selection with records in local D1.
