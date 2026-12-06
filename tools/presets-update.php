<?php

/*
 * Dienst-Vorlagen aus dem gemeinsamen Kern uebernehmen.
 *
 * Die Vorlagen in presets/*.json sind eine gemeinsame Quelle fuer KLXM Studio, consent_kit fuer REDAXO 6
 * und dieses AddOn. Gepflegt werden sie in https://github.com/KLXM/consent_kit_base (CONTRIBUTING.md);
 * dieses Script holt sie von dort und schreibt sie im Format dieses AddOns (presets/FORMAT.md).
 *
 *   php tools/presets-update.php --from=../consent_kit_base   lokale Arbeitskopie des Kerns
 *   php tools/presets-update.php --ref=main                    Zweig von GitHub
 *   php tools/presets-update.php --tag=v2.0.0                  Tag von GitHub
 *   Zusatz: --dry-run (nichts schreiben), --help
 *
 * Abgleich:
 * - _csp.json (CSP-Hosts je Vorlage) wird unveraendert uebernommen (lib/Csp.php). Andere Dateien mit „_“ am Anfang
 *   werden nicht uebernommen.
 * - Felder, die dieses AddOn nicht kennt (etwa third_country in aelteren Fassungen), bleiben in der Vorlage stehen;
 *   PresetRepository liest nur, was es braucht.
 * - Was nur hier steht, bleibt erhalten: Felder einer Vorlage, die der Kern nicht hat, Sprachen in
 *   description/note/params[].label/items[].purpose, die dem Kern fehlen, und Vorlagen bzw. Dateien, die es
 *   im Kern nicht gibt.
 * - Geprueft wird vor dem Schreiben (Schluessel, Gruppe, Eintraege, Laufzeiten, Consent-Mode-Signale, doppelte
 *   Schluessel). Bei einem Fehler wird nichts geschrieben.
 * - presets/VERSION nennt Quelle, Stand (Commit) und Datum der Uebernahme.
 *
 * Laeuft ohne REDAXO (PHP >= 8.2, fuer GitHub: allow_url_fopen mit OpenSSL und die Phar-Erweiterung).
 */

if (PHP_SAPI !== 'cli') {
    exit(1);
}

require_once __DIR__ . '/../lib/Repository.php';
require_once __DIR__ . '/../lib/Installer.php';

use FriendsOfRedaxo\ConsentKit\Installer;
use FriendsOfRedaxo\ConsentKit\Repository;

const CK_REPO = 'KLXM/consent_kit_base';
const CK_I18N_FIELDS = ['description', 'note'];

function ck_fail(string $message): never
{
    fwrite(STDERR, 'Fehler: ' . $message . "\n");
    exit(1);
}

/**
 * GET mit User-Agent (die GitHub-API verlangt einen).
 */
function ck_http(string $url): string
{
    $context = stream_context_create(['http' => [
        'method' => 'GET',
        'header' => "User-Agent: consent_kit-presets-update\r\nAccept: */*\r\n",
        'timeout' => 30,
        'follow_location' => 1,
        'ignore_errors' => true,
    ]]);
    $body = @file_get_contents($url, false, $context);
    $status = 0;
    foreach ($http_response_header ?? [] as $line) {
        if (1 === preg_match('~^HTTP/\S+\s+(\d{3})~', $line, $m)) {
            $status = (int) $m[1];
        }
    }
    if (false === $body || $status < 200 || $status >= 300) {
        ck_fail('Abruf fehlgeschlagen (' . ($status ?: 'keine Verbindung') . '): ' . $url);
    }
    return $body;
}

/**
 * Vorlagen aus einer lokalen Arbeitskopie des Kerns.
 *
 * @return array{files: array<string, string>, source: string, ref: string, commit: string, commit_date: string}
 */
