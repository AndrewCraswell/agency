import path from "node:path"
import { CommandError } from "@better-apps/refracto/commandError"
import { dashboardAddress, isFarmAddress } from "@better-apps/refracto/reviewAddress"
import { findProject } from "../project/findProject.ts"
import { capturePlaces, type captureQuestion } from "../screens/drawSetup.ts"
import { systemKeys } from "../signIn/keyStore.ts"
import { readSignIn } from "../signIn/savedSignIn.ts"
import { askAddress } from "../terminal/askAddress.ts"
import type { CaptureSettings } from "./planSetup.ts"
import { readCaptureOn } from "./readCaptureOn.ts"

export interface CaptureFlags {
  captureOn?: string | undefined
  dashboard?: string | undefined
}

const LOOKUP_MS = 15_000

export async function chooseCapture(
  { captureOn, dashboard }: CaptureFlags,
  root: string,
  folder: string,
  ask: (() => Promise<(typeof captureQuestion.choices)[number] | null>) | null
): Promise<CaptureSettings | null> {
  let dashboardUrl = dashboard === undefined ? null : dashboardAddress(dashboard)

  if (dashboard !== undefined && !dashboardUrl) {
    throw new CommandError("Use an HTTPS dashboard URL, such as https://app.refracto.dev/projects/shop.", {
      code: "invalidOption"
    })
  }

  if (captureOn === undefined && ask) {
    const selected = await ask()

    if (selected === null) {
      return null
    }

    if (selected === capturePlaces.own) {
      const address = await askAddress(
        "Farm URL",
        isFarmAddress,
        "Enter an HTTPS origin, such as https://farm.example.com."
      )

      if (!address) {
        return null
      }

      captureOn = address
    } else {
      captureOn = selected === capturePlaces.refracto ? "refracto" : "github"
    }
  }

  const { captureOn: choice } = readCaptureOn(captureOn ?? null)
  const destination = choice ?? "refracto"

  if (!dashboardUrl && destination !== "github") {
    dashboardUrl = await findDashboard(root, folder, Boolean(ask), destination === "refracto")

    if (!dashboardUrl) {
      return null
    }
  }

  return { captureOn: destination, dashboardUrl }
}

async function findDashboard(root: string, folder: string, interactive: boolean, hosted: boolean) {
  let signIn = await readSignIn(systemKeys)

  if (!signIn && interactive && hosted) {
    const { login } = await import("../signIn/login.ts")
    await login({})
    signIn = await readSignIn(systemKeys)
  }

  if (signIn) {
    const project = await findProject(signIn, path.join(root, folder), LOOKUP_MS)

    if (project && (project.folder ?? "") === folder) {
      const address = dashboardAddress(`${signIn.address}/projects/${project.id}`)

      if (address) {
        return address
      }
    }
  }

  if (!interactive) {
    throw new CommandError(
      "The farm needs a dashboard project. Pass --dashboard with its URL or use --capture-on github for standalone setup.",
      {
        code: "projectNeeded"
      }
    )
  }

  const address = await askAddress(
    "Dashboard project URL",
    (value) => dashboardAddress(value) !== null,
    "Enter an HTTPS dashboard URL, such as https://app.refracto.dev/projects/shop."
  )

  return address && dashboardAddress(address)
}

export function describeCapture({ captureOn, dashboardUrl }: CaptureSettings) {
  const destinations = new Map([
    ["github", "GitHub Actions"],
    ["refracto", "Refracto’s worker farm"]
  ])

  const place = destinations.get(captureOn) ?? captureOn
  const project = dashboardUrl ? ` for ${dashboardUrl}` : ""

  return `${place} will take and compare screenshots${project}.`
}
