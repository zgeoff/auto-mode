---
name: project-ci-design
description:
  "auto-mode's test budget and required checks, and how to add a check to its two workflows. Load it
  beside ci-design before you add or change a workflow, a job or a step in auto-mode."
metadata:
  kind: rule-set
---

# auto-mode CI design

## Facts

| Fact            | Where                                                                                  |
| --------------- | -------------------------------------------------------------------------------------- |
| Test budget     | 1 min, the cap on the median time of the scripts step in `checks`                      |
| Required checks | `gh api repos/zgeoff/auto-mode/rules/branches/main`, the `required_status_checks` rule |

## Departures

None.

## Adding a check

- Add a check as a package script, and add its name to `scripts` in
  [`.github/ci.yml`](../../../.github/ci.yml), following the Jobs section of the `ci-design` skill.
  Both [`pr.yml`](../../../.github/workflows/pr.yml) and
  [`main.yml`](../../../.github/workflows/main.yml) call the shared `checks.yml`, which runs that
  list, so the script runs on each pull request and each push to `main`.
- Expect [`ci-settings.test.ts`](../../../ci-settings.test.ts) to fail when `ci.yml` lists a script
  that `package.json` lacks, and when the `test` script runs `build`, which `ci.yml` lists as its
  own check.
- Rely on `checks.yml` to install gitleaks, shfmt and actionlint, so
  [`build-package-install.test.ts`](../../../e2e/build-package-install.test.ts) finds gitleaks. When
  a test needs any other tool that the runner image lacks, open an issue in `zgeoff/tools` that asks
  for it, because `checks.yml` has no setup for it to turn on.
