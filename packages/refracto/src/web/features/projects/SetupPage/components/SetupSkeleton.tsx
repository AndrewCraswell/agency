import { Skeleton, Subtitle1 } from "@fluentui/react-components"
import { DetailHeader } from "../../../../shared/components/DetailHeader/DetailHeader.tsx"
import { SkeletonLine } from "../../../../shared/components/skeletons/SkeletonLine.tsx"
import { StorybooksSkeleton } from "../../NewProjectPage/components/NewProjectSkeleton.tsx"
import { useSetupPageStyles } from "../SetupPage.styles.ts"
import { useSetupSkeletonStyles } from "./SetupSkeleton.styles.ts"

/** About as long as the lines of a workflow. */
const LINE_WIDTHS = ["40%", "24%", "32%", "46%", "28%", "36%", "44%", "22%", "30%", "78%", "26%", "52%", "60%"]

export function SetupSkeleton() {
  const pageClasses = useSetupPageStyles()
  const classes = useSetupSkeletonStyles()

  return (
    <>
      <DetailHeader
        back={{ to: "/projects", label: "Back to projects" }}
        title={
          <Skeleton aria-label="Loading the project" className={classes.title}>
            <SkeletonLine width="240px" height={20} />
          </Skeleton>
        }
        facts={
          <Skeleton aria-hidden className={classes.facts}>
            <SkeletonLine width="320px" height={12} />
          </Skeleton>
        }
      />
      <div className={pageClasses.page}>
        <div className={pageClasses.column}>
          <Subtitle1 as="h2" className={pageClasses.columnTitle}>
            Take pictures on
          </Subtitle1>
          <StorybooksSkeleton />
        </div>
        <div className={pageClasses.column}>
          <Skeleton aria-hidden>
            <SkeletonLine width="280px" height={24} />
          </Skeleton>
          <Skeleton aria-hidden className={classes.file}>
            {LINE_WIDTHS.map((width) => (
              <SkeletonLine key={width} width={width} height={12} />
            ))}
          </Skeleton>
        </div>
      </div>
    </>
  )
}
