# Apply effect conflict review

After step 3 of [the skill](../SKILL.md), use the GM tab in `oq-dev`. Read [tools/qa-apply-effect.js](../../../../tools/qa-apply-effect.js)
and pass the entire file as the `function` argument of Chrome DevTools `evaluate_script` with that tab's `pageId`.
This works even when the browser server cannot read the checkout through `sourcePath`.

Expect five entries in `passed`. The script opens two synthetic cards in one GM session to simulate a new duplicate,
keeps Protection at 4 AP, edits a marked effect's duration during review, ends Fanaticism and checks its receipt,
then replaces Protection after an unrelated removal and checks for 5 AP. It posts nothing to chat and closes its
dialogs and deletes its temporary actor on success or failure. Check separate clients manually for permission changes.
