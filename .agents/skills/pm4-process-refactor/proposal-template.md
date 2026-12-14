# Refactor proposal template

Deliver this **before** any asset edit (after inventory). User must approve unless they already authorized “proceed with recommendations.”

```markdown
# Refactor proposal: {ProcessName}

**Process id:** {id}  
**Delivery mode:** {update A | Alternative B | new process}  
**Select options:** {Keep Provide Values | Convert to Collections | n/a — none hard-coded}  
**Goals:** {performance | UX | maintainability | …}

## Executive summary

{2–3 sentences: main pain, target outcome, risk level.}

## As-is (brief)

{Current flow in plain language; note subprocesses and external integrations.}

## Target-state diagram

```mermaid
flowchart LR
  Start --> Intake
  Intake --> Validate
  Validate --> Decision{Approved?}
  Decision -->|yes| Fulfill
  Decision -->|no| Notify
  Fulfill --> End
  Notify --> End
```

Adjust detail: use `subgraph` for embedded phases; mark **new** nodes with comment in rationale table, not necessarily in mermaid styling.

## Improvement rationale

| ID | Category | As-is | Target change | Data / vars | Notes |
|----|----------|-------|---------------|-------------|-------|
| R-1 | Performance | Screen X: 4 watchers call connector on load | Move prefetch to script task; SFC shows cached `data` | `data.customer` unchanged | See screen batch |
| R-2 | Simplification | Two serial script tasks merge payload | Single script task | Merge keys documented | BPMN only |

Categories align with [pm4-process-health](../pm4-process-health/SKILL.md): Performance, Maintainability, UX, Security, Technical debt, Simplification.

## Screen modernization batch

| Screen | Task(s) | Watchers → | Calcs → | Vue SFC | Gate C parity |
|--------|---------|------------|---------|---------|---------------|
| {title} | {task names} | {SFC method / script task} | {computed in SFC} | {component key} | pending |

A Vue pilot is one whole screen with a Gate C parity trace; do not list a header or section next to native controls. If no screen work: state “BPMN/scripts only.”

## BPMN and asset changes

| Asset | Change |
|-------|--------|
| Process / alt B | {summary} |
| Scripts | {create/update/delete} |
| Connectors / DT | {summary} |

## Data model

- **Inventory method:** export + manual `data.*` scrape
- **Keys added:** {list or none}
- **Keys removed:** {list or none — requires migration script or mapping}
- **Renames:** {old → new} with expression updates listed

See [data-integrity.md](data-integrity.md).

## Risks and mitigations

| Risk | Mitigation |
|------|------------|
| Open requests on old version | No forced migration; communicate cutover date |
| A/B start mismatch | Keep Start metadata identical if publishing A+B |
| Subprocess screen scope | User answered Gate A ([pm4-screen](../pm4-screen/SKILL.md)) |
| Select options strategy | User answered [catalogs gate](../pm4-collection/catalogs.md) when hard-coded multi-option selects exist |

## Approval

- [ ] User approved proposal as-is
- [ ] User approved with exceptions: {list}

## Implementation order (after approval)

1. {screens / scripts first per dependency}
2. BPMN wiring
3. Data integrity checklist
4. Publish scope: {A | B | both | new process id}
```

## Diagram guidelines

- Prefer **phase-level** clarity over every script task id.
- Call out **removed** serial bottlenecks (e.g. watcher-heavy user task → lean form + prior script).
- If delivery mode is **Alternative B**, note “BPMN diff vs A” in rationale rows.
- For subprocess-heavy processes, one diagram for parent and optional smaller diagrams per embedded subprocess only when the user included subprocess scope.