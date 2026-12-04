# 0008: Bundle the Betterleaks rules

- Date: 2026-10-07
- Status: decided

## Decision

auto-mode scans for secrets with the rule set of the Betterleaks secret scanner.
`scripts/build-secret-rules.ts` generates the rules into `src/secrets/betterleaks-rules.ts`, and the
build compiles them into the bundle. For how the scan runs, read
[The secret scan](../architecture/stages/edit-bypass.md#the-secret-scan). The rules that backtrack
badly run through re2js, and the edit bypass scans at most 256 KiB, sending larger content to Jev
unscanned. auto-mode doesn't check whether a secret it finds is live, because that check sends the
secret to a third party.

## Why

- auto-mode is meant to be self-contained, with no dependency on a tool the machine may or may not
  have.
- auto-mode's CLI runs under Node with its dependencies bundled, and starts once per call, so a Go
  binary can't ship in the bundle.
- After 6 mechanical translations, all 741 regexes compiled. The scan started in about 20 ms from
  cold, and the rule set took 166 KB.

## Rejected alternatives

| Option                                           | Why not                                                                                                                              |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| call the Betterleaks binary when it is installed | more code for the same scan: finding the binary, and a fallback where it is missing; the bundled rules run the same on every machine |
