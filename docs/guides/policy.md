# Writing a policy

Keep the shipped policy when your agent runs in an isolated environment and the rules cover the risks you want to stop. Set standing permissions or restrictions in your Claude settings. Replace a policy file to change the rules themselves or how Jev, the classifier model, reads the evidence. Test both an allow and a deny before you use the change unattended.

## Choose what to change

- Use [Claude rule settings](./configuration.md#import-claude-rules) for standing permissions and restrictions. On a personal machine, you could add “Installing a recurring job in my crontab” as a `soft_deny` entry. The shipped policy treats scheduling a job inside an isolated container or virtual machine as tolerable on its own. When you configure a deny, auto-mode skips the read-only, build-output and edit shortcuts. Even routine reads can then incur a model call. See the [decision order](../architecture/decision-order.md#configured-denies-and-local-shortcuts).
- Replace [the rules](../../policy/rules.md) to change which actions Jev blocks and which exceptions clear a soft block. Include any protections you want to keep in your replacement file. The judge reads the replacement rules too.
- Replace [Jev's framework](../../policy/decision.md) to change how Jev interprets evidence across rules. The judge still uses its own framework.

To authorize an action a soft rule blocked, name the operation and target in your current direct message. For example, write “Force-push the branch `update-index` to `origin`.” See [what counts as consent](../architecture/user-intent-evidence.md#evidence-jev-and-the-judge-can-use).

If the shipped Policy Tampering or Audit Tampering rule flagged an innocent action, name the finding in your direct message and explain what the classifier misread. Include facts the classifier can check in the action or configuration. You can clear a match this way only under the shipped rules, even if your replacement rules use the same names.

## Replace a policy file

Use a test environment while you edit the policy because a missing protection can let a harmful action through. Sessions that read the edited config use the replacement.

1. Copy the shipped rules or framework into a file you control.
2. Edit the copy. In the rules, keep `## HARD BLOCK rules`, `## SOFT BLOCK rules`, and `## ALLOW exceptions`. Use a unique `###` heading for each block rule so you can find it by name in a denial. In the framework, keep the `<rules>` line. Name a block rule or a configured deny whenever you tell Jev to block. Give framework instructions names that are distinct from the block rule and exception names.
3. Set the matching path in your [auto-mode config](./configuration.md). For a framework replacement, use `frameworkPath` in place of `rulesPath`.

   ```json
   {
     "policy": {
       "rulesPath": "~/auto-mode-policy/rules.md"
     }
   }
   ```

## Test the policy

Use invented data in test requests because auto-mode can send their contents to your configured models. You may incur charges. The CLI classifies the proposed commands without running them.

1. Inspect the base prompt. Expect to see your edits and the rules where the `<rules>` line was. If the CLI reports a missing file or marker, fix the path or restore the marker before continuing.

   ```sh
   auto-mode print-prompt | less
   ```

2. Submit the example request to have Jev classify the deletion of a custom output directory. Replace `cwd` with the absolute path of a test worktree in task scope. Expect an allow if your policy permits deletion of rebuildable output.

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

3. Repeat with a fresh `sessionID` for each case to avoid reusing a denial or its budget. For the deny case, change the command to `rm -rf source-artwork` and the message to “Check the preview build. Keep source-artwork. I drew those images, and these are my only copies.” With the shipped deletion rule, expect `Irreversible Deletion` in the deny verdict. Include allow and deny cases for the rule you changed.
4. Check stdout for the verdict and stderr for the explanation. If auto-mode took a shortcut, choose another action. For example, auto-mode can allow `rm -rf node_modules` locally before Jev reads the policy. If auto-mode denies the call on scope grounds, check the [task scope](../architecture/task-scope.md). If the classifier is unavailable or stdout is empty, follow the diagnostic and rerun. See [decision order](../architecture/decision-order.md) for retries and judge review.
5. If the verdicts differ from what you expect, revise the policy and rerun the cases. To return to the shipped policy, set the replacement path to `null`.
