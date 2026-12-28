import { Title3 } from "@fluentui/react-components"
import { Building20Regular } from "@fluentui/react-icons"
import { useOrganizationHeadingStyles } from "./OrganizationHeading.styles.ts"

export interface OrganizationHeadingProps {
  name: string
}

/** Goes above the teams of an organization, for someone who is in several. */
export function OrganizationHeading({ name }: OrganizationHeadingProps) {
  const classes = useOrganizationHeadingStyles()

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
