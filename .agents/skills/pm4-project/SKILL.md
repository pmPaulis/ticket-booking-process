---
name: pm4-project
description: >-
  Designer Project (package-projects): link processes, screens, scripts to a project
  folder. Use for PM_DESIGNER_PROJECT_ID or TITLE, assign, export/import. Not PROFILE,
  PLUGIN_NAME, or PM3 PRJ_UID.
---

# PM4 Designer Project

A **Designer Project** groups design-time assets on the instance. Requires `package-projects`.

| Term | Not a Designer Project |
|------|------------------------|
| `PM_DESIGNER_PROJECT_ID`, `PM_DESIGNER_PROJECT_TITLE` | Optional session values from the user’s workspace prompt (Projects UI or equivalent) |
| `PROFILE` / `PROJECT_TYPE` / `PLUGIN_NAME` | Workspace setup values. With a plugin: `PROFILE` `pm4`/`pm4-vue` or `migration`, plus `PLUGIN_NAME`, `PLUGIN_REPO`, `PLUGIN_BRANCH` ([pm4-plugin-setup](../pm4-plugin-setup/SKILL.md)). Without a plugin: `PROJECT_TYPE` `pm4-classic-project` and `PROFILE` `pm4-classic` or `migration`, no `PLUGIN_*` values ([pm4-project-setup](../pm4-project-setup/SKILL.md)). |
| PM3 `PRJ_UID` | BPMN export scope ([pm3-overview](../pm3-overview/SKILL.md)) |

## When to use

- The prompt includes `PM_DESIGNER_PROJECT_ID` and/or `PM_DESIGNER_PROJECT_TITLE`, `.agents/pm-project.json` has `designer_project_id`, or the user names a Designer Project they are working in.
- Assign, move, export, or import assets at project scope.
- Asset **content** (BPMN, screen `config`, script code): use the matching `pm4-*` skill; this skill only covers **membership** in a project.

## Session variables

| Variable | Role |
|----------|------|
| `PM_DESIGNER_PROJECT_ID` | **Canonical** — use as MCP `project_id`, on assign, and in REST `projects`. |
| `PM_DESIGNER_PROJECT_TITLE` | Display and disambiguation; do not assign by title alone if id is available. |

**Resolve id when only the title is set:** `GET /api/1.0/projects/search` (or list projects), match `PM_DESIGNER_PROJECT_TITLE`, confirm with the user if more than one hit, then treat the chosen row’s id as `PM_DESIGNER_PROJECT_ID` for the rest of the session.

When both variables are present, prefer the id for all API calls.

**Later sessions without the prompt:** read `.agents/pm-project.json`. Its `designer_project_id` (and `designer_project_title`) are `PM_DESIGNER_PROJECT_ID` (and the title) for the session, and the session rule below applies. `pm4-project-setup` writes them. A value from the current prompt or the user wins over the file.

## Session rule (blocking when id or title is set)

When `PM_DESIGNER_PROJECT_ID` is set, or `PM_DESIGNER_PROJECT_TITLE` is set and resolved to an id, **every** new or imported process, screen, script, data source, decision table, or Flow Genie created in that session must be linked to that id before the task is done.

1. **MCP create / upsert (new asset only):** pass optional `project_id` = `PM_DESIGNER_PROJECT_ID` on MCP Studio tools (see **MCP `project_id`** below). Same field on `POST /api/1.0/deploy-*` when creating via deploy.
2. Prefer REST create/update with `projects` (see below).
3. Otherwise call **Assign** after create (CLI upsert scripts, assets without a matching MCP tool, or multiple project ids).

## Link an asset

### MCP `project_id` (MCP Studio)

On **create only** (ignored when the asset already exists). Requires `package-projects`; you must be able to view the project.

| Tool / endpoint | Parameter |
|-----------------|-----------|
| `create-process`, `create-screen`, `create-data-connector`, `create-flow-genie` | `project_id` |
| `upsert-script`, `upsert-screen`, `upsert-process` | `project_id` |
| `POST /api/1.0/deploy-script`, `deploy-screen`, `deploy-process` | `project_id` |

Example: `create-screen` with `project_id: 9` links the new screen to project 9 in one call. Not supported: Collections, Decision Tables via this parameter; use Assign or REST `projects`.

### Assign (fallback after create)

`POST /api/1.0/projects/assets/assign`

| Field | Required | Notes |
|-------|----------|-------|
| `asset_type` | yes | `process`, `screen`, `script`, `data-source`, `decision-table`, `flow-genie` |
| `asset_id` | yes | Numeric id from create or list |
| `projects` | yes | Comma-separated project ids, e.g. `"123"` or `"1,2"` |
| `copy_asset` | no | Duplicate into project instead of linking |

### Create / update with `projects` (REST)

Used by Screen/Process/Script API controllers (`syncProjectAsset`):

| Format | Example |
|--------|---------|
| JSON string (screens on PUT) | `"[{\"id\":123}]"` |
| Comma-separated string | `"123"` or `"1,2,3"` |
| JSON array in body (some flows) | `[{"id":123}]` |

**Screens:** direct `PUT` without draft can drop `config` — follow [pm4-screen](../pm4-screen/SKILL.md) draft flow; still send `projects` on the publish PUT when updating membership only if required by that flow.

**Remove from one project:** `DELETE /api/1.0/projects/{project_id}/assets/{asset_type}/{asset_id}` (`asset_type` as route segment, e.g. `ProcessMaker\Models\Screen` class path per API).

## Project CRUD (reference)

| Action | Method / path |
|--------|----------------|
| List / search | `GET /api/1.0/projects`, `GET /api/1.0/projects/search` |
| Show | `GET /api/1.0/projects/{id}` |
| Create | `POST /api/1.0/projects` (permission `create-projects`) |
| Export | `GET .../export/manifest`, `POST .../export/download/{project}` |
| Import | `POST .../import/validation`, `POST .../import/do-import` |

Project export bundles linked assets; import rules follow package-projects UI.

## Session prompt template

Replace `<id>` and `<title>` with the active Designer Project:

```text
PM_DESIGNER_PROJECT_ID    = <id>
PM_DESIGNER_PROJECT_TITLE = <title>

All design-time assets created in this session belong to this Designer Project.
Load pm4-project and link every new asset (MCP `project_id`, REST `projects`, or Assign; resolve id from title via API when omitted).
```

## Validation

- [ ] `package-projects` installed
- [ ] User can assign (`create` on `ProjectAsset` / project permissions)
- [ ] Each new asset: pivot row exists or `GET` asset shows project in `projects` attribute
- [ ] No reliance on title-only lookup when id was provided