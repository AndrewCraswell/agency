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
  Persona
} from "@fluentui/react-components"
import { Keyboard20Regular, SignOut20Regular } from "@fluentui/react-icons"
import { useNavigate } from "@tanstack/react-router"
import { useMe } from "../../../shared/hooks/useMe.ts"
import { useSetting } from "../../../shared/hooks/useSetting.ts"
import { useAccountMenuStyles } from "./AccountMenu.styles.ts"

export interface AccountMenuProps {
  onShowShortcuts: () => void
}

export function AccountMenu({ onShowShortcuts }: AccountMenuProps) {
  const classes = useAccountMenuStyles()
  const navigate = useNavigate()
  const { me } = useMe()
  const [theme, setTheme] = useSetting("theme")

  return (
    <Menu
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
          <MenuItem icon={<SignOut20Regular />} onClick={() => navigate({ to: "/sign-in" })}>
            Sign out
          </MenuItem>
        </MenuList>
      </MenuPopover>
    </Menu>
  )
}
