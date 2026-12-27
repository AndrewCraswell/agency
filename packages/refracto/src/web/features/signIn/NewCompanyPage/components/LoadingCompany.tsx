import { Skeleton, SkeletonItem } from "@fluentui/react-components"
import { SkeletonLine } from "../../../../shared/components/skeletons/SkeletonLine.tsx"
import { FirstScene } from "../../components/FirstScene.tsx"
import { SignInLayout } from "../../components/SignInLayout.tsx"
import { useNewCompanyPageStyles } from "../NewCompanyPage.styles.ts"

export function LoadingCompany() {
  const classes = useNewCompanyPageStyles()

  return (
    <SignInLayout title={null} scene={<FirstScene />}>
      <Skeleton aria-label="Loading your companies" className={classes.form}>
        <SkeletonLine width="44%" height={16} />
        <SkeletonItem size={40} />
        <SkeletonItem size={40} style={{ width: "96px" }} />
      </Skeleton>
    </SignInLayout>
  )
}
