// @vitest-environment happy-dom
import { cleanup, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test"
import { composerDraftText, textDraft, type ComposerDraft } from "../composerDraft"
import { ComposerInput } from "./ComposerInput"

const onDraftChange = vi.fn<(draft: ComposerDraft) => void>()
const onSend = vi.fn<() => void>()

function renderComposer(focusOnMount?: boolean) {
  render(
    <ComposerInput
      draft={textDraft("Compare housing")}
      onDraftChange={onDraftChange}
      onSend={onSend}
      canSend
      isMobile={false}
      references={[]}
      messageHistory={[]}
      focusOnMount={focusOnMount}
    />
  )

  return screen.findByRole("textbox", { name: "Your question" })
}

describe("ComposerInput", () => {
  // Browsers can draw a frame before React puts the new editor on the page. Running frames immediately makes that
  // order certain, so focus requested too early is always lost.
  beforeEach(() => {
    vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
      callback(performance.now())

      return 0
    })
  })

  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
    vi.clearAllMocks()
  })

  it("takes focus on mount with the cursor after the draft", async () => {
    const field = await renderComposer(true)
    await waitFor(() => expect(document.activeElement).toBe(field))

    await userEvent.keyboard(" bills")
    await waitFor(() => expect(onDraftChange).toHaveBeenCalled())
    expect(composerDraftText(onDraftChange.mock.lastCall?.[0] ?? [])).toBe("Compare housing bills")
  })

  it("leaves focus alone unless asked to take it", async () => {
    const field = await renderComposer()

    await userEvent.keyboard(" bills")
    expect(field.textContent).toBe("Compare housing")
    expect(document.activeElement).toBe(document.body)
  })
})
