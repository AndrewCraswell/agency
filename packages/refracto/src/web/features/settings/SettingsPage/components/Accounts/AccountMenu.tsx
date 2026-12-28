import {
  Button,
  Menu,
  MenuItem,
  MenuItemLink,
  MenuList,
  MenuPopover,
  MenuTrigger,
  Tooltip
} from "@fluentui/react-components"
import {
  MoreHorizontal20Regular,
  Open20Regular,
  PersonSwap20Regular,
  PlugDisconnected20Regular
} from "@fluentui/react-icons"
import { useDisclosure } from "@mantine/hooks"
import { connectUrl } from "../../../../../shared/api/signInApi.ts"
import { ACCOUNTS_PAGE } from "./connectPage.ts"
import { DisconnectDialog } from "./DisconnectDialog.tsx"

export interface AccountMenuProps {
  /** Where the account is, such as `github.com`. */
  host: string
  /** The account's own page there. */
  url: string
}

export function AccountMenu({ host, url }: AccountMenuProps) {
  const [isDisconnecting, dialog] = useDisclosure()

  return (
    <>
      <Menu positioning="below-end">
        <MenuTrigger disableButtonEnhancement>
          <Tooltip content="More for GitHub" relationship="label">
            <Button appearance="subtle" icon={<MoreHorizontal20Regular />} />
          </Tooltip>
        </MenuTrigger>
        <MenuPopover>
          <MenuList>
            <MenuItemLink icon={<Open20Regular />} href={url} target="_blank" rel="noreferrer">
              Open on GitHub
            </MenuItemLink>
            <MenuItemLink icon={<PersonSwap20Regular />} href={connectUrl(ACCOUNTS_PAGE, { choosesAccount: true })}>
              Use another account
            </MenuItemLink>
            <MenuItem icon={<PlugDisconnected20Regular />} onClick={dialog.open}>
              Disconnect
            </MenuItem>
          </MenuList>
        </MenuPopover>
      </Menu>
      <DisconnectDialog host={host} isOpen={isDisconnecting} onClose={dialog.close} />
    </>
  )
}
