---
name: pm4-project-setup
description: >-
  Set up a Designer Project workspace without a plugin (pm4-classic or migration). No PLUGIN_* values.
---

# PM4 project workspace setup (no plugin)

Use this skill when the setup prompt says `PROJECT_TYPE = pm4-classic-project`: a ProcessMaker Designer Project created with **Add a plugin** off. Screens, scripts and processes are built on the instance through MCP, with the controls and executors the instance already has. Work in the current folder; do not scaffold a package, create a repository, build assets, or create an extra workspace directory. Preserve existing files and configuration. Repeat completed steps only when needed.

## Values

| Value | Meaning | When missing |
|---|---|---|
| `PM_BASE_URL` | ProcessMaker instance URL | ask |
| `PROJECT_TYPE` | Always `pm4-classic-project` for this skill | use `pm4-classic-project` |
| `PROFILE` | `pm4-classic` (build on the instance) or `migration` (PM3 → PM4 without a plugin) | `pm4-classic` |
| `PM_DESIGNER_PROJECT_ID` / `PM_DESIGNER_PROJECT_TITLE` | The existing Designer Project; do not create another one during setup | resolve the id from the title |

`PROFILE = pm4` or `pm4-vue` from an older prompt means `pm4-classic` here: this skill is only reached from the prompt without a plugin.

**This workspace has no plugin.** Never ask for, derive or invent `PLUGIN_NAME`, `PLUGIN_REPO`, `PLUGIN_BRANCH` or a git username. Never run package-skeleton or `composer create-project`, never run `npm run prod` or push a repository, never follow `pm4-plugin-setup`, and never tell the user to install anything under Admin › Plugins. If the user asks for a plugin, tell them to create the project with **Add a plugin** on instead.

## Steps

1. MCP Studio must be connected at `{PM_BASE_URL}/mcp/mcp-studio`. If it is unavailable, follow the connection instructions in the setup prompt, request OAuth authorization and an agent restart, then stop. Never request a token in chat.
2. Record the workspace so later sessions, which do not have the prompt, still know it has no plugin and which Designer Project it builds. Write `.agents/pm-project.json` as `{"project_type": "pm4-classic-project", "profile": "<PROFILE>", "designer_project_id": <PM_DESIGNER_PROJECT_ID>, "designer_project_title": "<PM_DESIGNER_PROJECT_TITLE>"}`, with `PROFILE` `pm4-classic` or `migration` and the id as a number. Leave out a designer value the prompt does not give; when only the title is given, add the id once step 8 resolves it. If the file exists, keep its other keys and only set these. Skills decide between plugin and no-plugin work from this file first, and link new assets to `designer_project_id` when no prompt sets `PM_DESIGNER_PROJECT_ID` ([pm4-project](../pm4-project/SKILL.md)).
3. Call `get-project-context` with `project_type` `pm4-classic-project` and follow the returned instructions for this workspace, for both profiles. If `skills_catalog_version` is null, report that the catalog is unavailable and stop. Do not use the `pm3-pm4-migration-project` context: it describes a plugin workspace.
4. Install the packaged skills with `get-skills-archive` and the machine's platform:
   - `PROFILE = pm4-classic`: `project_type` `pm4-classic-project`.
   - `PROFILE = migration`: `profile` `migration-classic` (PM3, migration and PM4 skills, without the plugin ones).

   The ZIP includes the shared workspace CLI under `.processmaker/cli`, separately from the skills. Write the tool's complete structured response to a private temporary JSON file and its `bootstrap_php` field to a separate private temporary PHP file; never print or share the signed URL. From this workspace run `php <bootstrap.php> <metadata.json>`, then remove both temporary files. The bootstrap downloads one ZIP, checks the included installer's hash against the MCP response, and verifies and installs the archive. It requires PHP cURL and ZIP. It will not overwrite an untracked skill; preserve existing files and report any conflict. If the signed URL expires or the catalog changes, request a fresh archive once and retry.
5. Set up CLI authentication. Check PHP and cURL; ensure `.env` is ignored by Git and untracked (create or extend `.gitignore` when necessary). Preserve an existing `PM_SYNC_TOKEN`. Otherwise run `php .processmaker/cli/pm-auth.php prepare <PM_BASE_URL>` in the workspace; its output is a public challenge, not a token. Call MCP Studio `create-cli-auth-code` with `challenge`, then run `php .processmaker/cli/pm-auth.php redeem <code>` with the returned short-lived code. The verifier stays in a private local temporary file and the access token is saved directly to `.env`. Never read or print either secret. If the exchange fails, report it; browser OAuth `pm-auth.php login <PM_BASE_URL>` is an alternative. When MCP-issued credentials expire, repeat prepare, tool call, and redeem with an active MCP session. CLI-only automation needs separately configured credentials.
6. For any additional packaged skills needed later, repeat `get-skills-archive` and the verified bootstrap, or use `.processmaker/cli/pm-skills.php` with an existing CLI token. Do not fall back to individual file URLs. `get-mcp-guidance` may also list tenant skills; read those with `get-mcp-skill`, since the archive's skill entries contain only packaged catalog skills.
7. Call `get-mcp-guidance` and discover the available ProcessMaker tools. Configure only the MCP endpoints needed for the task using the client's supported configuration, preserving existing entries. Endpoints are `{PM_BASE_URL}/mcp/processes`, `/mcp/screens`, `/mcp/data-connectors`, and `/mcp/flow-genies`. Ask the user to authorize them with OAuth; if a client needs a restart to load a new connection, explain this and stop before using that connection.
8. When a Designer Project ID is supplied, use it to link every newly created asset ([pm4-project](../pm4-project/SKILL.md)). If only a title is supplied, resolve the ID through the available ProcessMaker API and save it as `designer_project_id` in `.agents/pm-project.json`; if it cannot be resolved uniquely, ask the user. Discover each tool's supported `project_id` or assignment operation before use. Do not create assets during setup unless requested.

MCP authentication and the CLI token are separate. For unattended CI, the user can configure a separate `PM_SYNC_TOKEN` securely. Finish by reporting what was configured, the values written to `.agents/pm-project.json`, and any authorization or restart still needed.
