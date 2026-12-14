<?php

declare(strict_types=1);

namespace ProcessMaker\Workspace;

use DirectoryIterator;
use RuntimeException;
use Throwable;
use ZipArchive;

/** Downloads and installs catalog skills without passing their contents through the agent. */
final class PmSkillsInstaller
{
    private const MAX_BYTES = 268435456;

    private const MAX_FILES = 2000;

    private const CLI_FILES = ['pm-auth.php', 'pm-oauth.php', 'pm-skills-installer.php', 'pm-skills.php'];

    private string $root;

    private string $agents;

    private string $skillsRoot;

    private string $lockPath;

    private string $cliRoot;

    private array $installed = [];

    private bool $preserveStage = false;

    public function __construct(string $root)
    {
        $this->root = $root;
        $this->agents = $root . '/.agents';
        $this->skillsRoot = $this->agents . '/skills';
        $this->lockPath = $root . '/pm-skills-lock.json';
        $this->cliRoot = $root . '/.processmaker/cli';
    }

    public function run(array $names, ?string $platform, ?string $version): void
    {
        if (!extension_loaded('curl') || !extension_loaded('zip')) {
            throw new RuntimeException('PHP extensions curl and zip are required.');
        }
        $this->withInstallationLock($names, $platform, $version, function ($normalized) use ($names, $version): void {
            $this->downloadAndInstall($names, $normalized, $version);
        });
    }

    public function installFromArchive(
        string $archive,
        array $names,
        ?string $platform,
        string $version,
        string $host,
        ?string $cliDigest = null,
    ): void {
        if (!extension_loaded('zip')) {
            throw new RuntimeException('The PHP ZIP extension is required.');
        }
        $this->assertHost($host);
        $this->withInstallationLock($names, $platform, $version, function ($normalized) use (
            $archive,
            $names,
            $version,
            $host,
            $cliDigest,
        ): void {
            $this->installArchive($archive, $names, $normalized, $version, $host, $cliDigest);
        });
    }

    private function withInstallationLock(array $names, ?string $platform, ?string $version, callable $install): void
    {
        if (!$names || count($names) > 100 || count($names) !== count(array_unique($names))) {
            throw new RuntimeException('Provide 1 to 100 distinct skill names.');
        }
        foreach ($names as $name) {
            if (!$this->validName($name)) {
                throw new RuntimeException('Invalid skill name.');
            }
        }
        if ($version !== null && !preg_match('/^[a-f0-9]{64}$/D', $version)) {
            throw new RuntimeException('Invalid catalog version.');
        }
        $platform = $this->normalizePlatform($platform);
        $this->ensureDirectory($this->agents);
        $this->ensureDirectory($this->skillsRoot);
        $lockFile = $this->agents . '/.pm-skills-install.lock';
        if (is_link($lockFile)) {
            throw new RuntimeException('Unsafe installer lock.');
        }
        $mutex = fopen($lockFile, 'c');
        if ($mutex === false || !flock($mutex, LOCK_EX)) {
            throw new RuntimeException('Cannot lock skills installation.');
        }
        try {
            $this->loadLock();
            $this->assertTargetsAvailable($names);
            $install($platform);
        } finally {
            flock($mutex, LOCK_UN);
            fclose($mutex);
        }
    }

    private function loadLock(): void
    {
        if (is_link($this->lockPath)) {
            throw new RuntimeException('The skills lock must not be a symlink.');
        }
        if (!file_exists($this->lockPath)) {
            return;
        }
        $lock = json_decode((string) file_get_contents($this->lockPath), true, 512, JSON_THROW_ON_ERROR);
        if (
            !is_array($lock) || ($lock['version'] ?? null) !== 1 || !is_array($lock['skills'] ?? null)
            || !array_is_list($lock['skills'])
        ) {
            throw new RuntimeException('Invalid pm-skills-lock.json; no skills were changed.');
        }
        foreach ($lock['skills'] as $entry) {
            $name = $entry['name'] ?? null;
            if (!is_string($name) || !$this->validName($name) || isset($this->installed[$name])) {
                throw new RuntimeException('Invalid or duplicate skill in lock file.');
            }
            $this->installed[$name] = $entry;
        }
    }

