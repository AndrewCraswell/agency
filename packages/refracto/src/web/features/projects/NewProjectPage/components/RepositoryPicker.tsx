import { Button, Dropdown, Link, List, Option, SearchBox } from "@fluentui/react-components"
import { Open20Regular, Search48Regular } from "@fluentui/react-icons"
import { useState, type RefObject } from "react"
import type { CodeAccount, ListedRepository } from "../../../../../review/model.ts"
import { Placeholder } from "../../../../shared/components/Placeholder/Placeholder.tsx"
import { FolderRowsSkeleton } from "../../../../shared/components/skeletons/FolderRowsSkeleton.tsx"
import { nameOfRepository } from "../../../../shared/folders.ts"
import { RepositoryItem } from "./RepositoryItem.tsx"
import { useRepositoryPickerStyles } from "./RepositoryPicker.styles.ts"

export interface RepositoryPickerProps {
  /** The search field, for whoever wants to send people back to it. */
  search: RefObject<HTMLInputElement | null>
  account: CodeAccount
  accounts: readonly CodeAccount[]
  /** Null while they load. */
  repositories: readonly ListedRepository[] | null
  chosen: string | null
  onChooseAccount: (id: string) => void
  onChoose: (path: string) => void
}

const SHOWN_AT_ONCE = 50

export function RepositoryPicker(props: RepositoryPickerProps) {
  const { search, account, accounts, repositories, chosen, onChooseAccount, onChoose } = props
  const classes = useRepositoryPickerStyles()
  const [filter, setFilter] = useState("")
  const [mostShown, setMostShown] = useState(SHOWN_AT_ONCE)
  const text = filter.trim().toLowerCase()
  const matches = repositories?.filter(({ path }) => nameOfRepository(path).toLowerCase().includes(text)) ?? []

  return (
    <>
      <div className={classes.bar}>
        <Dropdown
          aria-label="Account"
          className={classes.account}
          value={account.name}
          selectedOptions={[account.id]}
          onOptionSelect={(_, { optionValue }) => optionValue && onChooseAccount(optionValue)}
        >
          {accounts.map(({ id, name }) => (
            <Option key={id} value={id}>
              {name}
            </Option>
          ))}
        </Dropdown>
        <SearchBox
          ref={search}
          placeholder="Find a repository"
          aria-label="Find a repository"
          className={classes.search}
          value={filter}
          onChange={(_, { value }) => {
            setFilter(value)
            setMostShown(SHOWN_AT_ONCE)
          }}
        />
      </div>
      {!repositories && <FolderRowsSkeleton label="Loading repositories" />}
      {repositories && matches.length === 0 && (
        <Placeholder
          icon={<Search48Regular />}
          title={text ? `No repository called “${filter.trim()}”` : `No repositories in ${account.name}`}
          actions={
            <>
              <Button
                as="a"
                appearance="primary"
                icon={<Open20Regular />}
                href={account.settingsUrl}
                target="_blank"
                rel="noreferrer"
              >
                Add repositories
              </Button>
              {text && <Button onClick={() => setFilter("")}>Clear search</Button>}
            </>
          }
        >
          Not on the list? Refracto may not be allowed to see it yet.
        </Placeholder>
      )}
      {matches.length > 0 && (
        <>
          <div className={classes.scroller}>
            <List
              aria-label="Repositories"
              navigationMode="items"
              selectionMode="single"
              className={classes.list}
              selectedItems={chosen ? [chosen] : []}
              onSelectionChange={(_, { selectedItems: [path] }) => path && onChoose(String(path))}
            >
              {matches.slice(0, mostShown).map((repository) => (
                <RepositoryItem key={repository.id} repository={repository} isChosen={repository.path === chosen} />
              ))}
            </List>
            {matches.length > mostShown && (
              <Button
                appearance="subtle"
                className={classes.more}
                onClick={() => setMostShown((count) => count + SHOWN_AT_ONCE)}
              >
                Show more
              </Button>
            )}
          </div>
          <div className={classes.add}>
            <Link href={account.settingsUrl} target="_blank" rel="noreferrer" className={classes.addLink}>
              Add repositories on GitHub
              <Open20Regular />
            </Link>
          </div>
        </>
      )}
    </>
  )
}
