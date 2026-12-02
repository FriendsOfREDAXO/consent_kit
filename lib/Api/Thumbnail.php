<?php

namespace FriendsOfRedaxo\ConsentKit\Api;

use FriendsOfRedaxo\ConsentKit\Thumbnail as ThumbnailProxy;
use rex_api_function;
use rex_api_result;
use rex_request;
use rex_response;

/** Vorschaubild eines Videos ueber den eigenen Server (siehe FriendsOfRedaxo\ConsentKit\Thumbnail) */
final class Thumbnail extends rex_api_function
{
    protected $published = true;

    public function execute(): rex_api_result
    {
        rex_response::cleanOutputBuffers();
        $key = rex_request::get('v', 'string', '');
        $parts = explode(':', $key, 2);
        $file = 2 === count($parts) && ThumbnailProxy::verify($key, rex_request::get('s', 'string', ''))
            ? ThumbnailProxy::fetch($parts[0], $parts[1])
            : null;
        if (null === $file) {
            rex_response::setStatus(rex_response::HTTP_NOT_FOUND);
            rex_response::sendContent('', 'text/plain');
            exit;
        }
        rex_response::setStatus(rex_response::HTTP_OK);
        rex_response::sendCacheControl('public, max-age=604800');
        rex_response::sendFile($file, 'image/jpeg');
        exit;
    }

    protected function requiresCsrfProtection(): bool
    {
        return false;
    }
}
