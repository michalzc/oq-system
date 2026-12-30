# Issue tracker: Backlog.md

Issues and specs live in `backlog/` and are read and changed only through the `backlog` CLI; never edit those files by
hand. Start with `backlog agent-instructions`; `backlog <command> --help` lists the options. The repo is also a project
of the shared workspace in `../foundry-projects-workspace`. For `Workspace .::doc-N` references, run from this repo:
`(cd ../foundry-projects-workspace && backlog doc view doc-N --project .)`. Run all other commands from this repo, so
IDs such as `OQ-30` mean this project's.

The tracker used to be `.scratch/`. Its tickets, specs and evidence were imported on 2026-12-25; git history has the
original files.

## Conventions

- **Feature**: one milestone (`backlog milestone list`). A single stand-alone ticket needs none.
- **Spec**: a doc under `backlog/docs/<feature-slug>/` with the label `spec`, named in the milestone's description and
  linked from every ticket (`--doc doc-N`).
- **Ticket**: one task per ticket, titled `<track> <NN>: <outcome>` with `NN` counting from `01` in its feature. Specs
  and tickets cite each other by that name ("application 06"; a bare "06" means the same feature). Find its ID with
  `ls backlog/tasks | grep -- '- application-06-'` (`--search` is fuzzy and lists its neighbours too).
- **Blocking**: native dependencies (`--dep`, `--add-dep`). A ticket is unblocked when every dependency is Done.
  "Dependency notes" in a description only explain the reasons.
- **Acceptance criteria fit the dependency closure**: every criterion must be satisfiable by the ticket and the
  tickets it depends on. If a criterion names a capability another ticket delivers, add that dependency or narrow
  the criterion and explain the constraint in a comment.
- **Sequencing**: when open tickets edit the same files or rely on each other's shared seam, record the dependency,
  across chunks too, so the task graph does not present them as parallel-ready. A refactoring ticket blocks every open
  ticket that extends the module it moves.
- **Blocked by another project**: a ticket whose `## Blocked by` section names another project's task gets
  `ready-for-agent` only once that task is Done and merged. Until then it has no triage label: skip it in triage,
  because it is blocked, not untriaged.
- **Chunk**: the tickets that ship in one PR share a `chunk:<name>` label
  (`backlog task list --labels chunk:Fx6a`). A ticket with two shipped with whichever chunk lands second.
- **Status**: To Do, In Progress, Done. Done means implemented; its PR may still be open. Triage state is a label (see
  `triage-labels.md`).
- **Comments** go on the task (`--comment`): implementation notes, manual QA and review results.
- **Decisions**: domain decisions stay in `docs/adr/` (see `domain.md`), not in `backlog decision`.
- When two tickets claim the same deliverable, the ticket whose acceptance criterion names it owns it; read the other
  ticket's broader wording as excluding it, and say so in a comment there.

## When a skill says "publish to the issue tracker"

- Spec: `backlog doc create "<title>" -p <feature-slug> -l spec --content "$(cat FILE)"`, then
  `backlog milestone add "<feature>" -d "Spec: doc-N"`.
- Ticket: `backlog task create "<track> <NN>: <outcome>" -m <milestone> --doc <spec> -l <triage label>` with `-d` for
  the description, one `--ac` per criterion (a single line each) and `--dep` for its blockers. Create blockers first.

Before publishing a ticket that changes behaviour, search `docs/packs/` for the current behaviour. If a page describes
it, say in the ticket that it reverses that rule and add a criterion naming the page.

Single-quote text that contains backticks, or pass it from a file with `"$(cat FILE)"`.

## When a skill says "fetch the relevant ticket"

`yarn -s ticket OQ-N`, then the linked spec. Specs run to 60 KB or more: list the headings
(`backlog doc view doc-N | grep -n '^#'`) and read the sections the ticket names.

`yarn -s ticket OQ-N` prints a ticket without its dependency graph, which can be about half of the output; use
`backlog task view OQ-N` when you need the graph.

- What can start now: `backlog task list --ready`; order and blockers: `backlog task flow -m <milestone>`.
- Claim: `backlog task edit OQ-N -s "In Progress" -a @<name>`, before any work.
- A known limit the work leaves behind gets its own ticket (`needs-triage`) before this one is Done; name it in a
  comment.
- Finish: check each criterion with `--check-ac`, remove the triage label, set `-s Done`. Commit the `backlog/` changes
  with the ticket's work.

## Wayfinding operations

Used by `/wayfinder`. Map tickets record decisions, not work to implement.

- **Map**: a doc labelled `wayfinder:map` (Notes / Decisions-so-far / Fog), named in the effort's milestone.
- **Child ticket**: a task in that milestone, linked to the map with `--doc`, with the question in the description and a
  `wayfinder:<type>` label (`research`/`prototype`/`grilling`/`task`).
- **Frontier**: `backlog task list --ready -m <milestone> --unassigned`; lowest number wins.
- **Claim**: as above.
- **Resolve**: `backlog task edit OQ-N -s Done --final-summary "<answer>"`, then add a context pointer (gist and task
  ID) to the map's Decisions-so-far with `backlog doc edit`.
