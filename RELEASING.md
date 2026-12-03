# Releasing

Releases run off `main` via [release-please](https://github.com/googleapis/release-please) plus an
OIDC npm publish step in `.github/workflows/main.yml`. No npm token lives in CI. This mirrors
[zgeoff/atc](https://github.com/zgeoff/atc/blob/main/RELEASING.md).

## Flow

1. A `feat:` or `fix:` pull request merges to `main`.
2. The push run of `main.yml` runs `pick-tests` and `checks`. The `release` job starts only on a
   push, after both passed.
3. The `release` job calls the shared release-please workflow in zgeoff/tools. It opens or updates
   the release pull request: a version bump per conventional-commit type, `CHANGELOG.md`, and the
   manifest. No lockfile repair is needed: `bun.lock` records dependency versions but not the
   package's own, so the bump leaves it valid.
4. The same job merges the release pull request once its checks pass, then tags the merge
   `auto-mode-vX.Y.Z` with a GitHub release, all in the one run. When a person merges the release
   pull request by hand, the push run of that merge tags it instead.
5. The merge starts a push run. After its `release` job, the `publish-check` job runs
   `bun run check:publish`, which reads the version in `package.json` at the tested commit and asks
   npm which versions it holds and what `latest` is.
6. The `publish` job runs when npm lacks that version and the version is newer than `latest`. It
   calls the shared `npm-publish.yml`, which builds, packs and runs `npm publish --provenance` under
   OIDC. npm provenance records the run's own commit as the source, which is the commit the run
   tested.

A version older than npm's `latest` never publishes on its own, because `npm publish` would move
`latest` back to it. To ship one, publish it by hand under another dist-tag.

## Concurrency

Push runs queue in one group and never cancel a run that is in progress. GitHub keeps one waiting
run per group, so when a third push arrives, it replaces the waiting run, and the next run tests a
tree that holds both commits. Inside a run, the `release` and `publish` jobs each have a group of
their own that keeps every waiting job, so no release job is dropped once its run starts. A failed
publish fails the run, and the next push run whose checks pass publishes the version again. A daily
run and a manual dispatch run the checks and nothing else, each in a group of its own.

## One-time setup

### GitHub App, for the automated chain

`GITHUB_TOKEN` events do not trigger workflows, so a release pull request it creates gets no CI, and
merging it would never start the push run that publishes. The workflow uses a GitHub App token
instead. Without the App, release pull requests are still created but you merge them by hand.

1. GitHub → Settings → Developer settings → GitHub Apps → New GitHub App, or reuse `zgeoff-release`.
   Any homepage URL. Uncheck "Active" under Webhook.
2. Repository permissions: Contents read and write, Pull requests read and write, Checks read. The
   shared release job reads the release pull request's checks before it merges. Save, then install
   the App on `zgeoff/auto-mode`.
3. Generate a private key, which downloads a `.pem`. In the repository settings add:
   - Actions variable `RELEASE_APP_ID` — the App's client ID
   - Actions secret `RELEASE_APP_PRIVATE_KEY` — the `.pem` contents
4. Settings → Actions → General → check "Allow GitHub Actions to create and approve pull requests".

### First publish

npm trusted publishing cannot create a package that does not exist yet, so the first publish is
manual and OIDC takes over after it. From a machine logged in with `npm login`, publish the current
version:

```sh
bun install --frozen-lockfile
bun run build
bun run publint
bun pm pack
npm publish ./*.tgz --access public
```

Then open the package's access page on npmjs.com and add a trusted publisher: GitHub Actions, user
`zgeoff`, repository `auto-mode`, workflow `main.yml`, and the environment `release`.

## Troubleshooting

- **Release pull request open but nothing published.** The App is not configured, its token step
  failed, or the pull request's checks ran past the release job's wait, so it did not merge. Merging
  it by hand from the GitHub UI works: the push run of that merge tags the release, and its
  `publish` job publishes the version when npm lacks it.
- **`npm publish` returns 404 or 403 on the first CI release.** The trusted publisher is not
  configured, or the first manual publish never happened.
- **Tagged and released on GitHub but the npm publish failed.** The next push to `main` publishes
  the version again, since `package.json` still holds a version that npm lacks. To publish without
  waiting, re-run the failed jobs of the push run that failed. A dispatch publishes nothing, because
  the `release` and `publish` jobs run on a push only.
- **A merged release pull request stays untagged.** The release job fails with
  `its merge commit <sha> is no longer main's head`: the release App cannot tag a merge commit once
  `main` holds a later workflow change, and a person's token, which holds the workflow scope, has
  to.
  1. Read the release pull request's merge commit: `gh pr view <number> --json mergeCommit`.
  2. Create the release at the merge commit, with its section of `CHANGELOG.md` as the notes:
     `gh release create auto-mode-vX.Y.Z --target <merge commit> --title auto-mode-vX.Y.Z --notes-file <notes>`.
  3. Mark the pull request tagged, so release-please stops retrying it:
     `gh pr edit <number> --remove-label 'autorelease: pending' --add-label 'autorelease: tagged'`.
  4. Re-run the failed jobs of the push run that merged the release pull request, or wait for the
     next push run to `main` to publish the version.

- **Cutting a specific version.** Put `Release-As: X.Y.Z` in the footer of a commit that lands on
  `main`. With squash merges that means the squash commit body, so pass it explicitly:
  `gh pr merge <n> --squash --body 'Release-As: X.Y.Z'`.
