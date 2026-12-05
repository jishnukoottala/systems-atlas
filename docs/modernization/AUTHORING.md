# Authoring guide for v2 lessons

How to write or upgrade a topic so it opens gently, ramps in layers, and shows the system moving.
The content contract in `scripts/lib/contract.mjs` still applies in full; this guide adds the opening and
the visuals. `CLAUDE.md` has the batch workflow.

## Lesson shape

```text
## Start here                    Layer 1: Intuition
### The problem in plain words   :::hook, no jargon
### Words you need               :::terms, 4 to 10 terms
### See it move                  :::viz, then one paragraph on what the model assumes
## Orientation                   (existing contract sections follow unchanged)
...
## Foundations                   Layer 2: Mechanism
...
## Failure modes                 Layer 3: Principal judgment
...
```

The app groups sections into layers by title (`scripts/lib/layers.mjs`). Do not add layer headings yourself.

## The opening, step by step

1. **Hook.** One everyday situation where the problem shows up, in one or two short paragraphs. No
   acronyms, no terms that "Words you need" has not defined yet. End by saying what the lesson will teach.
   A good hook could be read aloud to a new graduate.
2. **Terms.** One line per term: `Term | plain meaning | concrete picture`. The meaning says what the
   term *represents*, not its formal definition (that stays in Orientation and Foundations). The
   picture ties it to the hook. Order terms so each one uses only earlier ones.
3. **Visual.** One `:::viz` with a guided tour. Each step changes one thing and its caption says what to
   notice, with numbers.
4. **Bridge paragraph.** Say what the model assumes and where each idea from the tour returns later in
   the lesson.

Never remove or water down the existing sections; the opening is added in front of them.

## Visual syntax

```text
:::viz queue-lab | Title | Text alternative: what the visual shows and what changes in the tour
service: 20
workers: 1
rate: 15
slo: 100
step: Label | key=value, key=value | Caption in Markdown. No vertical bar inside the caption.
:::
```

- Lines before the steps set the base configuration. Each step applies its `key=value` pairs on top of
  the base configuration, not on top of the previous step, so restate every key a step needs.
- The title and text alternative may not contain `|`.
- The exporter fails if the visual is not listed in `src/viz/names.json`.

### `queue-lab` keys

| Key | Meaning | Values |
| --- | --- | --- |
| `rate` | Offered load, requests per second | number |
| `service` | Mean service time, ms | number |
| `workers` | Parallel workers | 1 to 8 |
| `queue` | Maximum waiting requests | number, or `none` |
| `timeout` | Client timeout, ms | number, or `off` |
| `retries` | Retries after a timeout or rejection | 0 to 3 |
| `drop` | Server skips requests whose client left | `on`, `off` |
| `dist` | Service-time distribution | `exp`, `fixed`, `lognormal` |
| `cv` | Coefficient of variation for `lognormal` | number |
| `slo` | Latency above which responses are drawn as slow, ms | number, default 5 × service |
| `knobs` | Controls shown in "Try it yourself" | comma list of `rate, workers, queue, timeout, retries, drop, dist` |

### `request-journey` keys

| Key | Meaning | Values |
| --- | --- | --- |
| `km` | One-way distance, km | number; the controls offer 50, 1,500, 4,000, 5,600, 15,700 |
| `route` | Route factor over the great-circle distance | number, default 1.4 |
| `reuse` | Connection already open | `on`, `off` |
| `calls` | Calls made one after another | 1 to 10 |
| `util` | Server utilization | 0 to 0.99 |
| `service` | Server work per call, ms | number |
| `random` | Random service times (M/M/1) rather than fixed (M/D/1) | `on`, `off`, default `on` |
| `deps`, `dep` | Downstream calls per request, and ms each | numbers |
| `parallel` | Downstream calls in parallel | `on`, `off` |
| `kb`, `mbps` | Response size (1 KB = 1,000 bytes) and bandwidth | numbers |
| `deadline` | Client gives up after this many ms | number |

Measure captions with `journey()` from `src/sim/journey.ts`, the same way as below.

