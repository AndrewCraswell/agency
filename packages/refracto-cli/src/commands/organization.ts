import { defineCommand as defineGroup } from "citty"
import { defineCommand } from "../defineCommand.ts"
import { readChoice } from "../readOption.ts"
import { OPENS_TO, ORGANIZATION_OF, ROLES, YES } from "./sharedArguments.ts"

const TEAM = { type: "positional", required: true, description: "The name or ID of a team" } as const

const PEOPLE = {
  type: "positional",
  required: false,
  valueHint: "people...",
  description: "Email addresses, names, or IDs"
} as const

const PERSON = { type: "positional", required: true, description: "An email address, a name, or an ID" } as const

const ROLE = {
  type: "string",
  valueHint: "role",
  description: `What they can do: ${ROLES.join(", ")}`
} as const

const FIND = { type: "string", valueHint: "text", description: "Only those with this in their name" } as const

export const teams = defineGroup({
  meta: { description: "List the teams, or see, create, and change one" },
  default: "list",
  subCommands: {
    list: defineCommand({
      description: "List the teams of the organization",
      args: { find: FIND, project: ORGANIZATION_OF },
      run: async ({ args }) => {
        const command = await import("../organization/teams.ts")
        await command.listTeams(args)
      }
    }),
    show: defineCommand({
      description: "See who is in a team, and which projects it has",
      args: { team: TEAM, project: ORGANIZATION_OF },
      run: async ({ args: { team, ...args } }) => {
        const command = await import("../organization/teams.ts")
        await command.showTeam(team, args)
      }
    }),
    create: defineCommand({
      description: "Create a team",
      args: {
        name: { type: "positional", required: true, description: "What to call it" },
        project: ORGANIZATION_OF
      },
      run: async ({ args: { name, ...args } }) => {
        const command = await import("../organization/teams.ts")
        await command.createTeam(name, args)
      }
    }),
    rename: defineCommand({
      description: "Give a team another name",
      args: {
        team: TEAM,
        name: { type: "positional", required: true, description: "The new name" },
        project: ORGANIZATION_OF
      },
      run: async ({ args: { team, name, ...args } }) => {
        const command = await import("../organization/teams.ts")
        await command.renameTeam(team, name, args)
      }
    }),
    delete: defineCommand({
      description: "Delete a team. Its people and projects stay",
      args: {
        team: TEAM,
        openTo: {
          type: "string",
          valueHint: "people",
          description: `Who can open the projects that only this team has: ${OPENS_TO.join(" or ")}`
        },
        yes: YES,
        project: ORGANIZATION_OF
      },
      run: async ({ args: { team, openTo, ...args } }) => {
        const command = await import("../organization/teams.ts")

        return command.deleteTeam(team, { ...args, opensTo: readChoice("open-to", openTo, OPENS_TO) })
      }
    }),
    add: defineCommand({
      description: "Add people to a team",
      args: { team: TEAM, people: PEOPLE, project: ORGANIZATION_OF },
      run: async ({ args: { team, ...args } }) => {
        const command = await import("../organization/teams.ts")
        await command.addToTeam(team, args._.slice(1), args)
      }
    }),
    remove: defineCommand({
      description: "Take people out of a team",
      args: { team: TEAM, people: PEOPLE, project: ORGANIZATION_OF },
      run: async ({ args: { team, ...args } }) => {
        const command = await import("../organization/teams.ts")
        await command.removeFromTeam(team, args._.slice(1), args)
      }
    })
  }
})

export const people = defineGroup({
  meta: { description: "List the people, or invite, change, and remove them" },
  default: "list",
  subCommands: {
    list: defineCommand({
      description: "List who is in the organization, its guests, and who is invited",
      args: { find: FIND, project: ORGANIZATION_OF },
      run: async ({ args }) => {
        const command = await import("../organization/people.ts")
        await command.listPeople(args)
      }
    }),
    invite: defineCommand({
      description: "Invite people by email, or send the email again",
      args: {
        emails: {
          type: "positional",
          required: false,
          valueHint: "emails...",
          description: "The email address of each person"
        },
        role: { ...ROLE, description: `${ROLE.description}. Without it, reviewer` },
        teams: { type: "string", valueHint: "teams", description: "Their teams, with commas in between" },
        guest: { type: "boolean", description: "Let them into this project only, not into the organization" },
        project: ORGANIZATION_OF
      },
      run: async ({ args: { role, ...args } }) => {
        const command = await import("../organization/people.ts")
        await command.invitePeople(args._, { ...args, role: readChoice("role", role, ROLES) })
      }
    }),
    edit: defineCommand({
      description: "Change someone's role or teams",
      args: {
        person: PERSON,
        role: ROLE,
        teams: {
          type: "string",
          valueHint: "teams",
          description: "All teams they are in from now on, with commas in between"
        },
        member: { type: "boolean", description: "Make a guest a member of the organization" },
        project: ORGANIZATION_OF
      },
      run: async ({ args: { person, role, ...args } }) => {
        const command = await import("../organization/people.ts")
        await command.editPerson(person, { ...args, role: readChoice("role", role, ROLES) })
      }
    }),
    remove: defineCommand({
      description: "Remove someone from the organization, or take their invitation back",
      args: { person: PERSON, yes: YES, project: ORGANIZATION_OF },
      run: async ({ args: { person, ...args } }) => {
        const command = await import("../organization/people.ts")

        return command.removePerson(person, args)
      }
    })
  }
})
