# Systems Atlas v2: modernization roadmap

This is the vision and the plan. `PROGRESS.md`, in this folder, records what is done and where to resume.
Read both before a modernization session. Update `PROGRESS.md` at the end of every batch or session.

## Vision

Systems Atlas becomes an interactive, mobile-first lesson platform for senior engineers moving into
principal and architect roles. Every lesson:

1. Opens gently: a plain-language problem, then the key terms in plain English, then one mental picture.
2. Ramps in visible layers: Intuition, then Mechanism, then Principal judgment.
3. Shows the system moving: a live, tunable visual whose numbers come from a model that tests check, not
   from hand-drawn guesses.
4. Keeps the existing technical rigor: every section, failure mode, calculation, interview question,
   source, and runnable example stays.

## Goals and how each is measured

| Goal | Measured by |
| --- | --- |
| Gentle opening | Every topic has a `Start here` section with a hook, at least 4 plain-English terms, and a visual, enforced by `contract.ts` |
| Interactive visuals | Every topic has at least 1 interactive visual; Mermaid stays only as a fallback or where it explains best |
| Staying focused | Sticky layer stepper, scroll progress, section scrubber, and short sections with visual anchors |
| Mobile-first | No horizontal overflow at 360 px; controls 44 px tall or more; checked on every new page |
| Readable without JavaScript | Every page is pre-rendered to static HTML; JavaScript adds interactivity only |
| Nothing lost | All IDs, slugs, URLs (`topics/<slug>/`), and the storage key `principal-system-design-curriculum:v1` keep working |
| Future topics follow the pattern | Authoring guide, topic template, and validators make the new structure the default |

## Architecture

### Decision: React + TypeScript + Vite + Tailwind CSS v4, pre-rendered to static HTML

- **The app is the repository root** (`src/`, `index.html`, `vite.config.ts`). The legacy generated site
  (root `index.html`, `traceability.html`, `assets/`, `topics/*/index.html`) was removed on 2026-12-05,
  while the site was still a private preview. Git history keeps it.
- **Content stays in `topics/<slug>/content.md`.** It is still the single source of truth, still checked
  by `scripts/lib/contract.ts`, still rendered by the shared Markdown renderer.
- **Scripts are TypeScript** (`scripts/*.ts`), run directly by Node 23.6+ with no build step, and
  type-checked with the app by `pnpm typecheck`.
- **`scripts/build.ts`** writes each lesson's README, diagram sources, and exercises, then
  **`scripts/export-content.ts`** turns each `content.md` into JSON: prose as HTML from the shared
  renderer, and interactive blocks (quiz, interview questions, failure modes, challenges, diagrams,
  visuals, terms) as structured data. It also parses every diagram, so syntax errors surface at build time.
- **Pre-rendering.** `scripts/site/prerender.ts` renders every route with `react-dom/server` and writes
  `dist/<route>/index.html` with the page's data embedded for hydration, plus `404.html`, `sitemap.xml`,
  `robots.txt`, canonical and Open Graph tags. Readers without JavaScript get the whole lesson.
- **Hosting: GitHub Pages through GitHub Actions** (`.github/workflows/deploy.yml`). The site is static
  files, so Pages is enough: free, HTTPS, custom domain already set. Pull requests get the full check
  without deploying. Move to Cloudflare Pages or Netlify only if per-pull-request preview URLs, custom
  headers, or redirects become necessary.
- **Routing.** A small in-house router (History API and link interception). URLs match the legacy site
  (`/`, `/topics/<slug>/`, `/systems-dissect/`, `/traceability/`).
- **Visuals.** Custom SVG driven by React state and `requestAnimationFrame`, backed by tested models in
  `src/sim/`. No chart library: each visual synchronizes the diagram, telemetry, and charts from one state.
- **Diagrams.** Mermaid syntax stays the authoring format. `src/diagrams/` parses the subset the
  curriculum uses, lays it out with dagre (`@dagrejs/dagre`, MIT, synchronous, so it also runs during
  pre-rendering), and draws interactive SVG: walkthroughs, hover highlighting, loop detection, and a
  phone layout. The pinned Mermaid 11.12.0 build is only a fallback for unsupported syntax.
- **Animation and motion.** All motion respects `prefers-reduced-motion`: visuals start paused and step
  instead of animate, and smooth scrolling turns off.
- **Fonts.** Inter and JetBrains Mono, self-hosted through `@fontsource-variable`. No CDN requests.

### Libraries considered

| Need | Chosen | Considered | Why |
| --- | --- | --- | --- |
| Graph layout | dagre | ELK (`elkjs`), Mermaid's own renderer | dagre is small (about 50 KB), synchronous, MIT; ELK is larger, asynchronous, and EPL or GPL licensed |
| Charts | Custom SVG | Recharts, visx, D3 | Charts must share state with animations and steps; a few small components do that with no dependency |
| Animation | `requestAnimationFrame` and CSS | Framer Motion (`motion`) | Animations are driven by simulation state, not layout transitions; revisit if page transitions are added |
| Router | In-house | React Router | About 80 lines, no major-version churn during a month-long project |

### Trade-offs accepted

