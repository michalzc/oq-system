# Triage Labels

The skills speak in terms of five canonical triage roles. This file maps those roles to the actual label strings used in
this repo's issue tracker.

| Label in mattpocock/skills | Label in our tracker | Meaning                                  |
| -------------------------- | -------------------- | ---------------------------------------- |
| `needs-triage`             | `needs-triage`       | Maintainer needs to evaluate this issue  |
| `needs-info`               | `needs-info`         | Waiting on reporter for more information |
| `ready-for-agent`          | `ready-for-agent`    | Fully specified, ready for an AFK agent  |
| `ready-for-human`          | `ready-for-human`    | Requires human implementation            |
| `wontfix`                  | `wontfix`            | Will not be actioned                     |

Labels are Backlog.md task labels (`backlog task edit OQ-N --add-label <label>`). An implemented ticket loses its
triage label and gets the status Done; its PR may still be open. A `wontfix` ticket keeps the label and is archived
(`backlog task archive OQ-N`).

When a skill mentions a role (e.g. "apply the AFK-ready triage label"), use the corresponding label string from this
table.

The category role is the task's type, not a label (`--type`): `bug` for a bug; `enhancement`, `feature` or `chore` (a
refactoring) for an enhancement.
