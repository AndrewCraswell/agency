import { Avatar, Badge, Button, Link, mergeClasses, Title3 } from "@fluentui/react-components"
import { connectUrl, type Account } from "../../../../../shared/api/signInApi.ts"
import { GitHubLogo } from "../../../../../shared/components/GitHubLogo/GitHubLogo.tsx"
import { useAccountCardStyles } from "./AccountCard.styles.ts"
import { AccountMenu } from "./AccountMenu.tsx"
import { ACCOUNTS_PAGE } from "./connectPage.ts"

export interface AccountCardProps {
  /** The person's own name. */
  name: string
  connection: Account["connections"][number]
}

/** Someone's account at GitHub. */
export function AccountCard({ name, connection: { host, account, state } }: AccountCardProps) {
  const classes = useAccountCardStyles()
  const isExpired = state === "expired"
  const url = `https://${host}/${account}`

  return (
    <section aria-label="GitHub" className={mergeClasses(classes.card, isExpired && classes.expired)}>
      <span aria-hidden className={classes.watermark}>
        <GitHubLogo size={260} />
      </span>
      <span aria-hidden className={classes.person}>
        <Avatar name={name} size={96} color="colorful" />
        <span className={classes.mark}>
          <GitHubLogo size={24} />
        </span>
      </span>
      <div className={classes.words}>
        <span className={classes.line}>
          <Title3 as="h2" className={classes.name}>
            {name}
          </Title3>
          <Badge appearance="tint" size="large" color={isExpired ? "warning" : "success"}>
            {isExpired ? "Expired" : "Connected"}
          </Badge>
        </span>
        <Link href={url} target="_blank" rel="noreferrer" className={classes.link}>
          <GitHubLogo />
          {account}
        </Link>
      </div>
      {isExpired && (
        <Button as="a" appearance="primary" className={classes.connect} href={connectUrl(ACCOUNTS_PAGE)}>
          Connect again
        </Button>
      )}
      <span className={classes.menu}>
        <AccountMenu host={host} url={url} />
      </span>
    </section>
  )
}
