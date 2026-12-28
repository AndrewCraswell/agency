import { connectUrl } from "../../../../../shared/api/signInApi.ts"

/** Leads to GitHub, and back to this page of the settings. */
export const connectGithub = () => ({
  label: "Connect GitHub",
  href: connectUrl(`${location.pathname}${location.search}`)
})