    private function assertTargetsAvailable(array $names): void
    {
        foreach ($names as $name) {
            $target = $this->skillsRoot . '/' . $name;
            if (is_link($target) || (file_exists($target) && (!is_dir($target) || !isset($this->installed[$name])))) {
                throw new RuntimeException("Skill {$name} already exists and is not a safely tracked directory.");
            }
        }
    }

    private function downloadAndInstall(array $names, ?string $platform, ?string $version): void
    {
        $env = $this->readEnv();
        $host = rtrim($env['PM_BASE_URL'] ?? (getenv('PM_BASE_URL') ?: ''), '/');
        $this->assertHost($host);
        $token = (new PmOAuth($this->root . '/.env'))->token($host)
            ?? ($env['PM_SYNC_TOKEN'] ?? (getenv('PM_SYNC_TOKEN') ?: ''));
        if ($token === '' || preg_match('/[\r\n]/', $token)) {
            throw new RuntimeException('A valid PM_SYNC_TOKEN is required. Run pm-auth.php login.');
        }
        $archive = tempnam(sys_get_temp_dir(), 'pm-skills-client-');
        if ($archive === false || !chmod($archive, 0600)) {
            throw new RuntimeException('Cannot create private download file.');
        }
        try {
            $this->download($host, $token, $names, $platform, $version, $env, $archive);
            $this->installArchive($archive, $names, $platform, $version, $host);
        } finally {
            if (is_file($archive)) {
                unlink($archive);
            }
        }
    }

    private function download(
        string $host,
        string $token,
        array $names,
        ?string $platform,
        ?string $version,
        array $env,
        string $archive,
    ): void {
        $file = fopen($archive, 'wb');
        if ($file === false) {
            throw new RuntimeException('Cannot open download file.');
        }
        $curl = curl_init($host . '/api/1.0/skills/download');
        $bytes = 0;
        $body = array_filter(
            ['skills' => $names, 'platform' => $platform, 'catalog_version' => $version],
            static fn ($value) => $value !== null
        );
        $options = [
            CURLOPT_POST => true,
            CURLOPT_POSTFIELDS => json_encode($body, JSON_THROW_ON_ERROR),
            CURLOPT_HTTPHEADER => [
                'Accept: application/zip', 'Content-Type: application/json', 'Authorization: Bearer ' . $token,
            ],
            CURLOPT_FOLLOWLOCATION => false,
            CURLOPT_CONNECTTIMEOUT => 30,
            CURLOPT_TIMEOUT => 300,
            CURLOPT_WRITEFUNCTION => static function ($handle, string $chunk) use ($file, &$bytes): int {
                $bytes += strlen($chunk);

                return $bytes > self::MAX_BYTES + 4194304 ? 0 : fwrite($file, $chunk);
            },
        ];
        $ca = $env['PM_CA_BUNDLE'] ?? (getenv('PM_CA_BUNDLE') ?: getenv('CURL_CA_BUNDLE') ?: '');
        if ($ca !== '') {
            $options[CURLOPT_CAINFO] = $ca;
        }
        try {
            curl_setopt_array($curl, $options);
            $ok = curl_exec($curl);
            $status = curl_getinfo($curl, CURLINFO_HTTP_CODE);
            if ($ok === false || $status !== 200) {
                throw new RuntimeException("Skills download failed (HTTP {$status}). "
                    . 'Check authentication and catalog version.');
            }
        } finally {
            curl_close($curl);
            fclose($file);
        }
    }

