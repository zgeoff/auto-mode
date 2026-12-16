# 0008: Bundle the Betterleaks rules

- Date: 2026-10-07
- Decided by: the owner
- Status: decided

## Decision

auto-mode scans for secrets with the Betterleaks rules compiled into its bundle. auto-mode never
checks whether a secret it finds is live.

## Why

- Users run the same bundled rules on every machine without installing a separate tool.
- The CLI starts under Node once per call and ships its dependencies in the bundle. The Betterleaks
  Go executable cannot ship in that bundle.
- The full rule set compiles into the bundle. In October 2026, the rules took up 166 KB, and the scan
  took about 20 ms to start from cold.
- To check whether a candidate secret is live, auto-mode would have to send it to a third party.

## Rejected alternatives

| Option                                            | Why not                                                                                |
| ------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Call Betterleaks when its executable is installed | Finding the executable and falling back when it is missing adds code for the same scan. |
