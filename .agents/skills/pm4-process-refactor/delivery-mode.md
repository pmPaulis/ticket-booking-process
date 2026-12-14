# Delivery mode — refactor target

ProcessMaker can deliver refactors in three ways. Gate 0 in [SKILL.md](SKILL.md) forces an explicit user choice.

## Options

### 1. Update current process (Alternative A in place)

- Edit the process the user already runs (typically **Alternative A**).
- **Pros:** Single process name/id; no duplicate launchpad entry.
- **Cons:** Publish affects **new** requests immediately; mistakes hit production unless status is INACTIVE or change is small.
- **Use when:** User accepts downtime/risk, process is INACTIVE, or change is minor (naming, one script, non-screen tweak).

Designer/API: load Alternative A tab; `PUT /api/1.0/processes/{id}` with full intended BPMN per [pm4-process/create-edit.md](../pm4-process/create-edit.md).

### 2. Create Alternative B

- **Alternative B** is a second tab in Modeler cloned from A; edits are independent until publish.
- **Pros:** Keep A live while building B; supports [A/B testing](https://docs.processmaker.com/docs/ab-testing) when both are published with matching Start events.
- **Cons:** Must keep Start event name, permissions, Web Entry, and start **node id** aligned with A if both alternatives stay active for A/B.
- **Use when:** **No B exists yet** — **recommended default** for medium/large refactors.

Designer: **+ Create the Alternative B** in Modeler ([docs](https://docs.processmaker.com/docs/switch-and-copy-alternatives)). Refactor on the B tab; publish per user intent (B only, or A+B with test split).

Detect existing B: [lookup.md](lookup.md#alternative-a-and-b).

### 3. Create new process

- New `processes` row (duplicate from UI/API or new BPMN package).
- **Pros:** No collision with existing A/B test configuration; clear cutover story; can ARCHIVE old process later.
- **Cons:** New id, launchpad, permissions, and references from other processes must be updated manually.
- **Use when:** **Alternative B already exists** — **recommended default** so you do not overwrite a pilot B or complicate A/B state.

API: `POST /api/1.0/processes` or export/import package; rename; adjust category and start permissions.

## Recommendation matrix

| State on instance | Recommend | Reason |
|-------------------|-----------|--------|
| Only Alternative A (no B) | **Create Alternative B** | Safer parallel design; A stays production default |
| A and B both exist | **Create new process** | Avoid clobbering B or breaking active A/B configuration |
| User needs unrelated process name for compliance | **Create new process** | Even if B missing |
| Tiny fix, user insists | **Update A in place** | Only with explicit user choice |

Always record what the user chose in the refactor plan header.

## Run a case on B

Publishing B only creates a version. Cases keep starting on A until the A/B record (package-ab-testing) routes them to B. Follow these steps in order.

1. **Deliver B without touching A.** `sync-process.php upsert … --alternative B --publish` (or the `upsert-process` tool, or `POST /api/1.0/deploy-process`, with `alternative: "B"`, `publish: true`). A process that is not yet on the instance must be deployed as A first. Prove A did not change by comparing its BPMN before and after.
2. **Read the routing** with `GET /api/1.0/ab-testing/process/{id}/alternative`: `published_version` (`A`, `B` or `AB`) and `settings` (`mode`, `ratio`, `expression`).
3. **Pick the safest routing for the test.**
   - `published_version: "B"` sends every new start to B. Use it only on a test instance, or for a short window you announce, and restore `A` right after.
   - `published_version: "AB"` with `ratio` (100 = always A, 0 = always B) needs no expression. Prefer it.
   - A custom `expression` is evaluated on the start data of **every** new case. If it uses a variable that is undefined, the start fails with `HttpABTestingException`, and this hits every user, not only the test case. Use only variables that every start always sets. Never use a variable that only your test sets.
4. **Apply the routing** with `PUT /api/1.0/ab-testing/alternative/{id}`, then start one case and confirm that it ran the B version (`process_version_id` of the request).
5. **Restore A** (`published_version: "A"`) as soon as the check is done, unless the user decided to promote B. Start a case again to confirm that A works.

Record in the report which routing was used and for how long.

## Publish notes

- Existing requests **retain the process version** they started on; refactors do not retroactively change open cases.
- Publishing only one alternative **disables** the other for new starts until both are published again (A/B docs).
- After B-heavy screen refactors, confirm **screen ids** in BPMN match the alternatives' intended published versions.