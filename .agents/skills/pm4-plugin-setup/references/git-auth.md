# Git authentication for the plugin repository

Read this when `scripts/git-auth-check.sh` (or `.ps1`) reports `reachable: false`, or when a `git clone` / `git push` fails on authentication.

**The rule:** the user signs in on their own machine, in their own terminal and browser. You show the command, wait, and check again. A token never passes through the chat, the prompt, a file or a URL. You never run an interactive login yourself: your shell has no terminal and no browser, so it would hang or fail.

## 1. Run the check

```bash
bash scripts/git-auth-check.sh --repo "$PLUGIN_REPO" [--platform "$GIT_PLATFORM"]
```

On Windows: `powershell -File scripts/git-auth-check.ps1 -Repo "$PLUGIN_REPO"`. It prints one JSON object and never prompts. Pass `--platform` only when `GIT_PLATFORM` is a real value (not `<ask me …>`) and the host is self-managed, for example `git.acme.com`.

| `error_kind` | Meaning | What to do |
| --- | --- | --- |
| *(empty, `reachable: true`)* | git already has working credentials | Nothing to do. Continue. |
| `auth` | no credential, or a wrong or expired one | Section 2 |
| `not_found` | wrong URL, **or a private repository you are not signed in to** (GitHub answers "not found" so it does not reveal that the repository exists) | Ask the user to confirm the URL. If it is right, treat it as `auth` |
| `forbidden` | signed in, but this account cannot read it, or the organization requires SSO authorization of the token | Tell the user which account is signed in (`gh auth status`) and that it needs access, or SSO authorization (GitHub: *Settings › Applications*, authorize the CLI for the organization). Do not retry |
| `network` | DNS, proxy, VPN or timeout | Ask the user to check the connection or VPN. Do not change credentials |
| `unknown` | anything else | Show the user the one-line symptom you saw and ask. Do not guess |

When `platform` is `unknown`, ask which provider hosts the repository (GitHub, GitLab, Bitbucket, Azure DevOps or other). That is not a secret. Then pass it with `--platform`.

## 2. Show the sign-in command

Pick the row for `platform`. Use `cli.<name>.installed` first: if the CLI is missing, go back to the prerequisites (`install-prereqs.sh --install --repo …`) instead of showing a login command that cannot run.

| Platform | CLI | With a browser | No browser (`gui: false`: SSH session, container, no display) |
| --- | --- | --- | --- |
| GitHub, GitHub Enterprise Server | `gh` | `gh auth login --hostname <host> --git-protocol https --web` then `gh auth setup-git --hostname <host>` | the same command: it prints a one-time code and a URL to open on any device |
| GitLab, self-managed GitLab | `glab` | `glab auth login --hostname <host> --web --setup-git-credential-helper` | `glab auth login --hostname <host> --device --setup-git-credential-helper` (needs a recent `glab`; the check already verified the flag exists) |
| Bitbucket Cloud | Git Credential Manager | the next `git` command opens a browser window to sign in | SSH (section 3) |
| Azure DevOps | Git Credential Manager | the next `git` command opens a browser window to sign in | `GCM_CREDENTIAL_STORE=…` needs a keyring: prefer SSH (section 3) |
| Anything else | none required | SSH (section 3), or whatever the host documents | SSH (section 3) |

Replace `<host>` with `host` from the check output. Use the check's own `host`, never one typed by the user.

Say it like this (adapt the names; keep it short):

> `<repo host>` needs you to sign in before I can push. In **your own terminal** (in Claude Code you can type `! <command>`), run:
>
> `<command>`
>
> It opens your browser (or shows a code to enter). Your token stays in your system keychain: it is never shown to me and never goes in the prompt or the repository. Tell me when it is done.

Then **wait**. When the user says it is done, run the check again.

**Agents without a terminal UI (Cursor, VS Code chat, other IDE panels).** There is no `!` prefix: tell the user to open the IDE's integrated terminal and paste the command, and give it as a code block they can copy. If you run something that prints an authorization URL or a one-time device code (for example `pm-auth.php login`), do not leave it in the tool output: that block is collapsed and the URL is not clickable. Repeat it in your message as a link, for example `[Authorize in your browser](https://…)` and `Code: **ABCD-1234**`, then wait. Only the public authorization URL and the device code may be shown, never a token.

- At most **2 attempts**. After the second failure, stop, show the symptom you saw, and offer SSH (section 3). Do not loop.
- If `credential_helpers` contains `store`, mention that git keeps tokens in a plain text file on this machine and suggest the OS keychain helper instead. Do not change it yourself.
- If `ssh_keys` is not empty and the user prefers SSH, section 3 needs no new key.

## 3. SSH instead of the browser

Use it when there is no browser, or the user prefers it, or a self-managed host has no OAuth application.

1. Ask the user to confirm that their key is registered with the host, or to add it (GitHub: `gh ssh-key add ~/.ssh/<key>.pub`; others: the host's *SSH keys* settings page). If they have no key, they create one with `ssh-keygen -t ed25519` in their own terminal and choose their own passphrase. Never create a key without a passphrase for them, and never read a private key.
2. Keep `PLUGIN_REPO` as the `https://` URL, because ProcessMaker clones from it. Tell git to use SSH for that host on this machine only:

   ```bash
   git config --global url."git@<host>:".insteadOf "https://<host>/"
   ```

   This changes the user's global git configuration: show the command and run it only after a yes.
3. Run the check again.

## 4. Existing repository, second machine

For `PLUGIN_MODE existing` the same rules apply to `git clone`, then to `git push`. A clone over `https` with the signed-in CLI needs nothing else.

## Never

- Ask for, accept, or repeat a token or password in the chat. If the user pastes one anyway, do not use it, tell them to revoke it, and continue with the sign-in command.
- Put a credential in a URL (`https://user:token@host/…`), in `.git/config`, in `.env`, in a script, or in a file you write.
- Run `gh auth login`, `glab auth login`, `ssh-keygen` or any other interactive sign-in yourself.
- Use `--with-token`, `--show-token`, `--insecure-storage`, `git config credential.helper store`, or read a CLI's credential file (`~/.config/gh/hosts.yml`, `~/.git-credentials`, `~/.config/glab-cli/config.yml`).
- Set `GIT_TERMINAL_PROMPT=1`, or pass `-c credential.helper=…` with a secret.
- Force-push, or use `--no-verify`, to get past an authentication problem.

## ProcessMaker's own access is separate

Signing in here only lets **this machine** clone and push. When the plugin is installed from Admin › Plugins, ProcessMaker clones it from its **server**, which does not have the user's login. If the repository is private, the user enters a **read-only** token there themselves (Admin › Plugins, in the dialog, or the server's `GITHUB_TOKEN`). That token is not needed in this session, and you never ask for it.