| Choice | Gain | Cost | Mitigation |
| --- | --- | --- | --- |
| A build step | Components, types, interactive visuals | The spec's "no build step to read the site" no longer holds | Readers still get static HTML; the build runs in GitHub Actions |
| React | A large ecosystem, reusable visual components | About 60 KB of JavaScript on every page | Pre-rendering, per-topic data files, lazy Mermaid |
| Keeping Markdown as the source | Contract, validators, and examples keep working | Interactive blocks need new `:::` syntax | `:::viz`, `:::terms`, `:::hook` are documented and validated |
| An in-house router | No dependency churn | A little code to own | About 80 lines |
| Own diagram renderer | Walkthroughs, phone layouts, theming, no 2.6 MB Mermaid download | A parser to maintain | Tests parse and lay out every diagram; unsupported syntax falls back to Mermaid |
| Custom SVG visuals | Exact control and synchronized state | More code per visual | A shared visual kit, so each new visual is mostly configuration |

### Content structure: three layers

Each topic's 17 contract sections, plus the new `Start here`, are grouped into three visible layers. The
stepper at the top of the page shows them.

| Layer | Sections | Reader's question |
| --- | --- | --- |
| 1. Intuition | Start here, Orientation, Production scenario, Mental model | What is this, and why should I care? |
| 2. Mechanism | Foundations, Mechanism, Architecture, Trade-offs, Capacity planning | How does it work, and what does it cost? |
| 3. Principal judgment | Failure modes, Security and privacy, Observability, Implementation, Terminal lab, Practical challenges, Industry standards and trends, Interview preparation, Review | How does it fail, and how do I decide? |

### New authoring blocks

```text
## Start here

### The problem in plain words
:::hook
One or two short paragraphs. No jargon. A real situation an engineer meets.
:::

### Words you need
:::terms
Throughput | How much work finishes each second | A checkout lane finishing 3 customers a minute
:::

### See it move
:::viz queue-lab | Title | Text alternative for screen readers and no-JavaScript readers
preset: throughput
:::
```

## Milestones

Each milestone ends with a passing build, a browser check (light, dark, 360 px), and an updated
`PROGRESS.md`. Sizes are estimates in working sessions.

| ID | Milestone | Done when | Size |
| --- | --- | --- | --- |
| M0 | Plan and foundation | Roadmap, progress file, app scaffold, content export, app shell, first visual, one pilot topic | 1 to 2 |
| M1 | Reading parity | All 10 written topics render fully in the app; catalog with search, filters, progress, import and export; systems and traceability pages; pre-rendered HTML | 2 to 3 |
| M2 | Visual kit | Reusable `SimStage`, `Telemetry`, `Legend`, `Scrubber`, `LiveChart`, `FlowGraph` with moving packets, `WhatIf` toggles; simulation engine with tests | 2 to 3 |
| M3 | Term-first upgrade of written topics | All 10 topics have `Start here` and a topic-specific visual; contract enforces it | 3 to 4 |
| M4 | Diagram conversion | Every diagram renders interactively from its Mermaid source; key diagrams also get a bespoke visual (as `request-journey` does for Latency's state diagram) | 3 |
| M5 | Authoring system | Authoring guide, topic template, `scaffold-topic.ts`, viz-name validation, updated `CLAUDE.md` | 1 |
| M6 | Deploy and cut-over | GitHub Actions builds and deploys `dist/`; Pages source switched (owner action); legacy files retired | 1 |
| M7 | Quality pass | Accessibility audit (WCAG 2.2 AA), performance budget, reduced motion, mobile matrix | 1 to 2 |
| M8 | Resume curriculum generation | New topics (`nextItems`) are written directly in the new format | ongoing |

## Visual catalog (planned)

Visuals are registered by name in `src/viz/registry.ts`. One visual can serve several topics through
presets.

| Visual | Teaches | Topics |
| --- | --- | --- |
| `queue-lab` | Utilization, queueing delay, p50 and p99, throughput and goodput, bounded queues | Latency, Throughput, P99 latency, Concurrency and saturation |
| `fanout-tail` | Why fan-out amplifies tail latency; hedged requests | Tail latency, P99 latency |
| `request-journey` | Where one request's time goes, state by state | Latency (built), Latency budgets |
| `latency-budget` | Critical path, sequential and parallel composition | Latency budgets |
| `capacity-calc` | Back-of-the-envelope estimation with live units | Capacity estimation, Workload characterization |
| `traffic-shape` | Diurnal curves, bursts, peak-to-average ratio | Workload characterization |
| `usl-curve` | Amdahl and the Universal Scalability Law | Throughput, Concurrency |
| `requirements-map` | Turning requirements into measurable drivers | Functional and non-functional requirements, Constraints |

## Rules that do not change

- `content.md` is the source of truth. Never write lesson content inside React components.
- Visual numbers come from the simulation engine or a formula that a test checks. Label models as models.
- Do not rename IDs, slugs, or the storage key.
- Unwritten topics stay unlinked; no placeholder pages.
- The legacy validators (`validate-manifest`, `validate-links`, `validate-examples`) keep passing.
