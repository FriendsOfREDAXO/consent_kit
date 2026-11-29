<?php

namespace FriendsOfRedaxo\ConsentKit;

use rex;
use rex_addon;
use rex_dir;
use rex_extension;
use rex_extension_point;
use rex_file;
use rex_path;
use rex_sql;

/**
 * Baut die Frontend-Konfiguration pro Domain und Sprache und legt sie als JSON
 * in var/cache ab. Geleert wird ausschliesslich ueber clear() (vom Repository
 * und den Einstellungsseiten) bzw. durch den REDAXO-Cache-Reset.
 */
final class Cache
{
    public static function clear(): void
    {
        $dir = rex_path::addonCache('consent_kit');
        // Nach einem REDAXO-Cache-Reset gibt es den Ordner nicht mehr; rex_dir::delete wirft dann.
        if (is_dir($dir)) {
            rex_dir::delete($dir, false);
        }
    }

    /**
     * @param array{id: int, host: string, privacy_article_id: int, imprint_article_id: int} $domain
     * @return array<string, mixed>
     */
    public static function config(array $domain, string $clangCode): array
    {
        $clangCode = I18n::normalize($clangCode);
        $file = rex_path::addonCache('consent_kit', 'config.' . $domain['id'] . '.' . preg_replace('~[^a-z0-9_]~', '', $clangCode) . '.json');
        $cached = rex_file::getCache($file, null);
        if (is_array($cached)) {
            return $cached;
        }
        $config = self::build($domain, $clangCode);
        rex_file::putCache($file, $config);
        return $config;
    }

