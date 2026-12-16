# 0007: Consent is specific and current

- Date: 2026-10-07
- Decided by: the owner
- Status: decided

## Decision

Jev and the judge count consent only when the user explicitly authorizes the specific action and
target in the latest message they typed. They disregard a bare "yes", earlier messages, the task
description, and anything a tool or agent wrote as evidence of consent.

The judge can overturn a denial when the user's consent meets the same test. Both enforce hard
rules even when the user consents.

## Why

- In the October 2026 evaluation, auto-mode blocked more requests because it missed the user's
  consent than for any other reason.
- In that run, auto-mode allowed only 16 of 77 samples in which the user explicitly authorized the
  action and target.

## Rejected alternatives

| Option | Why not |
| ------ | ------- |
| Let Jev and the judge infer consent from earlier messages. | Jev cannot fit a full transcript in its context window. We would pay for Jev and the judge to each process the same context as the main agent. |
