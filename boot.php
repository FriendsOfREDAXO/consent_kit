<?php

use FriendsOfRedaxo\ConsentKit\Api\Lookup;
use FriendsOfRedaxo\ConsentKit\Api\Save;
use FriendsOfRedaxo\ConsentKit\Api\Thumbnail;
use FriendsOfRedaxo\ConsentKit\Cache;
use FriendsOfRedaxo\ConsentKit\Cronjob\LogPurge as LogPurgeCronjob;
use FriendsOfRedaxo\ConsentKit\Csp;
use FriendsOfRedaxo\ConsentKit\Frontend;

rex_perm::register('consent_kit[]');
rex_perm::register('consent_kit[settings]');
rex_perm::register('consent_kit[log]');
rex_perm::register('consent_kit[code]');

// Namespaced rex_api_function-Klassen muessen explizit registriert werden.
rex_api_function::register('consent_kit', Save::class);
rex_api_function::register('consent_kit_lookup', Lookup::class);
rex_api_function::register('consent_kit_thumbnail', Thumbnail::class);

if (rex_addon::get('cronjob')->isAvailable()) {
    rex_cronjob_manager::registerType(LogPurgeCronjob::class);
}

if (rex::isFrontend()) {
    rex_extension::register('OUTPUT_FILTER', static function (rex_extension_point $ep) {
        $ep->setSubject(Frontend::inject((string) $ep->getSubject()));
    }, rex_extension::LATE);

    // Mit upkeep (CSP an): Hosts der aktiven Dienste dort anmelden, bevor upkeep die Kopfzeile sendet (LATE).
    if (rex_addon::get('upkeep')->isAvailable()) {
        rex_extension::register('OUTPUT_FILTER', static function (rex_extension_point $ep) {
            try {
                Csp::registerFrontend();
            } catch (Throwable $e) {
                rex_logger::logException($e);
            }
            return $ep->getSubject();
        }, rex_extension::EARLY);
    }
}

if (rex::isBackend() && rex::getUser()) {
    // Das eigene Symbol der schwebenden Schaltflaeche darf nicht still aus dem Medienpool verschwinden.
    rex_extension::register('MEDIA_IS_IN_USE', static function (rex_extension_point $ep) {
        if ($ep->getParam('filename') !== rex_addon::get('consent_kit')->getConfig('trigger_icon')) {
            return $ep->getSubject();
        }
        $warning = (array) $ep->getSubject();
        $warning[] = '<a href="' . rex_url::backendPage('consent_kit/design') . '">' . rex_i18n::msg('consent_kit_trigger_icon_in_use') . '</a>';
        return $warning;
    });

    // Links im Hinweis haengen an Artikeln und Sprachen.
    rex_extension::register(['CLANG_ADDED', 'CLANG_UPDATED', 'CLANG_DELETED'], Cache::clear(...));

    // upkeep zeigt die angemeldeten Quellen unter „AddOn-Quellen“ – dafür im Backend alle Domains melden.
    if ('upkeep' === rex_be_controller::getCurrentPagePart(1) && rex_addon::get('upkeep')->isAvailable()) {
        rex_extension::register('PACKAGES_INCLUDED', static function () {
            try {
                Csp::registerBackend();
            } catch (Throwable $e) {
                rex_logger::logException($e);
            }
        });
    }

    if ('consent_kit' === rex_be_controller::getCurrentPagePart(1)) {
        $addon = rex_addon::get('consent_kit');
        $file = $addon->getAssetsPath('backend.js');
        $version = $addon->getVersion() . '-' . (is_file($file) ? filemtime($file) : 0);
        rex_view::addCssFile($addon->getAssetsUrl('backend.css') . '?v=' . $version);
        rex_view::addJsFile($addon->getAssetsUrl('backend.js') . '?v=' . $version);
    }
}
