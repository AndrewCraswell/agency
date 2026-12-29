import { defineCommand as defineGroup } from "citty"
import { defineCommand } from "../defineCommand.ts"
import { readChoice } from "../readOption.ts"
import { NEW_PEOPLE_ROLES, OPENS_TO, ORGANIZATION_OF, PROJECT_AUDIENCES, ROLES } from "./sharedArguments.ts"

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

const DOMAIN = {
  type: "positional",
  required: true,
  description: "The part of email addresses after the @, such as contoso.com"
} as const

export const organizations = defineGroup({
  meta: { description: "List your organizations, or see, create, join, and change one" },
  default: "list",
  subCommands: {
    list: defineCommand({
      description: "List the organizations that you are in, and those that you can join",
      args: {},
      run: async ({ args }) => {
        const command = await import("../organization/organizations.ts")
        await command.listOrganizations(args)
      }
    }),
    show: defineCommand({
      description: "See the settings of an organization",
      args: { project: ORGANIZATION_OF },
      run: async ({ args }) => {
        const command = await import("../organization/organizations.ts")
        await command.showOrganization(args)
      }
    }),
    create: defineCommand({
      description: "Create an organization, and become its first admin",
      args: { name: { type: "positional", required: true, description: "What to call it" } },
      run: async ({ args: { name, json } }) => {
        const command = await import("../organization/organizations.ts")
        await command.createOrganization(name, { json })
      }
    }),
    join: defineCommand({
      description: "Join an organization, or accept an invitation",
      args: {
        organization: {
          type: "positional",
          required: false,
          description: "Its name, or the link from the email. Not needed when there is only one that you can join"
        }
      },
      run: async ({ args: { organization, json } }) => {
        const command = await import("../organization/organizations.ts")
        await command.joinOrganization(organization, { json })
      }
    }),
    edit: defineCommand({
      description: "Change the name of an organization, or what new people can do",
      args: {
        name: { type: "string", valueHint: "name", description: "The new name" },
        newPeople: {
          type: "string",
          valueHint: "role",
          description: `The role of people who join by themselves: ${NEW_PEOPLE_ROLES.join(" or ")}`
        },
        project: ORGANIZATION_OF
      },
      run: async ({ args: { newPeople, ...args } }) => {
        const command = await import("../organization/organizations.ts")
        await command.editOrganization({ ...args, newPeople: readChoice("new-people", newPeople, NEW_PEOPLE_ROLES) })
      }
    })
  }
})

export const domains = defineGroup({
  meta: { description: "List the email domains whose people can join, or add, check, and remove them" },
  default: "list",
  subCommands: {
    list: defineCommand({
      description: "List the domains, and the records that they still need",
      args: { project: ORGANIZATION_OF },
      run: async ({ args }) => {
        const command = await import("../organization/domains.ts")
        await command.listDomains(args)
      }
    }),
    add: defineCommand({
      description: "Let everyone with an email address at a domain join",
      args: { domain: DOMAIN, project: ORGANIZATION_OF },
      run: async ({ args: { domain, ...args } }) => {
        const command = await import("../organization/domains.ts")
        await command.addDomain(domain, args)
      }
    }),
    check: defineCommand({
      description: "Look for the record of a domain again",
      args: { domain: DOMAIN, project: ORGANIZATION_OF },
      run: async ({ args: { domain, ...args } }) => {
        const command = await import("../organization/domains.ts")
        await command.checkDomain(domain, args)
      }
    }),
    remove: defineCommand({
      description: "Remove a domain. The people who joined with it stay",
      args: { domain: DOMAIN, project: ORGANIZATION_OF },
      run: async ({ args: { domain, ...args } }) => {
        const command = await import("../organization/domains.ts")
        await command.removeDomain(domain, args)
      }
    })
  }
})

const ONE_PROJECT = {
  type: "positional",
  required: false,
  description: "The name or ID of a project, if it isn't the one of this folder"
} as const

