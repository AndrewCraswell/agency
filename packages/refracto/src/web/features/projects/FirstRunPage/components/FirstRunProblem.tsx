import { Button, type ButtonProps } from "@fluentui/react-components"
import {
  Clock48Regular,
  FolderSearch24Regular,
  Hourglass24Regular,
  Image48Regular,
  ImageOff48Regular,
  LockClosed48Regular,
  Open20Regular,
  PlayCircle48Regular,
  Server24Regular
} from "@fluentui/react-icons"
import { useNavigate } from "@tanstack/react-router"
import { useState } from "react"
import { match } from "ts-pattern"
import { plural } from "../../../../../plural.ts"
import type { FirstRun, FirstRunProblem as Problem, ProjectSetup } from "../../../../../review/model.ts"
import { remainingFeatures } from "../../../../../review/notImplemented.ts"
import { DeleteProjectDialog } from "../../../../shared/components/DeleteProjectDialog/DeleteProjectDialog.tsx"
import { Placeholder } from "../../../../shared/components/Placeholder/Placeholder.tsx"
import { StorybookLogo } from "../../../../shared/components/StorybookLogo/StorybookLogo.tsx"
import { useNotify } from "../../../../shared/hooks/useNotify.tsx"
import { workflowEditorUrl } from "../../SetupPage/SetupPage.utils.ts"
import type { WorkflowLine } from "../../SetupPage/workflow/writeWorkflow.ts"
import type { StepProblem } from "../FirstRunPage.utils.ts"
import { BackToFile } from "./BackToFile.tsx"

/** Says which setting has the repositories that a capture service works for. */
const SERVICE_GUIDE =
  "https://github.com/AndrewCraswell/agency/tree/main/packages/refracto-cloudflare#capture-on-a-farm"

export interface FirstRunProblemProps {
  setup: ProjectSetup
  run: FirstRun
  lines: WorkflowLine[]
  problem: Exclude<Problem, StepProblem>
  onRetry: () => void
}

/** Says why the first run doesn't go on, with what helps. */
export function FirstRunProblem({ setup, run, lines, problem, onRetry }: FirstRunProblemProps) {
  const navigate = useNavigate()
  const notify = useNotify()
  const [isDeleting, setIsDeleting] = useState(false)
  const { id, repository, folder } = setup

  const handleFolder = () => notify({ title: remainingFeatures.nameAndFolder, intent: "info" })

  return match(problem)
    .with({ kind: "stopped" }, () => (
      <Placeholder
        icon={<ImageOff48Regular />}
        title="This run didn’t finish"
        actions={
          <>
            {run.pullRequest ? (
              <LinkButton appearance="primary" href={run.pullRequest.url}>
                Open pull request
              </LinkButton>
            ) : (
              <LinkButton appearance="primary" href={workflowEditorUrl(setup, lines)}>
                Open GitHub again
              </LinkButton>
            )}
            <BackToFile projectId={id} />
          </>
        }
      >
        Push a fix to {run.pullRequest ? "the pull request" : "your branch"}. This page moves on by itself.
      </Placeholder>
    ))
    .with({ kind: "actionsOff" }, ({ settingsUrl }) => (
      <Placeholder
        icon={<PlayCircle48Regular />}
        title="The pull request is open, but nothing ran"
        actions={
          <>
            <LinkButton appearance="primary" href={settingsUrl}>
              Open Actions settings
            </LinkButton>
            <Button onClick={onRetry}>Check again</Button>
          </>
        }
      >
        GitHub Actions is turned off in {repository}.
      </Placeholder>
    ))
    .with({ kind: "wrongFolder" }, ({ foundIn }) => (
      <Placeholder
        icon={<FolderSearch24Regular />}
        title={`No Storybook in ${folder || "the top folder"}`}
        actions={
          <>
            {foundIn !== null && (
              <Button appearance="primary" onClick={handleFolder}>
                Use {foundIn || "the top folder"}
              </Button>
            )}
            <Button appearance={foundIn === null ? "primary" : "secondary"} onClick={handleFolder}>
              Choose a folder
            </Button>
          </>
        }
      >
        {foundIn !== null && `On this branch it’s in ${foundIn || "the top folder"}.`}
      </Placeholder>
    ))
    .with({ kind: "noStories" }, ({ file, fileUrl }) => (
      <Placeholder
        icon={<Image48Regular />}
        title="Storybook built, but has no stories"
        actions={
          <>
            <LinkButton appearance="primary" href={fileUrl}>
              Open the file
            </LinkButton>
            {run.storybookUrl && (
              <LinkButton icon={<StorybookLogo />} href={run.storybookUrl}>
                Open Storybook
              </LinkButton>
            )}
          </>
        }
      >
        Check the “stories” setting in {file}.
      </Placeholder>
    ))
    .with({ kind: "noAccess" }, ({ settingsUrl }) => (
      <>
        <Placeholder
          icon={<LockClosed48Regular />}
          title={`Refracto can’t open ${repository}`}
          actions={
            <>
              <LinkButton appearance="primary" href={settingsUrl}>
                Give access again
              </LinkButton>
              <Button onClick={() => setIsDeleting(true)}>Delete project</Button>
            </>
          }
        >
          It was taken out of the Refracto app on GitHub.
        </Placeholder>
        {isDeleting && <DeleteProjectDialog project={setup} onClose={() => setIsDeleting(false)} />}
      </>
    ))
    .with({ kind: "serviceRefused" }, ({ address }) => (
      <Placeholder
        icon={<Server24Regular />}
        title="Your capture service turned this run away"
        actions={
          <>
            <LinkButton appearance="primary" href={SERVICE_GUIDE}>
              Show the setting
            </LinkButton>
            <Button
              onClick={() =>
                navigate({
                  to: "/projects/setup/$projectId",
                  params: { projectId: id },
                  search: { on: "refracto", file: "open" }
                })
              }
            >
              Use Refracto’s machines
            </Button>
          </>
        }
      >
        {address} doesn’t have {repository} on its list.
      </Placeholder>
    ))
    .with({ kind: "queued" }, ({ minutesLeft }) => (
      <Placeholder
        icon={<Hourglass24Regular />}
        title="Waiting for a free machine"
        actions={run.pullRequest && <LinkButton href={run.pullRequest.url}>Open pull request</LinkButton>}
      >
        This run starts by itself{minutesLeft !== null && `, in about ${plural(minutesLeft, "minute")}`}.
      </Placeholder>
    ))
    .with({ kind: "silent" }, ({ minutes, runUrl }) => (
      <Placeholder
        icon={<Clock48Regular />}
        title={`No news for ${plural(minutes, "minute")}`}
        actions={
          <LinkButton appearance="primary" href={runUrl}>
            Open the run
          </LinkButton>
        }
      >
        GitHub says the run is still going.
      </Placeholder>
    ))
    .exhaustive()
}

interface LinkButtonProps extends Pick<ButtonProps, "appearance" | "children"> {
  href: string
  icon?: React.JSX.Element
}

/** Opens another website in its own tab. */
function LinkButton({ icon = <Open20Regular />, ...props }: LinkButtonProps) {
  return <Button {...props} as="a" icon={icon} target="_blank" rel="noreferrer" />
}
