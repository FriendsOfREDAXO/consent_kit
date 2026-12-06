<?php

namespace FriendsOfRedaxo\ConsentKit;

use rex_addon;
use rex_clang;
use rex_file;
use rex_path;

use function in_array;
use function is_array;

/**
 * Quellen der Dienste für die Content Security Policy (CSP).
 *
 * Je aktivem Dienst einer Domain: Hosts aus dem ausgelieferten Code (nach Varianten und Parametern), aus der Vorlage
 * (presets/_csp.json), aus den Einbettungs-Domains (frame-src) und aus den eigenen Angaben des Dienstes („Erweitert“).
 *
 * Mit upkeep und eingeschalteter CSP meldet consent_kit diese Quellen dort an (KLXM\Upkeep\Csp::allow). Sonst zeigt
 * das Backend sie zum Übernehmen in die eigene Richtlinie. Gemeldet werden alle aktiven Dienste der Domain – nicht erst
 * nach Einwilligung: consent_kit lädt die Skripte nach dem Klick auf „Akzeptieren“ ohne neuen Seitenaufruf, die
 * Richtlinie dieser Antwort muss die Hosts dann schon enthalten. Ob geladen wird, entscheidet weiterhin die Einwilligung.
 */
final class Csp
{
    /** Direktiven, die ein Dienst angeben kann (Reihenfolge der Ausgabe) */
    public const DIRECTIVES = ['script-src', 'style-src', 'img-src', 'font-src', 'connect-src', 'media-src', 'frame-src', 'worker-src'];

    /** Kurzformen in presets/_csp.json */
    private const PRESET_KEYS = ['script' => 'script-src', 'connect' => 'connect-src', 'img' => 'img-src', 'frame' => 'frame-src', 'style' => 'style-src', 'font' => 'font-src', 'media' => 'media-src'];

    /** Tag und Attribut → Direktive */
    private const TAGS = ['script' => 'script-src', 'iframe' => 'frame-src', 'img' => 'img-src', 'video' => 'media-src', 'audio' => 'media-src', 'source' => 'media-src'];

    /** URLs im JavaScript: Skript nachladen, Daten senden (fetch/sendBeacon) oder Zählpixel */
    private const SCRIPT_URL = ['script-src', 'connect-src', 'img-src'];

    /** @var array<string, array<string, list<string>>>|null */
    private static ?array $presets = null;

    /** Ist upkeep mit eingeschalteter Frontend-CSP vorhanden? Nur dann meldet consent_kit seine Quellen dort an. */
    public static function upkeepActive(): bool
    {
        return rex_addon::get('upkeep')->isAvailable()
            && class_exists(\KLXM\Upkeep\Csp::class)
            && method_exists(\KLXM\Upkeep\Csp::class, 'allow')
            && method_exists(\KLXM\Upkeep\Csp::class, 'mode')
            && 'off' !== \KLXM\Upkeep\Csp::mode('frontend');
    }

    /** Frontend: Quellen der Dienste dieser Domain und Sprache bei upkeep anmelden (vor dem Senden der Kopfzeile). */
    public static function registerFrontend(): void
    {
        if (!self::upkeepActive()) {
            return;
        }
        $domain = Consent::domain();
        self::announce(self::merge(self::forDomain($domain, rex_clang::getCurrent()->getCode())));
    }

    /** Backend (Seiten von upkeep): Quellen aller Domains anmelden, damit upkeep sie unter den AddOn-Quellen zeigt. */
    public static function registerBackend(): void
    {
        if (!self::upkeepActive()) {
            return;
        }
        self::announce(self::all());
    }

