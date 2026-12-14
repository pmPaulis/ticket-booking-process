#!/usr/bin/env bash
# Check (default) or install the prerequisites for a ProcessMaker plugin workspace
# built from processmaker/package-skeleton: git, Node.js >= 22 (+ npm),
# PHP >= 8.4 (+ extensions), Composer 2 and, when the plugin repository is known, the
# command line tool that signs the user in to its git host (gh, glab or Git Credential Manager).
#
# Usage:
#   install-prereqs.sh [--check]     print a table; exit 1 when something is missing
#   install-prereqs.sh --install     install only what is missing, then re-check
#   eval "$(install-prereqs.sh --env)"   put user-space installs (nvm Node, ~/.local/bin Composer)
#                                    on PATH in the current shell; run it before npm/composer
#
# Git host (optional, combine with --check or --install):
#   --repo URL        the plugin repository (or set PLUGIN_REPO). Only its host is read and printed.
#   --platform NAME   github | gitlab | bitbucket | azure. Use it for a self-managed host the URL
#                     does not reveal. github -> gh, gitlab -> glab, bitbucket/azure -> Git Credential Manager.
#   The CLI is a requirement. Being signed in is only reported ("git auth" row): signing in is done by
#   the user, never by this script. No credential is read or printed.
#
# Exit codes: 0 all good | 1 something missing or failed | 2 a step needs sudo that
# cannot run non-interactively (the exact command is printed; ask the user to run it).
#
# Supported: macOS (Homebrew), Ubuntu/Debian (apt, snap for glab). Elsewhere it prints what to install.
# User-space installs (nvm, Composer into ~/.local/bin) are preferred over system ones.

set -uo pipefail

MODE="check"
REQ_PHP="8.4"
# Node 20 is end-of-life (no security fixes). 22 is the minimum, 24 is installed by default.
REQ_NODE=22
PHP_EXTENSIONS=(curl json mbstring tokenizer xmlwriter simplexml)
NVM_VERSION="v0.40.3"
NODE_INSTALL_VERSION=24

REPO="${PLUGIN_REPO:-}"
PLATFORM=""

while [ $# -gt 0 ]; do
  case "$1" in
    --check) MODE="check" ;;
    --install) MODE="install" ;;
    --env) MODE="env" ;;
    --repo)
      [ $# -ge 2 ] || { echo "--repo needs a repository URL" >&2; exit 1; }
      REPO="$2"
      shift
      ;;
    --repo=*) REPO="${1#--repo=}" ;;
    --platform)
      [ $# -ge 2 ] || { echo "--platform needs one of: github gitlab bitbucket azure" >&2; exit 1; }
      PLATFORM="$2"
      shift
      ;;
    --platform=*) PLATFORM="${1#--platform=}" ;;
    -h | --help)
      sed -n '/^set -uo pipefail/q;2,$p' "$0" | sed 's/^# \{0,1\}//'
      exit 0
      ;;
    *)
      echo "Unknown option: $1 (use --check, --install, --env, --repo or --platform)" >&2
      exit 1
      ;;
  esac
  shift
done

case "$PLATFORM" in
  "" | github | gitlab | bitbucket | azure) ;;
  *)
    echo "Unknown platform: $PLATFORM (use github, gitlab, bitbucket or azure)" >&2
    exit 1
    ;;
esac

OS="$(uname -s)"
NEEDS_MANUAL=0

# User-space installs (nvm, ~/.local/bin) are only on PATH once a shell profile is loaded,
# which non-interactive shells (agents, CI) do not do. Put them on PATH explicitly.
# shellcheck disable=SC2016
ENV_SNIPPET='export NVM_DIR="${NVM_DIR:-$HOME/.nvm}"; [ -s "$NVM_DIR/nvm.sh" ] && . "$NVM_DIR/nvm.sh" >/dev/null 2>&1; case ":$PATH:" in *":$HOME/.local/bin:"*) ;; *) [ -d "$HOME/.local/bin" ] && export PATH="$HOME/.local/bin:$PATH" ;; esac'

if [ "$MODE" = env ]; then
  printf '%s\n' "$ENV_SNIPPET"
  exit 0
fi
eval "$ENV_SNIPPET"

have() { command -v "$1" >/dev/null 2>&1; }

version_ge() { # version_ge FOUND REQUIRED  (dotted versions)
  [ "$(printf '%s\n%s\n' "$2" "$1" | sort -V | head -n1)" = "$2" ]
}

extract_version() { grep -oE '[0-9]+\.[0-9]+(\.[0-9]+)?' | head -n1; }

