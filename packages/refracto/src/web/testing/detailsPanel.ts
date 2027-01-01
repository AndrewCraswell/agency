import { screen, userEvent } from "storybook/test"

/** The workspace starts with the panel closed when it would cover the picture. */
export async function setDetailsPanel(open: boolean) {
  const show = "Show details (I)"
  const hide = "Hide panel (I)"

  await screen.findByRole("button", { name: /^(Show details|Hide panel) \(I\)$/ })
  const toggle = screen.queryByRole("button", { name: open ? show : hide })

  if (toggle) {
    await userEvent.click(toggle)
  }

  await screen.findByRole("button", { name: open ? hide : show })
}