    /**
     * Quellen je Dienst für eine Domain und Sprache (gecacht, consent_kit leert den Cache bei jeder Änderung).
     *
     * @param array{id: int, host: string, privacy_article_id: int, imprint_article_id: int} $domain
     * @return list<array{key: string, name: string, sources: array<string, list<string>>}>
     */
    public static function forDomain(array $domain, string $clangCode): array
    {
        $clangCode = I18n::normalize($clangCode);
        $file = rex_path::addonCache('consent_kit', 'csp.' . $domain['id'] . '.' . preg_replace('~[^a-z0-9_]~', '', $clangCode) . '.json');
        $cached = rex_file::getCache($file, null);
        if (is_array($cached)) {
            return $cached;
        }
        $list = [];
        foreach (Repository::services(true) as $service) {
            if ([] !== $service['domain_ids'] && !in_array($domain['id'], $service['domain_ids'], true)) {
                continue;
            }
            $sources = self::forService($service, $domain, $clangCode);
            if ([] !== $sources) {
                $list[] = ['key' => $service['key'], 'name' => $service['name'], 'sources' => $sources];
            }
        }
        rex_file::putCache($file, $list);
        return $list;
    }

    /**
     * Quellen aller Domains und Sprachen zusammen, je Quelle die Dienste (für das Backend).
     *
     * @return array<string, array<string, list<string>>> Direktive => Quelle => Namen der Dienste
     */
    public static function all(): array
    {
        $out = [];
        foreach (Repository::domains() ?: [['id' => 0, 'host' => '*', 'privacy_article_id' => 0, 'imprint_article_id' => 0]] as $domain) {
            foreach (rex_clang::getAll(true) ?: rex_clang::getAll() as $clang) {
                foreach (self::forDomain($domain, $clang->getCode()) as $entry) {
                    foreach ($entry['sources'] as $directive => $sources) {
                        foreach ($sources as $source) {
                            $out[$directive][$source][$entry['name']] = $entry['name'];
                        }
                    }
                }
            }
        }
        $sorted = [];
        foreach (self::DIRECTIVES as $directive) {
            if (isset($out[$directive])) {
                ksort($out[$directive]);
                $sorted[$directive] = array_map('array_values', $out[$directive]);
            }
        }
        return $sorted;
    }

    /**
     * Quellen eines Dienstes. Ohne vollständige Angaben (offene {{Parameter}}) liefert consent_kit den Dienst nicht aus,
     * dann zählen nur Vorlage, Einbettungs-Domains und eigene Angaben.
     *
     * @param array<string, mixed> $service Datensatz aus Repository::services()
     * @param array{id: int, host: string, privacy_article_id: int, imprint_article_id: int} $domain
     * @return array<string, list<string>>
     */
    public static function forService(array $service, array $domain, string $clangCode): array
    {
        $sources = [];
        $add = static function (string $directive, string $source) use (&$sources): void {
            if (in_array($directive, self::DIRECTIVES, true) && '' !== $source && !in_array($source, $sources[$directive] ?? [], true)) {
                $sources[$directive][] = $source;
            }
        };

        $resolved = Cache::applyVariants($service, $domain, $clangCode);
        $resolved['js_events'] = Events::build($service['events'] ?? [], PresetRepository::events((string) ($service['preset'] ?? '')));
        $code = Cache::resolveParams($resolved);
        if (null !== $code) {
            foreach (self::fromCode(implode("\n", $code)) as $directive => $list) {
                foreach ($list as $source) {
                    $add($directive, $source);
                }
            }
        }
        foreach (self::fromPreset((string) ($service['preset'] ?? '') ?: (string) $service['key']) as $directive => $list) {
            foreach ($list as $source) {
                $add($directive, $source);
            }
        }
        foreach ((array) ($service['embed_hosts'] ?? []) as $host) {
            $host = Repository::normalizeHost((string) $host);
            if ('' !== $host && '*' !== $host) {
                // embed_hosts gelten mit Subdomains (Embed::matchHost)
                $add('frame-src', 'https://' . $host);
                $add('frame-src', 'https://*.' . $host);
            }
        }
        foreach (self::parse((string) ($service['csp'] ?? '')) as $directive => $list) {
            foreach ($list as $source) {
                $add($directive, $source);
            }
        }

        // Die eigene Domain deckt 'self' ab
        $own = '*' === $domain['host'] ? '' : $domain['host'];
        foreach ($sources as $directive => $list) {
            $list = array_values(array_filter($list, static fn (string $s): bool => '' === $own || !in_array($s, ['https://' . $own, 'http://' . $own], true)));
            if ([] === $list) {
                unset($sources[$directive]);
            } else {
                $sources[$directive] = $list;
            }
        }
        $ordered = [];
        foreach (self::DIRECTIVES as $directive) {
            if (isset($sources[$directive])) {
                $ordered[$directive] = $sources[$directive];
            }
        }
        return $ordered;
    }

