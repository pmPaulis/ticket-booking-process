#!/usr/bin/env php
<?php

declare(strict_types=1);

use ProcessMaker\Workspace\PmOAuth;

require_once __DIR__ . '/pm-oauth.php';

if (!in_array($argv[1] ?? '', ['login', 'prepare', 'redeem'], true) || !isset($argv[2])) {
    fwrite(STDERR, "Usage: pm-auth.php login|prepare <processmaker-url> | redeem <code>\n");
    exit(1);
}
try {
    $auth = new PmOAuth(dirname(__DIR__, 2) . '/.env');
    match ($argv[1]) {
        'login' => $auth->login($argv[2]),
        'prepare' => $auth->prepare($argv[2]),
        'redeem' => $auth->redeem($argv[2]),
    };
} catch (Throwable $error) {
    fwrite(STDERR, $error->getMessage() . "\n");
    exit(1);
}
