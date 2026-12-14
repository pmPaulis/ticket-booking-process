# Seeding Collection test data

Load `SKILL.md` first. Use this when adding sample, demo, or catalog rows to an existing Collection.

## Prefer MCP

When Data Connectors MCP is available, seed with **`create-collection-records`**:

- `collection_id` (numeric)
- `records`: array of field objects (max 100), **or**
- `data`: one field object for a single row

Field objects are the keys inside record `data` (e.g. `{ "code": "PERSONAL", "label": "Personal" }`) — do not wrap each row in another `"data"` key for MCP.

Inspect shape first with `list-collection-records` / `get-collection`. Fall back to `POST /api/1.0/collections/{id}/records` only when MCP is unavailable.

## REST payload (fallback)

Each record is one `POST /api/1.0/collections/{id}/records` call. The body wraps the field values in `data`:

```json
{
  "data": { "first_name": "Ada", "last_name": "Lovelace" }
}
```

To seed several rows over REST, send one request per row. See [examples/record-minimal.json](examples/record-minimal.json).

Each record is stored in `collection_{id}`.

## How to choose keys

1. `get-collection` (or `GET /api/1.0/collections/{id}`) and note `create_screen_id`.
2. Read that screen (Screens MCP / `GET /screens/{create_screen_id}`) and list the control names. Those are the field names. For a Vue mount, use the `v-model` bindings of that component.
3. Use exactly those keys in each MCP record object / REST `data`.
4. If unsure, `list-collection-records` on a populated collection and copy the `data` shape. REST `GET …/record-fields` also returns the field list from the create screen.

For select-list catalogs, seed at least the values the process screens will show, for example `{ "code": "PERSONAL", "label": "Personal" }`. An empty collection gives an empty dropdown. See [catalogs.md](catalogs.md).

## Limits

- Keep demo batches small, tens of rows and not thousands. For large loads use `POST /api/1.0/collections/{id}/import-csv` (see [reference.md](reference.md)) — no MCP tool yet.
- The server does not validate keys against the screen. A wrong key is stored and never shown.
- The caller needs create permission on the collection. Administrators pass.
- MCP has **no** update/delete-record tools; patch/replace existing rows only via REST when the user asked.

## Pitfalls

1. Put field values in the MCP record object (or REST `data`), not mixed with collection metadata.
2. Only add test rows when the user asked for sample data. Truncating or wiping a production collection is out of scope here.
3. Do not edit existing rows to "fix" test data unless the user asked. Use REST `PATCH` to merge and `PUT` only to replace the whole `data`.