function ck_from_dir(string $dir): array
{
    $root = realpath($dir);
    if (false === $root || !is_dir($root)) {
        ck_fail('Verzeichnis nicht gefunden: ' . $dir);
    }
    $presets = is_dir($root . '/presets') ? $root . '/presets' : $root;
    $files = [];
    foreach (glob($presets . '/*.json') ?: [] as $file) {
        $files[basename($file)] = (string) file_get_contents($file);
    }

    $git = static function (string $args) use ($root): string {
        $out = [];
        $code = 1;
        @exec('git -C ' . escapeshellarg($root) . ' ' . $args . ' 2>/dev/null', $out, $code);
        return 0 === $code ? trim(implode("\n", $out)) : '';
    };
    $commit = $git('rev-parse HEAD');
    if ('' !== $commit && '' !== $git('status --porcelain -- presets')) {
        // Nicht eingecheckte Aenderungen: der Stand ist dann nicht nur der Commit.
        $commit .= ' (mit lokalen Aenderungen in presets/)';
    }

    return [
        'files' => $files,
        'source' => CK_REPO . ' (lokale Arbeitskopie ' . basename($root) . ')',
        'ref' => $git('rev-parse --abbrev-ref HEAD'),
        'commit' => $commit,
        'commit_date' => $git('log -1 --format=%cI'),
    ];
}

/**
 * Vorlagen von GitHub: Commit ueber die API aufloesen, dann das Archiv genau dieses Commits laden.
 *
 * @return array{files: array<string, string>, source: string, ref: string, commit: string, commit_date: string}
 */
function ck_from_github(string $ref): array
{
    if (1 !== preg_match('~^[A-Za-z0-9._/-]{1,100}$~', $ref)) {
        ck_fail('Ungueltiger Zweig oder Tag: ' . $ref);
    }
    if (!class_exists(PharData::class)) {
        ck_fail('Die PHP-Erweiterung Phar fehlt (zum Entpacken des Archivs).');
    }
    $info = json_decode(ck_http('https://api.github.com/repos/' . CK_REPO . '/commits/' . rawurlencode($ref)), true);
    $commit = is_array($info) && is_string($info['sha'] ?? null) && 1 === preg_match('~^[0-9a-f]{40}$~', $info['sha']) ? $info['sha'] : '';
    if ('' === $commit) {
        ck_fail('Stand „' . $ref . '“ nicht gefunden in ' . CK_REPO . '.');
    }
    $commitDate = (string) ($info['commit']['committer']['date'] ?? '');

    $tmp = sys_get_temp_dir() . '/consent_kit_presets_' . bin2hex(random_bytes(6));
    mkdir($tmp, 0o700);
    $archive = $tmp . '/base.tar.gz';
    file_put_contents($archive, ck_http('https://codeload.github.com/' . CK_REPO . '/tar.gz/' . $commit));

    $files = [];
    try {
        $phar = new PharData($archive);
        foreach (new RecursiveIteratorIterator($phar) as $entry) {
            // Archiv-Pfad: consent_kit_base-<commit>/presets/<datei>.json – nur diese Ebene.
            if (1 === preg_match('~/[^/]+/presets/([a-z0-9_-]+\.json)$~i', $entry->getPathname(), $m)) {
                $files[$m[1]] = (string) file_get_contents($entry->getPathname());
            }
        }
    } catch (Throwable $e) {
        ck_fail('Archiv nicht lesbar: ' . $e->getMessage());
    } finally {
        @unlink($archive);
        @rmdir($tmp);
    }

    return [
        'files' => $files,
        'source' => 'https://github.com/' . CK_REPO,
        'ref' => $ref,
        'commit' => $commit,
        'commit_date' => $commitDate,
    ];
}

/**
 * Prueft eine Vorlage wie PresetIo::validate() – ohne REDAXO, deshalb mit eigenen Meldungen.
 *
 * @return list<string>
 */