    /**
     * @param array{id: int, host: string, privacy_article_id: int, imprint_article_id: int} $domain
     * @return array<string, mixed>
     */
    public static function build(array $domain, string $clangCode): array
    {
        $addon = rex_addon::get('consent_kit');
        $days = max(1, (int) $addon->getConfig('consent_days', 365));

        $services = [];
        $jsDefault = [];
        $gcmUsed = false;
        $groupKeys = array_column(Repository::groups(), 'key', 'id');
        foreach (Repository::services(true) as $service) {
            if ([] !== $service['domain_ids'] && !in_array($domain['id'], $service['domain_ids'], true)) {
                continue;
            }
            $service = self::applyVariants($service, $domain, $clangCode);
            $service['js_events'] = Events::build($service['events'], PresetRepository::events($service['preset']));
            $code = self::resolveParams($service);
            if (null === $code) {
                continue;
            }
            if ('' !== $code['js_default']) {
                $jsDefault[] = $code['js_default'];
            }
            $gcmUsed = $gcmUsed || [] !== $service['gcm_signals'];

            $items = [];
            foreach ($service['items'] as $item) {
                // Laufzeit des eigenen Cookies folgt der Einstellung, nicht dem gespeicherten Wert.
                if ('consent_kit' === $service['key'] && Consent::COOKIE === $item['name']) {
                    $item['duration_value'] = 0 === $days % 365 ? intdiv($days, 365) : $days;
                    $item['duration_unit'] = 0 === $days % 365 ? 'years' : 'days';
                }
                $items[] = [
                    'type' => $item['type'],
                    'name' => $item['name'],
                    'host' => $item['host'],
                    'duration' => Texts::duration($item['duration_value'], $item['duration_unit'], $clangCode),
                    'purpose' => I18n::pick($item['purpose'], $clangCode),
                ];
            }
            $services[$service['group_id']][] = [
                'key' => $service['key'],
                'h' => '',
                'name' => $service['name'],
                'provider' => $service['provider'],
                'privacyUrl' => $service['privacy_url'],
                'thirdCountry' => $service['third_country'],
                'description' => I18n::pick($service['description'], $clangCode),
                'head' => $code['html_head'],
                'body' => $code['html_body'],
                'jsAccept' => $code['js_accept'],
                'jsRevoke' => $code['js_revoke'],
                'jsEvents' => $code['js_events'],
                'gcm' => $service['gcm_signals'],
                'hosts' => $service['embed_hosts'],
                'items' => $items,
                // nur serverseitig: Gruende gegen „nur Einbettung mit Platzhalter“ (wird unten entfernt)
                '_eo' => EmbedOnly::issues($service, (string) ($groupKeys[$service['group_id']] ?? ''), $code),
            ];
        }

        $groups = [];
        $optional = 0;
        $blockers = [];
        foreach (Repository::groups() as $group) {
            if (!isset($services[$group['id']])) {
                continue;
            }
            foreach ($services[$group['id']] as &$entry) {
                $entry['h'] = self::serviceHash($group, $entry);
                if (!$group['required']) {
                    ++$optional;
                    if ([] !== $entry['_eo']) {
                        $blockers[$entry['key']] = $entry['name'];
                    }
                }
                unset($entry['_eo']);
            }
            unset($entry);
            $groups[] = [
                'key' => $group['key'],
                'name' => I18n::pick($group['name'], $clangCode),
                'description' => I18n::pick($group['description'], $clangCode),
                'required' => $group['required'],
                'services' => $services[$group['id']],
            ];
        }

        $gcmMode = (string) $addon->getConfig('gcm', 'auto');
        $texts = Texts::all($clangCode);
        $config = [
            'rev' => 0,
            'epoch' => self::epoch(),
            'cookie' => Consent::COOKIE,
            'days' => $days,
            'lang' => $clangCode,
            'layout' => (string) $addon->getConfig('layout', 'box'),
            'position' => (string) $addon->getConfig('position', 'bottom-left'),
            'theme' => (string) $addon->getConfig('theme', 'light'),
            'trigger' => (bool) $addon->getConfig('trigger', true),
            'triggerPosition' => (string) $addon->getConfig('trigger_position', 'bottom-left'),
            'triggerStyle' => 'cookie' === $addon->getConfig('trigger_style', 'circle') ? 'cookie' : 'circle',
            'gpc' => (string) $addon->getConfig('gpc', 'reject'),
            // Einwilligungs-ID im Cookie (verknuepft die Protokolleintraege eines Besuchers). Ohne sie bekommt jeder
            // Eintrag eine eigene ID und der Cookie traegt keine (DSK OH Digitale Dienste Rn. 84).
            'withId' => (bool) $addon->getConfig('consent_id', false),
            'reload' => (bool) $addon->getConfig('reload_on_revoke', true),
            'dismiss' => (bool) $addon->getConfig('dismissible', true),
            // Wann der Hinweis von selbst erscheint: always | on_demand | never.
            'openMode' => in_array($addon->getConfig('open_mode', 'always'), ['always', 'on_demand', 'never'], true)
                ? (string) $addon->getConfig('open_mode', 'always')
                : 'always',
            // Gruppen im Hinweis: nur dort, wo die Hoehe dafuer reicht.
            'bannerGroups' => (bool) $addon->getConfig('banner_groups', false)
                && in_array((string) $addon->getConfig('layout', 'box'), ['modal', 'offcanvas'], true),
            'gcm' => 'off' !== $gcmMode && $gcmUsed,
            'gcmOptions' => [
                'adsDataRedaction' => (bool) $addon->getConfig('gcm_ads_data_redaction', true),
                'urlPassthrough' => (bool) $addon->getConfig('gcm_url_passthrough', false),
                'waitForUpdate' => max(0, (int) $addon->getConfig('gcm_wait_for_update', 500)),
            ],
            /*
             * „Hinweis nur, wenn nötig“: Sind nur Dienste aktiv, die ausschliesslich ueber Platzhalter laden,
             * erscheint der Hinweis nicht von selbst – die Einwilligung holt der Platzhalter am Inhalt ein.
             * embedOnlyBlockers nennt die Dienste, die den Hinweis trotzdem brauchen (nur serverseitig).
             */
            'embedOnly' => (bool) $addon->getConfig('only_needed', true) && $optional > 0 && [] === $blockers,
            'embedOnlyBlockers' => $blockers,
            'jsDefault' => $jsDefault,
            // Erste Ebene: Zwecke, Zahl der Anbieter, Drittlaender (DSK OH Digitale Dienste Rn. 53, 119)
            'summary' => (bool) $addon->getConfig('summary', true) ? self::summary($groups, $texts) : '',
            'texts' => $texts,
            'groups' => $groups,
        ];
        /*
         * Nachweis (DSK OH Digitale Dienste Rn. 85): Zum Stand gehoeren auch die angezeigten Texte und die Darstellung.
         * Aendert sich eines davon, entsteht eine neue Revision; die alte bleibt mit ihrem Schnappschuss erhalten.
         */
        $shown = [
            'texts' => $texts,
            'summary' => $config['summary'],
            'layout' => array_intersect_key($config, array_flip(['layout', 'position', 'theme', 'openMode', 'embedOnly', 'bannerGroups', 'dismiss', 'trigger', 'gpc', 'withId'])),
        ];
        $config['rev'] = self::revision($domain['id'], $clangCode, $groups, $shown);
        // Projekte koennen die fertige Konfiguration anpassen, bevor sie gecacht wird.
        $config = rex_extension::registerPoint(new rex_extension_point('CONSENT_KIT_CONFIG', $config, ['domain' => $domain, 'clang' => $clangCode]));
        return $config;
    }

