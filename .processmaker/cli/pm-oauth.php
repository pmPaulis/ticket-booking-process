<?php

declare(strict_types=1);

namespace ProcessMaker\Workspace;

use RuntimeException;

/** Local OAuth credentials for workspace CLI tools. Never print token responses. */
final class PmOAuth
{
    private const PREFIX = 'PM_OAUTH_';

    public function __construct(private string $envPath)
    {
    }

    /** Start an MCP-assisted exchange without exposing the verifier. */
    public function prepare(string $host): void
    {
        $host = rtrim($host, '/');
        $this->assertSafeUrl($host);
        $this->withLock(function () use ($host): void {
            $env = self::readEnv($this->envPath);
            if (!empty($env['PM_SYNC_TOKEN']) && ($env[self::PREFIX . 'METHOD'] ?? '') !== 'mcp') {
                throw new RuntimeException('Existing CLI credentials are preserved. Remove them explicitly before using MCP authentication.');
            }
            if (!empty($env[self::PREFIX . 'HOST']) && $env[self::PREFIX . 'HOST'] !== $host) {
                throw new RuntimeException('Existing credentials belong to a different ProcessMaker host.');
            }
            $verifier = self::randomString();
            $pending = json_encode([
                'host' => $host, 'verifier' => $verifier, 'created_at' => time(),
                'previous' => hash('sha256', $env['PM_SYNC_TOKEN'] ?? ''),
            ], JSON_THROW_ON_ERROR);
            $this->writePrivate($this->pendingPath(), $pending);
            fwrite(STDOUT, self::base64url(hash('sha256', $verifier, true)) . "\n");
        });
    }

    public function redeem(string $code): void
    {
        if (!preg_match('/^[A-Za-z0-9_-]{43}$/', $code)) {
            throw new RuntimeException('Invalid CLI authorization code.');
        }
        $this->withLock(function () use ($code): void {
            $path = $this->pendingPath();
            $pending = !is_link($path) && is_file($path) ? json_decode((string) file_get_contents($path), true) : null;
            if (
                !is_array($pending) || !isset($pending['host'], $pending['verifier'], $pending['created_at'], $pending['previous'])
                || time() - (int) $pending['created_at'] > 300
            ) {
                throw new RuntimeException('The CLI authorization request expired. Run prepare again.');
            }
            $env = self::readEnv($this->envPath);
            if (!hash_equals($pending['previous'], hash('sha256', $env['PM_SYNC_TOKEN'] ?? ''))) {
                throw new RuntimeException('CLI credentials changed since prepare; they were not overwritten.');
            }
            $host = $pending['host'];
            $this->assertSafeUrl($host);
            $tokens = $this->tokenRequest($host . '/api/1.0/mcp-studio/cli-auth/redeem', [
                'code' => $code, 'verifier' => $pending['verifier'],
            ]);
            $this->verifyApi($host, $tokens['access_token']);
            $this->saveTokens($host, '', '', $tokens, 'mcp');
            unlink($path);
        });
        fwrite(STDERR, "CLI authentication succeeded. Credentials saved in the local .env.\n");
    }

    private function pendingPath(): string
    {
        return sys_get_temp_dir() . '/pm-auth-pending-' . hash('sha256', $this->envPath) . '.json';
    }

    private function writePrivate(string $path, string $content): void
    {
        if (is_link($path)) {
            throw new RuntimeException('Cannot safely write the CLI authorization request.');
        }
        $temporary = tempnam(dirname($path), '.pm-auth-');
        if ($temporary === false) {
            throw new RuntimeException('Cannot create the CLI authorization request.');
        }
        try {
            if (!chmod($temporary, 0600) || file_put_contents($temporary, $content) === false || !rename($temporary, $path)) {
                throw new RuntimeException('Cannot safely save the CLI authorization request.');
            }
        } finally {
            if (is_file($temporary)) {
                unlink($temporary);
            }
        }
    }

