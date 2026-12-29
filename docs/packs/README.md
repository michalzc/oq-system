# Journal pack sources

Journal compendia are written as plain HTML here and turned into Foundry pack sources by `yarn build:docs`.
It is not part of the build: run it after editing the documentation and commit the regenerated `src/packs/`.

```
docs/packs/
  <pack>/                 # generated into src/packs/<pack>/ (the whole directory is replaced)
    <journal>/            # any directory containing journal.yml is a journal entry
      journal.yml
      <Page>.html         # page content
```

`journal.yml`:

```yaml
_id: 0gYOY3NnDcT8Fzpj # Foundry document id, keep it stable so @UUID links keep working
name: System Documentation
sort: 0 # optional, default 0
pages: # listed order is the page order
  - _id: UTjphPIpYI0hCNn0
    name: Actors
    file: Actors.html
    level: 1 # optional, page title level 1-3 (table of contents nesting), default 1
    showTitle: true # optional, default true
```

New journals and pages need an `_id`. Leave it out and `yarn build:docs` fails, suggesting a generated one to paste;
nothing is written until all metadata is valid.

Page HTML is wrapped at 120 columns, with each table cell on one line however long; `yarn build:docs` and
`yarn check:docs` fail on a longer line outside a cell. `yarn build:docs --wrap` wraps such lines first, with the rest
of their paragraph.

A table whose cells hold `@UUID` links takes `<table class="oq-coverage">` (`src/styles/journal/coverage.less`):
core content links break mid-word and don't wrap, so under the default layout the table spills past the page. The
class gives a fixed four-column layout (24%, 14%, 24%, the rest) with links wrapping between words.
