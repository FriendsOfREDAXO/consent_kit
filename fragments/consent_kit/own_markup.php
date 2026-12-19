<?php

/**
 * Eigenes Markup für Hinweis und Einstellungen – Ausgangspunkt für die Anpassung an das Framework
 * der Website (Bootstrap, UIkit, Tailwind …). Ins Projekt kopieren (gleicher Pfad im Ordner
 * fragments eines eigenen AddOns, z. B. project), Klassen anpassen und im Template ausgeben:
 *
 *     <?= (new rex_fragment())->parse('consent_kit/own_markup.php') ?>
 *
 * Gesteuert wird über data-Attribute (siehe docs/04_design.md, „Eigenes Markup“):
 * - data-consent-kit="banner" | "settings"      – Container, den das Kit zeigt und versteckt
 * - data-consent-kit-action="accept | reject | save | settings | close | withdraw"
 * - data-consent-kit-group="…" / data-consent-kit-service="…" – Schalter (Checkbox)
 * - data-consent-kit-if="decided | gpc"         – nur sichtbar, wenn eine Entscheidung bzw. GPC vorliegt
 *
 * Pflicht: „Alle akzeptieren“ und „Alle ablehnen“ im Hinweis gleichwertig, Einstellungen mit einer Wahl
 * für jeden optionalen Dienst. Fehlt etwas, nimmt das Kit den eingebauten Dialog.
 *
 * Keine Inline-Styles: Die Gestaltung gehört ins Stylesheet der Website (Content Security Policy).
 */

use FriendsOfRedaxo\ConsentKit\Consent;

$view = Consent::view();
$t = $view['texts'];
$e = static fn (string $value): string => rex_escape($value);
$optional = array_filter($view['groups'], static fn (array $group): bool => !$group['required']);
if ([] === $optional) {
    return;
}

$links = '';
foreach ($view['links'] as $link) {
    $links .= '<li><a href="' . $e($link['url']) . '">' . $e($link['label']) . '</a></li>';
}
$links = '' === $links ? '' : '<ul class="consent-own__links">' . $links . '</ul>';
?>
<dialog class="consent-own consent-own--banner" data-consent-kit="banner" aria-labelledby="consent-own-title">
    <h2 id="consent-own-title" class="consent-own__title"><?= $e($t['title']) ?></h2>
    <p><?= $e($t['intro']) ?></p>
    <?php if ('' !== $view['summary']): ?>
        <p class="consent-own__summary"><?= $e($view['summary']) ?></p>
    <?php endif ?>
    <p class="consent-own__notice" data-consent-kit-if="gpc" hidden><?= $e($t['gpc_notice']) ?></p>
    <div class="consent-own__buttons">
        <button type="button" class="consent-own__button" data-consent-kit-action="reject"><?= $e($t['reject_all']) ?></button>
        <button type="button" class="consent-own__button" data-consent-kit-action="settings"><?= $e($t['settings']) ?></button>
        <button type="button" class="consent-own__button" data-consent-kit-action="accept"><?= $e($t['accept_all']) ?></button>
    </div>
    <?php if ($view['dismiss']): ?>
        <button type="button" class="consent-own__close" data-consent-kit-action="close" aria-label="<?= $e($t['close']) ?>">×</button>
    <?php endif ?>
    <?= $links ?>
</dialog>

