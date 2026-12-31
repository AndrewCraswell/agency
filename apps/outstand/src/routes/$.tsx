import { createFileRoute, notFound } from "@tanstack/react-router"
import { Auth } from "../auth"
import { ClientPortal } from "../connections/ClientPortal"
import { GuestReview } from "../guest/GuestReview"
import { screenFor } from "../layout"
import { OrganizationApp } from "../OrganizationApp"
import { Recovery } from "../Recovery"
import { SharedReport } from "../reports/SharedReport"
import { AgencyDemo } from "../shell/AgencyDemo"

export const Route = createFileRoute("/$")({ component: Page })

function Page() {
  const { _splat } = Route.useParams()

  if (import.meta.env.DEV && _splat === "demo") {
    return <AgencyDemo />
  }

  if (_splat === "guest") {
    return <GuestReview />
  }

  if (_splat === "report") {
    return <SharedReport />
  }

  if (_splat === "connect") {
    return <ClientPortal />
  }

  if (_splat === "sign-in" || _splat === "register") {
    return <Auth register={_splat === "register"} />
  }

  if (_splat === "join" || _splat === "organizations") {
    return <OrganizationApp id={_splat} />
  }

  if (_splat && ["forgot-password", "reset-password", "verify-email"].includes(_splat)) {
    return <Recovery page={_splat} />
  }

  const id = screenFor(_splat ?? "")

  if (!id) {
    throw notFound()
  }

  return <OrganizationApp id={id} />
}
