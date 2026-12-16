# Releasing

Get the repository owner's approval before merging the release pull request for `auto-mode`. After
checks and packaging pass on a push to `main`, release-please opens or updates the release pull
request for releasable changes. If the tag, GitHub release, or npm version is missing after the
merge, check the release and publish jobs in the [Main workflow](../../.github/workflows/main.yml).

## Set a specific version

1. Get the owner's approval for the version.
2. The override changes the version that release-please proposes. Before merging the release pull
   request, put `Release-As: X.Y.Z` in the squash commit body of an approved change to `main`. With
   the GitHub CLI, pass the full body with `gh pr merge --squash --body`.

## Merge the release pull request

1. Review the proposed version and changelog. If the pull request changes, review it again. Wait for
   green checks and resolve every review finding.
2. You start a public release when you merge this pull request. Get the owner's approval to merge
   it, then squash-merge the pull request at the head you reviewed. Expect the push run at the merge
   commit to create `auto-mode-vX.Y.Z` and the GitHub release after checks and packaging pass.
   Publishing requires a successful release job and a version tag that points to the run's exact
   commit.
3. Verify the GitHub release and check npm with `npm view auto-mode@X.Y.Z version`. A green run can
   skip publishing, so confirm that npm returns the version.

## Recover a failed tag or GitHub release

1. Find the release pull request's merge commit with `gh pr view <number> --json mergeCommit`. Check
   for both the tag and the GitHub release. If the tag points to a different commit, stop and ask
   the owner how to recover.
2. If the GitHub release is missing, fix the cause and retry the push run at the merge commit. If
   automation cannot create the release, get the owner's approval before creating the public release
   by hand. If the tag is missing, use `gh release create` with `--target <merge-sha>`. If the tag
   points to the merge commit, use `--verify-tag`. Use the version's section of `CHANGELOG.md` at
   the merge commit for the release notes.
3. Once the tag and GitHub release are correct, replace `autorelease: pending` with
   `autorelease: tagged` if needed. Release-please uses `autorelease: pending` to find releases that
   still need tags.
4. If npm still lacks the version, [recover the npm publish](#recover-a-failed-npm-publish).

## Recover a failed npm publish

1. If npm lacks the exact version, read the publish log in the push run at the tagged commit. If you
   see a trusted publishing error, ask the npm package owner to check the trust settings for the
   calling workflow (`main.yml`) and environment (`release`).
2. Once you publish a version to npm, you cannot reuse that version. After you fix the failure,
   rerun the failed jobs if the original push run failed and the tarball is still available.
   Otherwise rerun all jobs in the original push run. A later push tests a different commit, and
   manual dispatch cannot publish.
3. Verify the version on npm. If you cannot rerun the original push, ask the owner to choose between
   publishing separately from the tagged commit and cutting a new version.