    /**
     * Hosts aus HTML/JavaScript: src/href von script, iframe, img, video/audio/source und Stylesheets nach Tag,
     * alle übrigen absoluten URLs (https://…, //…) für script-src, connect-src und img-src.
     *
     * @return array<string, list<string>>
     */
    public static function fromCode(string $code): array
    {
        $out = [];
        $tagged = [];
        if (preg_match_all('~<(script|iframe|img|video|audio|source|link)\b([^>]*)>~i', $code, $tags, PREG_SET_ORDER)) {
            foreach ($tags as [$whole, $tag, $attributes]) {
                $tag = strtolower($tag);
                $attribute = 'link' === $tag ? 'href' : 'src';
                if (!preg_match('~\b' . $attribute . '\s*=\s*(["\']?)([^"\'\s>]+)\1~i', $attributes, $m)) {
                    continue;
                }
                if ('link' === $tag && !preg_match('~\brel\s*=\s*["\']?[^"\'>]*stylesheet~i', $attributes)) {
                    continue;
                }
                $tagged[$m[2]] = true;
                $origin = self::origin(html_entity_decode($m[2]));
                if (null !== $origin) {
                    $out['link' === $tag ? 'style-src' : self::TAGS[$tag]][] = $origin;
                }
            }
        }
        if (preg_match_all('~(?<![\w.:/])((?:https?:)?//[a-z0-9][a-z0-9.-]*\.[a-z]{2,}(?::\d+)?)(?:[/?#][^\s"\'<>`)]*)?~i', $code, $urls)) {
            foreach ($urls[0] as $i => $url) {
                if (isset($tagged[$url])) {
                    continue;
                }
                $origin = self::origin($urls[1][$i]);
                if (null !== $origin) {
                    foreach (self::SCRIPT_URL as $directive) {
                        $out[$directive][] = $origin;
                    }
                }
            }
        }
        return array_map(static fn (array $l): array => array_values(array_unique($l)), $out);
    }

    /**
     * Hosts der Vorlage aus presets/_csp.json (Gemeinsamer Kern KLXM/consent_kit_base).
     *
     * @return array<string, list<string>>
     */
    public static function fromPreset(string $presetKey): array
    {
        if (null === self::$presets) {
            self::$presets = [];
            foreach ([rex_addon::get('consent_kit')->getPath('presets/_csp.json'), rex_addon::get('consent_kit')->getDataPath('presets/_csp.json')] as $file) {
                $data = json_decode((string) rex_file::get($file, ''), true);
                foreach (is_array($data) ? $data : [] as $key => $entry) {
                    if (str_starts_with((string) $key, '_') || !is_array($entry)) {
                        continue;
                    }
                    self::$presets[(string) $key] = [];
                    foreach ($entry as $short => $list) {
                        $directive = self::PRESET_KEYS[$short] ?? (in_array($short, self::DIRECTIVES, true) ? $short : null);
                        if (null !== $directive) {
                            self::$presets[(string) $key][$directive] = array_values(array_filter(array_map('strval', (array) $list), self::valid(...)));
                        }
                    }
                }
            }
        }
        return self::$presets[$presetKey] ?? [];
    }

