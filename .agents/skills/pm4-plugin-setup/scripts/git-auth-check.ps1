<#
.SYNOPSIS
  Can git reach the plugin repository with the credentials this machine already has, and what is
  available to sign in? Prints ONE JSON object (no secrets).

.DESCRIPTION
  Windows counterpart of git-auth-check.sh, with the same fields: host, platform, reachable, empty,
  branches, error_kind (auth | not_found | forbidden | network | unknown), maybe_private, cli,
  credential_helpers, ssh_keys, gui, headless_reason.

  It never prompts, never signs in, never reads a token and never prints what git wrote on stderr
  (that text can contain the URL). Credentials pasted into an https URL are dropped before git sees it.
  Inside WSL use git-auth-check.sh instead.

  Status: best effort, not yet tested on a real Windows machine.

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File git-auth-check.ps1 -Repo https://github.com/org/plugin.git
#>
param(
  [string]$Repo = $env:PLUGIN_REPO,
  [ValidateSet('', 'github', 'gitlab', 'bitbucket', 'azure')][string]$Platform = ''
)

$ErrorActionPreference = 'Continue'
if (-not $Repo) { [Console]::Error.WriteLine('Give the repository with -Repo or PLUGIN_REPO'); exit 2 }

function Test-Command($name) { [bool](Get-Command $name -ErrorAction SilentlyContinue) }

# ---- host and platform (keep in sync with install-prereqs.ps1) -----------------------

function Get-GitHost($url) {
  $value = $url.Trim()
  if ($value -match '^(https?|ssh|git)://(?<authority>[^/]*)') {
    $hostPart = ($Matches['authority'] -split '@')[-1]
    return (($hostPart -split ':')[0]).ToLower()
  }
  if ($value -match '^[^@/\s:]+@(?<hostname>[^:/\s]+):(?!//)') { return $Matches['hostname'].ToLower() }
  return ''
}

function Get-GitPlatform($gitHost) {
  if (-not $gitHost) { return 'unknown' }
  if ($gitHost -eq 'dev.azure.com' -or $gitHost.EndsWith('.visualstudio.com')) { return 'azure' }
  if ($gitHost -eq 'bitbucket.org') { return 'bitbucket' }
  $first = $gitHost.Split('.')[0]
  if ($first -eq 'github' -or $first -eq 'gitlab') { return $first }
  return 'unknown'
}

function Get-DefaultGitHost($platform) {
  switch ($platform) {
    'github' { 'github.com' }
    'gitlab' { 'gitlab.com' }
    'bitbucket' { 'bitbucket.org' }
    'azure' { 'dev.azure.com' }
    default { '' }
  }
}

# Drops user:token@ from an http(s) URL so a pasted credential is never used or echoed.
# An ssh:// or git@host: user is the account name, not a secret: it is kept.
function Remove-HttpUserInfo($url) {
  if ($url -match '^(?<scheme>https?)://(?<authority>[^/]*)(?<rest>.*)$') {
    $authority = ($Matches['authority'] -split '@')[-1]
    return "$($Matches['scheme'])://$authority$($Matches['rest'])"
  }
  return $url
}

$gitHost = Get-GitHost $Repo
$platformValue = if ($Platform) { $Platform } else { Get-GitPlatform $gitHost }
if (-not $gitHost) { $gitHost = Get-DefaultGitHost $platformValue }
$probeUrl = Remove-HttpUserInfo $Repo

# ---- the probe ---------------------------------------------------------------------------

# No prompt of any kind: a terminal prompt or a Git Credential Manager window would hang an agent
# that cannot answer. Existing credentials (Credential Manager, ssh-agent) still work.
$env:GIT_TERMINAL_PROMPT = '0'
$env:GCM_INTERACTIVE = 'never'
$env:GIT_HTTP_LOW_SPEED_LIMIT = '1000'
$env:GIT_HTTP_LOW_SPEED_TIME = '15'
if (-not $env:GIT_SSH_COMMAND) { $env:GIT_SSH_COMMAND = 'ssh -o BatchMode=yes -o ConnectTimeout=15' }

$reachable = $false
$empty = $null
$branches = 0
$errorKind = ''
$maybePrivate = $false

