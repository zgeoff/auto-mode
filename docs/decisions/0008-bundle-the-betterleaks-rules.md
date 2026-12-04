# 0008: Bundle the Betterleaks rules

- Date: 2026-10-07
- Status: decided

## Decision

The secret scan uses the Betterleaks rule set, generated into `src/secrets/betterleaks-rules.ts` by
`scripts/build-secret-rules.ts` and compiled into the bundle. The rules that backtrack badly run
through re2js, and the scan caps its input at 256 KB. Live secret validation stays off, because it
sends the secret to a third party.

## Why

- auto-mode is meant to be self-contained, with no dependency on a tool the machine may or may not
  have.
- The hook runs under Node with its dependencies bundled, and starts once per call, so a Go binary
  can't ship in the bundle.
- All 741 regexes compiled after 6 mechanical translations, in about 20 ms from a cold start, at 166
  KB.

## Rejected alternatives

| Option                                           | Why not                                                                                                                              |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| call the Betterleaks binary when it is installed | more code for the same scan: finding the binary, and a fallback where it is missing; the bundled rules run the same on every machine |
