# Installing the prerequisites by OS

`scripts/install-prereqs.sh` does this for macOS and Ubuntu/Debian. This page is the manual version and the reference for what the script runs.

Requirements: Git, Node.js >= 22 (24 recommended) with npm, PHP >= 8.4 with `curl json mbstring tokenizer xmlwriter simplexml`, Composer 2, and **the command line tool of the plugin repository's git host** (see [Git host CLI](#git-host-cli)).

## Who installs what

| Layer | Installs | Why |
| --- | --- | --- |
| Prompt from the Create Plugin dialog | Git and Node.js, only if missing | Node builds the plugin assets; the skills themselves come from MCP Studio |
| This skill (`install-prereqs.sh --repo "$PLUGIN_REPO"`) | PHP, extensions, Composer and the git host CLI, then re-checks everything | needs Node/Git first |
| Skeleton (`composer doctor`) | nothing, it only verifies | fails fast with a table |

## macOS (Homebrew)

```bash
brew install git node php composer
```

Homebrew PHP includes the required extensions. If Homebrew is missing, install it from https://brew.sh (it needs your password).

## Ubuntu

```bash
sudo apt-get update && sudo apt-get install -y git curl unzip ca-certificates software-properties-common
sudo add-apt-repository -y ppa:ondrej/php
sudo apt-get update
sudo apt-get install -y php8.4-cli php8.4-curl php8.4-mbstring php8.4-xml
```

Ubuntu 24.04 ships PHP 8.3, so the PPA is needed. `tokenizer`, `xmlwriter`, `simplexml` and `json` come with `php8.4-cli` / `php8.4-xml`.

## Debian

Same packages, from https://packages.sury.org/php/ (follow its instructions to add the signing key and the repository, then `apt-get install php8.4-cli php8.4-curl php8.4-mbstring php8.4-xml`). The script automates this, but it has only been tested on Ubuntu.

## Git host CLI

The agent pushes the plugin with **your** git credentials, so the CLI that signs you in to the repository's host is a requirement. Pass the repository so the script picks the right one (it reads only the host of the URL and never prints a credential):

```bash
bash scripts/install-prereqs.sh --check --repo "$PLUGIN_REPO"
bash scripts/install-prereqs.sh --install --repo "$PLUGIN_REPO"
# A self-managed host the URL does not reveal (git.acme.com): name the platform.
bash scripts/install-prereqs.sh --check --repo https://git.acme.com/org/plugin.git --platform gitlab
```

