<?php

namespace FriendsOfRedaxo\ConsentKit\Api;

use FriendsOfRedaxo\ConsentKit\Cache;
use FriendsOfRedaxo\ConsentKit\Consent;
use FriendsOfRedaxo\ConsentKit\I18n;
use FriendsOfRedaxo\ConsentKit\Log;
use rex;
use rex_addon;
use rex_api_function;
use rex_api_result;
use rex_clang;
use rex_extension;
use rex_extension_point;
use rex_request;
use rex_response;
use rex_sql;

/**
 * Nimmt die Entscheidung des Besuchers entgegen, protokolliert sie und setzt
 * den Consent-Cookie per HTTP-Header (Safari kappt per JS gesetzte Cookies
 * auf 7 Tage). Es werden weder IP noch User-Agent gespeichert.
 *
 * Einwilligungs-ID: Nur mit der Einstellung `consent_id` steht sie im Cookie und verknuepft die Eintraege eines
 * Besuchers. Sonst bekommt jeder Protokolleintrag eine eigene ID und der Cookie traegt keine (DSK OH Digitale
 * Dienste Rn. 84).
 *
 * „Inhalt einmal laden“ (embed_once) wird nur protokolliert – keine Entscheidung, kein Cookie.
 * `replay: true` kennzeichnet einen Eintrag, den der Browser nachreicht, weil das Speichern beim ersten Mal
 * scheiterte: Er wird protokolliert, setzt den Cookie aber nicht erneut (der stammt laengst aus dem Browser).
 */
final class Save extends rex_api_function
{
    protected $published = true;

    public function execute(): rex_api_result
    {
        rex_response::cleanOutputBuffers();

        $fetchSite = (string) rex_request::server('HTTP_SEC_FETCH_SITE', 'string', '');
        if ('post' !== rex_request::requestMethod()) {
            $this->fail(rex_response::HTTP_BAD_REQUEST, 'POST required');
        }
        if ('' !== $fetchSite && !in_array($fetchSite, ['same-origin', 'none'], true)) {
            $this->fail(rex_response::HTTP_FORBIDDEN, 'Cross-site request');
        }

        $body = (string) rex::getRequest()->getContent();
        $payload = strlen($body) <= 16384 ? json_decode($body, true) : null;
        if (!is_array($payload)) {
            $this->fail(rex_response::HTTP_BAD_REQUEST, 'Invalid payload');
        }

        $lang = substr(I18n::normalize(is_string($payload['lang'] ?? null) ? $payload['lang'] : ''), 0, 10);
        $config = self::config($lang);
        $optional = [];
        foreach ($config['groups'] as $group) {
            if ($group['required']) {
                continue;
            }
            foreach ($group['services'] as $service) {
                $optional[$service['key']] = $service['h'];
            }
        }

        $requested = array_filter((array) ($payload['accepted'] ?? []), 'is_string');
        $accepted = array_intersect_key($optional, array_flip($requested));
        $rejected = array_diff_key($optional, $accepted);

        $action = (string) ($payload['action'] ?? 'custom');
        if (!in_array($action, Log::ACTIONS, true)) {
            $action = 'custom';
        }

        $withId = (bool) rex_addon::get('consent_kit')->getConfig('consent_id', false);
        $posted = is_string($payload['id'] ?? null) ? $payload['id'] : '';
        $id = $withId && 1 === preg_match('~^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$~', $posted) ? $posted : self::uuid();
        $gpc = !empty($payload['gpc']);
        $replay = !empty($payload['replay']);

        if ('embed_once' === $action) {
            // Nur der Nachweis: Der Besucher hat den Inhalt einmal geladen, eine Entscheidung ist das nicht.
            if ([] === $accepted) {
                $this->fail(rex_response::HTTP_BAD_REQUEST, 'Unknown service');
            }
            self::log($id, $action, array_keys($accepted), [], (int) $config['rev'], $gpc, $lang);
            rex_response::setStatus(rex_response::HTTP_OK);
            rex_response::setHeader('Cache-Control', 'no-store');
            rex_response::sendJson(['ok' => true, 'state' => null]);
            exit;
        }

        if ('withdraw' === $action) {
            $accepted = [];
            $rejected = $optional;
        }
        $state = [
            'id' => $withId ? $id : '',
            'e' => (int) $config['epoch'],
            'rev' => (int) $config['rev'],
            'ts' => time(),
            'a' => (object) $accepted,
            'r' => (object) $rejected,
        ];

        self::log($id, $action, array_keys($accepted), array_keys($rejected), $state['rev'], $gpc, $lang);

        // Subjekt: die ID des Protokolleintrags (mit Einstellung `consent_id` dieselbe wie im Cookie).
        rex_extension::registerPoint(new rex_extension_point('CONSENT_KIT_SAVED', $id, [
            'action' => $action,
            'accepted' => array_keys($accepted),
            'rejected' => array_keys($rejected),
            'revision' => $state['rev'],
            'gpc' => $gpc,
            'host' => Consent::domain()['host'],
            'with_id' => $withId,
            'replay' => $replay,
        ]));

        if ($replay) {
            // Nachgereicht: Der Cookie stammt aus dem Browser und darf nicht durch einen aelteren ersetzt werden.
            rex_response::setStatus(rex_response::HTTP_OK);
            rex_response::setHeader('Cache-Control', 'no-store');
            rex_response::sendJson(['ok' => true, 'state' => null]);
            exit;
        }

        if ('withdraw' === $action) {
            // Widerruf: keine Entscheidung mehr gespeichert, naechster Aufruf fragt neu.
            rex_response::sendCookie(Consent::COOKIE, '', ['path' => '/', 'secure' => rex_request::isHttps(), 'httponly' => false, 'samesite' => 'Lax']);
            rex_response::setStatus(rex_response::HTTP_OK);
            rex_response::setHeader('Cache-Control', 'no-store');
            rex_response::sendJson(['ok' => true, 'state' => null]);
            exit;
        }

        rex_response::sendCookie(Consent::COOKIE, (string) json_encode($state), [
            'expires' => time() + 86400 * (int) $config['days'],
            'path' => '/',
            'secure' => rex_request::isHttps(),
            'httponly' => false,
            'samesite' => 'Lax',
        ]);
        // Ohne passenden Artikel haette die Antwort sonst den 404-Status des Frontends.
        rex_response::setStatus(rex_response::HTTP_OK);
        rex_response::setHeader('Cache-Control', 'no-store');
        rex_response::sendJson(['ok' => true, 'state' => $state]);
        exit;
    }

