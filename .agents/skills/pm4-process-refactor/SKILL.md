---
name: pm4-process-refactor
description: >-
  Refactor or optimize an existing ProcessMaker 4 process end-to-end: mandatory
  delivery-mode choice (update in place, new process, or Alternative B), full
  asset review, target-state diagram with rationale, data-model parity checks,
  then coordinated BPMN and screen/script edits. Use when the user asks to
  refactor, optimize, modernize, or restructure a process (not a read-only
  health audit — pm4-process-health). Pairs with pm4-screen for Vue refactors.
---

# PM4 process refactor and optimization

Orchestrate a **structured refactor** of an existing process and its linked assets. This skill is **not** a read-only audit; for scored health reports without implementation, use [pm4-process-health](../pm4-process-health/SKILL.md).

References: [delivery-mode.md](delivery-mode.md) (blocking Gate 0), [proposal-template.md](proposal-template.md) (target diagram + rationale), [optimization-patterns.md](optimization-patterns.md) (watchers, calcs, BPMN, scripts), [data-integrity.md](data-integrity.md) (request `data` parity), [lookup.md](lookup.md) (process id, Alternative A/B detection), [pm4-collection catalogs.md](../pm4-collection/catalogs.md) (select Provide Values vs Collections gate). Inventory checks: [pm4-process-health/checklist.md](../pm4-process-health/checklist.md).

Apply asset rules from linked skills when implementing: `pm4-process`, `pm4-screen`, `pm4-script`, `pm4-sub-process`, `pm4-form-manual-task`, `pm4-expressions`, `pm4-collection`, and connector/decision skills as needed.

## Not this skill

| User wants | Use instead |
|------------|-------------|
| Read-only health / security audit, scored report, no changes yet | `pm4-process-health` |
| Brand-new solution from scratch | `pm4-overview` |
| One isolated BPMN fix when the plan is already agreed | `pm4-process` |
| Refactor one screen only (no process-wide plan) | `pm4-screen` |
| PM3 → PM4 migration scope / converter gaps | `pm3-pm4-migration` |

## Before starting

Ask only if missing:

1. **Process** — name or id on this instance.
2. **Goals** — performance, UX, maintainability, screen modernization, simplification, or combination (default: ask in one message if unstated).
3. **Runtime** — do not start requests or complete tasks unless the user asked.

Resolve the process id ([lookup.md](lookup.md)). **Never invent asset ids.**

## Mandatory Gate 0 — Delivery mode (blocking)

**Violates this skill** if you edit BPMN, create Alternative B, duplicate the process, or bulk-change screens **before** the user chooses how to deliver the refactor.

**Trigger phrases:** refactor, optimize, modernize, restructure, improve performance of process, vue refactor for whole process, “hacer más liviano el proceso”, etc.

### Steps