    public function login(string $host): void
    {
        $host = rtrim($host, '/');
        $this->assertSafeUrl($host);
        $metadata = $this->jsonRequest('GET', $host . '/.well-known/oauth-authorization-server');
        $authorization = $this->endpoint($metadata, 'authorization_endpoint');
        $tokenEndpoint = $this->endpoint($metadata, 'token_endpoint');
        $registration = $this->endpoint($metadata, 'registration_endpoint');
        $server = stream_socket_server('tcp://127.0.0.1:0', $errorCode, $errorMessage);
        if ($server === false) {
            throw new RuntimeException('Cannot start the local OAuth callback listener.');
        }
        try {
            $address = stream_socket_get_name($server, false);
            $redirect = 'http://' . $address . '/callback';
            $client = $this->jsonRequest('POST', $registration, [
                'client_name' => 'ProcessMaker workspace CLI', 'redirect_uris' => [$redirect],
                'token_endpoint_auth_method' => 'none',
            ]);
            $clientId = $client['client_id'] ?? null;
            if (!is_string($clientId) || $clientId === '') {
                throw new RuntimeException('OAuth registration did not return a client ID.');
            }
            $verifier = self::randomString();
            $state = self::randomString();
            $query = http_build_query([
                'response_type' => 'code', 'client_id' => $clientId, 'redirect_uri' => $redirect,
                'scope' => 'mcp:use', 'state' => $state,
                'code_challenge' => self::base64url(hash('sha256', $verifier, true)),
                'code_challenge_method' => 'S256',
            ], '', '&', PHP_QUERY_RFC3986);
            fwrite(STDERR, "Open this URL in your browser and authorize access:\n{$authorization}?{$query}\n"
                . "Waiting up to 5 minutes for the callback.\n");
            $code = $this->waitForCode($server, $state);
            $tokens = $this->tokenRequest($tokenEndpoint, [
                'grant_type' => 'authorization_code', 'client_id' => $clientId,
                'redirect_uri' => $redirect, 'code_verifier' => $verifier, 'code' => $code,
            ]);
            $this->verifyApi($host, $tokens['access_token']);
            $this->withLock(function () use ($host, $tokenEndpoint, $clientId, $tokens): void {
                $this->saveTokens($host, $tokenEndpoint, $clientId, $tokens);
            });
        } finally {
            fclose($server);
        }
        fwrite(STDERR, "OAuth login succeeded. Credentials saved in the local .env.\n");
    }

    /** Return null for manually configured credentials. */
    public function token(string $host): ?string
    {
        return $this->withLock(function () use ($host): ?string {
            $env = self::readEnv($this->envPath);
            if (empty($env[self::PREFIX . 'HOST'])) {
                return null;
            }
            if (rtrim($host, '/') !== rtrim($env[self::PREFIX . 'HOST'], '/')) {
                throw new RuntimeException('The OAuth credentials belong to a different ProcessMaker host. '
                    . 'Log in to the requested host.');
            }
            $accessToken = $env['PM_SYNC_TOKEN'] ?? '';
            $expires = (int) ($env[self::PREFIX . 'EXPIRES_AT'] ?? 0);
            if ($accessToken !== '' && $expires > time() + 60) {
                return $accessToken;
            }
            if (($env[self::PREFIX . 'METHOD'] ?? '') === 'mcp') {
                throw new RuntimeException('CLI credentials expired. Run pm-auth.php prepare and use create-cli-auth-code with an active MCP session.');
            }
            $refresh = $env[self::PREFIX . 'REFRESH_TOKEN'] ?? '';
            $endpoint = $env[self::PREFIX . 'TOKEN_ENDPOINT'] ?? '';
            $clientId = $env[self::PREFIX . 'CLIENT_ID'] ?? '';
            if ($refresh === '' || $endpoint === '' || $clientId === '') {
                throw new RuntimeException('OAuth credentials expired. Run the OAuth login command again.');
            }
            $this->assertSafeUrl($endpoint);
            $tokens = $this->tokenRequest($endpoint, [
                'grant_type' => 'refresh_token', 'client_id' => $clientId, 'refresh_token' => $refresh,
            ]);
            $tokens['refresh_token'] ??= $refresh;
            $this->saveTokens($host, $endpoint, $clientId, $tokens);

            return $tokens['access_token'];
        });
    }

