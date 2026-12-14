# Optimization patterns for process refactors

Use during inventory (phase 2) and rationale table (phase 3). Cross-check [pm4-process-health/checklist.md](../pm4-process-health/checklist.md).

## Screens — watchers and calculated properties

| Pattern | Problem | Preferred refactor |
|---------|---------|-------------------|
| Connector watcher on `mounted` / field change | Extra latency every open; UI blocked on API | Script task **before** form task stores result in `data`; SFC read-only bind |
| Multiple watchers same endpoint | Duplicate calls | One script task or one SFC fetch with shared cache |
| `computed` chains depending on watchers | Unpredictable order; slow Preview | Move derived state into SFC `computed` with explicit inputs from `data` |
| Watcher writes many `data` keys | Hard to trace | Script task with documented output contract ([pm4-script](../pm4-script/SKILL.md)) |
| Validation only in watcher | Skipped on fast submit | SFC validation + native required flags where applicable |

**Vue Component Editor path** ([pm4-screen](../pm4-screen/SKILL.md)): publish screens with `watchers: []`, `computed: []`; implement equivalents in the SFC. Complete parity trace in [refactor-parity.md](../pm4-screen/refactor-parity.md).

## BPMN flow

| Pattern | Problem | Preferred refactor |
|---------|---------|-------------------|
| Back-to-back script tasks | Round trips | Merge scripts if same executor |
| Script where rules are tabular | Opaque code | Decision table task |
| Integration on form path | User waits on network | Async script task upstream |
| Flat mega-diagram | Hard to maintain | Embedded `subProcess` phases ([pm4-sub-process](../pm4-sub-process/design.md)) |
| Duplicate call activities | Config drift | Single PM Block ([pm4-pm-block](../pm4-pm-block/SKILL.md)) |

## Scripts and connectors

- No secrets in script body — env vars ([pm4-script](../pm4-script/SKILL.md)).
- Reuse one data connector across tasks; map only required outbound fields.
- Return stable key names; document in data-integrity inventory.

## Variables and expressions

- Orphan `data.*` keys: remove only after grep across BPMN, all screens, scripts, notifications.
- Align Mustache/FEEL paths with [pm4-expressions](../pm4-expressions/SKILL.md) before gateway edits.

## UX and performance (quick wins)

- DISPLAY misuse for data entry → FORM with Vue mount.
- Missing `preview_presets` on refactored screens → add before MCP publish ([preview-presets.md](../pm4-screen/preview-presets.md)).
- Heavy `FormNestedScreen` stacks → single SFC section components.

## When **not** to over-optimize

- Do not move rare admin-only logic from a watcher if it runs once per case and user asked for minimal change.
- Do not split subprocesses into call activities without reuse justification.
- Do not rename variables for style only without user approval (data-integrity cost).