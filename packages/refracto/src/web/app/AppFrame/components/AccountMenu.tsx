import {
  Avatar,
  Button,
  Menu,
  MenuDivider,
  MenuItem,
  MenuItemRadio,
  MenuList,
  MenuPopover,
  MenuTrigger,
  Persona,
  Spinner
} from "@fluentui/react-components"
import { Keyboard20Regular, SignOut20Regular } from "@fluentui/react-icons"
import { useState } from "react"
import { describeError } from "../../../shared/api/describeError.ts"
import { useSignOutMutation } from "../../../shared/api/signInApi.ts"
import { useMe } from "../../../shared/hooks/useMe.ts"
import { useNotify } from "../../../shared/hooks/useNotify.tsx"
import { useSetting } from "../../../shared/hooks/useSetting.ts"
import { useAccountMenuStyles } from "./AccountMenu.styles.ts"
import { SignOutDialog } from "./SignOutDialog.tsx"

export interface AccountMenuProps {
  onShowShortcuts: () => void
}

export function AccountMenu({ onShowShortcuts }: AccountMenuProps) {
  const classes = useAccountMenuStyles()
  const notify = useNotify()
  const [isOpen, setIsOpen] = useState(false)
  const [isStillSignedIn, setIsStillSignedIn] = useState(false)
  const [signOut, { isLoading }] = useSignOutMutation()
  const { me } = useMe()
  const [theme, setTheme] = useSetting("theme")

  async function handleSignOut() {
    try {
      await signOut().unwrap()
      // Loads the app again, so that nothing of this person stays in its memory.
      location.assign("/sign-in")
    } catch (error) {
      const { message, isNotImplemented } = describeError(error)
      setIsOpen(false)
      setIsStillSignedIn(!isNotImplemented)

      if (isNotImplemented) {
        notify({ title: message, intent: "info" })
      }
    }
  }

  return (
    <>
      <Menu
        open={isOpen}
        onOpenChange={(_, { open }) => setIsOpen(open)}
        positioning="below-end"
        checkedValues={{ theme: [theme] }}
        onCheckedValueChange={(_, { checkedItems }) => setTheme(checkedItems[0] === "dark" ? "dark" : "light")}
      >
        <MenuTrigger disableButtonEnhancement>
          <Button
            appearance="transparent"
            aria-label={me ? `Account, ${me.name}` : "Account"}
            icon={<Avatar name={me?.name} size={32} color={me ? "colorful" : "neutral"} aria-hidden />}
          />
        </MenuTrigger>
        <MenuPopover>
          {me && (
            <div className={classes.person}>
              <Persona name={me.name} secondaryText={me.email ?? undefined} avatar={{ color: "colorful" }} />
            </div>
          )}
          <MenuList>
            {me && <MenuDivider />}
            <MenuItemRadio name="theme" value="light">
              Light theme
            </MenuItemRadio>
            <MenuItemRadio name="theme" value="dark">
              Dark theme
            </MenuItemRadio>
            <MenuDivider />
            <MenuItem icon={<Keyboard20Regular />} onClick={onShowShortcuts}>
              Keyboard shortcuts
            </MenuItem>
            <MenuItem
              persistOnClick
              disabled={isLoading}
              icon={isLoading ? <Spinner size="tiny" aria-hidden /> : <SignOut20Regular />}
              onClick={handleSignOut}
            >
              {isLoading ? "Signing out…" : "Sign out"}
            </MenuItem>
          </MenuList>
        </MenuPopover>
      </Menu>
      <SignOutDialog
        isOpen={isStillSignedIn}
        isRetrying={isLoading}
        onClose={() => setIsStillSignedIn(false)}
        onRetry={handleSignOut}
      />
    </>
  )
}
