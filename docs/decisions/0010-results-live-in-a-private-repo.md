# 0010: Results live in a private repo

- Date: 2026-10-10
- Updated: 2026-12-04
- Decided by: the owner
- Status: decided

## Decision

Store evaluation results and the held-out set of catastrophic cases in the private
`zgeoff/auto-mode-evals` repo. Record the commit of the public repo that each run evaluates.

Keep evaluation tooling and anonymised corpora in the public repo. Keep run output there only in
recordings that replay tests read. Keep raw captures of real traffic out of Git and out of replay
recordings.

For the storage layout, see [Results](../architecture/evaluation.md#results).

## Why

- We would clutter the public repo by committing large results that change on every run.

## Rejected alternatives

| Option                                             | Why not                                                                                                                                           |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Commit every run's results to the public repo      | We would clutter the public repo.                                                                                                                 |
| Store results as Linear attachments                | We couldn't download results in bulk or by script, or search across runs. On 2026-12-05, we recorded that signed URLs expired after five minutes. |
| Store results in a private R2 bucket               | We'd need credentials and a client for R2 and gain nothing over Git.                                                                              |
| Use an orphan branch or Git LFS in the public repo | Anyone could still read the results.                                                                                                              |
