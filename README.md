# Agency monorepo

A Vite+ and pnpm monorepo for the agency's applications and shared packages.

## What's inside?

The workspace includes the following packages and apps.

### Apps and Packages

- `blog-writer`: Shopify blog-writing application
- [legislation-web](apps/legislation-web/README.md): browser product, public HTTP API and query runtime
- [legislation-ingestion](apps/legislation-ingestion/README.md): source acquisition, workers and indexing
- [legislation-mcp](apps/legislation-mcp/README.md): standalone authenticated MCP-to-HTTP adapter
- [@repo/legislation-core](packages/legislation-core/README.md): shared contracts, database schema and primitives
- [@better-apps/refracto](packages/refracto/README.md): visual regression testing for Storybook
- `scoring`: fencing scoring application and supporting tools
- [Outstand](apps/outstand/): social media management for agencies
- `@repo/storybook-config`: shared [Storybook](https://storybook.js.org) configuration
- `@repo/typescript-config`: `tsconfig.json`s used throughout the monorepo

Applications and shared packages primarily use [TypeScript](https://www.typescriptlang.org/); legislation ingestion also
owns Python parser and scraper runtimes.

### Install dependencies

```sh
pnpm install
```

For legislation setup, including local credentials after the workspace moves, see the
[runtime guide](apps/legislation-web/docs/operations/development.md). From the repository root,
`pnpm verify:legislation` runs the five-package legislation verification suite, including the diffing package.
`pnpm verify` checks formatting, lint, types, unused code and workspace coverage. Database release commands are owned by
web and delegate to core. `pnpm verify:refracto` runs every check for Refracto.

### Utilities

Vite+ runs workspace tasks and manages the hooks in `.vite-hooks/`.

- [TypeScript](https://www.typescriptlang.org/) for static type checking
- [oxlint](https://oxc.rs) for code linting
- [oxfmt](https://oxc.rs) for code formatting
- [Vitest](https://vitest.dev) for testing

## License

Refracto's packages use the Functional Source License, except for its paid features for companies, which have a license
of their own. Everything else uses the MIT license. See [LICENSE](LICENSE).
