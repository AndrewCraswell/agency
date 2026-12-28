import { Skeleton, SkeletonItem } from "@fluentui/react-components"
import { SkeletonLine } from "../../../../shared/components/skeletons/SkeletonLine.tsx"
import { FirstScene } from "../../components/FirstScene.tsx"
import { SignInLayout } from "../../components/SignInLayout.tsx"
import { useNewOrganizationPageStyles } from "../NewOrganizationPage.styles.ts"

export function LoadingOrganization() {
  const classes = useNewOrganizationPageStyles()

  return (
    <SignInLayout title={null} scene={<FirstScene />}>
      <Skeleton aria-label="Loading your organizations" className={classes.form}>
        <SkeletonLine width="44%" height={16} />
        <SkeletonItem size={40} />
        <SkeletonItem size={40} style={{ width: "96px" }} />
      </Skeleton>
    </SignInLayout>
  )
}