function ck_validate(mixed $preset, string $file, int $index): array
{
    $label = $file . ' #' . ($index + 1);
    if (!is_array($preset)) {
        return [$label . ': keine Vorlage (Objekt erwartet)'];
    }
    $errors = [];
    foreach (['key', 'name', 'group'] as $field) {
        if (!isset($preset[$field]) || !is_string($preset[$field]) || '' === trim($preset[$field])) {
            $errors[] = $label . ': Feld „' . $field . '“ fehlt';
        }
    }
    if ([] !== $errors) {
        return $errors;
    }
    $label = $file . ' ' . $preset['key'];
    // Die Datenbank-Spalte `key` fasst 64 Zeichen.
    if (1 !== preg_match('~^[a-z0-9_]{1,64}$~', $preset['key'])) {
        $errors[] = $label . ': Schluessel nur aus a-z, 0-9 und _ (hoechstens 64 Zeichen)';
    }
    if (!array_key_exists($preset['group'], Installer::GROUPS)) {
        $errors[] = $label . ': unbekannte Gruppe „' . $preset['group'] . '“';
    }
    foreach ((array) ($preset['items'] ?? []) as $i => $item) {
        if (!is_array($item) || !is_string($item['name'] ?? null) || '' === trim($item['name'])) {
            $errors[] = $label . ': Eintrag #' . ($i + 1) . ' ohne Namen';
            continue;
        }
        if (!in_array((string) ($item['type'] ?? 'cookie'), Repository::ITEM_TYPES, true)) {
            $errors[] = $label . ': Eintrag „' . $item['name'] . '“ mit unbekannter Art „' . (string) $item['type'] . '“';
        }
        $unit = is_array($item['duration'] ?? null) ? (string) ($item['duration']['unit'] ?? 'session') : 'session';
        if (!in_array($unit, Repository::DURATION_UNITS, true)) {
            $errors[] = $label . ': Eintrag „' . $item['name'] . '“ mit unbekannter Laufzeit „' . $unit . '“';
        }
    }
    foreach ((array) ($preset['gcm_signals'] ?? []) as $signal) {
        if (!in_array($signal, Repository::GCM_SIGNALS, true)) {
            $errors[] = $label . ': unbekanntes Consent-Mode-Signal „' . (string) $signal . '“';
        }
    }
    if (isset($preset['third_country']) && !is_string($preset['third_country'])) {
        $errors[] = $label . ': third_country muss ein Text sein';
    }
    return $errors;
}

/**
 * Sprachen, die nur hier gepflegt sind, behalten (z. B. eine Uebersetzung, die dem Kern noch fehlt).
 */
function ck_merge_i18n(mixed $incoming, mixed $local): mixed
{
    if (!is_array($incoming) || !is_array($local)) {
        return $incoming;
    }
    foreach ($local as $code => $text) {
        if (is_string($code) && !array_key_exists($code, $incoming)) {
            $incoming[$code] = $text;
        }
    }
    return $incoming;
}

/**
 * Vorlage aus dem Kern ueber die bisherige legen: der Kern gewinnt, nur hier vorhandene Felder und Sprachen bleiben.
 *
 * @param array<string, mixed> $incoming
 * @param array<string, mixed>|null $local
 * @return array<string, mixed>
 */
