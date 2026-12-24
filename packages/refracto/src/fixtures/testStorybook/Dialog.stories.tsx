import type { Meta, StoryObj } from "@storybook/react-vite"
import { useState } from "react"
import { expect, fireEvent, userEvent as directUserEvent, waitFor, within } from "storybook/test"

function Dialog() {
  const [isSent, setIsSent] = useState(false)
  const [text, setText] = useState("")

  return (
    <main>
      <h1>{isSent ? "Sent" : "Submit form?"}</h1>
      <label>
        Name <input value={text} onChange={({ target }) => setText(target.value)} />
      </label>
      <button onClick={() => setTimeout(() => setIsSent(true), 50)}>Submit form</button>
    </main>
  )
}

export default { title: "Dialog", component: Dialog } satisfies Meta<typeof Dialog>

type Story = StoryObj<typeof Dialog>

export const NoTest: Story = {}

export const Interactions: Story = {
  play: async ({ canvas, canvasElement, userEvent }) => {
    await userEvent.type(canvas.getByLabelText("Name"), "Ada")
    await userEvent.click(canvas.getByRole("button", { name: "Submit form" }))
    const heading = await canvas.findByRole("heading", { name: "Sent" })
    await expect(heading).toHaveTextContent("Sent")
    await expect(heading).not.toHaveTextContent("Failed")
    await waitFor(() => expect(within(canvasElement).getByRole("button")).toBeVisible())
    await fireEvent.keyDown(heading, { key: "a" })
    await directUserEvent.keyboard("{Tab}")
  }
}

export const NestedSteps: Story = {
  play: async ({ canvas, step, userEvent }) => {
    await step("Send the form", async () => {
      await step("Fill it in", async () => {
        await userEvent.type(canvas.getByLabelText("Name"), "Ada")
      })
      await step("Submit it", async () => {
        await userEvent.click(canvas.getByRole("button"))
        await new Promise((resolve) => setTimeout(resolve, 100))
      })
    })
    await step("Check the heading", async () => {
      await expect(canvas.getByRole("heading")).toHaveTextContent("Sent")
    })
  }
}

export const RepeatedSteps: Story = {
  play: async ({ canvas, step, userEvent }) => {
    for (const letter of ["a", "b", "c"]) {
      await step("Type a letter", async () => {
        await userEvent.type(canvas.getByLabelText("Name"), letter)
      })
    }
  }
}

export const HundredsOfSteps: Story = {
  play: async ({ canvas, step }) => {
    for (let index = 0; index < 400; index += 1) {
      await step(`Check ${index}`, async () => {
        await expect(canvas.getByRole("heading")).toBeVisible()
      })
    }
  }
}

export const FailedCheck: Story = {
  play: async ({ canvas, step, userEvent }) => {
    await userEvent.click(canvas.getByLabelText("Name"))
    await expect(canvas.getByRole("heading").textContent).toBe("Success")
    await step("Check the toast", async () => {
      await step("Wait (for it)", async () => undefined)
    })
    await step("Reset the form", async () => undefined)
  }
}

export const FailedInStep: Story = {
  play: async ({ canvas, step, userEvent }) => {
    await step("Open the dialog", async () => {
      await userEvent.click(canvas.getByLabelText("Name"))
      await step("Look for the button", async () => {
        await userEvent.click(canvas.getByRole("button", { name: "Send" }))
      })
      await step("Close it", async () => undefined)
    })
    await step("Reset the form", async () => undefined)
  }
}

export const FailedWait: Story = {
  play: async ({ canvas }) => {
    await waitFor(() => expect(canvas.getByRole("heading")).toHaveTextContent("Success"), { timeout: 300 })
  }
}

export const ThrowsOutsideSteps: Story = {
  play: async ({ step }) => {
    await step("Open the dialog", async () => undefined)
    throw new Error("The server is missing.")
  }
}

export const NeverFinishes: Story = {
  play: async ({ step }) => {
    await step("Open the dialog", async () => undefined)
    await step("Wait for the server", () => new Promise(() => undefined))
  }
}

export const MountsItself: Story = {
  play: async ({ mount, step }) => {
    const canvas = await mount()
    await step("Check the heading", async () => {
      await expect(canvas.getByRole("heading")).toBeVisible()
    })
  }
}

/** Forgets to wait, so the click happens after the test has finished. */
export const LateClick: Story = {
  play: ({ canvas, userEvent }) => {
    setTimeout(() => void userEvent.click(canvas.getByRole("button")), 20)
  }
}