    private function installArchive(
        string $archive,
        array $names,
        ?string $platform,
        ?string $version,
        string $host,
        ?string $cliDigest = null,
    ): void {
        $zip = new ZipArchive();
        if ($zip->open($archive, ZipArchive::RDONLY) !== true) {
            throw new RuntimeException('The server did not return a valid ZIP archive.');
        }
        $stage = $this->agents . '/.pm-skills-stage-' . bin2hex(random_bytes(12));
        try {
            if (!mkdir($stage, 0700)) {
                throw new RuntimeException('Cannot create staging directory.');
            }
            $this->ensureDirectory($stage . '/new');
            $this->ensureDirectory($stage . '/backup');
            $manifest = $this->stageArchive($zip, $stage, $names, $platform, $version, $host, $cliDigest);
            $this->commit($stage, $manifest['skills'], isset($manifest['workspace_cli']));
        } finally {
            $zip->close();
            if (!$this->preserveStage && is_dir($stage)) {
                $this->removeTree($stage);
            }
        }
    }

    private function stageArchive(
        ZipArchive $zip,
        string $stage,
        array $names,
        ?string $platform,
        ?string $version,
        string $host,
        ?string $cliDigest,
    ): array {
        $stat = $zip->statName('manifest.json');
        if (!$stat || $stat['size'] > 4194304 || $zip->numFiles > self::MAX_FILES + 1) {
            throw new RuntimeException('Missing or oversized archive manifest.');
        }
        $manifest = json_decode((string) $zip->getFromName('manifest.json'), true, 512, JSON_THROW_ON_ERROR);
        if (
            !is_array($manifest) || ($manifest['schema_version'] ?? null) !== 1
            || ($manifest['install_root'] ?? null) !== '.agents/skills'
            || ($manifest['lock_file'] ?? null) !== 'pm-skills-lock.json'
            || !is_string($manifest['catalog_version'] ?? null)
            || !preg_match('/^[a-f0-9]{64}$/D', $manifest['catalog_version'])
            || ($version !== null && !hash_equals($version, $manifest['catalog_version']))
            || ($manifest['platform'] ?? null) !== $platform
            || !is_array($manifest['skills'] ?? null) || !array_is_list($manifest['skills'])
            || array_column($manifest['skills'], 'name') !== $names
        ) {
            throw new RuntimeException('Invalid skills archive manifest.');
        }
        $expectedEntries = ['manifest.json' => true];
        $total = 0;
        foreach ($manifest['skills'] as $skill) {
            $name = $skill['name'];
            $entry = $skill['lock_entry'] ?? null;
            if (
                ($skill['target'] ?? null) !== '.agents/skills/' . $name || !is_array($entry)
                || ($entry['name'] ?? null) !== $name
                || ($entry['catalog_version'] ?? null) !== $manifest['catalog_version']
                || ($entry['source'] ?? null) !== $host . '/mcp/mcp-studio'
                || !is_string($entry['digest'] ?? null) || !preg_match('/^[a-f0-9]{64}$/D', $entry['digest'])
                || ($skill['digest'] ?? null) !== $entry['digest'] || !is_array($skill['files'] ?? null)
                || !array_is_list($skill['files'])
            ) {
                throw new RuntimeException('Invalid skill metadata in archive.');
            }
            $this->ensureDirectory($stage . '/new/' . $name);
            foreach ($skill['files'] as $file) {
                $this->stageFile($zip, $stage, $name, $file, $expectedEntries, $total, $manifest['platform'] ?? null);
            }
        }
        if (isset($manifest['workspace_cli'])) {
            $this->stageWorkspaceCli($zip, $stage, $manifest['workspace_cli'], $cliDigest, $expectedEntries, $total);
        } elseif ($cliDigest !== null) {
            throw new RuntimeException('The workspace CLI is missing from the archive.');
        }
        if ($zip->numFiles !== count($expectedEntries) || count($expectedEntries) > self::MAX_FILES + 1) {
            throw new RuntimeException('Unexpected archive entries.');
        }

        return $manifest;
    }

