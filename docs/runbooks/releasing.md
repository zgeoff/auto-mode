# Releasing

Get the repository owner's approval before merging the release pull request for `auto-mode`.
On a push to `main`, after checks and packaging pass or are skipped, release-please opens or updates
the release pull request if there are releasable changes. If the tag, GitHub release, or npm version
is missing after the merge, check the release and publish jobs in the
[Main workflow](../../.github/workflows/main.yml).

## Set a specific version

1. Get the owner's approval for the version.
2. Before merging the release pull request, put `Release-As: X.Y.Z` in the squash commit footer of an
   approved change to `main` to change the version that release-please proposes. If you use the
   GitHub CLI, pass the full body with `gh pr merge --squash --body`.

## Merge the release pull request

1. Review the proposed version and changelog. If the pull request changes, review it again. Wait for
   green checks and resolve every review finding.
2. Get the owner's approval to merge. Start the public release by squash-merging the release pull
   request at the head you reviewed. With the GitHub CLI, pass `--match-head-commit <sha>`.
   Expect the push run at the merge commit to create
   `auto-mode-vX.Y.Z` and the GitHub release. A later push run can create both if its commit
   contains the merge commit.
   To publish to npm, you need a successful release job and a version tag that points to the exact
   commit for that run.
3. Verify the GitHub release. A green run can skip publishing, so run `npm view auto-mode@X.Y.Z version`
   and confirm that npm returns the version.

## Recover a failed tag or GitHub release

1. Find the merge commit with `gh pr view <number> --json mergeCommit`. Check the tag and GitHub
   release. If the tag points to a different commit, ask the owner how to recover before retrying.
2. If the GitHub release is missing, fix the cause and retry the push run at the merge commit. If
   automation cannot create the release, get the owner's approval before creating the public release
   by hand. If the tag is missing, use `gh release create` with `--target <merge-sha>`. If the tag
   points to the merge commit, use `--verify-tag`. Use the version's section of `CHANGELOG.md` at
   the merge commit for the release notes.
3. Once the tag and GitHub release are correct, replace any `autorelease: pending` label on the
   merged release pull request with `autorelease: tagged`. The release job uses the pending label
   to find merged pull requests awaiting tags.
4. If npm still lacks the version, [recover the npm publish](#recover-a-failed-npm-publish).

## Recover a failed npm publish

1. If npm lacks the exact version, read the publish log in the push run at the tagged commit. If you
   see a trusted publishing error, ask the npm package owner to check the trust settings for the
   calling workflow (`main.yml`) and environment (`release`).
2. You can publish each version to npm only once. After you fix the failure, rerun the failed jobs
   if the original push run failed and the tarball is still available.
   Otherwise rerun all jobs in the original push run. A later push tests a different commit, and
   manual dispatch cannot publish.
3. Verify the version on npm. If you cannot rerun the original push, ask the owner to choose between
   publishing separately from the tagged commit and cutting a new version.
