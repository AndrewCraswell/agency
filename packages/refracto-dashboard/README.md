# Our own Refracto dashboard

The settings of <https://app.refracto.dev>. `.github/workflows/refracto-deploy.yml` updates it once every test on `main`
has passed. To host a dashboard of your own, see [`packages/refracto-cloudflare`](../refracto-cloudflare/README.md).

## Give GitHub access

Once, and again when the token expires:

1. In Cloudflare, under **Manage account > Account API tokens**, create a token from the template **Edit Cloudflare
   Workers**. Limit it to this account and to the zones `refracto.dev` and `refracto.page`.
2. In a terminal, run this and paste the token when it asks:

   ```sh
   gh secret set REFRACTO_CLOUDFLARE_API_TOKEN --repo AndrewCraswell/agency --env refracto
   ```

3. On GitHub, open **Actions > Refracto deploy** and choose **Run workflow**.

Until then, the workflow does nothing and says so. Only `main` can use the token.

## Go back to an earlier version

```sh
pnpm exec cf workers deployments list --worker refracto
pnpm exec cf workers deployments create --worker refracto --strategy percentage --versions '[{"version_id":"<id>","percentage":100}]'
```

The next merge into `main` deploys the newest code again, so revert the change there too.