    private function stageFile(
        ZipArchive $zip,
        string $stage,
        string $name,
        mixed $file,
        array &$entries,
        int &$total,
        mixed $platform,
        bool $workspaceCli = false,
    ): void {
        $path = is_array($file) ? ($file['path'] ?? null) : null;
        if (
            !is_string($path) || !$this->validPath($path) || !is_int($file['size'] ?? null) || $file['size'] < 0
            || !is_string($file['sha256'] ?? null) || !preg_match('/^[a-f0-9]{64}$/D', $file['sha256'])
            || !is_bool($file['executable'] ?? null) || !array_key_exists('platform', $file)
            || ($file['platform'] !== null && $file['platform'] !== $platform)
        ) {
            throw new RuntimeException('Invalid archive file metadata.');
        }
        $entry = $workspaceCli ? 'workspace-cli/' . $path : 'skills/' . $name . '/' . $path;
        $stat = $zip->statName($entry);
        $total += $file['size'];
        if (
            isset($entries[$entry]) || !$stat || $stat['size'] !== $file['size'] || $total > self::MAX_BYTES
            || count($entries) > self::MAX_FILES
        ) {
            throw new RuntimeException('Invalid or oversized archive file.');
        }
        $entries[$entry] = true;
        $target = $workspaceCli ? $stage . '/new-cli/' . $path : $stage . '/new/' . $name . '/' . $path;
        $this->ensureDirectory(dirname($target));
        $input = $zip->getStream($entry);
        $output = fopen($target, 'xb');
        if ($input === false || $output === false) {
            throw new RuntimeException('Cannot stage archive file.');
        }
        try {
            $hash = hash_init('sha256');
            $size = 0;
            while (!feof($input)) {
                $chunk = fread($input, 65536);
                if ($chunk === false) {
                    throw new RuntimeException('Cannot read archive file.');
                }
                $size += strlen($chunk);
                if ($size > $file['size'] || fwrite($output, $chunk) !== strlen($chunk)) {
                    throw new RuntimeException('Cannot write archive file.');
                }
                hash_update($hash, $chunk);
            }
            if ($size !== $file['size'] || !hash_equals($file['sha256'], hash_final($hash))) {
                throw new RuntimeException('A skill file failed checksum verification.');
            }
        } finally {
            fclose($input);
            fclose($output);
        }
        if (!chmod($target, $file['executable'] ? 0755 : 0644)) {
            throw new RuntimeException('Cannot set skill file permissions.');
        }
    }

    private function stageWorkspaceCli(
        ZipArchive $zip,
        string $stage,
        mixed $cli,
        ?string $expectedDigest,
        array &$entries,
        int &$total,
    ): void {
        if (
            !is_array($cli) || ($cli['target'] ?? null) !== '.processmaker/cli'
            || !is_array($cli['files'] ?? null) || !array_is_list($cli['files'])
            || array_column($cli['files'], 'path') !== self::CLI_FILES
            || !is_string($cli['digest'] ?? null) || !preg_match('/^[a-f0-9]{64}$/D', $cli['digest'])
        ) {
            throw new RuntimeException('Invalid workspace CLI metadata.');
        }
        $digest = hash('sha256', json_encode($cli['files'], JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES));
        if (
            !hash_equals($cli['digest'], $digest)
            || ($expectedDigest !== null && !hash_equals($expectedDigest, $digest))
        ) {
            throw new RuntimeException('The workspace CLI does not match the expected archive.');
        }
        $this->ensureDirectory($stage . '/new-cli');
        foreach ($cli['files'] as $file) {
            $this->stageFile($zip, $stage, '', $file, $entries, $total, null, true);
        }
        $marker = json_encode(['version' => 1, 'files' => $cli['files']], JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES);
        if (file_put_contents($stage . '/new-cli/.manifest.json', $marker . "\n") === false) {
            throw new RuntimeException('Cannot record the workspace CLI manifest.');
        }
    }

