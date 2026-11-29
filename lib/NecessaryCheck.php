<?php

namespace FriendsOfRedaxo\ConsentKit;

use rex;
use rex_i18n;

/**
 * Warnung fuer die Gruppe „Notwendig“: Dienste darin laden ohne Einwilligung. Das ist nur fuer unbedingt
 * Erforderliches zulaessig (§ 25 Abs. 2 Nr. 2 TDDDG). Verdaechtig sind Code, der fremde Hosts anspricht,
 * Signale fuer Google Consent Mode und Dienste aus Vorlagen der Gruppen Statistik oder Marketing.
 *
 * Nur ein Hinweis fuer die Redaktion – der Dienst wird weiter ausgeliefert.
 */
final class NecessaryCheck
{
    /**
     * Grund, warum der Dienst in „Notwendig“ verdaechtig ist, sonst ''.
     *
     * @param array<string, mixed> $service Dienst aus Repository::services() (bzw. Formulardaten)
     */
    public static function issue(array $service): string
    {
        $preset = PresetRepository::get((string) ($service['preset'] ?? ''));
        $presetGroup = (string) ($preset['group'] ?? '');
        if (in_array($presetGroup, ['statistics', 'marketing'], true)) {
            return rex_i18n::msg('consent_kit_necessary_issue_preset', I18n::pick(Installer::GROUPS[$presetGroup]['name'], rex_i18n::getLanguage()));
        }
        if ([] !== (array) ($service['gcm_signals'] ?? [])) {
            return rex_i18n::msg('consent_kit_necessary_issue_gcm');
        }
        $hosts = self::foreignHosts($service);
        if ([] !== $hosts) {
            return rex_i18n::msg('consent_kit_necessary_issue_hosts', implode(', ', $hosts));
        }
        return '';
    }

    /**
     * Fremde Hosts im Code des Dienstes und seiner Varianten (auch in Parametern wie einer Matomo-URL).
     * Die eigenen Domains zaehlen nicht.
     *
     * @param array<string, mixed> $service
     * @return list<string>
     */
    public static function foreignHosts(array $service): array
    {
        $code = [];
        $sources = array_merge([$service], array_filter((array) ($service['variants'] ?? []), 'is_array'));
        foreach ($sources as $source) {
            foreach (Repository::CODE_FIELDS as $field) {
                $code[] = (string) ($source[$field] ?? '');
            }
            foreach ((array) ($source['params'] ?? []) as $value) {
                $code[] = is_scalar($value) ? (string) $value : '';
            }
        }
        if (!preg_match_all('~(?:https?:)?//([a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+)~i', implode("\n", $code), $m)) {
            return [];
        }
        $own = self::ownHosts();
        $hosts = [];
        foreach ($m[1] as $host) {
            $host = strtolower($host);
            if ('localhost' === $host || str_ends_with($host, '.localhost') || 1 !== preg_match('~\.[a-z]{2,}$~', $host)) {
                continue;
            }
            $bare = (string) preg_replace('~^www\.~', '', $host);
            if (!isset($own[$host]) && !isset($own[$bare])) {
                $hosts[$host] = true;
            }
        }
        return array_keys($hosts);
    }

    /** @return array<string, true> */
    private static function ownHosts(): array
    {
        $own = [];
        $server = (string) parse_url((string) rex::getServer(), PHP_URL_HOST);
        foreach (array_merge([$server], array_column(Repository::domains(), 'host')) as $host) {
            $host = strtolower(trim((string) $host));
            if ('' !== $host && '*' !== $host) {
                $own[$host] = true;
                $own[(string) preg_replace('~^www\.~', '', $host)] = true;
            }
        }
        return $own;
    }
}