    private function waitForCode($server, string $state): string
    {
        $deadline = time() + 300;
        while (time() < $deadline) {
            $connection = @stream_socket_accept($server, max(1, $deadline - time()));
            if ($connection === false) {
                break;
            }
            stream_set_timeout($connection, 5);
            $line = fgets($connection, 8192) ?: '';
            preg_match('#^GET ([^ ]+) HTTP/1\.[01]#', $line, $match);
            $target = $match[1] ?? '';
            $parts = parse_url($target);
            parse_str(is_array($parts) ? ($parts['query'] ?? '') : '', $params);
            $valid = is_array($parts) && ($parts['path'] ?? '') === '/callback'
                && is_string($params['state'] ?? null) && hash_equals($state, $params['state']);
            $message = $valid ? 'Authorization received. You can close this window.'
                : 'Invalid authorization callback.';
            fwrite($connection, 'HTTP/1.1 ' . ($valid ? '200 OK' : '400 Bad Request')
                . "\r\nContent-Type: text/plain; charset=utf-8\r\nConnection: close\r\n\r\n" . $message);
            fclose($connection);
            if (!$valid) {
                continue;
            }
            if (!empty($params['error'])) {
                throw new RuntimeException('OAuth authorization was denied.');
            }
            if (!is_string($params['code'] ?? null) || $params['code'] === '') {
                throw new RuntimeException('OAuth callback did not contain an authorization code.');
            }

            return $params['code'];
        }
        throw new RuntimeException('OAuth authorization timed out.');
    }

    private function verifyApi(string $host, string $token): void
    {
        $name = rawurlencode('__pm_oauth_probe_' . bin2hex(random_bytes(12)));
        [$status, $body] = $this->request('GET', $host . '/api/1.0/script-php?name=' . $name, null, [
            'Accept: application/json', 'Authorization: Bearer ' . $token,
        ]);
        $result = json_decode($body, true);
        $verified = is_array($result) && ($result['success'] ?? null) === false
            && (($status === 404 && ($result['message'] ?? '') === 'Script not found') || $status === 403);
        if (!$verified) {
            throw new RuntimeException('The OAuth token could not be verified against the deploy API '
                . "(HTTP {$status}).");
        }
    }

    private function tokenRequest(string $endpoint, array $params): array
    {
        [$status, $body] = $this->request('POST', $endpoint, http_build_query($params, '', '&', PHP_QUERY_RFC3986), [
            'Accept: application/json', 'Content-Type: application/x-www-form-urlencoded',
        ]);
        $data = json_decode($body, true);
        if (
            $status !== 200 || !is_array($data) || !is_string($data['access_token'] ?? null)
            || ($data['access_token'] ?? '') === '' || !is_numeric($data['expires_in'] ?? null)
            || (int) $data['expires_in'] <= 0
        ) {
            throw new RuntimeException("OAuth token request failed (HTTP {$status}); log in again if necessary.");
        }

        return $data;
    }

    private function jsonRequest(string $method, string $url, ?array $payload = null): array
    {
        $content = $payload === null ? null : json_encode($payload, JSON_THROW_ON_ERROR);
        [$status, $body] = $this->request($method, $url, $content, [
            'Accept: application/json', 'Content-Type: application/json',
        ]);
        $data = json_decode($body, true);
        if ($status < 200 || $status >= 300 || !is_array($data)) {
            throw new RuntimeException("OAuth discovery or registration failed (HTTP {$status}). "
                . 'Check the instance and allowed callback domains.');
        }

        return $data;
    }

    private function request(string $method, string $url, ?string $body, array $headers): array
    {
        $this->assertSafeUrl($url);
        $curl = curl_init($url);
        $env = self::readEnv($this->envPath);
        $options = [CURLOPT_CUSTOMREQUEST => $method, CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 30,
            CURLOPT_FOLLOWLOCATION => false, CURLOPT_HTTPHEADER => $headers];
        if ($body !== null) {
            $options[CURLOPT_POSTFIELDS] = $body;
        }
        $ca = $env['PM_CA_BUNDLE'] ?? getenv('PM_CA_BUNDLE') ?: getenv('CURL_CA_BUNDLE') ?: '';
        if ($ca !== '') {
            $options[CURLOPT_CAINFO] = $ca;
        }
        curl_setopt_array($curl, $options);
        $response = curl_exec($curl);
        $status = curl_getinfo($curl, CURLINFO_HTTP_CODE);
        if ($response === false) {
            throw new RuntimeException('OAuth connection failed: ' . curl_error($curl));
        }

        return [$status, $response];
    }