    /**
     * Eigene Angaben eines Dienstes: je Zeile eine Direktive mit Quellen, z. B. „script-src https://cdn.example.com“.
     *
     * @return array<string, list<string>>
     */
    public static function parse(string $text): array
    {
        $out = [];
        foreach (preg_split('~\R~', $text) ?: [] as $line) {
            $parts = preg_split('~[\s;]+~', trim((string) preg_replace('~#.*$~', '', $line)), -1, PREG_SPLIT_NO_EMPTY) ?: [];
            $directive = strtolower((string) array_shift($parts));
            if (!in_array($directive, self::DIRECTIVES, true)) {
                continue;
            }
            foreach ($parts as $source) {
                if (self::valid($source) && !in_array($source, $out[$directive] ?? [], true)) {
                    $out[$directive][] = $source;
                }
            }
        }
        return $out;
    }

    /** Eigene Angaben bereinigt speichern (ungültige Zeilen fallen weg) */
    public static function normalize(string $text): string
    {
        $lines = [];
        foreach (self::parse(mb_substr($text, 0, 4000)) as $directive => $sources) {
            $lines[] = $directive . ' ' . implode(' ', $sources);
        }
        return implode("\n", $lines);
    }

    /**
     * Fertige Zeilen für die eigene Richtlinie, z. B. „script-src https://cdn.example.com;“
     *
     * @param array<string, array<string, list<string>>|list<string>> $sources
     */
    public static function lines(array $sources): string
    {
        $lines = [];
        foreach ($sources as $directive => $list) {
            $list = array_is_list($list) ? $list : array_keys($list);
            $lines[] = $directive . ' ' . implode(' ', $list) . ';';
        }
        return implode("\n", $lines);
    }

    /**
     * @param list<array{key: string, name: string, sources: array<string, list<string>>}> $list
     * @return array<string, list<string>>
     */
    private static function merge(array $list): array
    {
        $out = [];
        foreach ($list as $entry) {
            foreach ($entry['sources'] as $directive => $sources) {
                $out[$directive] = array_values(array_unique(array_merge($out[$directive] ?? [], $sources)));
            }
        }
        return $out;
    }

    /** @param array<string, array<string, mixed>|list<string>> $sources */
    private static function announce(array $sources): void
    {
        foreach ($sources as $directive => $list) {
            foreach (array_is_list($list) ? $list : array_keys($list) as $source) {
                \KLXM\Upkeep\Csp::allow($directive, (string) $source, 'consent_kit');
            }
        }
    }

    /** Herkunft (Schema + Host + Port) einer absoluten URL, null bei relativen oder unvollständigen Angaben */
    private static function origin(string $url): ?string
    {
        $url = trim($url);
        if (str_starts_with($url, '//')) {
            $url = 'https:' . $url;
        }
        if (!preg_match('~^(https?)://([a-z0-9*][a-z0-9.*-]*\.[a-z]{2,})(:\d+)?(?:[/?#]|$)~i', $url, $m)) {
            return null;
        }
        return strtolower($m[1] . '://' . $m[2]) . ($m[3] ?? '');
    }

    /** Quelle, wie sie in einer CSP stehen darf (Host, Schema, Platzhalter-Subdomain, Schlüsselwort) */
    private static function valid(string $source): bool
    {
        if ('' === $source || strlen($source) > 200 || preg_match('~[;,\s"]~', trim($source, "'"))) {
            return false;
        }
        if (preg_match("~^'(self|none|unsafe-inline|unsafe-eval|wasm-unsafe-eval|unsafe-hashes|strict-dynamic|report-sample|(sha256|sha384|sha512)-[A-Za-z0-9+/=_-]+)'$~", $source)) {
            return true;
        }
        if (preg_match('~^[a-z][a-z0-9+.-]*:$~i', $source)) {
            return true;
        }
        return (bool) preg_match('~^([a-z][a-z0-9+.-]*://)?(\*\.)?[a-z0-9.-]+(:(\d+|\*))?(/[^\s;,]*)?$~i', $source);
    }
}