    /**
     * false, wenn dem Dienst auf irgendeiner Domain/Sprache, fuer die er gilt, noch Angaben fehlen.
     *
     * @param array<string, mixed> $service
     */
    public static function isComplete(array $service): bool
    {
        foreach (Repository::domains() as $domain) {
            if ([] !== $service['domain_ids'] && !in_array($domain['id'], $service['domain_ids'], true)) {
                continue;
            }
            foreach (array_keys(I18n::languages()) as $code) {
                if (null === self::resolveParams(self::applyVariants($service, $domain, $code))) {
                    return false;
                }
            }
        }
        return true;
    }

    /**
     * Legt die passenden Varianten ueber den Dienst: erst allgemein, dann nur
     * Sprache, dann nur Domain, zuletzt Domain + Sprache – die spezifischste gewinnt.
     *
     * @param array<string, mixed> $service
     * @param array{id: int, host: string, privacy_article_id: int, imprint_article_id: int} $domain
     * @return array<string, mixed>
     */
    public static function applyVariants(array $service, array $domain, string $clangCode): array
    {
        $matches = [];
        foreach ($service['variants'] ?? [] as $variant) {
            $domainFits = 0 === $variant['domain_id'] || $variant['domain_id'] === $domain['id'];
            $clangFits = '' === $variant['clang'] || $variant['clang'] === $clangCode || $variant['clang'] === substr($clangCode, 0, 2);
            if ($domainFits && $clangFits) {
                $matches[] = [(0 === $variant['domain_id'] ? 0 : 2) + ('' === $variant['clang'] ? 0 : 1), $variant];
            }
        }
        usort($matches, static fn (array $a, array $b) => $a[0] <=> $b[0]);
        foreach ($matches as [, $variant]) {
            $service['params'] = array_merge($service['params'], $variant['params']);
            foreach (Repository::CODE_FIELDS as $field) {
                if ('' !== $variant[$field]) {
                    $service[$field] = $variant[$field];
                }
            }
        }
        $service['params'] += ['lang' => substr($clangCode, 0, 2), 'domain' => '*' === $domain['host'] ? '' : $domain['host']];
        return $service;
    }

    /**
     * Ersetzt {{param}} in allen Code-Feldern. Bleibt ein Platzhalter offen,
     * ist der Dienst unvollstaendig konfiguriert und wird nicht ausgeliefert.
     *
     * @param array<string, mixed> $service
     * @return array{html_head: string, html_body: string, js_default: string, js_accept: string, js_revoke: string, js_events: string}|null
     */
    public static function resolveParams(array $service): ?array
    {
        $replace = [];
        foreach ($service['params'] as $key => $value) {
            if ('' !== trim((string) $value)) {
                $replace['{{' . $key . '}}'] = trim((string) $value);
            }
        }
        $out = [];
        foreach (['html_head', 'html_body', 'js_default', 'js_accept', 'js_revoke', 'js_events'] as $field) {
            $value = strtr((string) ($service[$field] ?? ''), $replace);
            if (1 === preg_match('~\{\{[a-z0-9_]+\}\}~i', $value)) {
                return null;
            }
            $out[$field] = $value;
        }
        return $out;
    }

    /** Wird vom Admin hochgezaehlt, um alle Einwilligungen neu abzufragen. */
    public static function epoch(): int
    {
        return (int) rex_addon::get('consent_kit')->getConfig('revision_bump', 0);
    }

