import { Caption1, Link } from "@fluentui/react-components"
import { useNewOrganizationPageStyles } from "../NewOrganizationPage.styles.ts"
import { useOtherAccount } from "../useOtherAccount.ts"
import { SaveProblem } from "./SaveProblem.tsx"

export interface CurrentAccountProps {
  email: string
}

/** For someone who has several addresses, and signed in with the wrong one. */
export function CurrentAccount({ email }: CurrentAccountProps) {
  const classes = useNewOrganizationPageStyles()
  const { switchAccount, isSwitching, error } = useOtherAccount()

  return (
    <>
      <SaveProblem error={error}>You’re still signed in. Try again.</SaveProblem>
      <Caption1 className={classes.account}>
        Signed in as {email}.{" "}
        <Link
          as="button"
          inline
          className={classes.accountLink}
          disabledFocusable={isSwitching}
          onClick={switchAccount}
        >
          Use another account
        </Link>
      </Caption1>
    </>
  )
}