if (Test-Command 'git') {
  $headLines = @()
  $errLines = @()
  & git ls-remote --heads $probeUrl 2>&1 | ForEach-Object {
    if ($_ -is [System.Management.Automation.ErrorRecord]) { $errLines += $_.ToString() } else { $headLines += [string]$_ }
  }
  $code = $LASTEXITCODE
  $err = ($errLines -join "`n").ToLower()

  if ($code -eq 0) {
    $reachable = $true
    $branches = @($headLines | Where-Object { $_ }).Count
    $empty = ($branches -eq 0)
  } elseif ($err -like '*authentication failed*' -or $err -like '*could not read username*' -or $err -like '*could not read password*' -or $err -like '*terminal prompts disabled*' -or $err -like '*permission denied (publickey*' -or $err -like '*invalid credentials*' -or $err -like '*access denied*' -or $err -like '* 401*') {
    $errorKind = 'auth'
  } elseif ($err -like '*403*' -or $err -like '*forbidden*') {
    $errorKind = 'forbidden'
  } elseif ($err -like '*repository not found*' -or $err -like '*not found*' -or $err -like '* 404*' -or $err -like '*does not appear to be a git repository*') {
    $errorKind = 'not_found'
    $maybePrivate = $true
  } elseif ($err -like '*could not resolve host*' -or $err -like '*failed to connect*' -or $err -like '*timed out*' -or $err -like '*network is unreachable*' -or $err -like '*connection refused*' -or $err -like '*low speed limit*' -or $err -like '*connection reset*') {
    $errorKind = 'network'
  } elseif ($err -like '*could not read from remote repository*') {
    $errorKind = 'auth'
  } else {
    $errorKind = 'unknown'
  }
} else {
  $errorKind = 'unknown'
}

# ---- what is available to sign in ----------------------------------------------------------

# Exit codes only: no credential is read or printed.
function Get-SignedIn($cli) {
  if (-not (Test-Command $cli) -or -not $gitHost) { return $null }
  $arguments = @('auth', 'status', '--hostname', $gitHost)
  if ($cli -eq 'gh') {
    $help = & gh auth status --help 2>&1 | Out-String
    if ($help -like '*--no-refresh*') { $arguments += '--no-refresh' }
  }
  & $cli @arguments *> $null
  return ($LASTEXITCODE -eq 0)
}

$gcmInstalled = (Test-Command 'git-credential-manager') -or (Test-Command 'git-credential-manager-core')
if (-not $gcmInstalled -and (Test-Command 'git')) {
  & git credential-manager --version *> $null
  $gcmInstalled = ($LASTEXITCODE -eq 0)
}

$requiredCli = switch ($platformValue) { 'github' { 'gh' } 'gitlab' { 'glab' } { $_ -in @('bitbucket', 'azure') } { 'gcm' } default { '' } }

$helpers = @()
if (Test-Command 'git') {
  $helpers = @(& git config --get-all credential.helper 2>$null | Where-Object { $_ } | ForEach-Object {
      $name = ($_ -replace '^!', '') -split ' ' | Select-Object -First 1
      Split-Path -Leaf $name
    })
}

$keys = @()
$sshDirectory = Join-Path $HOME '.ssh'
if (Test-Path $sshDirectory) { $keys = @(Get-ChildItem -Path $sshDirectory -Filter '*.pub' -File | ForEach-Object { $_.Name }) }

$headless = ''
if ($env:SSH_CONNECTION -or $env:SSH_TTY) { $headless = 'ssh-session' }

[ordered]@{
  host               = $gitHost
  platform           = $platformValue
  reachable          = $reachable
  empty              = $empty
  branches           = $branches
  error_kind         = $errorKind
  maybe_private      = $maybePrivate
  cli                = [ordered]@{
    required = $requiredCli
    gh       = [ordered]@{ installed = (Test-Command 'gh'); signed_in = (Get-SignedIn 'gh') }
    glab     = [ordered]@{ installed = (Test-Command 'glab'); signed_in = (Get-SignedIn 'glab') }
    gcm      = [ordered]@{ installed = $gcmInstalled }
  }
  credential_helpers = $helpers
  ssh_keys           = $keys
  gui                = ($headless -eq '')
  headless_reason    = $headless
} | ConvertTo-Json -Depth 5
exit 0
