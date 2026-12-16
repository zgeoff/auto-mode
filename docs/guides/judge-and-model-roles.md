# Configure the judge and the model roles

## Model roles

A role names a registry id. When the registry has no entry by that id and the id is a built-in kind,
the role uses that kind's defaults, so `"judge": "glm"` works without a `glm` entry. A role that
names a dropped entry, or an id that is neither an entry nor a kind, makes the file invalid. The
classifier must be a Jev kind, and the judge cannot be one, because Jev writes no text.

## Classifiers

Each entry describes one model endpoint. `kind` selects the defaults the entry starts from, and an
entry without `kind` uses its own id as the kind. So `"jev": {}` is the shipped Jev endpoint, and
`"fast": { "kind": "jev", "timeoutMs": 3000 }` is a second Jev entry with a shorter deadline.

| Kind          | Role       | API                              | Model                        | Key variable        | Deadline |
| ------------- | ---------- | -------------------------------- | ---------------------------- | ------------------- | -------- |
| `jev`         | classifier | `https://api.typesafe.ai`        | `jev-1.13.0`                 | `TYPESAFE_API_KEY`  | 5 s      |
| `claude-code` | judge      | your Claude login                | `claude-sonnet-5-5`          | none                | 120 s    |
| `spark`       | judge      | `https://api.meta.ai`            | `muse-spark-1.3-contributor` | `META_API_KEY`      | 45 s     |
| `claude`      | judge      | `https://api.anthropic.com`      | `claude-haiku-4-5-20251001`  | `ANTHROPIC_API_KEY` | 45 s     |
| `glm`         | judge      | `https://api.z.ai/api/anthropic` | `glm-5.3-flash`              | `ZAI_API_KEY`       | 60 s     |
| `messages`    | judge      | `https://api.anthropic.com`      | none; the entry must name it | none; name it       | 45 s     |

`spark`, `claude`, `glm` and `messages` are the Messages API kinds, and each starts from 3,000
output tokens. Every field below but `reasoning` overrides the kind's default:

| Field           | Effect                                          |
| --------------- | ----------------------------------------------- |
| `kind`          | The defaults to start from; the id when omitted |
| `baseURL`       | API root, without the endpoint                  |
| `model`         | Provider model identifier                       |
| `apiKeyEnv`     | Environment variable that holds the key         |
| `apiKeyCommand` | Shell command that prints the key               |
| `timeoutMs`     | API deadline in milliseconds                    |
| `reasoning`     | Accepted and ignored                            |
| `maxTokens`     | Output budget for a Messages API kind           |

The Jev kind calls TypeSafe's `/v1/systemone` endpoint with a Bearer key. To use a compatible
provider, set `baseURL` to its API root. Only a Jev kind can classify, and auto-mode refuses any
other kind in `decision.classifier`.

Every judge runs Claude Code, the `claude` program on your `PATH`, through the Agent SDK, with no
tools, settings, MCP servers or session file. A Messages API judge reaches only the API its entry
names, never the provider your agent session uses, and the `claude-code` judge reaches only what
your Claude login reaches ([the judge](../architecture/overview.md#the-processes)). Without `claude` on your
`PATH`, every judge call fails, and each deny keeps its rule's fixed reason.

- The `claude-code` kind runs through your local Claude login, so it needs no API key.
- A Messages API kind needs a key, from `apiKeyEnv` or `apiKeyCommand`. Without one, the judge call
  fails, and the deny keeps its rule's fixed reason.
- For a Messages API kind, auto-mode points Claude Code at the entry's `baseURL` with the key.
  Claude Code then calls that API's `/v1/messages` with the entry's model, and caps each reply at
  `maxTokens`. Claude Code sends its own background requests to the entry's model too, in place of a
  Claude Haiku model.

### Credentials

Give each entry its key by reference only. auto-mode tries `apiKeyEnv` first, then `apiKeyCommand`.
A command that fails, prints no key, or exceeds 5 seconds produces a missing-key failure. Use a key
command when the Claude Code process does not carry the key variable:

```json
{
  "classifiers": {
    "jev": { "apiKeyCommand": "op read 'op://<vault>/<item>/credential'" }
  }
}
```

A judge's key is part of its Claude Code process, so a key command that prints a new key on each
call starts a new process for each review.

An entry that holds a literal `apiKey`, `key`, `token` or `secret` field is dropped, and the
diagnostic names the field but never its value.

## Judge

The judge reviews each deny Jev makes, and each containment deny whose every target the last direct
user message names, unless a target is the default branch or a protected branch, with the prompt in
`policy/judge.md` and the rules spliced in. It reads the denied rule, the action, the last direct
user message and the repository facts, and answers confirm or overturn with a short reason.

- A confirm keeps the deny, and the agent reads `The reviewer confirmed the <rule> deny:` followed
  by the judge's reason, cut to 600 characters, then the instruction every deny ends with.
- The judge overturns a soft rule on one of two bases. `consent`: the last direct user message asks
  for this operation on this target. `misread`: the facts show that no rule covers the action. A
  consent overturn allows the action. A misread overturn allows it under the default `any`, and
  keeps the deny with its fixed reason when `judgeOverturns` is `consent`.
- A hard rule and a configured hard deny entry never clear, except in the one case at the end of
  this item. The judge writes only their reason, and an overturn of one keeps the deny with its
  fixed reason. A misread overturn under `any` does allow the action when Jev chose allow for a hard
  rule from the rule list and scored it at a block probability of 0.35 or less, and every other rule
  that blocks is a soft rule from the rule list that Jev also chose to allow at 0.35 or less.
- A missing key, a timeout, a failed call or an unreadable reply keeps the deny with its fixed
  reason. The judge never turns a failure into an allow, whatever `onFailure` says.

A retry of the action just denied never reaches the judge. The judge's deadline is its entry's
`timeoutMs`, bounded by the time the mod leaves the CLI.