    private function endpoint(array $metadata, string $key): string
    {
        $endpoint = $metadata[$key] ?? null;
        if (!is_string($endpoint) || $endpoint === '') {
            throw new RuntimeException("OAuth metadata is missing {$key}.");
        }
        $this->assertSafeUrl($endpoint);

        return $endpoint;
    }

    private function assertSafeUrl(string $url): void
    {
        $parts = parse_url($url);
        $scheme = is_array($parts) ? ($parts['scheme'] ?? '') : '';
        $host = is_array($parts) ? ($parts['host'] ?? '') : '';
        $local = in_array(strtolower($host), ['localhost', '127.0.0.1', '[::1]'], true)
            || str_ends_with(strtolower($host), '.test')
            || str_ends_with(strtolower($host), '.local');
        if (
            $host === '' || isset($parts['user']) || isset($parts['pass'])
            || ($scheme !== 'https' && !($scheme === 'http' && $local))
        ) {
            throw new RuntimeException('OAuth URLs must use HTTPS, except for local development hosts.');
        }
    }

    private function saveTokens(string $host, string $endpoint, string $clientId, array $tokens, string $method = 'oauth'): void
    {
        $values = [
            'PM_BASE_URL' => $host, 'PM_SYNC_TOKEN' => $tokens['access_token'],
            self::PREFIX . 'HOST' => $host, self::PREFIX . 'TOKEN_ENDPOINT' => $endpoint,
            self::PREFIX . 'CLIENT_ID' => $clientId,
            self::PREFIX . 'METHOD' => $method,
            self::PREFIX . 'EXPIRES_AT' => (string) (time() + (int) $tokens['expires_in']),
            self::PREFIX . 'REFRESH_TOKEN' => $tokens['refresh_token'] ?? '',
        ];
        $original = is_file($this->envPath) ? file_get_contents($this->envPath) : '';
        if ($original === false || is_link($this->envPath)) {
            throw new RuntimeException('Cannot safely read the local .env file.');
        }
        $lines = preg_split('/\r?\n/', $original);
        $lines = array_values(array_filter($lines, static function (string $line) use ($values): bool {
            $keys = implode('|', array_map('preg_quote', array_keys($values)));

            return !preg_match('/^\s*(?:export\s+)?(' . $keys . ')\s*=/', $line);
        }));
        foreach ($values as $key => $value) {
            if (!is_string($value) || preg_match('/[\r\n"\\\\]/', $value)) {
                throw new RuntimeException('OAuth response contains an unsupported credential value.');
            }
            $lines[] = $key . '="' . $value . '"';
        }
        $temporary = tempnam(dirname($this->envPath), '.pm-oauth-');
        if ($temporary === false) {
            throw new RuntimeException('Cannot create a private temporary credentials file.');
        }
        try {
            if (
                !chmod($temporary, 0600)
                || file_put_contents($temporary, implode("\n", $lines) . "\n") === false
                || !rename($temporary, $this->envPath)
            ) {
                throw new RuntimeException('Cannot safely save OAuth credentials.');
            }
        } finally {
            if (is_file($temporary)) {
                unlink($temporary);
            }
        }
    }

    private function withLock(callable $action): mixed
    {
        $lockPath = sys_get_temp_dir() . '/pm-oauth-' . hash('sha256', $this->envPath) . '.lock';
        $lock = fopen($lockPath, 'c');
        if ($lock === false || !flock($lock, LOCK_EX)) {
            throw new RuntimeException('Cannot lock OAuth credentials.');
        }
        try {
            return $action();
        } finally {
            flock($lock, LOCK_UN);
            fclose($lock);
        }
    }

    private static function readEnv(string $path): array
    {
        $result = [];
        foreach (is_file($path) ? (file($path, FILE_IGNORE_NEW_LINES) ?: []) : [] as $line) {
            if (preg_match('/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*)\s*$/', $line, $matches)) {
                $result[$matches[1]] = trim(trim($matches[2]), "\"'");
            }
        }

        return $result;
    }

    private static function randomString(): string
    {
        return self::base64url(random_bytes(32));
    }

    private static function base64url(string $value): string
    {
        return rtrim(strtr(base64_encode($value), '+/', '-_'), '=');
    }
}