php_version() { have php && php -r 'echo PHP_MAJOR_VERSION.".".PHP_MINOR_VERSION;' 2>/dev/null; }
node_major() { have node && node --version 2>/dev/null | sed -E 's/^v([0-9]+).*/\1/'; }

missing_php_extensions() {
  have php || return 0
  local ext
  for ext in "${PHP_EXTENSIONS[@]}"; do
    php -r "exit(extension_loaded('$ext') ? 0 : 1);" 2>/dev/null || printf '%s ' "$ext"
  done
}

# ---- git host -----------------------------------------------------------------

# The host of a git remote: https://host/org/repo, ssh://git@host/org/repo or git@host:org/repo.
# Userinfo (user:token@) and the port are dropped, lowercase. Empty when it is not a remote address.
# Same rule as gitHostOf() in ProcessMaker's setup prompt.
git_host_of() {
  local url="$1" host=""
  case "$url" in
    [Hh][Tt][Tt][Pp]://* | [Hh][Tt][Tt][Pp][Ss]://* | [Ss][Ss][Hh]://* | [Gg][Ii][Tt]://*)
      host="${url#*://}"
      host="${host%%/*}"
      host="${host##*@}"
      host="${host%%:*}"
      ;;
    *@*:*)
      host="${url#*@}"
      host="${host%%:*}"
      ;;
  esac
  printf '%s' "$host" | tr '[:upper:]' '[:lower:]'
}

# github | gitlab | bitbucket | azure | unknown. Self-managed hosts are recognised by their first label.
platform_of_host() {
  local host="$1" first
  case "$host" in
    "") echo unknown; return ;;
    dev.azure.com | *.visualstudio.com) echo azure; return ;;
    bitbucket.org) echo bitbucket; return ;;
  esac
  first="${host%%.*}"
  case "$first" in
    github | gitlab) echo "$first" ;;
    *) echo unknown ;;
  esac
}

default_host_of() {
  case "$1" in
    github) echo github.com ;;
    gitlab) echo gitlab.com ;;
    bitbucket) echo bitbucket.org ;;
    azure) echo dev.azure.com ;;
  esac
}

# The CLI that signs the user in: gh, glab or gcm (Git Credential Manager). Empty when unknown.
git_cli_for() {
  case "$1" in
    github) echo gh ;;
    gitlab) echo glab ;;
    bitbucket | azure) echo gcm ;;
  esac
}

GIT_HOST=""
GIT_PLATFORM=""
GIT_CLI=""
if [ -n "$REPO" ] || [ -n "$PLATFORM" ]; then
  GIT_HOST="$(git_host_of "$REPO")"
  GIT_PLATFORM="${PLATFORM:-$(platform_of_host "$GIT_HOST")}"
  [ -n "$GIT_HOST" ] || GIT_HOST="$(default_host_of "$GIT_PLATFORM")"
  GIT_CLI="$(git_cli_for "$GIT_PLATFORM")"
fi

# ---- checks -----------------------------------------------------------------

ok_git() { have git; }
ok_node() { local m; m="$(node_major)"; [ -n "$m" ] && [ "$m" -ge "$REQ_NODE" ] && have npm; }
ok_php() { local v; v="$(php_version)"; [ -n "$v" ] && version_ge "$v" "$REQ_PHP"; }
ok_php_ext() { have php && [ -z "$(missing_php_extensions)" ]; }
have_gcm() {
  have git-credential-manager || have git-credential-manager-core || git credential-manager --version >/dev/null 2>&1
}
# Capability probes instead of version pins: the flags the sign-in commands use must exist.
ok_git_cli() {
  local help
  case "$GIT_CLI" in
    "") return 0 ;;
    gh) have gh && gh auth setup-git --help >/dev/null 2>&1 ;;
    glab)
      have glab || return 1
      help="$(glab auth login --help 2>&1)"
      case "$help" in *--setup-git-credential-helper*) return 0 ;; *) return 1 ;; esac
      ;;
    gcm) have_gcm ;;
  esac
}
ok_composer() { have composer && [ "$(composer --version 2>/dev/null | extract_version | cut -d. -f1)" -ge 2 ] 2>/dev/null; }

row() { # row STATUS TOOL REQUIRED FOUND
  printf '  %-5s %-15s %-40s %s\n' "$1" "$2" "$3" "$4"
}

