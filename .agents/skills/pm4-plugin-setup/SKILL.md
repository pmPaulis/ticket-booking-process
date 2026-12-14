---
name: pm4-plugin-setup
description: >-
  Plugin workspace from package-skeleton: PHP, Composer, Node, Git, scaffold, push, MCP.
  Not running core locally.
---

# PM4 plugin workspace setup

Turn an empty folder and an empty git repository into a ProcessMaker plugin that is ready to build, test and publish assets, with the ProcessMaker MCP servers connected. The values come from the **Create Plugin** dialog in ProcessMaker (Admin › Plugins › Plugin › **Copy prompt**).

This skill reaches you through the instance's **MCP Studio** server (`{PM_BASE_URL}/mcp/mcp-studio`). The Copy prompt connects the server first. Step 5 installs the profile from its catalog, without `npx skills`.

## When to use

- The user pastes a "set up a ProcessMaker plugin workspace" prompt, or asks to start a new plugin / project from `package-skeleton`.
- Not for running ProcessMaker core locally (Herd, Octane, Soketi): use [setup-processmaker](../setup-processmaker/SKILL.md).
- Not for designing processes, screens or scripts once the workspace exists: use [pm4-overview](../pm4-overview/SKILL.md).

## Inputs

Use the values from the prompt. Ask only for what is missing.

| Value | Meaning | Default |
| --- | --- | --- |
| `PM_BASE_URL` | ProcessMaker instance URL (MCP endpoints are `{PM_BASE_URL}/mcp/...`) | ask |
| `PLUGIN_REPO` | `https://` URL of the plugin's git repository | ask |
| `PLUGIN_NAME` | Folder and package name. **Must equal the repository name** (last URL segment without `.git`) | derive from `PLUGIN_REPO` |
| `PLUGIN_BRANCH` | Branch to push and install | `main` |
| `GIT_PLATFORM` | `github`, `gitlab`, `bitbucket`, `azure` or `unknown`: which git CLI signs the user in | derive from `PLUGIN_REPO`; if it is `<ask me …>` or unknown, ask which provider hosts it |
| `PLUGIN_MODE` | `create`: scaffold a new plugin into an empty repository. `existing`: the repository already has the plugin, clone it | `create` |
| `PROFILE` | `pm4` (PM4 skills) or `migration` (PM3 → PM4 migration skills too) | `pm4` |

`PROFILE` maps to the MCP Studio project type: `pm4` → `pm4-vue-project`, `migration` → `pm3-pm4-migration-project`.

## Rules

- **Never ask for, accept or print a token in the chat.** Cloning and pushing use the user's local git credentials (`gh`, `glab`, Git Credential Manager or SSH). If git needs a sign-in, follow [git-auth.md](references/git-auth.md): show the user the command to run in their own terminal, wait, and check again. Never run an interactive login yourself, and never put a credential in a URL, a file or the chat. The ProcessMaker API token belongs in a private, git-ignored `.env`; obtain it through the CLI and authenticated MCP session or let the user configure it locally.
- **Put every authorization link in your reply.** When a command prints a URL to open or a one-time code (`pm-auth.php login`, `gh auth login --web`, `glab auth login --device`), copy it into your message as a clickable Markdown link, with the code in bold. In IDE agents such as Cursor or VS Code the command output sits in a collapsed block where the URL cannot be clicked, so the user never sees it. Never print a token, only the public authorization URL and device code.
- MCP authentication is **OAuth** in the IDE. The git token and `PM_SYNC_TOKEN` are not MCP credentials.
- The plugin folder name must equal the repository name. ProcessMaker installs it as `storage/plugins/{repo-name}` and runs `{repo-name}:install`.
- Commit the built `public/` folder. ProcessMaker never runs `npm` when installing a plugin.
- Show the commands and wait for the user's confirmation before installing software. Never pipe a download into a shell except through `scripts/install-prereqs.sh`.
- Do not invent MCP tool names. Discover them from the connected servers and call `get-mcp-guidance` first.
- Skills come from the grouped MCP Studio ZIP, verified by sha256 and recorded in `pm-skills-lock.json` (step 5). Do not run `npx skills add`, and never delete or overwrite skills that are not in the lock file (skills installed by other tools).

## Steps

### 1. Check the prerequisites

Run the script that sits next to this file (its path depends on where the agent installed the skill):

```bash
bash scripts/install-prereqs.sh --check --repo "$PLUGIN_REPO"
```

