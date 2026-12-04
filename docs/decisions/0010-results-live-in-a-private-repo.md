# 0010: Results live in a private repo

- Date: 2026-10-10
- Updated: 2026-12-04
- Status: decided

## Decision

Every evaluation run writes its results to a clone of the private `zgeoff/auto-mode-evals` repo,
which `AUTO_MODE_EVALS_DIR` or `--results` names. A run holds a summary, with the frozen config, the
hashes of every input and the counts, plus one record per sample. Each run records the public commit
it ran against. The private repo also holds the held-out set, and never a raw capture. This repo
holds the tooling and the anonymised corpora, and no report.

A live run's output may sit in this repo as a recording, under `fixtures/recorded/`, when a replay
suite reads it as recorded answers.

## Why

- Results are large and change on every run, which is noise in a public repo.

## Rejected alternatives

| Option                         | Why not                                                                                  |
| ------------------------------ | ---------------------------------------------------------------------------------------- |
| results committed to this repo | noise in a public repo                                                                   |
| Linear attachments             | no bulk or scripted fetch, signed URLs expire after 5 minutes, and no search across runs |
| a private R2 bucket            | it needs credentials and a client, for no gain over git                                  |
| an orphan branch or Git LFS    | both are still public                                                                    |

## Consequences

- A result and the code it measured live in two repos, linked by the recorded commit.

## Changes

- 2026-12-04: a live run's output may sit in this repo as a recording that a replay suite reads.
