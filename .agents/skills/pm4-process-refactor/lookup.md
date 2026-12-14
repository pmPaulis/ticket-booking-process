# Lookup — process refactor

Read-only resolution before Gate 0 and inventory. Auth and query style: [pm-api-contracts](../pm-api-contracts/SKILL.md).

## Process

Same as health review:

```
GET /api/1.0/processes?filter=<name>&include=events,category&filter_without_assignments=true&per_page=15
GET /api/1.0/processes/{id}?include=category,events
GET /api/1.0/processes/{id}/bpmn
POST /api/1.0/processes/{id}/export
```

## Alternative A and B

ProcessMaker stores **Alternative A** and **Alternative B** as separate published/draft version lines for the same process id. Designers switch tabs in Modeler; docs: [switch and copy alternatives](https://docs.processmaker.com/docs/switch-and-copy-alternatives).

### Detect on the instance

1. **Modeler** — tabs “Alternative A” / “Alternative B”. If only A appears, B does not exist yet.
2. **API (instance-dependent)** — inspect version metadata when the endpoint exists on your build, for example:
   - `GET /api/1.0/processes/{id}?include=versions`, or
   - version list routes under `processes/{id}/versions`.
   Look for an `alternative` (or equivalent) field with values `A` and `B`.
3. **Fallback** — export package or Designer: if you cannot confirm B via API, ask the user whether Alternative B already exists before recommending delivery mode.

Record in the plan:

```markdown
**Alternatives:** A only | A + B present | unknown (user confirmed: …)
```

Gate 0 recommendations depend on this flag ([delivery-mode.md](delivery-mode.md)).

## Linked assets

Reuse [pm4-process-health/lookup.md](../pm4-process-health/lookup.md) for screens, scripts, connectors, and BPMN attribute inventory.

When delivery mode is **Alternative B**, fetch BPMN/XML for **B** after creation — do not assume A's `pm:screenRef` ids stayed identical if screens were duplicated or re-pointed during refactor.

## Duplicate process (new process delivery)

- Designer duplicate, or export + import with a new name.
- New process id — update refactor plan and launchpad references separately; do not patch parent Call Activities unless the user asked.