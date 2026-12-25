import { and, eq, isNull } from "drizzle-orm"
import { drizzle } from "drizzle-orm/d1"
import type { AccountStore } from "../../application/manageAccounts"
import { channelLinks, providerAccounts, providerJobs } from "../../db/schema.ts"

export function accountStore(db: D1Database, organizationId: string, workspaceId: string): AccountStore {
  const orm = drizzle(db)
  const link = and(eq(channelLinks.organizationId, organizationId), eq(channelLinks.workspaceId, workspaceId))
  const jobs = and(eq(providerJobs.organizationId, organizationId), eq(providerJobs.workspaceId, workspaceId))

  return {
    async link() {
      return (
        (await orm
          .select({ profile: channelLinks.profile, connection: channelLinks.connection })
          .from(channelLinks)
          .where(link)
          .get()) ?? null
      )
    },
    async associate(profile) {
      await orm
        .insert(channelLinks)
        .values({ organizationId, workspaceId, profile })
        .onConflictDoNothing({ target: [channelLinks.organizationId, channelLinks.workspaceId] })
    },
    async setConnection(previous, next) {
      const matches = previous === null ? isNull(channelLinks.connection) : eq(channelLinks.connection, previous)
      const saved = await orm.update(channelLinks).set({ connection: next }).where(and(link, matches))

      return saved.meta.changes > 0
    },
    jobs: () =>
      orm.select({ account: providerJobs.account, job: providerJobs.job }).from(providerJobs).where(jobs).all(),
    async finishJob(job) {
      await orm.delete(providerJobs).where(and(jobs, eq(providerJobs.job, job)))
    },
    async isDisconnecting(account) {
      return !!(await orm
        .select({ job: providerJobs.job })
        .from(providerJobs)
        .where(and(jobs, eq(providerJobs.account, account)))
        .get())
    },
    async addJob(account, job) {
      await orm.insert(providerJobs).values({ organizationId, workspaceId, account, job })
    },
    async replaceAccounts(accounts) {
      await orm.batch([
        orm
          .delete(providerAccounts)
          .where(
            and(eq(providerAccounts.organizationId, organizationId), eq(providerAccounts.workspaceId, workspaceId))
          ),
        ...accounts.map((a) =>
          orm.insert(providerAccounts).values({ organizationId, workspaceId, id: a.id, data: JSON.stringify(a) })
        )
      ])
    }
  }
}