# Informational: is git already signed in to the host? Exit codes only; no credential is read or printed.
git_auth_state() {
  local help
  local -a args=()
  case "$GIT_CLI" in
    gh)
      have gh || { echo "gh is not installed"; return; }
      help="$(gh auth status --help 2>&1)"
      case "$help" in *--no-refresh*) args=(--no-refresh) ;; esac
      if gh auth status --hostname "$GIT_HOST" ${args[@]+"${args[@]}"} >/dev/null 2>&1; then echo "signed in"; else echo "not signed in"; fi
      ;;
    glab)
      have glab || { echo "glab is not installed"; return; }
      if glab auth status --hostname "$GIT_HOST" >/dev/null 2>&1; then echo "signed in"; else echo "not signed in"; fi
      ;;
    gcm)
      case "$(git config --get-all credential.helper 2>/dev/null)" in
        *manager*) echo "credential manager configured" ;;
        *) echo "credential manager not configured" ;;
      esac
      ;;
  esac
}

cli_version() {
  case "$GIT_CLI" in
    gh) gh --version 2>/dev/null | extract_version ;;
    glab) glab --version 2>/dev/null | extract_version ;;
    gcm) { git-credential-manager --version 2>/dev/null || git credential-manager --version 2>/dev/null; } | extract_version ;;
  esac
}

print_git_host_rows() {
  [ -n "$GIT_PLATFORM" ] || return 0
  if [ -z "$GIT_CLI" ]; then
    row INFO "git host" "${GIT_HOST:-unknown host}" "unrecognised: ask the user which git provider it is"
    return 0
  fi
  local found state
  found="$(cli_version)"
  if ok_git_cli; then
    row OK "$GIT_CLI" "for ${GIT_PLATFORM} (${GIT_HOST})" "${found}"
  elif [ -n "$found" ]; then
    row FAIL "$GIT_CLI" "for ${GIT_PLATFORM} (${GIT_HOST})" "${found} is too old: update it"
  else
    row FAIL "$GIT_CLI" "for ${GIT_PLATFORM} (${GIT_HOST})" "missing"
  fi
  # Whether git is signed in only matters once the CLI that signs it in is usable.
  ok_git_cli || return 0
  state="$(git_auth_state)"
  case "$state" in
    "signed in" | "credential manager configured") row INFO "git auth" "${GIT_HOST}" "${state}" ;;
    *) row WARN "git auth" "${GIT_HOST}" "${state} (not a failure: the user signs in when the agent asks)" ;;
  esac
}

print_table() {
  echo
  row "" "tool" "required" "found"
  local found
  found="$(git --version 2>/dev/null | extract_version)"
  ok_git && row OK git "installed" "${found}" || row FAIL git "installed" "missing"
  found="$(node --version 2>/dev/null)"
  ok_node && row OK node "Node >= ${REQ_NODE}, npm" "${found}" ||
    row FAIL node "Node >= ${REQ_NODE}, npm" "${found:-missing}"
  found="$(php_version)"
  ok_php && row OK php ">= ${REQ_PHP}" "${found}" || row FAIL php ">= ${REQ_PHP}" "${found:-missing}"
  local missing
  missing="$(missing_php_extensions)"
  if ! have php; then
    row FAIL "php extensions" "${PHP_EXTENSIONS[*]}" "php not installed"
  elif [ -z "$missing" ]; then
    row OK "php extensions" "${PHP_EXTENSIONS[*]}" "all loaded"
  else
    row FAIL "php extensions" "${PHP_EXTENSIONS[*]}" "missing: ${missing}"
  fi
  found="$(composer --version 2>/dev/null | extract_version)"
  ok_composer && row OK composer "2.x" "${found}" || row FAIL composer "2.x" "${found:-missing}"
  print_git_host_rows
  echo
}

all_ok() { ok_git && ok_node && ok_php && ok_php_ext && ok_composer && ok_git_cli; }

# ---- install helpers --------------------------------------------------------

# Run a command that needs root. Never prompts for a password (agents cannot type one).
run_priv() {
  if [ "$(id -u)" -eq 0 ]; then
    "$@"
  elif have sudo && sudo -n true 2>/dev/null; then
    sudo -n "$@"
  else
    echo "  ! This step needs administrator rights. Run it yourself, then re-run this script:" >&2
    echo "      sudo $*" >&2
    NEEDS_MANUAL=1
    return 1
  fi
}

step() { echo "  -> $*"; }

apt_update_once() {
  [ -n "${APT_UPDATED:-}" ] || { run_priv apt-get update -y && APT_UPDATED=1; }
}

is_ubuntu() { [ -r /etc/os-release ] && grep -qi '^ID=ubuntu' /etc/os-release; }
is_debian() { [ -r /etc/os-release ] && grep -qi '^ID=debian' /etc/os-release; }

