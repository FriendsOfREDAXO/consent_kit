<?php

namespace FriendsOfRedaxo\ConsentKit;

use rex;
use rex_addon;
use rex_dir;
use rex_file;
use rex_path;
use rex_socket;
use Throwable;

/**
 * Vorschaubilder fuer YouTube- und Vimeo-Platzhalter ueber den eigenen Server (Proxy).
 *
 * Der Browser fragt nie bei YouTube/Vimeo an: Der Server holt das Standbild einmal, prueft, dass es ein Bild ist,
 * und legt es unter assets/addons/consent_kit/thumbs/ ab. Danach wird die Datei direkt ausgeliefert.
 * Bis dahin zeigt der Platzhalter auf die API (rex-api-call=consent_kit_thumbnail), die nur signierte
 * Anfragen annimmt – Fremde koennen den Server so keine beliebigen Bilder laden lassen.
 */
final class Thumbnail
{
    private const MAX_BYTES = 2_000_000;
    /** Nach einem Fehlschlag (z. B. Video geloescht) erst nach einem Tag neu versuchen */
    private const RETRY_AFTER = 86400;

    /** Vorschaubild-URL zum Markup eines Embeds (iframe src) oder null, wenn kein bekannter Dienst */
    public static function forHtml(string $html): ?string
    {
        if (1 !== preg_match('~<iframe\b[^>]*\ssrc\s*=\s*(["\'])(.*?)\1~is', $html, $m)) {
            return null;
        }
        $video = self::parse(html_entity_decode($m[2], ENT_QUOTES | ENT_HTML5, 'UTF-8'));

        return null !== $video ? self::url($video[0], $video[1]) : null;
    }

    /** @return array{0: 'youtube'|'vimeo', 1: string}|null */
    public static function parse(string $url): ?array
    {
        if (1 === preg_match('~(?:youtube(?:-nocookie)?\.com/(?:watch\?(?:[^#]*&)*v=|embed/|shorts/|live/|v/)|youtu\.be/)([\w-]{11})(?![\w-])~i', $url, $m)) {
            return ['youtube', $m[1]];
        }
        if (1 === preg_match('~vimeo\.com/(?:video/)?(\d{5,12})(?!\d)~i', $url, $m)) {
            return ['vimeo', $m[1]];
        }

        return null;
    }

    public static function url(string $service, string $id): ?string
    {
        if (!self::valid($service, $id)) {
            return null;
        }
        $file = self::file($service, $id);
        if (is_file($file)) {
            return self::base() . 'assets/addons/consent_kit/thumbs/' . basename($file) . '?v=' . filemtime($file);
        }
        if (is_file($file . '.fail') && time() - (int) filemtime($file . '.fail') < self::RETRY_AFTER) {
            return null;
        }
        $key = $service . ':' . $id;

        return self::base() . 'index.php?' . http_build_query(['rex-api-call' => 'consent_kit_thumbnail', 'v' => $key, 's' => self::sign($key)], '', '&');
    }

    public static function verify(string $key, string $signature): bool
    {
        return hash_equals(self::sign($key), $signature);
    }

    /** Laedt das Standbild (falls noch nicht vorhanden) und gibt den Dateipfad zurueck */
    public static function fetch(string $service, string $id): ?string
    {
        if (!self::valid($service, $id)) {
            return null;
        }
        $file = self::file($service, $id);
        if (is_file($file)) {
            return $file;
        }
        if (is_file($file . '.fail') && time() - (int) filemtime($file . '.fail') < self::RETRY_AFTER) {
            return null;
        }
        $data = null;
        if ('youtube' === $service) {
            foreach (['maxresdefault', 'sddefault', 'hqdefault'] as $size) {
                $data = self::download('https://i.ytimg.com/vi/' . $id . '/' . $size . '.jpg');
                // maxres fehlt bei aelteren Videos; YouTube liefert dann ein graues 120x90-Bild
                if (null !== $data && (getimagesizefromstring($data)[0] ?? 0) > 200) {
                    break;
                }
                $data = null;
            }
        } else {
            $json = self::download('https://vimeo.com/api/oembed.json?width=1280&url=' . rawurlencode('https://vimeo.com/' . $id), false);
            $thumb = null !== $json ? (string) (json_decode($json, true)['thumbnail_url'] ?? '') : '';
            if (1 === preg_match('~^https://i\.vimeocdn\.com/~', $thumb)) {
                $data = self::download($thumb);
            }
        }
        rex_dir::create(dirname($file));
        if (null === $data) {
            rex_file::put($file . '.fail', '');

            return null;
        }
        rex_file::put($file, $data);
        @unlink($file . '.fail');

        return $file;
    }

    public static function clear(): void
    {
        rex_dir::deleteFiles(rex_path::addonAssets('consent_kit', 'thumbs/'));
    }

    /** Absoluter Pfad der Website (rex_url liefert im Frontend relative Pfade wie ./assets/…) */
    private static function base(): string
    {
        $path = (string) parse_url((string) rex::getServer(), PHP_URL_PATH);

        return '/' . ltrim(rtrim($path, '/') . '/', '/');
    }

    private static function valid(string $service, string $id): bool
    {
        return ('youtube' === $service && 1 === preg_match('~^[\w-]{11}$~', $id))
            || ('vimeo' === $service && 1 === preg_match('~^\d{5,12}$~', $id));
    }

    private static function file(string $service, string $id): string
    {
        return rex_path::addonAssets('consent_kit', 'thumbs/' . $service . '-' . $id . '.jpg');
    }

    private static function sign(string $key): string
    {
        return substr(hash_hmac('sha256', $key, rex::getProperty('instname') . rex_addon::get('consent_kit')->getPath()), 0, 16);
    }

    /** HTTPS-Abruf mit kurzer Zeitgrenze; Bilder werden auf Typ und Groesse geprueft */
    private static function download(string $url, bool $image = true): ?string
    {
        try {
            $socket = rex_socket::factoryUrl($url);
            $socket->setTimeout(5);
            $socket->addHeader('User-Agent', 'REDAXO consent_kit');
            $response = $socket->doGet();
            if (!$response->isOk()) {
                return null;
            }
            $body = $response->getBody();
        } catch (Throwable) {
            return null;
        }
        if ('' === $body || strlen($body) > self::MAX_BYTES) {
            return null;
        }
        if ($image) {
            $info = @getimagesizefromstring($body);
            if (false === $info || !in_array($info[2], [IMAGETYPE_JPEG, IMAGETYPE_WEBP, IMAGETYPE_PNG], true)) {
                return null;
            }
        }

        return $body;
    }
}