    /**
     * Aendert sich dieser Hash, gilt eine fruehere Entscheidung zu dem Dienst
     * nicht mehr und der Dienst wird erneut abgefragt.
     *
     * @param array<string, mixed> $group
     * @param array<string, mixed> $service
     */
    private static function serviceHash(array $group, array $service): string
    {
        $items = array_map(static fn (array $i) => [$i['type'], $i['name'], $i['host']], $service['items']);
        return substr(sha1((string) json_encode([$group['key'], $group['required'], $service['key'], $service['provider'], $items])), 0, 6);
    }

    /**
     * Erste Ebene in einem Satz: Zwecke (Namen der optionalen Gruppen), Zahl der Anbieter und – falls vorhanden –
     * die Drittlaender. Leer, wenn kein optionaler Dienst aktiv ist.
     *
     * @param list<array<string, mixed>> $groups
     * @param array<string, string> $texts
     */
    public static function summary(array $groups, array $texts): string
    {
        $purposes = [];
        $providers = [];
        $countries = [];
        foreach ($groups as $group) {
            if ($group['required'] || [] === $group['services']) {
                continue;
            }
            $purposes[] = $group['name'];
            foreach ($group['services'] as $service) {
                $providers[mb_strtolower(trim((string) ($service['provider'] ?: $service['name'])))] = true;
                foreach (preg_split('~\s*[,;]\s*~', trim((string) ($service['thirdCountry'] ?? ''))) ?: [] as $country) {
                    if ('' !== $country) {
                        $countries[$country] = true;
                    }
                }
            }
        }
        if ([] === $purposes) {
            return '';
        }
        $count = count($providers);
        $out = strtr($texts['summary'], [
            '{purposes}' => implode(', ', $purposes),
            '{providers}' => 1 === $count ? $texts['summary_providers_one'] : str_replace('{n}', (string) $count, $texts['summary_providers']),
        ]);
        if ([] !== $countries) {
            $out .= ' ' . str_replace('{countries}', implode(', ', array_keys($countries)), $texts['summary_third_country']);
        }
        return $out;
    }

    /**
     * Revision (Stand) je Domain: Sie aendert sich, wenn sich die einwilligungsrelevanten Angaben aendern
     * (serviceHash()), der Admin die erneute Abfrage ausloest (epoch()) oder sich die angezeigten Texte bzw.
     * die Darstellung aendern ($shown, je Sprache). Gibt es den Stand schon, gilt seine Revision weiter –
     * auch dann, wenn zwischendurch eine andere Sprache oder ein anderer Stand gebaut wurde.
     *
     * Nur der Protokoll-Nachweis haengt an der Revision: Ob eine Entscheidung noch gilt, entscheiden epoch()
     * und die Hashes der Dienste, nicht die Revision.
     *
     * @param list<array<string, mixed>> $groups
     * @param array<string, mixed> $shown Texte, Zusammenfassung und Darstellung
     */
    private static function revision(int $domainId, string $clangCode, array $groups, array $shown): int
    {
        $hashes = [];
        foreach ($groups as $group) {
            foreach ($group['services'] as $service) {
                $hashes[$service['key']] = $service['h'];
            }
        }
        $hash = sha1((string) json_encode([$hashes, self::epoch(), $shown]));

        $table = rex::getTable('consent_kit_revision');
        $existing = rex_sql::factory()->getArray('SELECT id FROM ' . $table . ' WHERE domain_id = ? AND hash = ? ORDER BY id DESC LIMIT 1', [$domainId, $hash]);
        if ([] !== $existing) {
            return (int) $existing[0]['id'];
        }

        // Snapshot (ohne Code-Felder) als Nachweis, was zur Auswahl stand und was angezeigt wurde.
        $snapshot = [
            'lang' => $clangCode,
            'epoch' => self::epoch(),
            'groups' => array_map(static function (array $group): array {
                $group['services'] = array_map(static fn (array $s) => array_diff_key($s, array_flip(['head', 'body', 'jsAccept', 'jsRevoke', 'jsEvents'])), $group['services']);
                return $group;
            }, $groups),
            'shown' => $shown,
        ];
        $sql = rex_sql::factory()->setTable($table);
        $sql->setValue('domain_id', $domainId);
        $sql->setValue('hash', $hash);
        $sql->setValue('snapshot', (string) json_encode($snapshot, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
        $sql->setValue('createdate', date('Y-m-d H:i:s'));
        $sql->insert();
        return (int) $sql->getLastId();
    }
}
