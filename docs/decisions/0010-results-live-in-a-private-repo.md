# 0010: Results live in a private repo

- Date: 2026-10-10
- Updated: 2026-12-04
- Status: decided

## Decision

Evaluation runs write their results to a clone of the private `zgeoff/auto-mode-evals` repo. Each
run records the commit of this repo that it ran against. The private repo also holds the held-out
set of catastrophic cases, and never a raw capture of real traffic. This repo holds the tooling and
the anonymised corpora, and no report.

The one exception is a recording: a run's output may be copied into this repo when a replay test
reads it. For how runs are stored, read [Results](../architecture/evaluation.md#results).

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
