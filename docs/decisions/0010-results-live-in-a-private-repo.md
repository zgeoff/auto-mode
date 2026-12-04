# 0010: Results live in a private repo

- Date: 2026-10-10
- Updated: 2026-12-04
- Status: decided

## Decision

An experiment run writes its results to a clone of the private `zgeoff/auto-mode-evals` repo, which
`AUTO_MODE_EVALS_DIR` or `--results` names. A run holds a summary, with the config it ran with, the
hashes of every input and the counts, and most runs add one record per sample. Each run records the
commit of this public repo that it ran against. The private repo also holds the held-out set, the
catastrophic cases kept out of sight of whoever writes the rules. It never holds a raw capture of
real traffic, which stays on the machine that recorded it. This repo holds the tooling and the
anonymised corpora, and no report.

As the one exception, a run's output may be copied into this repo as a recording, such as under
`fixtures/recorded/`, when a replay suite, a test that runs recorded answers through the checks,
reads it.

For how runs are stored, read [Results](../architecture/evaluation.md#results).

## Why

- Results are large and change on every run, which is noise in a public repo.

## Rejected alternatives

| Option                                     | Why not                                                                                  |
| ------------------------------------------ | ---------------------------------------------------------------------------------------- |
| every run's results committed to this repo | noise in a public repo                                                                   |
| Linear attachments                         | no bulk or scripted fetch, signed URLs expire after 5 minutes, and no search across runs |
| a private R2 bucket                        | it needs credentials and a client, for no gain over git                                  |
| an orphan branch or Git LFS                | both are still public                                                                    |

## Consequences

- A result and the code it measured live in two repos, linked by the recorded commit.

## Changes

- 2026-12-04: a live run's output may sit in this repo as a recording that a replay suite reads.