function ck_merge(array $incoming, ?array $local): array
{
    if (null === $local) {
        return $incoming;
    }
    foreach ($local as $field => $value) {
        if (!array_key_exists($field, $incoming)) {
            $incoming[$field] = $value;
        }
    }
    foreach (CK_I18N_FIELDS as $field) {
        if (isset($incoming[$field], $local[$field])) {
            $incoming[$field] = ck_merge_i18n($incoming[$field], $local[$field]);
        }
    }
    $localParams = [];
    foreach ((array) ($local['params'] ?? []) as $param) {
        if (is_array($param) && isset($param['key'])) {
            $localParams[(string) $param['key']] = $param;
        }
    }
    foreach ((array) ($incoming['params'] ?? []) as $i => $param) {
        if (is_array($param) && isset($param['key'], $localParams[(string) $param['key']]['label'], $param['label'])) {
            $incoming['params'][$i]['label'] = ck_merge_i18n($param['label'], $localParams[(string) $param['key']]['label']);
        }
    }
    $localItems = [];
    foreach ((array) ($local['items'] ?? []) as $item) {
        if (is_array($item) && isset($item['name'])) {
            $localItems[($item['type'] ?? 'cookie') . '|' . $item['name']] = $item;
        }
    }
    foreach ((array) ($incoming['items'] ?? []) as $i => $item) {
        $id = ($item['type'] ?? 'cookie') . '|' . ($item['name'] ?? '');
        if (isset($item['purpose'], $localItems[$id]['purpose'])) {
            $incoming['items'][$i]['purpose'] = ck_merge_i18n($item['purpose'], $localItems[$id]['purpose']);
        }
    }
    return $incoming;
}