It checks Git, Node.js >= 22 (24 recommended; Node 20 is end-of-life and no longer gets security fixes) with npm, PHP >= 8.4 with `curl json mbstring tokenizer xmlwriter simplexml`, and Composer 2, plus **the CLI of the repository's git host** (`gh` for GitHub, `glab` for GitLab, Git Credential Manager for Bitbucket and Azure DevOps; none for an unrecognised host, or add `--platform` for a self-managed one). The `git auth` row only reports whether git is already signed in: it is never a failure. Without a repository (local only) leave `--repo` out. On Windows use `scripts/install-prereqs.ps1`, or better WSL2 (see [os-install.md](references/os-install.md)).

### 2. Install what is missing

Show the table to the user and ask before installing:

```bash
bash scripts/install-prereqs.sh --install --repo "$PLUGIN_REPO"
```

- It installs only what is missing and is safe to repeat. It prefers user-space installs (nvm, Composer in `~/.local/bin`).
- Exit code `2` means a step needs `sudo` and it cannot ask for a password. It printed the exact command: ask the user to run it (in Claude Code: `! sudo …`), then run the script again.
- After installing, load the new tools into the current shell. Do this at the start of every later command chain, because each shell starts without them:

```bash
eval "$(bash scripts/install-prereqs.sh --env)"
```

Re-run `--check` until it passes. Details and per-OS commands: [os-install.md](references/os-install.md).

### 3. Check access to the repository

```bash
bash scripts/git-auth-check.sh --repo "$PLUGIN_REPO"
```

It never prompts and never prints a credential; it answers with JSON (`reachable`, `empty`, `branches`, `error_kind`, `platform`, `cli`, `gui`). On Windows use `scripts/git-auth-check.ps1 -Repo`.

- `reachable: false`: follow [git-auth.md](references/git-auth.md) (show the sign-in command for the platform, wait, check again, at most 2 attempts). Do not ask for a token and do not run the login yourself.
- `reachable: true`, `empty: true`: the repository is empty. With `PLUGIN_MODE create` this is what the flow needs: continue at step 4.
- `reachable: true`, `empty: false`: the repository already has commits.
  - `PLUGIN_MODE existing`, or the user confirms it is the plugin: follow **Existing repository** below.
  - `PLUGIN_MODE create`: the first push of a scaffold would be rejected because the histories are unrelated. Stop and ask the user to use a truly empty repository, or to choose to work on the existing one (then follow **Existing repository**). Do not force-push.

#### Existing repository

Used by "Link existing plugin", and by a second developer or a new machine. Do not scaffold: the plugin is already there.

1. Clone with the user's credentials, into a folder named like the repository, and check out `PLUGIN_BRANCH`:

   ```bash
   git clone --branch "$PLUGIN_BRANCH" "$PLUGIN_REPO" "$PLUGIN_NAME"
   ```

   If the clone fails on authentication, follow [git-auth.md](references/git-auth.md). If the folder already exists, ask the user instead of reusing it.
2. Skip step 4. If the clone has no `.agents/pm-project.json`, it was not scaffolded with the project context: ask the user which profile to use and do not invent one.
3. Continue at step 5 (skills), then 6 (build) and 8 (MCP and API token). In step 7 commit only what changed (the skills and `pm-skills-lock.json` when they are new) with a message such as `chore: install pm skills`, and push to `PLUGIN_BRANCH`. Do not rewrite history.
4. At step 9 tell the user to use the plugin's **Update** action in Admin › Plugins, not to install it again.

#### No repository yet (local only)

If the user has no repository, skip step 3 and run step 4 without `PM_PLUGIN_REPO` and `PM_PLUGIN_BRANCH`: the wizard then skips the git setup and the repo-name check. Name the folder as the repository will be named later. When the repository exists, run `git init -b main && git remote add origin "$PLUGIN_REPO"` in the plugin folder, then continue at step 7. Installing the plugin in ProcessMaker (step 9) still needs the pushed repository.

### 4. Scaffold the plugin

Run from the folder that should contain the plugin, not from inside another git repository. The target folder must not exist yet:

```bash
PM_SKILLS_PROFILE="$PROFILE" PM_BASE_URL="$PM_BASE_URL" \
PM_PLUGIN_REPO="$PLUGIN_REPO" PM_PLUGIN_BRANCH="$PLUGIN_BRANCH" \
  composer create-project --no-interaction --stability=dev \
  processmaker/package-skeleton:dev-feature/FOUR-34328 "$PLUGIN_NAME"
```

