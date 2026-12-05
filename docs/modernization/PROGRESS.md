# Systems Atlas v2: progress

Update this file at the end of every batch or session: tick what is done, move the "Resume here" block,
and add a session log entry. `ROADMAP.md` holds the vision, the architecture, and the milestone list.

## Resume here

**State on 2026-12-05 (end of session 2):** React is the whole site. Scripts are TypeScript. Every
diagram renders interactively. A deploy workflow exists. Nothing is committed or pushed yet.

**Owner actions before go-live:**

1. Commit and push to `main` (only on the owner's word).
2. In GitHub: Settings → Pages → Build and deployment → Source: "GitHub Actions". Until then, pushes run
   the workflow's checks, but the deploy job fails because Pages still expects branch deploys.

**Next session, in order:**

1. Run the start-of-session check below.
2. M3: `Start here` for P99 latency and Concurrency (reuse `queue-lab`), then Tail latency (needs
   `fanout-tail`). Measure every caption number with the models first.
3. M2: build `fanout-tail` (fan-out amplifies tail latency; hedged requests) with a tested model.
4. M4: authored walkthrough order for diagrams where depth-first order reads oddly (for example, Latency's
   state diagram shows "reused connection" last). Proposal: optional `%% walk:` comment lines in the
   Mermaid source, which Mermaid ignores.
5. M7: JavaScript bundle is 443 KB (127 KB gzipped); split per route and lazy-load visuals and dagre.

**Start-of-session check:**

```bash
cd /Users/jishnukoottala/Documents/R2d2/Learn/principal_engineer_path && pnpm install && pnpm check
```

Then preview the `web` configuration in `.claude/launch.json` (serves `dist/` on port 4173; rebuild with
`pnpm build` after changes), or `web-dev` for hot reload on port 5173.

## Milestones

| ID | Milestone | Status |
| --- | --- | --- |
| M0 | Plan and foundation | Done |
| M1 | Reading parity | Done: catalog, lessons, systems list, traceability page, pre-rendering, canonical and Open Graph tags, sitemap, progress import and export |
| M2 | Visual kit | In progress: kit components, `LineChart`, queue and journey models, `queue-lab`, `request-journey`; `fanout-tail` and a shared animation-loop hook open |
| M3 | Term-first upgrade of the 10 written topics | 2 of 10 (Throughput, Latency) |
| M4 | Diagram conversion | Mostly done: all 50 diagrams render interactively from Mermaid source, none on the fallback; authored walkthrough order and more bespoke visuals open |
| M5 | Authoring system | In progress: `AUTHORING.md`, contract support for `Start here`, visual-name and diagram-syntax checks at build time, scripts in TypeScript; `scaffold-topic.ts` open |
| M6 | Deploy and cut-over | Code done: legacy site removed, `.github/workflows/deploy.yml` added. Waiting on the owner's push and Pages source switch |
| M7 | Quality pass | Not started |
| M8 | Resume curriculum generation in the new format | Not started |

## Topic upgrade tracker (M3 and M4)

| ID | Topic | Start here | Visual | Diagrams | Checked light, dark, 375 px |
| --- | --- | --- | --- | --- | --- |
| A001 | Functional and non-functional requirements | No | Planned: `requirements-map` | 5 of 5 interactive | Reading view only |
| A002 | Constraints, assumptions, and architecture drivers | No | Planned: `requirements-map` | 5 of 5 interactive | No |
| A003 | Workload characterization and traffic modeling | No | Planned: `traffic-shape` | 5 of 5 interactive | 375 px only |
| A004 | Back-of-the-envelope capacity estimation | No | Planned: `capacity-calc` | 5 of 5 interactive | Reading view only |
| A005 | Latency budgets and critical-path analysis | No | Planned: `latency-budget` | 5 of 5 interactive | No |
| A006 | Concurrency, utilization, saturation, and bottlenecks | No | Planned: `queue-lab` preset | 5 of 5 interactive | No |
| O090 | Latency | Yes | `request-journey`, 9-step tour | 5 of 5 interactive | Yes |
| O091 | Throughput | Yes | `queue-lab`, 9-step tour | 5 of 5 interactive | Yes |
| O092 | P99 latency | No | Planned: `queue-lab` preset, `fanout-tail` | 5 of 5 interactive | Reading view only |
| O093 | Tail latency | No | Planned: `fanout-tail` | 5 of 5 interactive | 375 px only |

## Known issues and open decisions

- **Deploy.** See "Owner actions" above. `CNAME` is copied into `dist/`; the custom domain itself is set
  in the Pages settings.
- **Spec divergence.** `SPEC.md` asks for no framework, no build step, and `.mjs` scripts. The owner asked
  for React and TypeScript on 2026-12-05. Readers still get static HTML without JavaScript. Record this
  in the final report.
- **Wide diagrams on phones.** Component diagrams with four or more side-by-side boxes are wider than a
  375 px screen even stacked, so they scroll inside their frame with a "scroll sideways" hint. Seen on
  Latency, Throughput, and Tail latency.
- **Diagram polish.** A group's label can touch an edge label that crosses its top border (for example,
  Latency's context diagram on a phone). Cosmetic.
- **Hidden preview pane.** A hidden Browser pane throttles `requestAnimationFrame`. Check animation with
  Step, or show the pane first.
- **Not checked:** screen-reader pass, keyboard-only pass, Safari, real devices, external links in this
  session, the deploy workflow itself (it runs only on GitHub). Planned for M7 and the first push.

## Session log

### 2026-12-05, session 1: plan and foundation (M0)

Done:

- Inspected the repository: 10 written topics, 17-section contract, 5 Mermaid diagrams each, a
  dependency-free Markdown renderer, and validators.
- Wrote `ROADMAP.md` (vision, goals, architecture, trade-offs, milestones, visual catalog) and this file.
- Scaffolded `web/`: React 19, TypeScript 7, Vite 8, Tailwind CSS 4, self-hosted Inter and JetBrains
  Mono. In-house router keeps legacy URLs. `scripts/prerender.mjs` writes static HTML for the catalog,
  the systems page, every written topic, and `404.html`, with page data embedded for hydration.
- `scripts/export-content.mjs` turns every `content.md` into JSON, reusing the legacy renderer for prose
  and emitting structured blocks for quiz, questions, failures, challenges, diagrams, terms, hooks, and
  visuals. It refuses unregistered visual names.
- Simulation engine `web/src/sim/queue.ts` (G/G/c/K with timeouts, retries, and dropping expired work).
  Nine tests check it against M/M/1, M/D/1 (Pollaczek-Khinchine), Erlang C, and Little's Law, plus
  overload behavior. The Little's Law test caught an event-ordering bug in time-in-system accounting,
  which was fixed.
- Visual kit and the `queue-lab` visual: slow-motion animation with a phone layout, six telemetry
  cards from offline runs, latency versus utilization curve, live queue chart, guided tour, controls.
  Starts paused for `prefers-reduced-motion` and pauses off screen.
- Lesson page: header with metadata pills, sticky three-layer stepper with scroll spy, section sheet on
  phones and a rail on wide screens, layer banners, collapsible failure cards, quiz with feedback,
  interview questions by level, copyable examples, lazy Mermaid themed for light and dark.
- Catalog: search (press `/`), filters by domain, level, progress, and written status, progress stats,
  continue link, export, import, and reset. Uses the legacy storage key, so existing progress carries over.
- Throughput (O091) gained `Start here`: plain-language hook, 8 terms, and a 9-step `queue-lab` tour.
  Every caption number was measured with the engine first (scratch script output: p99 114 to 314 ms,
  median 51 to 176 ms, goodput 0 with timeouts, about 184 attempts per second with retries).
- Legacy site: the renderer and contract accept `Start here`, `:::hook`, `:::terms`, and `:::viz`
  (optional until M3 ends). `validate-links.mjs` skips `web/` and `docs/`. Legacy validators pass.

Verified: `pnpm test` (9 passed), `tsc`, `pnpm build`, legacy `validate-manifest` and `validate-links`.
In the browser: catalog and Throughput in light and dark at 1280 px; Throughput, Latency, Tail latency,
P99 latency, Capacity estimation, and Requirements at 375 px with no horizontal overflow; all 5 diagrams
render on a sampled page; no console errors; pre-rendered HTML contains the full lesson. Fixed during
checks: a layer-bar overflow on phones, cramped visual at 1024 px, noisy p99 curve near saturation.

Not verified: animation smoothness with the pane visible, screen readers, Safari, `validate-examples`
(examples were not touched), external links.

### 2026-12-05, session 2: React becomes the whole site; interactive diagrams

Done:

- Moved the app from `web/` to the repository root and deleted the legacy generated site (root
  `index.html`, `traceability.html`, `404.html`, `assets/`, `systems-dissect/index.html`, and the 10
  `topics/*/index.html`). The pinned Mermaid build moved to `public/vendor/`.
- Ported every `.mjs` script to TypeScript, run directly by Node: `build.ts` (now writes READMEs, diagram
  sources, and exercises, then exports content), `export-content.ts`, `finish-batch.ts` (runs `pnpm
  build`), `init-manifest.ts`, `scaffold-example.ts`, `validate-manifest.ts`, `validate-examples.ts`,
  `validate-links.ts` (now checks the built `dist/`), `lib/catalog.ts`, `lib/contract.ts`,
  `lib/markdown.ts`, `lib/render.ts`, `lib/layers.ts`, new `lib/manifest.ts`, `site/prerender.ts`,
  `site/serve.ts`. Removed `lib/layout.mjs` and `serve.mjs`. Generated exercises and diagram sources are
  byte-identical to before; READMEs now link to the live lesson.
- Added the traceability page, canonical and Open Graph tags, `sitemap.xml`, and `robots.txt`.
- Added `.github/workflows/deploy.yml` (type check, tests, build, validators on every pull request;
  deploy on push to `main`) and pinned pnpm 11.2.2 in `package.json`.
- Built the interactive diagram system in `src/diagrams/`: a parser for the Mermaid subset the curriculum
  uses, dagre layout, and an SVG renderer with step-by-step walkthroughs (path lights up, a token travels
  the current edge, the rest dims), loop detection, hover and focus highlighting, keyboard steps, a
  phone layout, and sequence diagrams as timelines. Tests parse and lay out all 50 diagrams in both
  layouts; none needs the Mermaid fallback.
- Built `request-journey` and its model `src/sim/journey.ts`, using the Latency lesson's own formulas.
  Eight tests reproduce the lesson's worked examples (78.4 ms round trip for 5,600 km, 235 ms first byte
  on a new connection, 45 ms M/D/1 wait, 80 ms for 1 MB at 100 Mbit/s, about 220 ms Sydney to Virginia).
- Latency (O090) gained `Start here`: hook, 8 terms, and a 9-step `request-journey` tour. Every caption
  number was measured with the model first.

Verified: `pnpm typecheck` (app and scripts), 72 unit tests, `pnpm build`, `validate-manifest.ts`,
`validate-links.ts` on 14 built pages, `pnpm install --frozen-lockfile`. In the browser: Latency's state,
sequence, and context diagrams stepping through their walkthroughs; `request-journey` stepping to the
deadline; the failure-path loop (retry storm) detected and captioned in light theme; no page overflow at 375 px on Latency, Throughput, Tail latency, and Workload characterization.

Not verified: the GitHub Actions run, screen readers, Safari.
