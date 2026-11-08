<!-- trail:start -->
## Trail — repo context graph

This repo is indexed in `.trail/cache/`: small linked markdown nodes that explain each
system and carry exact file:line spans, kept in sync with the code through git.

For ANY task here — understanding how something works, finding where code lives,
or scoping a change — get context from the graph before grepping or opening
source files. Re-ask freely (it's cheap) and reuse literal identifiers you
already have (symbol, error string, file name) as the query. New to this repo?
Run `trail map` first — a token-budgeted orientation (dir clusters, hubs,
hotspots), no LLM, no key.

- Run `trail ask "<your question>" --source` → ranked nodes with the relevant
  code spans inlined (each hit's ≤8-line crux by default; `--full` for whole
  definitions when the crux isn't enough). Match the tool to the task shape:
  for understanding or editing, the top node IS the answer — cite its
  `covers:` file:line spans and edit straight from `--source`. For
  exhaustive tasks ("every occurrence / every caller of this pattern"), ranked
  results are top-N, not complete — run `trail grep "<literal>"` instead
  (exhaustive over indexed files, grouped by enclosing symbol), falling back
  to raw `grep -rn` only for unindexed files.
- `trail skeleton <file>` → every definition's signature + span, ~10× cheaper
  than reading the file; use it to skim an API surface.
- `trail callers <symbol>` gives precomputed, exact edges — who calls this.
  Add `--direction out` for what it calls, or `--depth N` to walk
  transitively for the full blast radius. For structural questions, skip
  ranking and use this directly.
- Or browse: `.trail/cache/INDEX.md` lists every node; follow the links.
- Monorepos and folders of multiple repos rank fairly across sub-projects —
  hits carry `[scope/]` labels naming which one they're from. Narrow with
  `trail ask "<task>" --in <scope>/` once you know where you're working.

If a returned span is truncated ("+N more lines"), open the file at that exact
range before finalizing. Only open source files when a node genuinely lacks a
needed detail, and then at the exact file:line the node points to — never
re-read whole files.

After big code changes, refresh the graph with `trail build` (deterministic,
no API key, $0).
<!-- trail:end -->

## Workspace Cleanliness & Architecture Standards

### 1. Zero Root Clutter & Artifact Discipline
- The root working directory must **never** be cluttered with temporary test outputs, validation reports, or ad-hoc markdown summaries.
- All evaluation reports, analysis summaries, visual captures, and multi-frame contact sheets must be stored strictly inside the conversation artifact directory (`<appDataDir>/brain/<conversation-id>`) or gitignored directories (e.g. `dev_renders/`).
- Never leave loose `.md` validation reports or scratch files in the repository root.

### 2. Tripartite Decision Framework (UX / DX / AX)
For every architectural choice, code change, and interaction tuning, explicitly optimize for all three pillars:
1. **User Experience (UX):**
   - Premium, physical, intentional sensation: interactions feel instantaneous, continuous, and alive.
   - Smooth 60+ FPS frame pacing, zero jerk, zero transform snaps, zero seam artifacts, and graceful deceleration.
2. **Developer Experience (DX):**
   - Clean, modular codebase: single sources of truth, decoupled subsystems, clear separation of concerns.
   - Strict TypeScript types, zero lint warnings (`oxlint`), blazing-fast production builds, and clean version control diffs.
3. **Agent Experience (AX):**
   - Deterministic, observable state: inspectable telemetry hooks (`latestTelemetry`, CDP hooks, window automation).
   - Reproducible validation scripts with quantitative metrics; automatic Trail context graph maintenance (`trail build`).

