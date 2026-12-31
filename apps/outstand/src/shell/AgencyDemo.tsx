import { Button } from "@buildkitgg/shadcn/button"
import { useEffect, useState } from "react"
import { openAgencyDemo } from "../adapters/identity"
import { LoadingWorkspace } from "./WorkspaceState"

export function AgencyDemo() {
  const [error, setError] = useState("")
  useEffect(() => {
    const controller = new AbortController()

    async function open() {
      try {
        const response = await openAgencyDemo(controller.signal)

        if (response.ok) {
          location.replace("/today")

          return
        }

        if ([403, 409].includes(response.status)) {
          setError("Open the demo in a separate browser profile to keep your signed-in work separate.")

          return
        }

        setError("Couldn’t open the agency demo. Try again.")
      } catch {
        if (!controller.signal.aborted) {
          setError("Check your connection and try again.")
        }
      }
    }

    void open()

    return () => controller.abort()
  }, [])

  if (!error) {
    return <LoadingWorkspace />
  }

  return (
    <main className="grid min-h-svh place-content-center gap-4 p-6">
      <h1>Agency demo</h1>
      <p role="alert">{error}</p>
      <div className="flex gap-2">
        <Button onClick={() => location.reload()}>Try again</Button>
        <Button variant="outline" onClick={() => location.assign("/today")}>
          Back to Today
        </Button>
      </div>
    </main>
  )
}