    private function assertCliTargetAvailable(): void
    {
        if (is_link($this->cliRoot) || (file_exists($this->cliRoot) && !is_dir($this->cliRoot))) {
            throw new RuntimeException('Unsafe workspace CLI directory.');
        }
        if (!is_dir($this->cliRoot)) {
            return;
        }
        $markerPath = $this->cliRoot . '/.manifest.json';
        if (is_link($markerPath) || !is_file($markerPath)) {
            throw new RuntimeException('The existing workspace CLI is not tracked; it was left unchanged.');
        }
        $marker = json_decode((string) file_get_contents($markerPath), true, 512, JSON_THROW_ON_ERROR);
        if (
            !is_array($marker) || ($marker['version'] ?? null) !== 1 || !is_array($marker['files'] ?? null)
            || array_column($marker['files'], 'path') !== self::CLI_FILES
        ) {
            throw new RuntimeException('Invalid workspace CLI manifest; existing files were left unchanged.');
        }
        foreach (new DirectoryIterator($this->cliRoot) as $entry) {
            if (!$entry->isDot() && !in_array($entry->getFilename(), [...self::CLI_FILES, '.manifest.json'], true)) {
                throw new RuntimeException('The workspace CLI contains untracked files; it was left unchanged.');
            }
        }
        foreach ($marker['files'] as $file) {
            $path = $this->cliRoot . '/' . $file['path'];
            if (
                is_link($path) || !is_file($path) || !is_string($file['sha256'] ?? null)
                || !hash_equals($file['sha256'], (string) hash_file('sha256', $path))
            ) {
                throw new RuntimeException('The workspace CLI was modified; it was left unchanged.');
            }
        }
    }

    private function commit(string $stage, array $skills, bool $includeCli): void
    {
        $changed = [];
        $cliChanged = false;
        $cliBackup = false;
        try {
            if ($includeCli) {
                $this->ensureDirectory(dirname($this->cliRoot));
                $this->assertCliTargetAvailable();
                $cliBackup = is_dir($this->cliRoot);
                if ($cliBackup && !rename($this->cliRoot, $stage . '/backup-cli')) {
                    throw new RuntimeException('Cannot back up the workspace CLI.');
                }
                $cliChanged = true;
                if (!rename($stage . '/new-cli', $this->cliRoot)) {
                    throw new RuntimeException('Cannot install the workspace CLI.');
                }
            }
            foreach ($skills as $skill) {
                $name = $skill['name'];
                $target = $this->skillsRoot . '/' . $name;
                $backup = $stage . '/backup/' . $name;
                $hasBackup = is_dir($target);
                if ($hasBackup && !rename($target, $backup)) {
                    throw new RuntimeException("Cannot back up {$name}.");
                }
                $changed[$name] = $hasBackup;
                if (!rename($stage . '/new/' . $name, $target)) {
                    throw new RuntimeException("Cannot install {$name}.");
                }
                $this->installed[$name] = $skill['lock_entry'];
            }
            $temp = tempnam($this->root, '.pm-skills-lock-');
            if ($temp === false) {
                throw new RuntimeException('Cannot create temporary skills lock.');
            }
            try {
                $json = json_encode(
                    ['version' => 1, 'skills' => array_values($this->installed)],
                    JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR,
                ) . "\n";
                if (file_put_contents($temp, $json) === false || !rename($temp, $this->lockPath)) {
                    throw new RuntimeException('Cannot save skills lock.');
                }
            } finally {
                if (is_file($temp)) {
                    unlink($temp);
                }
            }
        } catch (Throwable $error) {
            $this->preserveStage = true;
            foreach (array_reverse($changed, true) as $name => $hasBackup) {
                $target = $this->skillsRoot . '/' . $name;
                if (is_dir($target)) {
                    $this->removeTree($target);
                }
                if ($hasBackup && !rename($stage . '/backup/' . $name, $target)) {
                    throw new RuntimeException("Cannot restore {$name}; backup remains in {$stage}.", 0, $error);
                }
            }
            if ($cliChanged) {
                if (is_dir($this->cliRoot)) {
                    $this->removeTree($this->cliRoot);
                }
                if ($cliBackup && !rename($stage . '/backup-cli', $this->cliRoot)) {
                    throw new RuntimeException(
                        "Cannot restore the workspace CLI; backup remains in {$stage}.",
                        0,
                        $error,
                    );
                }
            }
            $this->preserveStage = false;
            throw $error;
        }
    }

