# Data model integrity during refactor

Complete this checklist **before publish** on every refactor. Blocking gate — do not publish if unchecked items remain without user waiver.

## 1. Build inventories

1. **Before snapshot** — from current Alternative (or export):
   - Every `data.*` path in BPMN conditions, task settings, notifications.
   - Every screen `v-model` / handler / SFC prop mapped to `data`.
   - Every script `return` merge key.
   - Connector response mappings.
2. **After snapshot** — same scrape on changed assets.
3. Diff: added, removed, renamed keys.

Use `POST /api/1.0/processes/{id}/export` when subprocesses or PM Blocks make BPMN-only inventory incomplete ([pm4-process-health/lookup.md](../pm4-process-health/lookup.md)).

## 2. Rules

| Rule | Action |
|------|--------|
| Read without write | Add writer (task/script/start) or remove read |
| Rename key | Update all expressions; document in proposal; optional one-release dual-write |
| Remove key | Confirm no downstream read, notification, PDF, or child mapping |
| New key | Set on first task that produces it; document in handoff |
| Collection vs `data` | Collection fields unchanged unless user approved schema change |

## 3. Alternative A/B and new process

| Delivery mode | Extra checks |
|---------------|--------------|
| Update A | In-flight requests unchanged; new keys optional for old versions |
| Alternative B | If A stays live: **do not remove** keys A still writes unless B is exclusive |
| New process | Parent call activities / signals referencing old id need explicit user plan |

For A/B testing, Start event **data contract** and permissions must stay compatible with A when both run ([A/B testing](https://docs.processmaker.com/docs/ab-testing)).

## 4. Screen refactor parity

Per screen in batch:

- [ ] Every former watcher output key still set (SFC, script task, or prior step).
- [ ] Every former `computed` visible field still derivable in SFC or `data`.
- [ ] Submit payload keys match pre-refactor task completion behavior.
- [ ] `preview_presets` exercise branches that used watcher-driven visibility.

[refactor-parity.md](../pm4-screen/refactor-parity.md) Gate C.

## 5. Sign-off block

```markdown
## Data integrity sign-off

- Inventory diff attached: yes/no
- Orphan reads: none / listed waivers
- Renames propagated: yes/no
- User approved data shape changes: yes/no/NA
- Reviewer: {agent or human}
```

Attach the diff table to the implementation handoff.