<dialog class="consent-own consent-own--settings" data-consent-kit="settings" aria-labelledby="consent-own-settings-title">
    <h2 id="consent-own-settings-title" class="consent-own__title" tabindex="-1" data-consent-kit-focus><?= $e($t['settings_title']) ?></h2>
    <p><?= $e($t['settings_intro']) ?></p>
    <p class="consent-own__notice" data-consent-kit-if="gpc" hidden><?= $e($t['gpc_notice']) ?></p>
    <?php foreach ($view['groups'] as $group): ?>
        <fieldset class="consent-own__group">
            <legend>
                <label>
                    <input type="checkbox" data-consent-kit-group="<?= $e($group['key']) ?>"<?= $group['required'] ? ' checked disabled' : '' ?>>
                    <?= $e($group['name']) ?>
                </label>
                <?php if ($group['required']): ?>
                    <span class="consent-own__always"><?= $e($t['always_active']) ?></span>
                <?php endif ?>
            </legend>
            <?php if ('' !== $group['description']): ?>
                <p><?= $e($group['description']) ?></p>
            <?php endif ?>
            <?php foreach ($group['services'] as $service): ?>
                <div class="consent-own__service">
                    <label>
                        <input type="checkbox" data-consent-kit-service="<?= $e($service['key']) ?>"<?= $group['required'] ? ' checked disabled' : '' ?>>
                        <?= $e($service['name']) ?>
                    </label>
                    <?php if ('' !== $service['description']): ?>
                        <p><?= $e($service['description']) ?></p>
                    <?php endif ?>
                    <details>
                        <summary><?= $e($t['show_details']) ?></summary>
                        <dl>
                            <?php if ('' !== $service['provider']): ?>
                                <dt><?= $e($t['provider']) ?></dt><dd><?= $e($service['provider']) ?></dd>
                            <?php endif ?>
                            <?php if ('' !== (string) ($service['thirdCountry'] ?? '')): ?>
                                <dt><?= $e($t['third_country']) ?></dt><dd><?= $e($service['thirdCountry']) ?></dd>
                            <?php endif ?>
                            <?php if ('' !== $service['privacyUrl']): ?>
                                <dt><?= $e($t['privacy_policy']) ?></dt>
                                <dd><a href="<?= $e($service['privacyUrl']) ?>" target="_blank" rel="noopener noreferrer"><?= $e($service['privacyUrl']) ?></a></dd>
                            <?php endif ?>
                        </dl>
                        <?php if ([] === $service['items']): ?>
                            <p><?= $e($t['no_items']) ?></p>
                        <?php else: ?>
                            <table>
                                <caption><?= $e($t['storage']) ?></caption>
                                <thead><tr>
                                    <?php foreach (['col_name', 'col_type', 'col_host', 'col_duration', 'col_purpose'] as $column): ?>
                                        <th scope="col"><?= $e($t[$column]) ?></th>
                                    <?php endforeach ?>
                                </tr></thead>
                                <tbody>
                                    <?php foreach ($service['items'] as $item): ?>
                                        <tr>
                                            <td><?= $e($item['name']) ?></td>
                                            <td><?= $e($t['type_' . $item['type']] ?? $item['type']) ?></td>
                                            <td><?= $e('' !== $item['host'] ? $item['host'] : rex_request::server('HTTP_HOST', 'string', '')) ?></td>
                                            <td><?= $e($item['duration']) ?></td>
                                            <td><?= $e($item['purpose']) ?></td>
                                        </tr>
                                    <?php endforeach ?>
                                </tbody>
                            </table>
                        <?php endif ?>
                    </details>
                </div>
            <?php endforeach ?>
        </fieldset>
    <?php endforeach ?>
    <p class="consent-own__meta" data-consent-kit-if="decided" hidden><?= $e($t['withdraw_note']) ?></p>
    <div class="consent-own__buttons">
        <button type="button" class="consent-own__button" data-consent-kit-action="reject"><?= $e($t['reject_all']) ?></button>
        <button type="button" class="consent-own__button" data-consent-kit-action="save"><?= $e($t['save']) ?></button>
        <button type="button" class="consent-own__button" data-consent-kit-action="accept"><?= $e($t['accept_all']) ?></button>
    </div>
    <button type="button" class="consent-own__close" data-consent-kit-action="close" aria-label="<?= $e($t['close']) ?>">×</button>
    <ul class="consent-own__links">
        <?php foreach ($view['links'] as $link): ?>
            <li><a href="<?= $e($link['url']) ?>"><?= $e($link['label']) ?></a></li>
        <?php endforeach ?>
        <li data-consent-kit-if="decided" hidden><button type="button" data-consent-kit-action="withdraw"><?= $e($t['withdraw']) ?></button></li>
    </ul>
</dialog>
