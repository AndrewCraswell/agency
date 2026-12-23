import { RouterProvider } from "@tanstack/react-router"
import { useState } from "react"
import { AppProviders } from "./AppProviders.tsx"
import { createAppRouter } from "./router.tsx"

export function App() {
  const [router] = useState(createAppRouter)

  return (
    <AppProviders>
      <RouterProvider router={router} />
    </AppProviders>
  )
}
