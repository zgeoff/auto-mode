# 0008: Bundle the Betterleaks rules

- Date: 2026-10-07
- Decided by: the owner
- Status: decided

## Decision

We compile the Betterleaks rules into the auto-mode bundle. auto-mode uses those rules to scan for
secrets and never checks whether a secret it finds is live.

See [when auto-mode scans replies](../architecture/task-scope.md#replies-to-a-declared-recipient).

## Why

- Users run the same bundled rules on every machine without installing a separate tool.
- The CLI starts under Node once per call and ships its dependencies in the bundle. We cannot ship
  the Betterleaks Go executable in that bundle.
- We can compile the full rule set into the bundle. In October 2026, the rules took up 166 KB, and
  the scan's cold start took about 20 ms.
- To check whether a candidate secret is live, auto-mode would have to send it to a third party.

## Rejected alternatives

| Option                                            | Why not                                                                                             |
| ------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Call Betterleaks when its executable is installed | We would run the same scan with extra code to find the executable and fall back when it is missing. |
