---
name: upsert-screen-yaml
description: Create, update, or fetch a ProcessMaker screen by title from YAML under projects/{slug}/screens/. Uses the MCP Studio plugin, through the `upsert-screen` MCP tool when connected and otherwise its deploy API through the CLI.
---

# Upsert or fetch screen YAML

Title = YAML basename. CLI auth uses package root `.env` (`PM_BASE_URL`, `PM_SYNC_TOKEN`). With an authenticated MCP Studio session, run `pm-auth.php prepare <host>`, call `create-cli-auth-code` with its public challenge, then run `pm-auth.php redeem <code>`; repeat the exchange after expiration. The verifier and token stay local. For browser-based OAuth login and automatic refresh, use `.processmaker/cli/pm-auth.php` from the workspace CLI installed by `get-skills-archive`; a manually supplied API token remains supported.

**Precondition (pm4-vue / plugin workspaces only):** every `@/projects/...` key in the YAML `components` exists in this package under `resources/js/projects/{camelSlug}/`, is listed in `resources/js/designer/public-screen-components.json`, and the package was built (`npm run prod`) and published (`vendor:publish --tag={package-name} --force`). See the project instructions (`get-project-context`) and `ai-docs/custom-vue-components.md`. Never create these components in `package-plg`.

**pm4-classic / platform-only:** the workspace has no plugin when `.agents/pm-project.json` says `pm4-classic-project` (checked first), or else `PROJECT_TYPE = pm4-classic-project`, or else `PROFILE` is `pm4-classic` or `migration-classic`. Then do **not** use `@/projects/...` Vue component keys. YAML must use standard Screen Builder controls only (no `VueComponentRenderTemplate`). Skip package SFC registration, `npm run prod`, and plugin publish.

## Push

`POST /api/1.0/deploy-screen` — body: `name`, `yml_content`, and on **update** required `version_name` (maps to `package-versions` **Version History** `subject`, same as the UI “Version Name” on publish). The server prefixes the subject with `[Studio MCP] New:` or `Update:` (a create is recorded even without `version_name`).

Top-level metadata (deployed on create/update): `description` (string, required for Designer), `category` or `screen_category_name` (defaults to **Uncategorized** on the host when omitted).

The YAML must include `preview_presets`. Each item is `title` and `data`, and `data` is a quoted JSON string so `{}` stays a string:

```yaml
preview_presets:
  - title: Empty / start
    data: '{}'
  - title: Happy path
    data: '{"field":"value"}'
```

Deploy writes that list onto the screen and its published version. `get-screen.php` returns it. Without this key the screen is saved with no Preview presets.

**Provided by MCP Studio.** The deploy API and the matching MCP tools come from the MCP Studio plugin, which must be installed and enabled on the instance (a 404 from the CLI usually means it is not). With `processmaker-mcp-studio` connected, prefer the `upsert-screen` and `get-screen-yaml` tools: pass the file's full content, no token needed. When `PM_DESIGNER_PROJECT_ID` is set, pass `project_id` on **create** via MCP (or `project_id` in the deploy POST body); after **CLI-only** create, use [pm4-project](../pm4-project/SKILL.md) Assign. The CLI below needs `PM_SYNC_TOKEN` and is the fallback for scripts and CI. Creating needs the `create-screens` permission and updating needs `edit-screens`.

```bash
php .agents/skills/upsert-screen-yaml/scripts/upsert-screen.php projects/{slug}/screens/{title}.yaml
```

## Pull

`GET /api/1.0/screen-yaml?name={title}`

```bash
php .agents/skills/upsert-screen-yaml/scripts/get-screen.php projects/{slug}/screens/{title}.yaml
```

Every item in the pulled YAML carries `inspector: []` (the export drops the inspector metadata and adds the empty list back), so a pulled screen can be pushed again without editing.

## Titles with `/`

The YAML basename is the screen title, and a file name cannot contain `/`. For a converter title such as `PD.01 / DT.13 / Totals v1.0`, use `PD.01 - DT.13 - Totals v1.0` as the file name and push it. That creates a screen with the new title; the original keeps its old title, so point the task's `${screen:...}` ref to the new one. Do not use look-alike Unicode slashes.

## Rollback

With `processmaker-mcp-studio` connected, undo a change with `list-asset-versions` (type `screen`, name) and then `rollback-asset` with the `version_id` and a `reason`; it publishes the old content as a new version labeled `[Studio MCP] Rollback to #id:`. Without those tools, push the earlier file again with `change_kind: "rollback"` in the `upsert-screen` tool or deploy body; the CLI has no flag for it.

## Local HTTPS and updates

- A local instance with a self-signed certificate fails with `SSL certificate problem`. Pass `--insecure` (or set `PM_INSECURE=1`) for local development only, or set `PM_CA_BUNDLE=/path/to/ca.pem` (or `CURL_CA_BUNDLE`) to keep verification on. Using `http://` for a local host also works.
- Updating an asset that already exists needs `--version-name "short change summary"`. Without it the API returns 422 and the CLI prints a hint.

Publish **after** scripts, **before** process BPMN.