The ref after `package-skeleton:` is the one in the skeleton's README; use that one if it differs. The wizard stops, without changing anything, when the repository name and `PLUGIN_NAME` differ. On success it has:

- renamed the package, written `.mcp.json`, `.cursor/mcp.json`, `.vscode/mcp.json` and `opencode.json` with the 5 ProcessMaker MCP servers (`mcp-studio`, `processes`, `screens`, `data-connectors`, `flow-genies`), and recorded the project type in `.agents/pm-project.json`
- run `git init`, set the branch and added `origin`

The wizard does **not** install skills and needs no GitHub access for them: step 5 does.

### 5. Install the profile skills through MCP Studio

`mcp-studio` is authorized in this session. Install into the new plugin folder:

1. Read `$PLUGIN_NAME/.agents/pm-project.json`, then call `get-project-context` with its `project_type`. Treat `content` as project instructions; stop if `skills_catalog_version` is null.
2. Call `get-skills-archive` with that `project_type` and the machine's platform. The shared workspace CLI is included under `.processmaker/cli`, separately from the skills. Write the complete structured response to a private temporary JSON file and its `bootstrap_php` field to a separate private PHP file. From the plugin folder run `php <bootstrap.php> <metadata.json>`, then remove the temporary files. The signed URL is a credential: never print or share it. The bootstrap requires PHP cURL and ZIP; it downloads and verifies one ZIP, applies executable flags, and updates `pm-skills-lock.json`. It refuses to replace untracked skills. If the URL expires or the catalog changes, request a fresh archive and retry once; do not fall back to individual file URLs.
3. Ensure the plugin's `.env` is git-ignored and untracked; preserve any existing `PM_SYNC_TOKEN`. If absent, run `php .processmaker/cli/pm-auth.php prepare <PM_BASE_URL>` from the plugin folder, call `create-cli-auth-code` with the printed public challenge, then run `php .processmaker/cli/pm-auth.php redeem <code>` with the returned short-lived code. The verifier stays in a private local temporary file and the access token is saved directly to `.env`; never read or print either secret. If the exchange fails, report it; browser OAuth `pm-auth.php login <PM_BASE_URL>` is an alternative. When MCP-issued credentials expire, repeat the exchange with an active MCP session.

### 6. Build

```bash
cd "$PLUGIN_NAME" && npm install && npm run prod
```

### 7. Commit and push

```bash
git add -A && git commit -m "chore: scaffold plugin" && git push -u origin "$PLUGIN_BRANCH"
git ls-files public | head -3   # must list built assets
```

One scaffold commit is enough (it includes `.agents/skills/` and `pm-skills-lock.json`, so the team shares the same skill versions). If you also import existing assets, split the history: the scaffold, the imported baseline, then your work.

The pre-commit hook runs `composer cs` and `npm run lint`. `composer cs` rewrites the style problems it can fix, and warnings (for example a long line) do not fail the hook. If it fails, fix the reported problems and commit again. Do not use `--no-verify` unless the user agrees. If the push fails on authentication, follow [git-auth.md](references/git-auth.md), then push again.

### 8. Connect MCP and the API token

- Servers: `{PM_BASE_URL}/mcp/mcp-studio`, `/mcp/processes`, `/mcp/screens`, `/mcp/data-connectors`, `/mcp/flow-genies`.
- The plugin's MCP config is created during this session, and agents read it only at startup. Tell the developer to **restart the agent in the plugin folder** (new session), then authorize the servers there (`mcp-studio` again if the client asks). Do not try to call the other ProcessMaker MCP tools in the current session.
- Claude Code: open `/mcp` and authenticate each server. Cursor and VS Code: open the MCP settings and authorize each server. OpenCode: it reads `opencode.json` and starts OAuth on first use (`opencode mcp auth <name>`). Codex: run the `codex mcp add` / `codex mcp login` commands the wizard printed.
- After authorization, call `get-mcp-guidance` before any other ProcessMaker MCP tool, then load only the skills it points to.
- **API token (for the CLI fallback).** Step 5 obtains it through the authenticated MCP session and saves it locally. If that exchange was unavailable, report that CLI authentication is incomplete; the user may configure `PM_SYNC_TOKEN` locally in the private `.env` instead. Never request the token in chat.

### 9. Hand back