install_git() {
  if [ "$OS" = Darwin ]; then
    brew_install git
  elif have apt-get; then
    apt_update_once && step "apt-get install git" && run_priv apt-get install -y git
  else
    unsupported git
  fi
}

install_node() {
  if [ "$OS" = Darwin ]; then
    brew_install node
  elif have curl || have wget; then
    step "installing nvm ${NVM_VERSION} (user space, no sudo) and Node ${NODE_INSTALL_VERSION}"
    export NVM_DIR="${NVM_DIR:-$HOME/.nvm}"
    if [ ! -s "$NVM_DIR/nvm.sh" ]; then
      if have curl; then
        curl -fsSL "https://raw.githubusercontent.com/nvm-sh/nvm/${NVM_VERSION}/install.sh" | bash || return 1
      else
        wget -qO- "https://raw.githubusercontent.com/nvm-sh/nvm/${NVM_VERSION}/install.sh" | bash || return 1
      fi
    fi
    # shellcheck disable=SC1091
    . "$NVM_DIR/nvm.sh" && nvm install "$NODE_INSTALL_VERSION" && nvm alias default "$NODE_INSTALL_VERSION"
  else
    echo "  ! curl or wget is required to install nvm; install curl first (apt-get install -y curl)." >&2
    return 1
  fi
}

install_php() {
  if [ "$OS" = Darwin ]; then
    brew_install php
  elif is_ubuntu; then
    step "PHP ${REQ_PHP} from ppa:ondrej/php"
    apt_update_once || return 1
    run_priv apt-get install -y software-properties-common ca-certificates curl || return 1
    run_priv add-apt-repository -y ppa:ondrej/php || return 1
    run_priv apt-get update -y || return 1
    install_php_packages
  elif is_debian; then
    step "PHP ${REQ_PHP} from packages.sury.org"
    apt_update_once || return 1
    run_priv apt-get install -y lsb-release ca-certificates curl || return 1
    run_priv curl -sSLo /tmp/debsuryorg-archive-keyring.deb https://packages.sury.org/debsuryorg-archive-keyring.deb || return 1
    run_priv dpkg -i /tmp/debsuryorg-archive-keyring.deb || return 1
    run_priv sh -c 'echo "deb [signed-by=/usr/share/keyrings/debsuryorg-archive-keyring.gpg] https://packages.sury.org/php/ $(lsb_release -sc) main" > /etc/apt/sources.list.d/php.list' || return 1
    run_priv apt-get update -y || return 1
    install_php_packages
  else
    unsupported php
  fi
}

install_php_packages() {
  run_priv apt-get install -y "php${REQ_PHP}-cli" "php${REQ_PHP}-curl" "php${REQ_PHP}-mbstring" "php${REQ_PHP}-xml" || return 1
  # Make `php` point at the new version when several are installed.
  if have update-alternatives && [ -x "/usr/bin/php${REQ_PHP}" ]; then
    run_priv update-alternatives --set php "/usr/bin/php${REQ_PHP}" || true
  fi
}

install_php_extensions() {
  if [ "$OS" = Darwin ]; then
    echo "  ! Homebrew PHP bundles these extensions. Check that \`php\` is the Homebrew one: which php" >&2
    return 1
  elif have apt-get && have php; then
    run_priv apt-get install -y "php${REQ_PHP}-curl" "php${REQ_PHP}-mbstring" "php${REQ_PHP}-xml"
  else
    unsupported "php extensions"
  fi
}

install_composer() {
  if [ "$OS" = Darwin ]; then
    brew_install composer
    return
  fi
  have php && have curl || { echo "  ! Composer needs php and curl first." >&2; return 1; }
  step "installing Composer into ~/.local/bin (installer signature verified)"
  local tmp expected actual
  tmp="$(mktemp -d)"
  expected="$(curl -fsSL https://composer.github.io/installer.sig)" || return 1
  curl -fsSL https://getcomposer.org/installer -o "$tmp/composer-setup.php" || return 1
  actual="$(php -r "echo hash_file('sha384', '$tmp/composer-setup.php');")"
  if [ -z "$expected" ] || [ "$expected" != "$actual" ]; then
    echo "  ! Composer installer signature mismatch; not running it." >&2
    rm -rf "$tmp"
    return 1
  fi
  mkdir -p "$HOME/.local/bin"
  php "$tmp/composer-setup.php" --quiet --install-dir="$HOME/.local/bin" --filename=composer
  local status=$?
  rm -rf "$tmp"
  case ":$PATH:" in
    *":$HOME/.local/bin:"*) ;;
    *) export PATH="$HOME/.local/bin:$PATH"; echo "  ! Add ~/.local/bin to your PATH (e.g. in ~/.bashrc or ~/.zshrc)." ;;
  esac
  return $status
}

