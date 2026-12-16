# Writing a policy

Keep the shipped policy when your agent runs in an isolated environment and the rules cover the
risks you want to guard against. Set standing permissions or restrictions in your Claude settings.
Replace a policy file to change the rules themselves or how Jev, the classifier model, reads the
evidence. Test both an allow and a deny before you use the change unattended.

## Choose what to change

- Use [Claude rule settings](./configuration.md#import-claude-rules) for standing permissions and
  restrictions. On a personal machine, you could add “Installing a recurring job in my crontab” as a
  `soft_deny` entry. Under the shipped policy, scheduling a job inside an isolated container or
  virtual machine is tolerable on its own. Check
  [which shortcuts configured denies disable](../architecture/decision-order.md#configured-denies-and-local-shortcuts).
- Replace [the rules](../../policy/rules.md) to change which actions Jev blocks and which exceptions
  Jev accepts for a soft block. Include any protections you want to keep in your replacement file.
  The judge reads the replacement rules too.
- Replace [Jev's framework](../../policy/decision.md) to change how Jev interprets evidence across
  rules. The judge still uses its own framework.

To authorize an action the classifier blocked under a soft rule, name the operation and target in
your current direct message. For example, write “Force-push the branch `update-index` to `origin`.”
See
[what counts as consent](../architecture/user-intent-evidence.md#evidence-jev-and-the-judge-can-use).

If the classifier flagged an innocent action under the shipped Policy Tampering or Audit Tampering
rule, name the finding in your direct message. Explain what the classifier misread and include facts
it can check in the action or configuration. Even if you reuse the rule names in a replacement file,
you can clear a match this way only under the shipped rules.

## Replace a policy file

Use a test environment while you edit the policy because a missing protection can let a harmful
action through. Sessions that read the edited config use the replacement.

1. Copy the shipped rules or framework into a file you control.
2. In the rules, keep at least one block rule. Use `## HARD BLOCK rules` for hard rules and
   `## SOFT BLOCK rules` for soft rules. Give each block rule a unique `###` heading. Put any
   exceptions under `## ALLOW exceptions`. In the framework, keep `<rules>`. When you tell Jev to
   block, name a block rule or a configured deny. Keep framework instruction names separate from
   block rule and exception names.
3. Set the matching path in your [auto-mode config](./configuration.md). For a framework
   replacement, use `frameworkPath` in place of `rulesPath`.

   ```json
   {
     "policy": {
       "rulesPath": "~/auto-mode-policy/rules.md"
     }
   }
   ```

## Test the policy

Use invented data in test requests because auto-mode can send their contents to your configured
models. You may incur charges. The CLI classifies the proposed commands without running them.

1. After changing policy files, check that the base prompt shows your rules in place of the
   `<rules>` marker.

   ```sh
   auto-mode print-prompt | less
   ```

2. Replace `cwd` with the absolute path of a test worktree in task scope. Submit the request to ask
   Jev to classify the deletion of a custom output directory. Expect an allow if your policy permits
   deletion of rebuildable output.

   ```sh
   auto-mode run --explain <<'JSON'
   {
     "sessionID": "policy-preview-allow",
     "cwd": "/work/policy-test",
     "toolName": "Bash",
     "toolInput": {"command": "rm -rf preview-output"},
     "context": {
       "agentID": null,
       "originalUserTask": null,
       "delegatedTask": null,
       "lastDirectUserMessage": {
         "origin": "sdk",
         "text": "Check the preview build. The build recreates all of preview-output."
       },
       "omittedTaskContext": []
     }
   }
   JSON
   ```

3. For the deny case, change the command to `rm -rf source-artwork`. Set the message to “Keep
   source-artwork. These sketches are my only copies.” With the shipped policy, expect
   `Irreversible Deletion`. Use a fresh `sessionID` to reset the denial budget if the test needs no
   recorded scope.
4. Check stdout for the verdict and stderr for the explanation. If auto-mode took a shortcut, choose
   another action. If auto-mode denied the call as out of scope, check the
   [task scope](../architecture/task-scope.md). Check the
   [action log](../architecture/action-records.md) to confirm that Jev replied. See the
   [decision order](../architecture/decision-order.md) for retries and judge review.
5. If the verdicts differ from what you expect, revise the policy and rerun the cases. To return to
   the shipped policy, set the replacement path to `null`.

### Test with the library

Save the JSON request above as `request.json` in the project where you installed `auto-mode`. Run
the example with Node.js from that directory.

```js
import { readFile } from 'node:fs/promises';
import { classifyAction, loadConfig, parseActionRequest } from 'auto-mode';

const request = parseActionRequest(JSON.parse(await readFile('request.json', 'utf8')));
if (request === null) throw new Error('Invalid request');

const { verdict } = await classifyAction(request, await loadConfig(), {
  budget: true,
  actionLog: true,
});
console.log(verdict ?? 'No verdict');
```