## Diagrams

Keep writing diagrams as Mermaid fences in `content.md`; the contract still requires them. The site
parses each one (`src/diagrams/parse.ts`) and draws it as an interactive diagram: a walkthrough that
lights the path step by step, hover and focus highlighting, loop detection, and a vertical layout on
phones. Supported syntax:

- `flowchart LR` or `flowchart TD`: nodes `A["Label"]`, decisions `B{"Question?"}`, rounded `C("Label")`,
  edges `-->`, `-.->`, `==>`, edge labels `-->|"label"|`, and `subgraph id["Label"]` ... `end` for trust
  boundaries and ownership.
- `stateDiagram-v2`: `A --> B: label`, `[*]` for start and end. CamelCase names read as words
  (`AwaitingDependency` shows as "Awaiting dependency").
- `sequenceDiagram`: `participant X as Label`, `->>`, `-->>` (reply), `--x` (lost), `-)` (async), and
  `Note over A,B: text`.

The walkthrough follows edges in the order you write them, depth first from the entry point, so write
the main path first and the branches after. Anything else (for example `erDiagram`) falls back to Mermaid
and the build prints a warning; extend the parser before relying on new syntax.

## Writing captions

Caption numbers must come from the engine, never from intuition. Before writing captions, run each step
through `simulate()` and copy the results:

```bash
cd /Users/jishnukoottala/Documents/R2d2/Learn/principal_engineer_path && node -e "import('./src/sim/queue.ts').then(({simulate,defaultConfig})=>console.log(simulate({...defaultConfig,serviceMs:20,arrivalRate:46},{horizonS:60})))"
```

Use words like "about" and round numbers, because the cards show a 60-second seeded run. If a result
surprises you, investigate it and teach it instead of tuning the step until it matches a guess.

## Adding a new visual

1. Put the model in `src/sim/` with tests that check it against a known formula or invariant.
2. Build the component in `src/viz/<name>/` from the kit in `src/viz/kit/`: `Telemetry`,
   `PlaybackControls`, `Legend`, `StepTrack`, `Slider`, `Toggle`, and `LineChart`.
3. Register it in `src/viz/registry.ts` and `src/viz/names.json`, and document its keys here.
4. Requirements for every visual:
   - Deterministic: seed every random source, so pre-rendered HTML and hydration match.
   - Accessible: a text alternative, a legend with labels (never color alone), a table view for charts,
     controls at least 44 px tall, and keyboard-operable steps.
   - Motion: start paused under `prefers-reduced-motion`, pause when off screen, and offer Step.
   - Responsive: a separate phone layout below 560 px of container width; no horizontal overflow at 360 px.
   - Honest: say it is a model, name the model, and keep model numbers apart from claims about real systems.

## Visual palette

Entity colors are CSS variables in `src/styles.css`, validated for color-vision deficiency on both
surfaces (adjacent-pair CVD ΔE at least 12.6 light and 12.8 dark). Light-mode aqua and orange sit below
3:1 contrast on the card surface, so they must always appear with a text label or a value beside them.

| Role | Variable | Light | Dark |
| --- | --- | --- | --- |
| Request, p50 | `--req` | `#257de0` | `#338ced` |
| Response, healthy | `--ok` | `#00b894` | `#00a888` |
| Slow, marker | `--slow` | `#f47230` | `#e76624` |
| Waiting, p99 | `--queue` | `#6a4ce2` | `#9887ef` |
| Failure, rejection | `--bad` | `#d23b3c` | `#eb6263` |

## Checklist before marking an upgrade done

- [ ] Hook has no undefined jargon.
- [ ] At least 4 terms, each with a picture.
- [ ] Every caption number measured with the engine.
- [ ] `pnpm check` passes: type checks, unit tests, build, manifest and link validation.
- [ ] The build prints no "uses Mermaid fallback" warning for the topic.
- [ ] Checked in the browser: light, dark, 375 px, tour steps, no console errors.
- [ ] `PROGRESS.md` updated: topic tracker row, session log.
