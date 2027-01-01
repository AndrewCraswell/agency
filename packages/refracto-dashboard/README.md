# Our own Refracto dashboard

The settings of <https://app.refracto.dev>. `.github/workflows/refracto-deploy.yml` updates it once every test on `main`
has passed. To host a dashboard of your own, see [`packages/refracto-cloudflare`](../refracto-cloudflare/README.md).

## Capture and publish

`REFRACTO_CAPTURE_ON` selects `refracto` (default), `github`, or a self-hosted HTTPS farm origin. Set the repository
variable `REFRACTO_FARM` before deploying to provide the default remote farm. For GitHub compute, optionally set
`REFRACTO_FARM_IMAGE` to a digest-pinned farm image. Configure `REFRACTO_ADDRESS` and `REFRACTO_CLI_ADDRESS` for
publishing. The publisher uses GitHub OIDC. The separate deployment and retention workflows still need their own
credentials.

## Give GitHub access

Once, and again when the token expires:

1. In Cloudflare, under **Manage account > Account API tokens**, create a token from the template **Edit Cloudflare
   Workers**, and add the permission **Account > D1 > Edit**, which the template leaves out. Limit it to this account
   and to the zones `refracto.dev` and `refracto.page`.
2. In a terminal, run this and paste the token when it asks:

   ```sh
   gh secret set REFRACTO_CLOUDFLARE_API_TOKEN --repo AndrewCraswell/agency --env refracto
   ```

3. On GitHub, open **Actions > Refracto deploy** and choose **Run workflow**.

Until then, the workflow does nothing and says so. Only `main` can use the token.

## The database

It keeps the organizations, their teams, and their projects. The runs stay in the bucket, and the database only has what
lists show of them. Before each deployment, the workflow applies the new migrations from
`packages/refracto-cloudflare/migrations`, and it stops when one fails or when there is no database. Never edit a
migration that is on `main`: a change to the tables is a new one. The version before it runs with the new tables for a
while, and so does a version that you go back to, so a migration may add things, but not remove or rename what that
version uses.

To set it up, once:

1. Create the database near the Worker, and add its tables:

   ```sh
   pnpm exec cf d1 create --name refracto --primary-location-hint enam
   pnpm exec cf d1 migrations apply <database-id> --dir ../refracto-cloudflare/migrations
   ```

2. In WorkOS, create the organization Better Apps with the external ID `betterapps`, and add yourself as an `admin`.
3. Add the organization and its first project. The project keeps its ID, because its runs are saved under it. Running
   this again changes nothing:

   ```sh
   node firstRows.ts <the organization's ID in WorkOS> <database-id>
   ```

### Move to another WorkOS environment

Nothing at WorkOS moves along, so organizations and people get new IDs there. Set the new `WORKOS_CLIENT_ID` and
`WORKOS_API_KEY`, and change the IDs that the database keeps:

- `organizations.workos_id`, for each organization. Without the new one, nobody gets into the organization.
- `people.id` and `team_people.user_id`, for the people in teams.
- `removed_people.user_id`. The email address next to it keeps someone out by itself.

Guests are saved with their email address, and runs with the names and addresses of their reviewers, so they stay as
they are. Everyone signs in and connects GitHub again.

## Go back to an earlier version

```sh
pnpm exec cf workers deployments list --worker refracto
pnpm exec cf workers deployments create --worker refracto --strategy percentage --versions '[{"version_id":"<id>","percentage":100}]'
```

This doesn't undo a migration. The next merge into `main` deploys the newest code again, so revert the change there too.