install_gh() {
  if [ "$OS" = Darwin ]; then
    brew_install gh
  elif have apt-get; then
    # The official GitHub CLI apt repository (https://github.com/cli/cli/blob/trunk/docs/install_linux.md).
    step "GitHub CLI from the official apt repository cli.github.com"
    run_priv sh -c 'mkdir -p -m 755 /etc/apt/keyrings && curl -fsSL https://cli.github.com/packages/githubcli-archive-keyring.gpg -o /etc/apt/keyrings/githubcli-archive-keyring.gpg && chmod go+r /etc/apt/keyrings/githubcli-archive-keyring.gpg' || return 1
    run_priv sh -c 'mkdir -p -m 755 /etc/apt/sources.list.d && echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/githubcli-archive-keyring.gpg] https://cli.github.com/packages stable main" > /etc/apt/sources.list.d/github-cli.list' || return 1
    run_priv apt-get update -y || return 1
    run_priv apt-get install -y gh
  else
    unsupported gh
  fi
}

install_glab() {
  if [ "$OS" = Darwin ] || have brew; then
    brew_install glab
  elif have snap; then
    step "snap install glab"
    run_priv snap install glab || return 1
    # Without these, glab cannot reach SSH keys or the OS keyring and falls back to plaintext storage.
    run_priv snap connect glab:ssh-keys || true
    run_priv snap connect glab:password-manager-service || true
  else
    echo "  ! glab has no official apt package. Install Homebrew or snap, or see https://gitlab.com/gitlab-org/cli#installation" >&2
    unsupported glab
  fi
}

install_gcm() {
  if [ "$OS" = Darwin ]; then
    have brew || { manual_brew; return 1; }
    step "brew install --cask git-credential-manager"
    brew install --cask git-credential-manager
  else
    echo "  ! Install Git Credential Manager from https://github.com/git-ecosystem/git-credential-manager/releases :" >&2
    echo "      Debian/Ubuntu: sudo dpkg -i <the .deb you downloaded>    other Linux: extract the tarball into /usr/local/bin" >&2
    echo "      then run: git-credential-manager configure" >&2
    NEEDS_MANUAL=1
    return 1
  fi
}

install_git_cli() {
  case "$GIT_CLI" in
    gh) install_gh ;;
    glab) install_glab ;;
    gcm) install_gcm ;;
  esac
}

brew_install() {
  have brew || { manual_brew; return 1; }
  step "brew install $*"
  brew install "$@"
}

manual_brew() {
  echo "  ! Homebrew is required on macOS. Install it from https://brew.sh (needs your password), then re-run." >&2
  NEEDS_MANUAL=1
  return 1
}

unsupported() {
  echo "  ! Automatic install of $1 is not supported on this system. See references/os-install.md." >&2
  return 1
}

# ---- main -------------------------------------------------------------------

print_table
if all_ok; then
  echo "All requirements are satisfied."
  exit 0
fi

if [ "$MODE" = check ]; then
  echo "Some requirements are missing. Re-run with --install to install them (asks for no password; sudo steps are printed)."
  exit 1
fi

echo "Installing missing requirements..."
if [ "$OS" = Linux ] && have apt-get; then
  # Base tools used by the steps below (nvm, Composer installer, Composer dist downloads).
  step "base tools: curl, ca-certificates, unzip"
  apt_update_once && run_priv apt-get install -y curl ca-certificates unzip
  if [ "$NEEDS_MANUAL" -eq 1 ]; then
    # Later steps depend on these tools; stop instead of printing misleading follow-up errors.
    echo "Run the command above yourself, then run this script again."
    exit 2
  fi
fi
ok_git || install_git
ok_node || install_node
ok_php || install_php
if have php && ok_php && ! ok_php_ext; then install_php_extensions; fi
ok_composer || install_composer
ok_git_cli || install_git_cli

hash -r 2>/dev/null || true
print_table
if all_ok; then
  echo "All requirements are satisfied. If a tool is still not found in a new shell, open a new terminal (PATH changed)."
  exit 0
fi
if [ "$NEEDS_MANUAL" -eq 1 ]; then
  echo "Some steps need your action (see messages above). Run them, then run this script again."
  exit 2
fi
echo "Some requirements are still missing; see messages above and references/os-install.md."
exit 1
