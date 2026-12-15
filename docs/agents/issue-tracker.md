# Issue tracker: Local Markdown

Issues and specs for this repo live as markdown files in `.scratch/`.

## Conventions

- One feature per directory: `.scratch/<feature-slug>/`
- The spec is `.scratch/<feature-slug>/spec.md`
- Implementation issues are one file per ticket at `.scratch/<feature-slug>/issues/<NN>-<slug>.md`, numbered from `01`, never a single combined tickets file
- Triage state is recorded as a `**Status:**` line near the top of each implementation ticket (see `triage-labels.md` for the role strings); `**Status:** resolved` marks one implemented
- Comments and conversation history append to the bottom of the file under a `## Comments` heading
- When two tickets claim the same deliverable, the ticket whose checkbox names it owns it; read the other ticket's
  broader wording as excluding it, and say so in its `## Comments`

## When a skill says "publish to the issue tracker"

Create a new file under `.scratch/<feature-slug>/` (creating the directory if needed).

## When a skill says "fetch the relevant ticket"

Read the file at the referenced path. The user will normally pass the path or the issue number directly. When its
effort has a `roadmap.md`, first tick Merged there for every chunk whose PR has merged into `master`
(`git log --merges master`), and commit that with the ticket's work.
Specs run to 60 KB or more: list their headings (`grep -n '^#'`) and read the sections the ticket names.

## Wayfinding operations

Used by `/wayfinder`. The **map** is a file with one **child** file per ticket. Map tickets record decisions, not
work to implement; the effort's `roadmap.md` lists the implementation tickets, in `.scratch/<track>/issues/`.

- **Map**: `.scratch/<effort>/map.md` (the Notes / Decisions-so-far / Fog body).
- **Child ticket**: `.scratch/<effort>/issues/NN-<slug>.md`, numbered from `01`, with the question in the body. A `Type:` line records the ticket type (`research`/`prototype`/`grilling`/`task`); a `Status:` line records `claimed`/`resolved`.
- **Blocking**: a `Blocked by: NN, NN` line near the top. A ticket is unblocked when every file it lists is `resolved`.
- **Frontier**: scan `.scratch/<effort>/issues/` for files that are open, unblocked, and unclaimed; first by number wins.
- **Claim**: set `Status: claimed` and save before any work.
- **Resolve**: append the answer under an `## Answer` heading, set `Status: resolved`, then append a context pointer (gist + link) to the map's Decisions-so-far in `map.md`.
