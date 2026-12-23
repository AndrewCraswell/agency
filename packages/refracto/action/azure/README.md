# Refracto for Azure Pipelines

**Not in use.** GitHub Actions comes first, and this waits until that has worked well for some time. Nobody has run this
template on Azure. Only its syntax was checked, against
[Microsoft's schema](https://github.com/microsoft/azure-pipelines-vscode/blob/main/service-schema.json), on December
23, 2026.

It does the same as the [workflow for GitHub](../../../../.github/workflows/refracto-review.yml) did on that day.
Releases don't copy it to the public repository.

## Before anyone uses it

1. Compare it with the workflow for GitHub, which has probably changed since.
2. Run it on Azure, with a Storybook that needs one machine and with one that needs several.
3. Add `azure/review.yml` and `azure/setup.yml` to `PUBLIC_FILES` in [publishAction.ts](../publishAction.ts), and move
   the next section to the [public README](../README.md).

## How a project would use it

Connect Azure to GitHub with a
[service connection](https://learn.microsoft.com/azure/devops/pipelines/library/service-endpoints), here named `github`.
Then add `azure-pipelines.yml`:

```yaml
trigger:
  - main

resources:
  repositories:
    - repository: refracto
      type: github
      name: betterapps-hq/refracto-action
      ref: refs/tags/v0
      endpoint: github

jobs:
  - template: azure/review.yml@refracto
```

To run it in pull requests and block merges, add it as a build validation policy for your main branch. It has the
settings of [the workflow for GitHub](../README.md), but two have other names: `beforeBuild` and `nodeVersion`. When a
pipeline checks several projects, give each one its own `name`, such as `name: shop`.