| Host | CLI | macOS | Ubuntu/Debian | Windows |
| --- | --- | --- | --- | --- |
| GitHub (github.com, GitHub Enterprise Server) | `gh` | `brew install gh` | The official apt repository (below) | `winget install --id GitHub.cli --source winget` |
| GitLab (gitlab.com, self-managed) | `glab` | `brew install glab` | `sudo snap install glab`, or Homebrew on Linux. There is no official apt package | `winget install --id glab.glab -e` |
| Bitbucket Cloud, Azure DevOps | Git Credential Manager (`git-credential-manager`) | `brew install --cask git-credential-manager` | Download the `.deb` from the [releases page](https://github.com/git-ecosystem/git-credential-manager/releases), `sudo dpkg -i <file>` | Ships with Git for Windows |
| Another host | none is required | | | |

After installing Git Credential Manager run `git-credential-manager configure` so Git uses it.

The check uses capability probes, not version numbers: `gh` must support `gh auth setup-git`, and `glab` must support `glab auth login --setup-git-credential-helper`. A CLI that fails the probe is reported as too old: update it.

**`gh` on Ubuntu/Debian** (the official repository; the script runs the same steps):

```bash
sudo mkdir -p -m 755 /etc/apt/keyrings
curl -fsSL https://cli.github.com/packages/githubcli-archive-keyring.gpg | sudo tee /etc/apt/keyrings/githubcli-archive-keyring.gpg > /dev/null
sudo chmod go+r /etc/apt/keyrings/githubcli-archive-keyring.gpg
echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/githubcli-archive-keyring.gpg] https://cli.github.com/packages stable main" | sudo tee /etc/apt/sources.list.d/github-cli.list > /dev/null
sudo apt-get update && sudo apt-get install -y gh
```

**`glab` from snap** needs two connections, otherwise it cannot reach your SSH keys or the OS keyring and stores the login in plain text:

```bash
sudo snap connect glab:ssh-keys
sudo snap connect glab:password-manager-service
```

Installing the CLI is not signing in. The script only reports, in the `git auth` row, whether git is already signed in to the host (`signed in`, `not signed in`, or whether a credential manager is configured). That row is never a failure: **you** sign in, in your own terminal and browser, when the agent asks. The script never signs in, reads a token or prints one.

## Which Node.js version

- **Minimum 22, recommended 24.** Node 20 reached end-of-life on 2026-04-30 and no longer receives security fixes, so the scripts reject it. 22 is supported until 2027-04-30; 24 until 2028-04-30 (and matches the Node in ProcessMaker's Docker image); 26 is the newest LTS and also works.
- **Keep the latest patch of your line.** Security fixes ship as patch releases (for example the 2026-11-11 security release is in 22.23.5, 24.22.3 and 26.13.1). `nvm install 24`, Homebrew and `winget` install the latest patch; update regularly with `nvm install 24` (it fetches the newest 24.x patch), `brew upgrade node` or `winget upgrade OpenJS.NodeJS.LTS`.
- Check the schedule at https://nodejs.org/en/about/previous-releases and the advisories at https://nodejs.org/en/blog/vulnerability.

## Node.js without sudo (Linux)

```bash
curl -fsSL https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.3/install.sh | bash
. "$HOME/.nvm/nvm.sh" && nvm install 24 && nvm alias default 24
```

## Composer without sudo (Linux)

Use the official installer and verify its signature:

```bash
EXPECTED="$(curl -fsSL https://composer.github.io/installer.sig)"
curl -fsSL https://getcomposer.org/installer -o /tmp/composer-setup.php
[ "$EXPECTED" = "$(php -r "echo hash_file('sha384', '/tmp/composer-setup.php');")" ] || { echo "bad signature"; exit 1; }
mkdir -p ~/.local/bin && php /tmp/composer-setup.php --install-dir="$HOME/.local/bin" --filename=composer
```

Make sure `~/.local/bin` is on your `PATH`.

## Windows

Use **WSL2** and follow the Ubuntu steps (or run `install-prereqs.sh --install` inside WSL):

```powershell
wsl --install -d Ubuntu
```

Windows PHP builds ship without a `php.ini`, so the required extensions are disabled by default; that is why `install-prereqs.ps1` installs only Git, Node.js and the git host CLI (via `winget`) and checks the rest. It takes `-Repo <url>` and `-Platform github|gitlab|bitbucket|azure` like the shell script. Laravel Herd for Windows also bundles PHP, Composer and Node. `install-prereqs.ps1` has not been tested on a real Windows machine yet.

## No local install: Docker

If you run ProcessMaker core in the Docker dev stack (`pm4_core` container with `./processmaker` mounted at `/core`), the container already has PHP, Composer and Node, and the plugin appears in `storage/plugins` on your host. See the skeleton README for the command.

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| `php -v` still shows an old version | Several PHP versions are installed. On Ubuntu: `sudo update-alternatives --set php /usr/bin/php8.4`. With Homebrew: `brew link --overwrite php` |
| `curl` / `mbstring` / `xml` extension missing | Install `php8.4-curl php8.4-mbstring php8.4-xml` (Ubuntu/Debian), or check which `php` is first on your `PATH` |
| `node` / `composer` not found after installing | The shell started before the install: open a new terminal or run `eval "$(bash scripts/install-prereqs.sh --env)"` |
| The `gh` / `glab` / `gcm` row says `missing or too old` | Install or update it (table above). `glab` needs `--setup-git-credential-helper` support in `glab auth login`; `gh` needs `gh auth setup-git` |
| The `git auth` row says `not signed in` | Not a failure. The agent will show you the sign-in command for your host; run it in your own terminal |
| `glab` from snap keeps the login in a plain file | Run the two `sudo snap connect glab:…` commands above, then `glab auth login` again |
| `sudo` asks for a password and the agent cannot answer | Run the printed `sudo …` command yourself (Claude Code: `! sudo …`), then run the script again |
