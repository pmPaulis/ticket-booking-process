#!/usr/bin/env bash
# Can git reach the plugin repository with the credentials this machine already has, and what is
# available to sign in? Prints ONE JSON object (no secrets) and exits 0; the JSON is the answer.
#
# Usage:
#   git-auth-check.sh --repo URL [--platform github|gitlab|bitbucket|azure]
#   PLUGIN_REPO=URL git-auth-check.sh
#
#   --repo URL        the plugin repository. Credentials pasted into an https URL are dropped
#                     before git sees it, and only the host is ever printed.
#   --platform NAME   overrides the platform for a self-managed host the URL does not reveal.
#
# It never prompts, never signs in, never reads a token and never prints what git wrote on stderr
# (that text can contain the URL). Fields:
#   host, platform                github | gitlab | bitbucket | azure | unknown
#   reachable                     true when `git ls-remote` worked with the existing credentials
#   empty, branches               when reachable: no branch at all / how many
#   error_kind                    "" | auth | not_found | forbidden | network | unknown
#   maybe_private                 true for not_found: GitHub answers "not found" to private repositories
#   cli                           required CLI and, for each of gh / glab / gcm, installed and signed_in
#   credential_helpers            names only (osxkeychain, manager, store, ...). `store` keeps tokens in plain text
#   ssh_keys                      public key file names in ~/.ssh
#   gui, headless_reason          a browser can be opened here / ssh-session | container | no-display
#
# Exit codes: 0 always when it ran | 2 bad usage.
# Requires only bash and git.

set -uo pipefail

REPO="${PLUGIN_REPO:-}"
PLATFORM=""

while [ $# -gt 0 ]; do
  case "$1" in
    --repo)
      [ $# -ge 2 ] || { echo "--repo needs a repository URL" >&2; exit 2; }
      REPO="$2"
      shift
      ;;
    --repo=*) REPO="${1#--repo=}" ;;
    --platform)
      [ $# -ge 2 ] || { echo "--platform needs one of: github gitlab bitbucket azure" >&2; exit 2; }
      PLATFORM="$2"
      shift
      ;;
    --platform=*) PLATFORM="${1#--platform=}" ;;
    -h | --help)
      sed -n '/^set -uo pipefail/q;2,$p' "$0" | sed 's/^# \{0,1\}//'
      exit 0
      ;;
    *)
      echo "Unknown option: $1 (use --repo or --platform)" >&2
      exit 2
      ;;
  esac
  shift
done

case "$PLATFORM" in
  "" | github | gitlab | bitbucket | azure) ;;
  *) echo "Unknown platform: $PLATFORM (use github, gitlab, bitbucket or azure)" >&2; exit 2 ;;
esac
[ -n "$REPO" ] || { echo "Give the repository with --repo or PLUGIN_REPO" >&2; exit 2; }

have() { command -v "$1" >/dev/null 2>&1; }

# ---- host and platform (keep in sync with install-prereqs.sh) -------------------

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

# Drops user:token@ from an http(s) URL so a pasted credential is never used or echoed.
# An ssh:// or git@host: user is the account name, not a secret: it is kept.
strip_http_userinfo() {
  local url="$1" scheme rest authority
  case "$url" in
    [Hh][Tt][Tt][Pp]://* | [Hh][Tt][Tt][Pp][Ss]://*)
      scheme="${url%%://*}"
      rest="${url#*://}"
      authority="${rest%%/*}"
      printf '%s://%s%s' "$scheme" "${authority##*@}" "${rest#"$authority"}"
      ;;
    *) printf '%s' "$url" ;;
  esac
}

HOST="$(git_host_of "$REPO")"
PLATFORM="${PLATFORM:-$(platform_of_host "$HOST")}"
[ -n "$HOST" ] || HOST="$(default_host_of "$PLATFORM")"
PROBE_URL="$(strip_http_userinfo "$REPO")"

# ---- the probe --------------------------------------------------------------------

# No prompt of any kind: a terminal prompt, a Git Credential Manager window or an ssh passphrase would
# hang an agent that cannot answer. Existing credentials (keychain, helpers, ssh-agent) still work.
export GIT_TERMINAL_PROMPT=0
export GCM_INTERACTIVE=never
export GIT_HTTP_LOW_SPEED_LIMIT=1000
export GIT_HTTP_LOW_SPEED_TIME=15
: "${GIT_SSH_COMMAND:=ssh -o BatchMode=yes -o ConnectTimeout=15}"
export GIT_SSH_COMMAND

REACHABLE=false
EMPTY=null
BRANCHES=0
ERROR_KIND=""
MAYBE_PRIVATE=false

