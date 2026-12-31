import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator
} from "@buildkitgg/shadcn/dropdown-menu"
import { toast } from "@buildkitgg/shadcn/toast"
import { Building, LogIn, LogOut, UserPlus, Settings, ArrowLeftRight } from "lucide-react"
import type { ReactElement } from "react"
import { switchSampleOrganization } from "../adapters/identity"
import { signOut } from "../auth"
import { useOrganization } from "../context"
import { canOpen } from "../organization/access"
import { ThemeChoice } from "./ThemeChoice"

export function AccountMenu({ trigger, collapsed = false }: { trigger: ReactElement; collapsed?: boolean }) {
  const { data, account, go, flush, workspace, id: pageId } = useOrganization()

  async function switchSample() {
    if (!(await flush())) {
      return
    }

    try {
      if (await switchSampleOrganization()) {
        location.reload()

        return
      }
    } catch {
      toast.add({ title: "Check your connection and try again." })

      return
    }

    toast.add({ title: "Couldn’t switch samples. Reload and try again." })
  }

  async function leave(path?: string) {
    if (await flush()) {
      if (path) {
        location.assign(path)
      } else {
        await signOut()
      }
    }
  }

  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger render={trigger} />
      <DropdownMenuContent
        aria-label="Account"
        side={collapsed ? "right" : "top"}
        align={collapsed ? "end" : "start"}
        sideOffset={8}
        className="w-64"
      >
        <DropdownMenuGroup>
          <DropdownMenuLabel>
            <span className="grid gap-1 py-1">
              <strong className="truncate text-foreground">{data.displayName}</strong>
              <span className="truncate">{account.email || "Local sample organization"}</span>
            </span>
          </DropdownMenuLabel>
          {workspace && canOpen("13.01", account.session) && (
            <DropdownMenuItem onClick={() => go("13.01")}>
              <Settings />
              Profile and settings
            </DropdownMenuItem>
          )}
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        {["07.07", "07.08", "07.09", "07.12", "07.13"].includes(pageId) && account.session?.access !== "Reviewer" && (
          <DropdownMenuItem onClick={() => go("07.01")}>
            <ArrowLeftRight />
            Exit preview
          </DropdownMenuItem>
        )}
        <ThemeChoice />
        {!account.demo && (
          <DropdownMenuItem onClick={() => leave("/organizations")}>
            <Building />
            Organizations and security
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        {account.demo ? (
          <>
            <DropdownMenuItem onClick={switchSample}>
              <ArrowLeftRight />
              {account.preview ? "Return to original sample" : "Explore six months of work"}
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => leave("/register")}>
              <UserPlus />
              Create account
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => leave("/sign-in")}>
              <LogIn />
              Sign in
            </DropdownMenuItem>
          </>
        ) : (
          <DropdownMenuItem onClick={() => leave()}>
            <LogOut />
            Sign out
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