const OPEN_TO = {
  type: "string",
  valueHint: "people",
  description: "Who can open it: everyone in the organization, or only its teams"
} as const

export const projects = defineGroup({
  meta: { description: "List the projects, or see, create, and change one" },
  default: "list",
  subCommands: {
    list: defineCommand({
      description: "List the projects that you can open",
      args: {
        find: {
          type: "string",
          valueHint: "text",
          description: "Only those with this in their name, repository, or team"
        },
        team: { type: "string", valueHint: "team", description: "Only those of this team" }
      },
      run: async ({ args }) => {
        const command = await import("../organization/projects.ts")
        await command.listProjects(args)
      }
    }),
    show: defineCommand({
      description: "See where a project is, who can open it, and whether it's set up",
      args: { project: ONE_PROJECT },
      run: async ({ args: { project, json } }) => {
        const command = await import("../organization/projects.ts")
        await command.showProject(project, { json })
      }
    }),
    create: defineCommand({
      description: "Create a project for the Storybook of this folder",
      args: {
        name: { type: "string", valueHint: "name", description: "What to call it, if not like the Storybook" },
        teams: { type: "string", valueHint: "teams", description: "The teams that have it, with commas in between" },
        openTo: OPEN_TO,
        folder: { type: "string", valueHint: "folder", description: "The Storybook's folder in the repository" },
        repository: { type: "string", valueHint: "name", description: "Another repository, such as contoso/shop" },
        organization: { type: "string", valueHint: "name", description: "The organization, if you are in several" }
      },
      run: async ({ args: { openTo, ...args } }) => {
        const command = await import("../organization/createProject.ts")
        await command.createProject({ ...args, openTo: readChoice("open-to", openTo, PROJECT_AUDIENCES) })
      }
    }),
    setup: defineCommand({
      description: "Open a pull request that adds the workflow",
      args: {
        project: ONE_PROJECT,
        captureOn: {
          type: "string",
          valueHint: "place",
          description: "Where to take pictures: refracto, or the address of your own capture service"
        }
      },
      run: async ({ args: { project, captureOn, json } }) => {
        const command = await import("../organization/projects.ts")
        await command.setUpProject(project, { json, captureOn })
      }
    }),
    usage: defineCommand({
      description: "See how much a project would capture",
      args: { project: ONE_PROJECT },
      run: async ({ args: { project, json } }) => {
        const command = await import("../organization/projects.ts")
        await command.showUsage(project, { json })
      }
    }),
    edit: defineCommand({
      description: "Change a project's name, and who can open it",
      args: {
        project: ONE_PROJECT,
        name: { type: "string", valueHint: "name", description: "The new name" },
        teams: {
          type: "string",
          valueHint: "teams",
          description: "All teams that have it from now on, with commas in between"
        },
        openTo: OPEN_TO
      },
      run: async ({ args: { project, openTo, ...args } }) => {
        const command = await import("../organization/projects.ts")
        await command.editProject(project, { ...args, openTo: readChoice("open-to", openTo, PROJECT_AUDIENCES) })
      }
    }),
    delete: defineCommand({
      description: "Delete a project",
      args: {
        project: { ...ONE_PROJECT, required: true, description: "The name or ID of a project" },
        withRuns: { type: "boolean", description: "Also when it has runs, which are gone then" }
      },
      run: async ({ args: { project, withRuns, json } }) => {
        const command = await import("../organization/projects.ts")
        await command.deleteProject(project, { json, withRuns })
      }
    })
  }
})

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
        project: ORGANIZATION_OF
      },
      run: async ({ args: { team, openTo, ...args } }) => {
        const command = await import("../organization/teams.ts")
        await command.deleteTeam(team, { ...args, opensTo: readChoice("open-to", openTo, OPENS_TO) })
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
      args: { person: PERSON, project: ORGANIZATION_OF },
      run: async ({ args: { person, ...args } }) => {
        const command = await import("../organization/people.ts")
        await command.removePerson(person, args)
      }
    })
  }
})
