import { Title3 } from "@fluentui/react-components"
import { Building20Regular } from "@fluentui/react-icons"
import { useCompanyHeadingStyles } from "./CompanyHeading.styles.ts"

export interface CompanyHeadingProps {
  name: string
}

/** Goes above the teams of a company, for someone who is in several. */
export function CompanyHeading({ name }: CompanyHeadingProps) {
  const classes = useCompanyHeadingStyles()

  return (
    <div className={classes.heading}>
      <span className={classes.tile}>
        <Building20Regular />
      </span>
      <Title3 as="h2" className={classes.name}>
        {name}
      </Title3>
    </div>
  )
}