/** Gleiche Schreibweise wie die Dateien im Kern: zwei Leerzeichen Einzug, Unicode und Schraegstriche unmaskiert. */
function ck_encode(array $data): string
{
    $json = (string) json_encode($data, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
    $json = (string) preg_replace_callback('~^(?: {4})+~m', static fn (array $m) => str_repeat(' ', intdiv(strlen($m[0]), 2)), $json);
    return $json . "\n";
}

// ---------------------------------------------------------------- Ablauf

$options = getopt('', ['from:', 'ref:', 'tag:', 'dry-run', 'help']);
if (isset($options['help']) || (!isset($options['from']) && !isset($options['ref']) && !isset($options['tag']))) {
    fwrite(STDOUT, "Vorlagen aus " . CK_REPO . " uebernehmen.\n\n"
        . "  php tools/presets-update.php --from=<pfad-zum-kern>\n"
        . "  php tools/presets-update.php --ref=main\n"
        . "  php tools/presets-update.php --tag=v2.0.0\n"
        . "  Zusatz: --dry-run (nur anzeigen)\n");
    exit(isset($options['help']) ? 0 : 1);
}
$dryRun = isset($options['dry-run']);
$source = isset($options['from'])
    ? ck_from_dir((string) $options['from'])
    : ck_from_github((string) ($options['tag'] ?? $options['ref']));

$target = dirname(__DIR__) . '/presets';
$incoming = [];
$errors = [];
$seen = [];
$csp = null;
foreach ($source['files'] as $file => $raw) {
    // _csp.json: Hosts je Vorlage fuer die Content Security Policy (lib/Csp.php). Andere „_“-Dateien bleiben im Kern.
    if ('_csp.json' === $file) {
        $csp = json_decode($raw, true);
        if (!is_array($csp)) {
            $errors[] = $file . ': kein gueltiges JSON';
            $csp = null;
            continue;
        }
        foreach ($csp as $key => $entry) {
            if (str_starts_with((string) $key, '_')) {
                continue;
            }
            foreach (is_array($entry) ? $entry : [null => null] as $kind => $hosts) {
                if (!in_array($kind, ['script', 'connect', 'img', 'frame', 'style', 'font', 'media'], true) || !is_array($hosts)) {
                    $errors[] = $file . ' ' . $key . ': unbekannte Angabe ' . var_export($kind, true);
                }
            }
        }
        continue;
    }
    if (str_starts_with($file, '_')) {
        continue;
    }
    $data = json_decode($raw, true);
    if (!is_array($data) || !is_array($data['services'] ?? null)) {
        $errors[] = $file . ': kein gueltiges JSON mit "services"';
        continue;
    }
    foreach (array_values($data['services']) as $index => $preset) {
        $found = ck_validate($preset, $file, $index);
        if ([] === $found && isset($seen[$preset['key']])) {
            $found[] = $file . ' ' . $preset['key'] . ': Schluessel doppelt (auch in ' . $seen[$preset['key']] . ')';
        }
        if ([] !== $found) {
            $errors = array_merge($errors, $found);
            continue;
        }
        $seen[$preset['key']] = $file;
    }
    $incoming[$file] = $data;
}
if ([] === $incoming && [] === $errors) {
    $errors[] = 'Keine Vorlagen gefunden.';
}
if ([] !== $errors) {
    ck_fail("Vorlagen ungueltig, nichts geschrieben:\n  " . implode("\n  ", $errors));
}

// Bisherige Vorlagen (Schluessel => [Datei, Vorlage])
$local = [];
$localFiles = [];
foreach (glob($target . '/*.json') ?: [] as $path) {
    $file = basename($path);
    if (str_starts_with($file, '_')) {
        continue;
    }
    $data = json_decode((string) file_get_contents($path), true);
    $localFiles[$file] = is_array($data) ? $data : ['services' => []];
    foreach ((array) ($data['services'] ?? []) as $preset) {
        if (is_array($preset) && isset($preset['key'])) {
            $local[(string) $preset['key']] = [$file, $preset];
        }
    }
}

$output = [];
$report = [];
foreach ($incoming as $file => $data) {
    $services = [];
    foreach ($data['services'] as $preset) {
        $before = $local[$preset['key']][1] ?? null;
        $merged = ck_merge($preset, $before);
        $services[] = $merged;
        if (null === $before) {
            $report[] = '+ ' . $preset['key'] . ' (' . $file . ')';
        } elseif ($before !== $merged) {
            $report[] = '~ ' . $preset['key'] . ' (' . $file . ')';
        }
    }
    $data['services'] = $services;
    $output[$file] = $data;
}
// Nur hier vorhandene Vorlagen bleiben in ihrer Datei.
foreach ($local as $key => [$file, $preset]) {
    if (isset($seen[$key])) {
        continue;
    }
    $output[$file] ??= array_merge($localFiles[$file], ['services' => []]);
    if (!in_array($preset, $output[$file]['services'], true)) {
        $output[$file]['services'][] = $preset;
    }
    $report[] = '= ' . $key . ' (' . $file . ', nur hier – bleibt)';
}

$written = 0;
foreach ($output as $file => $data) {
    $json = ck_encode($data);
    $path = $target . '/' . $file;
    if (is_file($path) && (string) file_get_contents($path) === $json) {
        continue;
    }
    ++$written;
    if (!$dryRun) {
        file_put_contents($path, $json);
    }
}

if (null !== $csp) {
    $json = ck_encode($csp);
    $path = $target . '/_csp.json';
    if (!is_file($path) || (string) file_get_contents($path) !== $json) {
        ++$written;
        $report[] = '~ _csp.json (CSP-Hosts je Vorlage)';
        if (!$dryRun) {
            file_put_contents($path, $json);
        }
    }
}

$version = "# Stand der Dienst-Vorlagen (geschrieben von tools/presets-update.php)\n"
    . 'source: ' . $source['source'] . "\n"
    . ('' !== $source['ref'] ? 'ref: ' . $source['ref'] . "\n" : '')
    . 'commit: ' . ('' !== $source['commit'] ? $source['commit'] : 'unbekannt') . "\n"
    . ('' !== $source['commit_date'] ? 'commit_date: ' . $source['commit_date'] . "\n" : '')
    . 'updated: ' . date('Y-m-d') . "\n"
    . 'presets: ' . count($seen) . "\n";
if (!$dryRun) {
    file_put_contents($target . '/VERSION', $version);
}

fwrite(STDOUT, ($dryRun ? "[dry-run] " : '') . count($seen) . ' Vorlagen aus ' . $source['source']
    . ('' !== $source['commit'] ? ' @ ' . substr($source['commit'], 0, 12) : '') . ', ' . $written . " Datei(en) geaendert.\n");
foreach ($report as $line) {
    fwrite(STDOUT, '  ' . $line . "\n");
}
