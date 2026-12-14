<#
.SYNOPSIS
  Check (default) or install the prerequisites for a ProcessMaker plugin workspace on Windows.

.DESCRIPTION
  Checks git, Node.js >= 22 (+ npm), PHP >= 8.4 (+ extensions) and Composer 2. When the plugin
  repository is known (-Repo, or the PLUGIN_REPO variable) it also requires the command line tool that
  signs the user in to its git host: gh for GitHub, glab for GitLab, Git Credential Manager for
  Bitbucket and Azure DevOps (Git for Windows ships it). Only the host of the URL is read and printed.
  Being signed in is only reported ("git auth" row): the user signs in, never this script.
  -Platform (github, gitlab, bitbucket or azure) overrides the platform for a self-managed host.
  With -Install it installs Git, Node.js and the git host CLI through winget. PHP and Composer are NOT
  installed natively: Windows PHP builds ship without php.ini, so curl/mbstring/... are
  disabled and the checks fail. Use WSL2 (Ubuntu) and run install-prereqs.sh there, or
  Laravel Herd for Windows. See references/os-install.md.

  Status: best effort, not yet tested on a real Windows machine.

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File install-prereqs.ps1
  powershell -ExecutionPolicy Bypass -File install-prereqs.ps1 -Install
  powershell -ExecutionPolicy Bypass -File install-prereqs.ps1 -Repo https://github.com/org/plugin.git
#>
param(
  [switch]$Install,
  [string]$Repo = $env:PLUGIN_REPO,
  [ValidateSet('', 'github', 'gitlab', 'bitbucket', 'azure')][string]$Platform = ''
)

$ErrorActionPreference = 'Continue'
$RequiredPhp = [version]'8.4'
$RequiredNode = 22   # Node 20 is end-of-life; 22 is the minimum
$Extensions = @('curl', 'json', 'mbstring', 'tokenizer', 'xmlwriter', 'simplexml')

function Test-Command($name) { [bool](Get-Command $name -ErrorAction SilentlyContinue) }

function Get-Version($command, $arguments) {
  try {
    $out = & $command @arguments 2>$null | Out-String
    if ($out -match '(\d+\.\d+(\.\d+)?)') { return [version]$Matches[1] }
  } catch { }
  return $null
}

function Test-PhpExtensions {
  if (-not (Test-Command 'php')) { return @('php not installed') }
  $missing = @()
  foreach ($ext in $Extensions) {
    & php -r "exit(extension_loaded('$ext') ? 0 : 1);" 2>$null
    if ($LASTEXITCODE -ne 0) { $missing += $ext }
  }
  return $missing
}

# The host of a git remote: https://host/org/repo, ssh://git@host/org/repo or git@host:org/repo.
# Userinfo (user:token@) and the port are dropped. Empty when it is not a remote address.
function Get-GitHost($url) {
  if (-not $url) { return '' }
  $value = $url.Trim()
  if ($value -match '^(https?|ssh|git)://(?<authority>[^/]*)') {
    $hostPart = ($Matches['authority'] -split '@')[-1]
    return (($hostPart -split ':')[0]).ToLower()
  }
  if ($value -match '^[^@/\s:]+@(?<hostname>[^:/\s]+):(?!//)') { return $Matches['hostname'].ToLower() }
  return ''
}

# github | gitlab | bitbucket | azure | unknown. Self-managed hosts are recognised by their first label.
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

# gh, glab or gcm (Git Credential Manager); empty when the platform is unknown.
function Get-GitCliFor($platform) {
  switch ($platform) {
    'github' { 'gh' }
    'gitlab' { 'glab' }
    { $_ -in @('bitbucket', 'azure') } { 'gcm' }
    default { '' }
  }
}

$script:GitHost = ''
$script:GitPlatform = ''
$script:GitCli = ''
if ($Repo -or $Platform) {
  $script:GitHost = Get-GitHost $Repo
  $script:GitPlatform = if ($Platform) { $Platform } else { Get-GitPlatform $script:GitHost }
  if (-not $script:GitHost) { $script:GitHost = Get-DefaultGitHost $script:GitPlatform }
  $script:GitCli = Get-GitCliFor $script:GitPlatform
}

# Runs a native command quietly and returns its exit code and output.
function Invoke-Quiet($command, $arguments) {
  try {
    $out = & $command @arguments 2>&1 | Out-String
    return [pscustomobject]@{ Code = $LASTEXITCODE; Output = $out }
  } catch {
    return [pscustomobject]@{ Code = 1; Output = '' }
  }
}

# Capability probes instead of version pins: the flags the sign-in commands use must exist.
function Test-GitCli($cli) {
  switch ($cli) {
    'gh' { return ((Test-Command 'gh') -and ((Invoke-Quiet 'gh' @('auth', 'setup-git', '--help')).Code -eq 0)) }
    'glab' {
      if (-not (Test-Command 'glab')) { return $false }
      return ((Invoke-Quiet 'glab' @('auth', 'login', '--help')).Output -like '*--setup-git-credential-helper*')
    }
    'gcm' { return ((Test-Command 'git-credential-manager') -or ((Test-Command 'git') -and ((Invoke-Quiet 'git' @('credential-manager', '--version')).Code -eq 0))) }
    default { return $true }
  }
}

# Informational: is git already signed in to the host? Exit codes only; no credential is read or printed.
function Get-GitAuthState($cli, $gitHost) {
  switch ($cli) {
    'gh' {
      $arguments = @('auth', 'status', '--hostname', $gitHost)
      if ((Invoke-Quiet 'gh' @('auth', 'status', '--help')).Output -like '*--no-refresh*') { $arguments += '--no-refresh' }
      if ((Invoke-Quiet 'gh' $arguments).Code -eq 0) { return 'signed in' } else { return 'not signed in' }
    }
    'glab' {
      if ((Invoke-Quiet 'glab' @('auth', 'status', '--hostname', $gitHost)).Code -eq 0) { return 'signed in' } else { return 'not signed in' }
    }
    'gcm' {
      if ((Invoke-Quiet 'git' @('config', '--get-all', 'credential.helper')).Output -like '*manager*') { return 'credential manager configured' }
      return 'credential manager not configured'
    }
  }
}