if have git; then
  ERR_FILE="$(mktemp "${TMPDIR:-/tmp}/git-auth-check.XXXXXX")"
  runner=()
  if have timeout; then runner=(timeout 40); elif have gtimeout; then runner=(gtimeout 40); fi
  HEADS="$(${runner[@]+"${runner[@]}"} git ls-remote --heads "$PROBE_URL" 2>"$ERR_FILE")"
  CODE=$?
  ERR="$(tr '[:upper:]' '[:lower:]' <"$ERR_FILE")"
  rm -f "$ERR_FILE"

  if [ "$CODE" -eq 0 ]; then
    REACHABLE=true
    BRANCHES="$(printf '%s\n' "$HEADS" | grep -c .)"
    if [ "$BRANCHES" -eq 0 ]; then EMPTY=true; else EMPTY=false; fi
  else
    case "$ERR" in
      *"authentication failed"* | *"could not read username"* | *"could not read password"* | *"terminal prompts disabled"* | *"permission denied (publickey"* | *"invalid credentials"* | *"access denied"* | *" 401"* | *"401 unauthorized"*)
        ERROR_KIND=auth
        ;;
      *"403"* | *"forbidden"*)
        ERROR_KIND=forbidden
        ;;
      *"repository not found"* | *"not found"* | *" 404"* | *"does not appear to be a git repository"*)
        ERROR_KIND=not_found
        MAYBE_PRIVATE=true
        ;;
      *"could not resolve host"* | *"failed to connect"* | *"timed out"* | *"network is unreachable"* | *"connection refused"* | *"low speed limit"* | *"connection reset"*)
        ERROR_KIND=network
        ;;
      *"could not read from remote repository"*)
        # Over ssh this is what a missing or wrong key looks like once the more specific line is absent.
        ERROR_KIND=auth
        ;;
      *)
        [ "$CODE" -eq 124 ] && ERROR_KIND=network || ERROR_KIND=unknown
        ;;
    esac
  fi
else
  ERROR_KIND=unknown
fi

# ---- what is available to sign in ----------------------------------------------------

# Exit codes only: no credential is read or printed.
signed_in() { # signed_in CLI -> true | false | null
  local cli="$1" help
  local -a args=()
  have "$cli" || { echo null; return; }
  [ -n "$HOST" ] || { echo null; return; }
  case "$cli" in
    gh)
      help="$(gh auth status --help 2>&1)"
      case "$help" in *--no-refresh*) args=(--no-refresh) ;; esac
      ;;
  esac
  if "$cli" auth status --hostname "$HOST" ${args[@]+"${args[@]}"} >/dev/null 2>&1; then echo true; else echo false; fi
}

installed() { if have "$1"; then echo true; else echo false; fi; }

GCM_INSTALLED=false
if have git-credential-manager || have git-credential-manager-core; then
  GCM_INSTALLED=true
elif have git && git credential-manager --version >/dev/null 2>&1; then
  GCM_INSTALLED=true
fi

REQUIRED_CLI=""
case "$PLATFORM" in
  github) REQUIRED_CLI=gh ;;
  gitlab) REQUIRED_CLI=glab ;;
  bitbucket | azure) REQUIRED_CLI=gcm ;;
esac

json_string() { printf '"%s"' "$(printf '%s' "$1" | sed 's/\\/\\\\/g; s/"/\\"/g')"; }

json_list() { # one JSON string per argument
  local first=1 item
  printf '['
  for item in "$@"; do
    [ "$first" -eq 1 ] || printf ', '
    first=0
    json_string "$item"
  done
  printf ']'
}

HELPERS=()
if have git; then
  while IFS= read -r line; do
    [ -n "$line" ] || continue
    line="${line#!}"
    name="${line%% *}"
    HELPERS+=("$(basename "$name")")
  done < <(git config --get-all credential.helper 2>/dev/null)
fi

KEYS=()
for key in "$HOME"/.ssh/*.pub; do
  [ -e "$key" ] && KEYS+=("$(basename "$key")")
done

HEADLESS=""
if [ -n "${SSH_CONNECTION:-}${SSH_TTY:-}" ]; then
  HEADLESS=ssh-session
elif [ -f /.dockerenv ] || grep -qaE 'docker|kubepods|containerd' /proc/1/cgroup 2>/dev/null; then
  HEADLESS=container
elif [ "$(uname -s)" = Linux ] && [ -z "${DISPLAY:-}${WAYLAND_DISPLAY:-}" ]; then
  HEADLESS=no-display
fi
if [ -z "$HEADLESS" ]; then GUI=true; else GUI=false; fi

printf '{\n'
printf '  "host": %s,\n' "$(json_string "$HOST")"
printf '  "platform": %s,\n' "$(json_string "$PLATFORM")"
printf '  "reachable": %s,\n' "$REACHABLE"
printf '  "empty": %s,\n' "$EMPTY"
printf '  "branches": %s,\n' "$BRANCHES"
printf '  "error_kind": %s,\n' "$(json_string "$ERROR_KIND")"
printf '  "maybe_private": %s,\n' "$MAYBE_PRIVATE"
printf '  "cli": {\n'
printf '    "required": %s,\n' "$(json_string "$REQUIRED_CLI")"
printf '    "gh": {"installed": %s, "signed_in": %s},\n' "$(installed gh)" "$(signed_in gh)"
printf '    "glab": {"installed": %s, "signed_in": %s},\n' "$(installed glab)" "$(signed_in glab)"
printf '    "gcm": {"installed": %s}\n' "$GCM_INSTALLED"
printf '  },\n'
printf '  "credential_helpers": %s,\n' "$(json_list ${HELPERS[@]+"${HELPERS[@]}"})"
printf '  "ssh_keys": %s,\n' "$(json_list ${KEYS[@]+"${KEYS[@]}"})"
printf '  "gui": %s,\n' "$GUI"
printf '  "headless_reason": %s\n' "$(json_string "$HEADLESS")"
printf '}\n'
exit 0