Tell the user to open **Admin › Plugins**, click **Plugin**, enter the repository URL and branch and click **Save**, which installs the plugin. For an existing plugin, use its **Update** action instead.

If the repository is private, ProcessMaker clones it from its **server**, which does not have the user's git login: the user enters a **read-only** username and token in that dialog themselves. It is a different credential from the one used here, and you never ask for it. Then finish with a checklist of what passed and what is left.

### 10. Cursor / VSCode Plugins

If current IDE is Cursor or VSCode or any compatible fork, install the extension at `extensions/bpmn-modeler2-0.2.4.vsix`

## Validation

- [ ] `install-prereqs.sh --check` passes.
- [ ] The plugin folder name equals the repository name.
- [ ] `.mcp.json`, `.cursor/mcp.json`, `.vscode/mcp.json` and `opencode.json` list 5 servers with the right base URL.
- [ ] `.agents/skills/` has the profile's skills, including `upsert-script-php`, `upsert-screen-yaml` and `upsert-process-bpmn`, and `pm-skills-lock.json` lists every installed one with its digest.
- [ ] `npm run prod` succeeded and `public/` is committed and pushed to `origin/{branch}`.
- [ ] `git-auth-check.sh` reported `reachable: true` before the first clone or push.
- [ ] No token was typed in the chat or written to a tracked file (`.env` is git-ignored), no remote URL has `user:token@`, and `git config credential.helper` was not set to `store`.

## Troubleshooting

| Symptom | Cause and fix |
| --- | --- |
| Wizard: "Repository name … must match the package name" | The folder name differs from the repo name. Re-run `create-project` with the repo name as the folder |
| Wizard stops: "Missing or outdated: node" | Install Node (step 2), load it with `eval "$(… --env)"`, then `php rename-project.php {folder}` |
| `node`, `npm` or `composer` not found right after installing | The shell started before the install. Run `eval "$(bash scripts/install-prereqs.sh --env)"` or open a new terminal |
| `git-auth-check` says `error_kind: auth` or `not_found` on a private repository | Not signed in. Follow [git-auth.md](references/git-auth.md): the user runs the sign-in command in their own terminal |
| `git-auth-check` says `forbidden` | Signed in with an account that cannot read it, or an organization that needs SSO authorization of the CLI. The user fixes the access; do not retry |
| The sign-in command hangs or cannot open a browser | `gui` is false (SSH session, container). Use the device-code command, or SSH ([git-auth.md](references/git-auth.md) section 3) |
| A git command waits for input in the agent's shell | Never let it prompt: run git with `GIT_TERMINAL_PROMPT=0`, then use the sign-in flow above |
| `git push` is rejected (non-fast-forward / unrelated histories) | The repository was created with a README or license. Use an empty repository (step 3); never force-push |
| Admin › Plugins: "The repository has no plugin code yet" | The skeleton was not pushed yet. Do step 7 |
| Install works, but Screen Builder says `No SFC bundled for <key>` | `public/` was not built and committed. Run `npm run prod`, commit, push, then Update the plugin |
| Install log: "Plugin does not have a … install command" | Plugin name and repository name differ. Rename so they match |
| `upsert-*` CLI: `SSL certificate problem` on a local `https://` host | Self-signed certificate. Add `--insecure` (or `PM_INSECURE=1` in `.env`), or `PM_CA_BUNDLE=/path/ca.pem`. Local development only |
| `test-storybook`: `__test is not defined` on every story at the first run | Vite was still optimizing dependencies. Start `npm run storybook`, open it once in a browser, then run `npm run test-storybook` again |
| `test-storybook`: "Executable doesn't exist" | Playwright browsers are not where the sandbox looks. Run `npx playwright install chromium`, or set `PLAYWRIGHT_BROWSERS_PATH` to `~/Library/Caches/ms-playwright` (macOS) |
| Skills missing in `.agents/skills/` | Step 5 was skipped or `mcp-studio` is not authorized. Authorize it, then repeat step 5 |
| `get-skills-archive` is not in the tool list | `mcp-studio` is not connected in this session. Add `{PM_BASE_URL}/mcp/mcp-studio`, authorize it with OAuth, restart the agent in the same folder and run the prompt again |
| A `download_url` returns 403 | The signed URL expired (about 10 minutes) or was altered. Call `get-skills-archive` again and use the fresh URL |
| A file's sha256 does not match the plan | Discard the file and download it again. If it still differs, stop and report it: do not keep the file |
