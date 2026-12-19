<?php

/*
 * Update ueber den Installer. Laeuft aus dem neuen Ordner, bevor er den alten ersetzt.
 * install.php ergaenzt fehlende Tabellen und Spalten und fuellt Grunddaten nur in leere Tabellen.
 */

// 1.6.0: Spalte embed_only („nur Einbettung mit Platzhalter“) – vorher merken, ob es sie schon gibt.
$serviceTable = rex::getTable('consent_kit_service');
$hadEmbedOnly = rex_sql_table::get($serviceTable)->hasColumn('embed_only');
// 1.7.0: Spalte third_country (Verarbeitung ausserhalb der EU/des EWR)
$hadThirdCountry = rex_sql_table::get($serviceTable)->hasColumn('third_country');

include __DIR__ . '/install.php';

/*
 * Neu angelegte Spalte: Dienste aus Vorlagen uebernehmen den Wert der Vorlage (z. B. YouTube, Vimeo,
 * Karten), eigene Dienste bleiben aus. Ob der Hinweis dann wirklich entfaellt, entscheidet EmbedOnly::issues()
 * am fertigen Dienst. lib/ des neuen Ordners ist noch nicht im Autoloader.
 */
if (!$hadEmbedOnly) {
    if (!class_exists(FriendsOfRedaxo\ConsentKit\EmbedOnly::class)) {
        require_once __DIR__ . '/lib/EmbedOnly.php';
    }
    foreach (rex_sql::factory()->getArray('SELECT id, preset FROM ' . $serviceTable . " WHERE preset <> ''") as $row) {
        $preset = FriendsOfRedaxo\ConsentKit\PresetRepository::get((string) $row['preset']);
        if (null !== $preset && FriendsOfRedaxo\ConsentKit\EmbedOnly::fromPreset($preset)) {
            rex_sql::factory()->setQuery('UPDATE ' . $serviceTable . ' SET embed_only = 1 WHERE id = ?', [(int) $row['id']]);
        }
    }
}

/*
 * 1.7.0: Dienste aus Vorlagen uebernehmen einmalig das Drittland der Vorlage (nur, wenn die Spalte neu ist).
 * Gelesen wird aus presets/ des neuen Ordners – PresetRepository saehe hier noch die alten Dateien.
 */
if (!$hadThirdCountry) {
    $thirdCountries = [];
    foreach (glob(__DIR__ . '/presets/*.json') ?: [] as $file) {
        foreach ((array) (json_decode((string) rex_file::get($file), true)['services'] ?? []) as $preset) {
            if (is_array($preset) && isset($preset['key']) && is_string($preset['third_country'] ?? null) && '' !== trim($preset['third_country'])) {
                $thirdCountries[(string) $preset['key']] = trim($preset['third_country']);
            }
        }
    }
    foreach (rex_sql::factory()->getArray('SELECT id, preset FROM ' . $serviceTable . " WHERE preset <> '' AND third_country = ''") as $row) {
        if (isset($thirdCountries[(string) $row['preset']])) {
            rex_sql::factory()->setQuery('UPDATE ' . $serviceTable . ' SET third_country = ? WHERE id = ?', [$thirdCountries[(string) $row['preset']], (int) $row['id']]);
        }
    }
}

/*
 * 1.17.0: Neues Recht consent_kit[code] fuer HTML, JavaScript, CSP, Ereignisse und Varianten der Dienste.
 * Einmalig bekommen es alle Rollen, die schon consent_kit[settings] haben; Rollen nur mit consent_kit[]
 * pflegen Dienste und Texte weiter, aber keinen Code mehr. getVersion() liefert hier noch die alte Version.
 */
$addon = rex_addon::get('consent_kit');
if (rex_version::compare((string) $addon->getVersion(), '1.17.0', '<') && !$addon->getConfig('perm_code_migrated', false) && rex_sql_table::get(rex::getTable('user_role'))->exists()) {
    foreach (rex_sql::factory()->getArray('SELECT id, perms FROM ' . rex::getTable('user_role')) as $role) {
        $perms = json_decode((string) $role['perms'], true);
        if (!is_array($perms) || !is_string($perms['general'] ?? null)) {
            continue;
        }
        $general = '' === trim($perms['general'], '|') ? [] : explode('|', trim($perms['general'], '|'));
        if (!in_array('consent_kit[settings]', $general, true) || in_array('consent_kit[code]', $general, true)) {
            continue;
        }
        $general[] = 'consent_kit[code]';
        $perms['general'] = '|' . implode('|', $general) . '|';
        rex_sql::factory()->setQuery('UPDATE ' . rex::getTable('user_role') . ' SET perms = ? WHERE id = ?', [json_encode($perms), (int) $role['id']]);
    }
    $addon->setConfig('perm_code_migrated', true);
}

// Die gecachte Frontend-Konfiguration stammt aus der alten Version (etwa ohne neue Texte).
$cache = rex_path::addonCache('consent_kit');
if (is_dir($cache)) {
    rex_dir::delete($cache, false);
}