    private function readEnv(): array
    {
        $result = [];
        $path = $this->root . '/.env';
        if (is_link($path)) {
            throw new RuntimeException('The local .env must not be a symlink.');
        }
        foreach (is_file($path) ? (file($path, FILE_IGNORE_NEW_LINES) ?: []) : [] as $line) {
            if (preg_match('/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*)\s*$/', $line, $matches)) {
                $result[$matches[1]] = trim(trim($matches[2]), "\"'");
            }
        }

        return $result;
    }

    private function assertHost(string $url): void
    {
        $parts = parse_url($url);
        $host = is_array($parts) ? ($parts['host'] ?? '') : '';
        $scheme = is_array($parts) ? ($parts['scheme'] ?? '') : '';
        $local = in_array(strtolower($host), ['localhost', '127.0.0.1', '[::1]'], true)
            || str_ends_with(strtolower($host), '.test') || str_ends_with(strtolower($host), '.local');
        if (
            $host === '' || isset($parts['user']) || isset($parts['pass']) || isset($parts['query'])
            || isset($parts['fragment']) || ($scheme !== 'https' && !($scheme === 'http' && $local))
        ) {
            throw new RuntimeException('PM_BASE_URL must use HTTPS, except for local development hosts.');
        }
    }

    private function validName(string $name): bool
    {
        return strlen($name) <= 64 && (bool) preg_match('/^[a-z0-9]+(?:-[a-z0-9]+)*$/D', $name);
    }

    private function normalizePlatform(?string $platform): ?string
    {
        if ($platform === null) {
            return null;
        }
        $parts = explode('-', strtolower(trim($platform)), 2);
        $os = ['darwin' => 'darwin', 'macos' => 'darwin', 'osx' => 'darwin', 'linux' => 'linux',
            'windows' => 'windows', 'win32' => 'windows'][$parts[0]] ?? null;
        $arch = ['amd64' => 'amd64', 'x86_64' => 'amd64', 'x64' => 'amd64',
            'arm64' => 'arm64', 'aarch64' => 'arm64'][$parts[1] ?? ''] ?? null;
        if ($os === null || $arch === null) {
            throw new RuntimeException('Unsupported platform; use {darwin|linux|windows}-{amd64|arm64}.');
        }

        return $os . '-' . $arch;
    }

    private function validPath(string $path): bool
    {
        if (
            $path === '' || strlen($path) > 1024 || str_contains($path, '\\')
            || preg_match('/[\x00-\x1f\x7f]/', $path)
        ) {
            return false;
        }
        foreach (explode('/', $path) as $part) {
            if ($part === '' || $part === '.' || $part === '..' || str_contains($part, ':')) {
                return false;
            }
        }

        return true;
    }

    private function ensureDirectory(string $path): void
    {
        if (is_link($path) || (file_exists($path) && !is_dir($path))) {
            throw new RuntimeException('Unsafe installation directory.');
        }
        if (!is_dir($path) && !mkdir($path, 0755, true) && !is_dir($path)) {
            throw new RuntimeException('Cannot create installation directory.');
        }
    }

    private function removeTree(string $path): void
    {
        foreach (new DirectoryIterator($path) as $entry) {
            if ($entry->isDot()) {
                continue;
            }
            $child = $entry->getPathname();
            if ($entry->isDir() && !$entry->isLink()) {
                $this->removeTree($child);
            } elseif (!unlink($child)) {
                throw new RuntimeException('Cannot clean temporary skill files.');
            }
        }
        if (!rmdir($path)) {
            throw new RuntimeException('Cannot clean temporary skill directory.');
        }
    }
}