function Get-GitHostRows {
  if (-not $script:GitPlatform) { return @() }
  if (-not $script:GitCli) {
    return @([pscustomobject]@{ Tool = 'git host'; Required = $(if ($script:GitHost) { $script:GitHost } else { 'unknown host' }); Found = 'unrecognised: ask the user which git provider it is'; Ok = $true; Status = 'INFO' })
  }
  $required = "for $($script:GitPlatform) ($($script:GitHost))"
  $usable = Test-GitCli $script:GitCli
  $rows = @([pscustomobject]@{ Tool = $script:GitCli; Required = $required; Found = $(if ($usable) { 'installed' } else { 'missing or too old: install or update it' }); Ok = $usable })
  if ($usable) {
    $state = Get-GitAuthState $script:GitCli $script:GitHost
    if ($state -eq 'signed in' -or $state -eq 'credential manager configured') {
      $rows += [pscustomobject]@{ Tool = 'git auth'; Required = $script:GitHost; Found = $state; Ok = $true; Status = 'INFO' }
    } else {
      $rows += [pscustomobject]@{ Tool = 'git auth'; Required = $script:GitHost; Found = "$state (not a failure: the user signs in when the agent asks)"; Ok = $true; Status = 'WARN' }
    }
  }
  return $rows
}

function Get-Requirements {
  $git = Get-Version 'git' @('--version')
  $node = Get-Version 'node' @('--version')
  $php = Get-Version 'php' @('-r', 'echo PHP_MAJOR_VERSION.".".PHP_MINOR_VERSION;')
  $composer = Get-Version 'composer' @('--version')
  $missingExt = Test-PhpExtensions
  $rows = @(
    [pscustomobject]@{ Tool = 'git'; Required = 'installed'; Found = "$git"; Ok = [bool]$git },
    [pscustomobject]@{ Tool = 'node'; Required = "Node >= $RequiredNode, npm"; Found = "$node"; Ok = ($node -and $node.Major -ge $RequiredNode -and (Test-Command 'npm')) },
    [pscustomobject]@{ Tool = 'php'; Required = ">= $RequiredPhp"; Found = "$php"; Ok = ($php -and $php -ge $RequiredPhp) },
    [pscustomobject]@{ Tool = 'php extensions'; Required = ($Extensions -join ' '); Found = $(if ($missingExt.Count -eq 0) { 'all loaded' } else { 'missing: ' + ($missingExt -join ', ') }); Ok = ($missingExt.Count -eq 0) },
    [pscustomobject]@{ Tool = 'composer'; Required = '2.x'; Found = "$composer"; Ok = ($composer -and $composer.Major -ge 2) }
  )
  return @($rows) + @(Get-GitHostRows)
}

function Show-Requirements($rows) {
  Write-Host ''
  $rows | ForEach-Object {
    $status = if ($_.Status) { $_.Status.PadRight(4) } elseif ($_.Ok) { 'OK  ' } else { 'FAIL' }
    $found = if ($_.Found) { $_.Found } else { 'missing' }
    '  {0} {1,-15} {2,-40} {3}' -f $status, $_.Tool, $_.Required, $found | Write-Host
  }
  Write-Host ''
}

$rows = Get-Requirements
Show-Requirements $rows
if (-not ($rows | Where-Object { -not $_.Ok })) {
  Write-Host 'All requirements are satisfied.'
  exit 0
}

if (-not $Install) {
  Write-Host 'Some requirements are missing. Re-run with -Install to install Git, Node.js and the git host CLI with winget.'
  exit 1
}

if (-not (Test-Command 'winget')) {
  Write-Host '! winget is not available. Install "App Installer" from the Microsoft Store, then re-run.'
  exit 1
}

foreach ($row in $rows) {
  if ($row.Ok) { continue }
  switch ($row.Tool) {
    'git' { Write-Host '-> winget install Git.Git'; winget install --id Git.Git -e --accept-package-agreements --accept-source-agreements }
    'node' { Write-Host '-> winget install OpenJS.NodeJS.LTS'; winget install --id OpenJS.NodeJS.LTS -e --accept-package-agreements --accept-source-agreements }
    'gh' { Write-Host '-> winget install GitHub.cli'; winget install --id GitHub.cli --source winget --accept-package-agreements --accept-source-agreements }
    'glab' { Write-Host '-> winget install glab.glab'; winget install --id glab.glab -e --accept-package-agreements --accept-source-agreements }
    'gcm' { Write-Host '! Git Credential Manager ships with Git for Windows. Update or reinstall Git (winget install --id Git.Git), then run: git-credential-manager configure' }
  }
}

$rows = Get-Requirements
Show-Requirements $rows
$phpMissing = $rows | Where-Object { $_.Tool -in @('php', 'php extensions', 'composer') -and -not $_.Ok }
if ($phpMissing) {
  Write-Host '! PHP and Composer are not installed natively on Windows by this script.'
  Write-Host '  Recommended: WSL2. In an admin PowerShell run:  wsl --install -d Ubuntu'
  Write-Host '  then, inside Ubuntu, run install-prereqs.sh --install and do the whole setup there.'
  Write-Host '  Alternative: Laravel Herd for Windows (bundles PHP, Composer and Node).'
}
Write-Host 'Open a NEW terminal so the updated PATH is picked up, then run this script again to re-check.'
exit 1
