# Collections as select-list catalogs

Load `SKILL.md` first. This file covers: (1) the mandatory user choice when selects have hard-coded options, (2) creating a Collection that feeds a select/radio/checkbox, and (3) the order of work around it.

## Mandatory Gate — Select options strategy (blocking)

**Violates this skill** if you convert hard-coded select options to Collections (or leave them hard-coded on a multi-option field) **without** an explicit user choice in this thread.

**Trigger:** create, refactor, or optimize a process (or its screens) and you find — or plan — any select, radio, or checkbox group with **more than two** options whose source is hard-coded **Provide Values** / `optionsList` / a static array in Vue (not a Collection or Data Connector).

Binary pairs only (Yes/No, True/False) may stay hard-coded; **do not** ask for those.

### Steps

1. Inventory (refactor/optimize) or list planned fields (create): every multi-option control and whether its options are Provide Values / static vs Collection / connector.
2. Present **AskQuestion** (or equivalent) with **exactly** these two options and a short recommendation:

   | Option | Meaning |
   |--------|---------|
   | **Keep Provide Values** | Leave options as hard-coded Provide Values / `optionsList` / static Vue arrays. No Collection for those lists. |
   | **Convert to Collections** | Create (or reuse) a Collection per catalog, seed records, and load options at runtime with `GET /api/1.0/collections/{id}/records` (or the auto-created Data Connector). |

3. State the **default recommendation** explicitly: prefer **Convert to Collections** when lists may change without republishing the screen, or when the same codes appear in multiple screens/gateways; prefer **Keep Provide Values** when the list is tiny, frozen forever, and not shared.

4. **Do not continue** building/refactoring those selects until answered: no Collection create for catalogs, no watcher/`apiClient.get('collections/…')` wiring for them, and no silent leave-as-is on multi-option Provide Values when the user has not chosen.

**Skip this gate only if** the user already chose the strategy in this thread, or every multi-option select already uses a Collection/connector (nothing hard-coded to decide).

One answer applies to **all** hard-coded multi-option selects in scope unless the user names per-field exceptions. Record the choice in the plan / refactor proposal.

## When a catalog Collection is required

Create a Collection for a select, radio, or checkbox group with **more than two** options **only after** the user chose **Convert to Collections** (or already said so in this thread). Do it **before** building or publishing the consuming screen.

| Examples | Collection? |
|----------|-------------|
| Leave types, approval decisions (3+), departments, countries, document types — and user chose Collections | Yes |
| Same lists — and user chose Keep Provide Values | No. Keep `optionsList` / Provide Values / static Vue options |
| Yes/No, True/False only | No. Hard-code the two options; skip the gate |

Typical record fields when using Collections: `code` (stable value used in BPMN conditions), `label` (display text), and optionally `active` and `sort_order`.

## Workflow (Convert to Collections path)

**Author Collections only via Data Connectors MCP** (`list-collections`, `get-collection`, `create-collection`, `update-collection`, `list-collection-records`, `create-collection-records`). See [SKILL.md](SKILL.md#author-via-processmaker-data-connectors--collections-mcp-required). Do not `POST /api/1.0/collections` when MCP is available.

1. Reuse existing screens when you can (Screens MCP `list-screens` / `get-screen`). Field names on the create screen become the record `data` keys.
2. If the three schema screens are missing, create them first with [pm4-screen](../pm4-screen/SKILL.md) / Screens MCP. `create-collection` requires `create_screen_id`, `read_screen_id`, and `update_screen_id`.
3. `list-collections` (filter by name) to avoid a duplicate.
4. `create-collection` with name, description, and the three screen ids. Keep the returned **numeric `id`**. The consuming screen needs it.
5. Seed catalog rows with `create-collection-records` (`collection_id` + `records: [{ code, label, ... }, …]`). See [test-data.md](test-data.md).
6. Find the Data Connector for the collection (`list-data-connectors`). With `package-data-sources` installed, one is often created automatically for `/collections/{id}/records` (name may get a `_N` suffix). If missing, create one with a `ListAll` resource that calls `/api/1.0/collections/{id}/records`. See [pm4-data-connector](../pm4-data-connector/SKILL.md).
7. In the consuming screen, load the records by the **numeric** collection id and bind them to the control. Do not look the collection up by name at runtime. Pass the id into the screen, for example as a prop or a config value. Prefer `ProcessMaker.apiClient.get('collections/{id}/records')` (or the connector) on mount.
8. Align gateway conditions in the process with the catalog `code` values. See [pm4-process](../pm4-process/SKILL.md) and [pm4-expressions](../pm4-expressions/SKILL.md).

## Workflow (Keep Provide Values path)

1. Keep `optionsDataSource: provideData` / `optionsList: [{"value","content"}]` (traditional) or the equivalent static options array in the Vue SFC.
2. Do **not** create Collections solely for those lists.
3. Still align BPMN gateway conditions with the hard-coded `value` / `code` strings.
4. Note in the plan that changing the list later requires editing the screen (or revisiting this gate).

## Screens that read the catalog

Whatever control renders the options, Collection-backed records come from `GET /api/1.0/collections/{id}/records` or from the auto-created Data Connector. Each record is `{ id, data: { code, label, ... } }`. Use `data.code` as the option value and `data.label` as the text.

Which control to use, and how the screen mounts its component, is covered by [pm4-screen](../pm4-screen/SKILL.md).

## Pitfalls

1. Skipping the AskQuestion and auto-converting (or auto-keeping) multi-option Provide Values.
2. Creating the Collection with raw REST instead of MCP `create-collection`.
3. The three screen ids are required for every collection. For `type: RAG`, the instance's `rag-create-screen` and `rag-view-screen` can be used, but validation still needs all three ids.
4. Creating a collection also creates the `collection_{id}` tables. Do not invent table names.
5. `package-collections` must be installed.
6. Forgetting to seed records (`create-collection-records`) gives empty selects at runtime.
7. Passing a name, a string, or an invented id as the collection id breaks the select. Use the id from `list-collections` / `create-collection`.
8. Changing a `code` after process data exists breaks gateway conditions and stored values. Change `label` for display changes.