1. Load process metadata and detect whether **Alternative B** already exists ([lookup.md](lookup.md#alternative-a-and-b)).
2. Present **AskQuestion** (or equivalent) with exactly these options and a short recommendation:

   | Option | Meaning |
   |--------|---------|
   | **Update current process (Alternative A)** | In-place edits; affects new requests after publish; in-flight requests keep their version. |
   | **Create Alternative B** | Clone A into B tab; refactor on B while A stays live until publish/A-B rules are configured. **Recommend when B does not exist.** |
   | **Create new process** | Duplicate or new process record; use when B already exists or a clean break is required. **Recommend when Alternative B already exists** unless the user needs side-by-side A/B on the same process record. |

3. State the **default recommendation** explicitly in the prompt:
   - **No Alternative B** → recommend **Create Alternative B** (safer pilot; A stays default until you publish both or switch).
   - **Alternative B already present** → recommend **Create new process** (avoid overwriting an in-use B or confusing A/B test state); offer in-place A or B edit only if the user names which alternative to change.

4. **Do not continue** until answered: no `create-process`, no `update-process` bpmn, no “Create Alternative B” API/Designer action, no batch screen MCP, no publish.

**Skip Gate 0 only if** the user already chose delivery mode in this thread (e.g. “refactor on Alternative B”, “update process 42 in place”, “duplicate to a new process named …”).

Document the choice at the top of the refactor plan and in handoff notes.

## Workflow

```
- [ ] 0. Gate 0 — delivery mode (blocking)
- [ ] 1. Inventory — BPMN + linked assets ([pm4-process-health/lookup.md](../pm4-process-health/lookup.md)); flag FormSelectList / Vue selects with Provide Values / hard-coded `optionsList` (>2 options)
- [ ] 1b. Gate — select options strategy ([pm4-collection catalogs.md](../pm4-collection/catalogs.md)): Keep Provide Values vs Convert to Collections (blocking when any hard-coded multi-option select exists)
- [ ] 2. Findings — run checklist; tag each item with category + proposed fix ([optimization-patterns.md](optimization-patterns.md))
- [ ] 3. Proposal — target-state mermaid + rationale table BEFORE any asset edit ([proposal-template.md](proposal-template.md)); record select-options choice
- [ ] 4. User approval — confirm proposal (or deltas); then implement
- [ ] 5. Screens — if Vue refactor: [pm4-screen](../pm4-screen/SKILL.md) Gates A/B/C; move calcs/watchers into SFC; apply select-options choice
- [ ] 6. BPMN/scripts/connectors — per delivery mode; [pm4-process](../pm4-process/SKILL.md), asset skills; Collections only if user chose Convert
- [ ] 7. Data integrity — [data-integrity.md](data-integrity.md) before publish
- [ ] 8. Verify — static [pm4-process/verify.md](../pm4-process/verify.md); optional smoke request only if user asked
```

Phases **1–3** may reuse health-check inventory but must output a **refactor proposal**, not only a health score. Optionally include a short health band for context; do not stop at report-only unless the user retracts implementation.

## Full-process review (required)

Review **all** linked assets, not only BPMN:

| Area | What to look for | Typical refactor lever |
|------|------------------|------------------------|
| BPMN | Serial scripts, duplicate tasks, missing defaults, subprocess vs call activity fit | Merge tasks, embed phases, decision table vs script |
| Screens | SB `watchers` / `computed`, heavy nested HTML, missing validations, hard-coded multi-option selects | Vue Component Editor; logic in SFC ([pm4-screen](../pm4-screen/SKILL.md)); select strategy per [catalogs.md](../pm4-collection/catalogs.md) |
| Scripts | Watcher-called integration, secrets, duplicate transforms | Script tasks; env vars; shared script |
| Variables | Orphan `data.*`, inconsistent naming, Mustache/FEEL typos | Rename map + migration note in proposal |
| Connectors / tables | Duplicate connectors, rules in scripts | Consolidate; decision table |
| Start / Web Entry / signals | A/B start parity if both alternatives stay active | Identical start metadata per [PM A/B testing docs](https://docs.processmaker.com/docs/ab-testing) |

Flag **performance** findings explicitly when screen watchers or calculated properties block render or fire redundant API calls — see [optimization-patterns.md](optimization-patterns.md).

## Proposal before implementation (blocking)

Before the first asset change, deliver content per [proposal-template.md](proposal-template.md):

1. **As-is** summary (one paragraph).
2. **Mermaid** target-state diagram (phases, major tasks, key gateways; subprocess collapse when helpful).
3. **Rationale table** — each improvement: id, category, as-is pain, target change, data impact, delivery mode note.
4. **Screen batch plan** — which screens move to Vue; watcher/calc migration rows; select-options strategy (Keep Provide Values vs Convert to Collections) and which fields it covers.
5. **Risks** — in-flight requests, A/B start parity, publish scope, empty selects if Collections chosen but not seeded.

Wait for user **approval** of the proposal (or listed exceptions) before implementation unless the user said “proceed with your recommendations” in the same message as the refactor request.

## Process-scoped screen refactor

When the proposal includes screen changes, load [pm4-screen](../pm4-screen/SKILL.md) and run **Gate A** (subprocess scope), **Gate B** (design tokens), and **Gate C** (parity) per screen **before** MCP `update-screen`.

Default screen path: **Vue Component Editor** with calcs and watcher-equivalent logic in the SFC; clear row-level `watchers` and `computed` on publish.

**A Vue pilot means one whole screen.** In the proposal, name a complete screen to rewrite (with its parity trace), not a shared header or one section placed next to native controls: `pm4-screen` rejects that hybrid. Before proposing a shared component, check that the selects it needs have real options ([refactor-parity.md](../pm4-screen/refactor-parity.md)). An edit to an already-native screen can stay native.

## Data model integrity (blocking before publish)

Complete [data-integrity.md](data-integrity.md):

- Every `data.*` path **read** downstream must still be **written** upstream (rename only with explicit mapping).
- Gateway and assignment expressions updated if keys change.
- Start event and Web Entry payloads unchanged unless the user approved data shape changes.
- Export or cross-walk BPMN + screen configs + scripts for a single **variable inventory** diff (before vs after).

## After implementation

Hand off with: delivery mode chosen, process id(s), alternative touched (A/B/new), list of assets changed, data-integrity checklist result, and what to test in Modeler Preview / one request if authorized.

## Common mistakes

- Skipping Gate 0 and publishing in-place refactors on a live process without user consent
- Converting (or keeping) hard-coded multi-option selects without the [catalogs AskQuestion](../pm4-collection/catalogs.md)
- Refactoring screens with SB watchers while leaving heavy calcs on the row instead of the SFC
- Proposing BPMN merges without checking `data.*` consumers on later tasks
- Creating Alternative B without warning that **Start Event** properties must match A for A/B testing
- Treating `pm4-process-health` report as sufficient — refactor requires proposal + delivery choice + parity checks
- Editing Alternative A when the user chose B (or vice versa) without explicit confirmation