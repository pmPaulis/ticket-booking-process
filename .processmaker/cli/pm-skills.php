#!/usr/bin/env php
<?php

declare(strict_types=1);

use ProcessMaker\Workspace\PmSkillsInstaller;

require_once __DIR__ . '/pm-oauth.php';
require_once __DIR__ . '/pm-skills-installer.php';

try {
    $options = getopt('', ['platform:', 'catalog-version:', 'help'], $position);
    $names = array_slice($argv, $position);
    if (isset($options['help']) || !$names) {
        fwrite(STDERR, 'Usage: php .processmaker/cli/pm-skills.php '
            . "[--platform OS-ARCH] [--catalog-version SHA256] skill-name ...\n");
        exit(isset($options['help']) ? 0 : 1);
    }
    (new PmSkillsInstaller(dirname(__DIR__, 2)))->run(
        $names,
        $options['platform'] ?? null,
        $options['catalog-version'] ?? null,
    );
    fwrite(STDOUT, 'Installed skills: ' . implode(', ', $names) . "\n");
} catch (Throwable $error) {
    fwrite(STDERR, $error->getMessage() . "\n");
    exit(1);
}
