import { RouterProvider } from "@tanstack/react-router"
import { useState } from "react"
import { projectAddress } from "../shared/projectAddress.ts"
import { AppProviders } from "./AppProviders.tsx"
import { createAppRouter } from "./router.tsx"

export function App() {
  const [router] = useState(() => createAppRouter({ basepath: projectAddress }))

  return (
    <AppProviders>
      <RouterProvider router={router} />
    </AppProviders>
  )
}