    /**
     * Konfiguration in der Sprache des Besuchers – Revision und Texte haengen an der Sprache.
     *
     * @return array<string, mixed>
     */
    private static function config(string $lang): array
    {
        foreach ('' !== $lang ? rex_clang::getAll() : [] as $clang) {
            if (I18n::normalize($clang->getCode()) === $lang) {
                return Cache::config(Consent::domain(), $clang->getCode());
            }
        }
        return Consent::config();
    }

    /**
     * @param list<string> $accepted
     * @param list<string> $rejected
     */
    private static function log(string $id, string $action, array $accepted, array $rejected, int $revision, bool $gpc, string $lang): void
    {
        rex_sql::factory()
            ->setTable(rex::getTable('consent_kit_log'))
            ->setValue('consent_id', $id)
            ->setValue('host', Consent::domain()['host'])
            ->setValue('revision_id', $revision)
            ->setValue('action', $action)
            ->setValue('accepted', implode(',', $accepted))
            ->setValue('rejected', implode(',', $rejected))
            ->setValue('gpc', $gpc ? 1 : 0)
            ->setValue('clang', $lang)
            ->setValue('createdate', date('Y-m-d H:i:s'))
            ->insert();
    }

    private function fail(string $status, string $message): never
    {
        rex_response::setStatus($status);
        rex_response::sendJson(['ok' => false, 'error' => $message]);
        exit;
    }

    private static function uuid(): string
    {
        $bytes = random_bytes(16);
        $bytes[6] = chr((ord($bytes[6]) & 0x0F) | 0x40);
        $bytes[8] = chr((ord($bytes[8]) & 0x3F) | 0x80);
        return vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($bytes), 4));
    }
}
