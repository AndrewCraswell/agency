import { Body1, Body1Strong, Button, Dropdown, Option } from "@fluentui/react-components"
import { Dismiss20Regular } from "@fluentui/react-icons"
import type { OrganizationTeamDetails, TeamApproval, TeamProject } from "../../../../../review/model.ts"
import {
  useAddTeamProjectsMutation,
  useRemoveTeamProjectMutation,
  useSetTeamApprovalMutation
} from "../../../../shared/api/reviewApi.ts"
import { Hint } from "../../../../shared/components/Hint/Hint.tsx"
import { Quiet } from "../../../../shared/components/Quiet/Quiet.tsx"
import { useAttempt } from "../../../../shared/hooks/useAttempt.ts"
import { useNotify } from "../../../../shared/hooks/useNotify.tsx"
import { useSave } from "../../../../shared/hooks/useSave.ts"
import { teamTint } from "../../../../shared/surfaces.ts"
import { describePlace } from "../describePlace.ts"
import { ProjectPicture } from "./ProjectPicture.tsx"
import { useProjectRowStyles } from "./ProjectRow.styles.ts"
import { useTeamRowsStyles } from "./teamRows.styles.ts"

export interface ProjectRowProps {
  team: OrganizationTeamDetails
  project: TeamProject
}

const APPROVALS: Record<TeamApproval, string> = { can: "Can approve", must: "Must approve" }

export function ProjectRow({ team, project }: ProjectRowProps) {
  const classes = useTeamRowsStyles()
  const rowClasses = useProjectRowStyles()
  const attempt = useAttempt()
  const save = useSave()
  const notify = useNotify()
  const [addProjects] = useAddTeamProjectsMutation()
  const [removeProject, { isLoading }] = useRemoveTeamProjectMutation()
  const [setApproval] = useSetTeamApprovalMutation()
  const { id, position, people, canChange } = team
  const { name, approval, isOnlyHere } = project
  const change = { id, projectId: project.id }
  // A run would wait forever for someone from this team.
  const canNobodyApprove = people.every(({ role }) => role === "viewer")

  const handleUndo = () =>
    attempt(async () => {
      await addProjects({ id, projectIds: [project.id] }).unwrap()

      if (approval === "must") {
        await setApproval({ ...change, approval }).unwrap()
      }
    })

  async function handleRemove() {
    if (await attempt(() => removeProject(change).unwrap())) {
      notify({
        title: `${team.name} doesn’t have ${name} anymore`,
        body: isOnlyHere ? "Now, only admins can open it." : undefined,
        onUndo: () => void handleUndo()
      })
    }
  }

  function handleApproval(next: string | undefined) {
    if ((next === "can" || next === "must") && next !== approval) {
      void save("The change wasn’t saved", () => setApproval({ ...change, approval: next }).unwrap())
    }
  }

  return (
    <li className={classes.row}>
      <ProjectPicture name={name} picture={project.picture} tint={teamTint(position)} />
      <span className={rowClasses.facts}>
        <span className={rowClasses.words}>
          <Body1Strong className={classes.name}>{name}</Body1Strong>
          <Quiet className={rowClasses.place}>{describePlace(project)}</Quiet>
        </span>
        {canChange ? (
          <Dropdown
            aria-label={`Approval of ${name}`}
            value={APPROVALS[approval]}
            selectedOptions={[approval]}
            className={classes.approval}
            onOptionSelect={(_, { optionValue }) => handleApproval(optionValue)}
          >
            <Option value="can">{APPROVALS.can}</Option>
            <Option value="must" text={APPROVALS.must} disabled={canNobodyApprove}>
              <span className={rowClasses.option}>
                {APPROVALS.must}
                {canNobodyApprove && (
                  <Quiet>
                    {people.length > 0 ? "Everyone in this team is a viewer" : "Nobody is in this team yet"}
                  </Quiet>
                )}
              </span>
            </Option>
          </Dropdown>
        ) : (
          <Body1 className={classes.role}>{APPROVALS[approval]}</Body1>
        )}
      </span>
      {canChange && (
        <Hint label={`Remove ${name}`}>
          <Button
            appearance="subtle"
            icon={<Dismiss20Regular />}
            className={classes.remove}
            disabledFocusable={isLoading}
            onClick={() => void handleRemove()}
          />
        </Hint>
      )}
    </li>
  )
}
