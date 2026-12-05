# Systems Atlas

Master system design from first principles to production.

Systems Atlas is an interactive curriculum that takes senior, staff, and principal engineers from
foundational mental models to principal-level architectural judgment. It is a React site, pre-rendered
to static HTML and hosted on GitHub Pages at https://sd.kootskreate.com/.

## Purpose and audience

The curriculum prepares readers to design large production systems, quantify capacity and
reliability, reason about distributed guarantees, diagnose failures, defend trade-offs, lead
architecture reviews, and handle principal-level design interviews. It teaches mechanisms,
operations, and judgment rather than definitions.

## Current status

Generation is incremental. `generation-state.json` and `curriculum-manifest.json` hold the exact
status, and the catalog page shows which items are written. Unwritten items appear without a link,
so the site never contains placeholder pages or broken links.

The site is midway through a modernization: `docs/modernization/ROADMAP.md` has the plan, and
`docs/modernization/PROGRESS.md` has the status and where to resume.

## Curriculum structure

- 326 canonical topics in 15 domains: 111 original topics (`O001` to `O111`) and 215 additional
  topics (`A001` to `A215`). The traceability page maps each one to its page.
- 32 system dissections (`S01` to `S32`), plus a cross-cutting patterns page.

Each topic opens with `Start here` (a plain-language hook, the key terms, and an interactive visual),
then 17 content sections in three layers: intuition (orientation, production scenario, mental model),
mechanism (foundations, mechanism, architecture, trade-offs, capacity planning), and principal judgment
(failure modes, security, observability, implementation, terminal lab, challenges, standards and trends,
interview preparation, and review). Topics written before the modernization gain `Start here` as they
are upgraded.

## Repository structure

```text
src/                       React app (TypeScript)
  pages/                   Catalog, lesson, systems, and traceability pages
  components/blocks/       Lesson blocks: prose, terms, quiz, questions, failures, challenges
  diagrams/                Mermaid-subset parser, layout, and interactive diagram renderer
  viz/                     Interactive visuals and their shared kit; registry.ts lists them
  sim/                     Tested models behind the visuals
scripts/                   Content, build, and validation scripts (TypeScript, run by Node)
  site/                    Pre-rendering and a local server for dist/
topics/<slug>/
  content.md               Authored source of the lesson
  README.md                Generated from content.md
  diagrams/*.mmd           Generated Mermaid sources
  exercises/*.md           Generated challenges and solutions
  examples/<language>/     Hand-written runnable examples
public/vendor/             Pinned Mermaid build, used only as a fallback
docs/modernization/        Roadmap, progress, and authoring guide
curriculum-manifest.json   Source of truth for topics and systems
generation-state.json      Resumable generation state
.github/workflows/         Build, check, and deploy
```

## Build and browse locally

Requires Node.js 23.6 or later and pnpm.

```bash
pnpm install
```

```bash
pnpm build && pnpm preview
```

`pnpm preview` serves `dist/` at http://localhost:4173/ the way GitHub Pages does. For hot reload while
editing the app, run `pnpm dev`. `pnpm check` runs everything CI runs: type checks, unit tests, the
build, and both validators.

## Progress tracking

Progress and the theme live under one `localStorage` key,
`principal-system-design-curriculum:v1`, and are keyed by stable manifest IDs rather than titles or
URLs, so progress saved on the earlier version of the site carries over. Use the catalog's export and
import controls to move it between browsers. Every page is pre-rendered, so lessons read without
JavaScript; search, progress, visuals, and diagram walkthroughs need it.

## Deploy

`.github/workflows/deploy.yml` builds and checks every pull request, and deploys every push to `main`
to GitHub Pages. One-time setup: in the repository's Settings, under Pages, set the source to "GitHub
Actions". The custom domain stays configured there, and `CNAME` is also copied into the build.

## Add a topic

1. Add a line to the right domain in `scripts/lib/catalog.ts`. Never reuse or renumber an ID.
2. Run `node scripts/init-manifest.ts`, which preserves existing statuses.
3. Follow "Write or regenerate a topic" below.

## Write or regenerate a topic

1. Run `node scripts/scaffold-example.ts <slug> [--express] [--fastapi]` for new example config.
2. Write `topics/<slug>/content.md` and the example sources. `scripts/lib/contract.ts` defines the
   required sections, `scripts/lib/markdown.ts` defines the `:::` blocks, and
   `docs/modernization/AUTHORING.md` explains the `Start here` opening and the visuals.
3. Run `node scripts/finish-batch.ts <ID>`. An entry becomes `complete` only if its content
   contract, sources, examples, and links all pass.

To change only the prose of a finished topic, edit `content.md` and run `pnpm build`.

## Resume interrupted generation

Read `nextItems` in `generation-state.json`, write those topics, and run
`node scripts/finish-batch.ts <IDs>`. Completed content is not regenerated.

## Validate

```bash
node scripts/validate-manifest.ts
```

```bash
pnpm build && node scripts/validate-links.ts
```

```bash
node scripts/validate-examples.ts
```

Add `--final` to `validate-manifest.ts` to fail while anything is unwritten, and `--external` to
`validate-links.ts` to fetch the links in every written lesson. A link refusing automated clients (401,
403, or 429) is listed for a manual check rather than being treated as verified.

## Language toolchains

| Language | Toolchain |
| --- | --- |
| TypeScript | Node.js 23.6+ (runs TypeScript directly) and pnpm |
| Python | Python 3.12+ and uv |
| Go | Go 1.23+, plus `protoc` for gRPC examples |
| Rust | Rust with the 2024 edition (1.85+) and Cargo, plus `protoc` for tonic examples |

A missing toolchain makes `validate-examples.ts` report `not-executed`, never `passed`.

## Diagrams and libraries

Diagrams are written in Mermaid syntax in `content.md`. The site parses them (`src/diagrams/parse.ts`),
lays them out with dagre (`@dagrejs/dagre`, MIT), and draws them as interactive SVG with step-by-step
walkthroughs. Diagrams the parser does not support fall back to Mermaid 11.12.0, pinned at
`public/vendor/mermaid.min.js` (MIT; license beside it), loaded only when needed. Visuals are React and
SVG with no chart library. Fonts are Inter and JetBrains Mono, self-hosted. Nothing loads from a CDN.

## Educational limitations

Examples teach one idea each and leave out production concerns, and each lesson lists what they omit.
Capacity figures are worked examples built on stated assumptions, not benchmarks. Visuals run stated
models, not real systems. Company names describe a class of system, and nothing here claims to
reproduce a private architecture. Standards and trends can change, so check each topic's last-reviewed
date.
