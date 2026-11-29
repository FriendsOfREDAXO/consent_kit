# Protokoll und Nachweis

Wer sich auf eine Einwilligung beruft, muss sie nachweisen können (Art. 7 Abs. 1 DSGVO). Das Protokoll liefert diesen Nachweis und bleibt dabei datensparsam.

## Was gespeichert wird

| Feld | Inhalt |
| --- | --- |
| Einwilligungs-ID | zufällige UUID; mit „Einwilligungs-ID im Cookie“ dieselbe wie im Cookie des Besuchers, sonst je Eintrag eine eigene (siehe unten) |
| Zeitpunkt | Serverzeit |
| Domain | Domain-Eintrag, unter dem entschieden wurde |
| Stand | Verweis auf den Schnappschuss der Konfiguration |
| Entscheidung | Alle akzeptiert · Alle abgelehnt · Auswahl · Abgelehnt per GPC · Über Platzhalter erlaubt · Widerrufen · Einmal geladen (Platzhalter) |
| Dienste | akzeptierte und abgelehnte Schlüssel |
| Signal | ob der Browser GPC gesendet hat |
| Sprache | Sprache des Hinweises |

**Nicht** gespeichert werden IP-Adresse, User-Agent und die aufgerufene Seite.

## Der Stand

Jede einwilligungsrelevante Änderung (Dienst neu, entfernt, anderer Anbieter, andere Cookies) erzeugt einen neuen **Stand** – seit 1.7.0 auch jede Änderung der angezeigten Texte (je Sprache), der Zusammenfassung und der Darstellung (Layout, Position, Theme, Hinweis beim Seitenaufruf, Gruppen im Hinweis, Schließen, schwebende Schaltfläche, GPC, Einwilligungs-ID). Ein Klick auf `#12` im Protokoll zeigt, was damals zur Auswahl stand und wie es angezeigt wurde: Gruppen, Dienste, Anbieter, Drittländer, Cookies mit Laufzeiten, dazu Sprache, Texte und Darstellung. Damit lässt sich belegen, *worin* jemand eingewilligt hat, auch wenn die Konfiguration längst anders aussieht – die DSK verlangt, auch überholte Texte aufzubewahren (Orientierungshilfe Digitale Dienste, Rn. 85).

Ob eine Entscheidung noch gilt, hängt nicht am Stand, sondern an den Fingerabdrücken der Dienste ([Wann Besucher erneut gefragt werden](02_dienste.md#wann-besucher-erneut-gefragt-werden)). Ein geänderter Text erzeugt also einen neuen Stand, fragt aber niemanden erneut.

## „Inhalt einmal laden“

Lädt ein Besucher einen Inhalt am Platzhalter nur einmal, ist das keine dauerhafte Entscheidung: Es entsteht kein Cookie und beim nächsten Aufruf steht wieder der Platzhalter. Protokolliert wird es trotzdem (Aktion „Einmal geladen (Platzhalter)“), denn auch dafür wurden Daten an den Anbieter übertragen. Die Kennzahlen zählen diese Einträge nicht mit.

## Lückenlos

Scheitert das Speichern im Protokoll (Netz weg, Server-Fehler), merkt sich der Browser den Eintrag im Local Storage (`consent_kit_pending`, höchstens zehn) und reicht ihn beim nächsten Seitenaufruf nach. Nachgereichte Einträge tragen die Zeit des Nachreichens und setzen den Cookie nicht erneut.

## Widerruf

Im Einstellungen-Dialog steht unter dem Datum der Entscheidung „Einwilligung widerrufen“, darunter der Hinweis, dass ein Widerruf für die Zukunft wirkt und die bis dahin erfolgte Verarbeitung unberührt lässt (Art. 7 Abs. 3 DSGVO). Das ist mehr als „Alle ablehnen“: Alle Dienste werden gestoppt, ihre Cookies gelöscht, der Consent-Cookie entfernt und ein Eintrag „Widerrufen“ protokolliert (mit Einwilligungs-ID im Cookie unter der bisherigen ID). Danach gilt „keine Entscheidung“ – die Seite lädt neu und der Hinweis erscheint wieder. Per JavaScript: `ConsentKit.withdraw()`.

Damit der Widerruf so einfach bleibt wie die Einwilligung, erscheint die schwebende Schaltfläche auch dann, wenn sie unter *Einstellungen → Darstellung* aus ist – sobald eine Entscheidung vorliegt und die Seite keinen Link zum Öffnen der Einstellungen hat (`<a href="#consent-kit">`, `data-consent-kit-open`, `.consent-kit-open`, `.consent_manager-show-box`).

## Einwilligungs-ID im Cookie

*Einstellungen → Einwilligung → „Einwilligungs-ID im Cookie“*

- **Aus** (Standard für neue Installationen ab 1.7.0): Der Cookie enthält keine Kennung, nur Stand und Auswahl. Jeder Protokolleintrag bekommt eine eigene, nicht verknüpfbare ID. Die DSK rät davon ab, für den Nachweis eine langlebige Kennung im Endgerät zu speichern (Orientierungshilfe Digitale Dienste, Rn. 84). Der Einstellungen-Dialog zeigt dann nur das Datum („Auswahl gespeichert am …“).
- **An** (bisheriges Verhalten, bleibt bei Installationen aus früheren Fassungen eingeschaltet): Der Cookie trägt eine zufällige UUID; alle Entscheidungen derselben Person auf diesem Gerät haben dieselbe ID. Besucher finden sie unten im Einstellungen-Dialog („Einwilligungs-ID: … · gespeichert am …“), damit lässt sich das Protokoll im Einzelfall filtern.

Ein Wechsel wirkt bei der nächsten Entscheidung; vorhandene Cookies bleiben gültig.

## Auswertung

Oben stehen die Entscheidungen der letzten 30 Tage. Je Einwilligungs-ID zählt nur die letzte Entscheidung, damit Mehrfachklicks die Quote nicht verzerren (ohne Einwilligungs-ID im Cookie zählt jede Entscheidung). „Zustimmung je Dienst“ zeigt, wie viele Besucher den jeweiligen Dienst zuletzt akzeptiert haben.

Filter (ID, Entscheidung, Zeitraum) gelten auch für den **CSV-Export** (Semikolon-getrennt, UTF-8 mit BOM, öffnet direkt in Excel).

## Aufbewahrung

Standard sind 1095 Tage – die regelmäßige Verjährungsfrist, innerhalb der ein Nachweis gebraucht werden könnte. Kürzer ist möglich, `0` löscht nie. Gelöscht wird

- per Cronjob **„Consent Kit: Protokoll bereinigen“** (Cronjob-AddOn, z. B. täglich),
- per Konsole `php redaxo/bin/console consent_kit:log-purge` (`--days=90` überschreibt die Einstellung),
- von Hand über **Protokoll → Jetzt bereinigen** (Admin).

## Der Cookie

Name `consent_kit`, `SameSite=Lax`, `Secure` unter HTTPS, Pfad `/`, Laufzeit wie eingestellt. Er wird sofort per JavaScript gesetzt und zusätzlich vom Server per HTTP-Header bestätigt – Safari kürzt rein per JavaScript gesetzte Cookies sonst auf sieben Tage. Der Aufbau steht in der [API-Referenz](07_api.md#cookie).

Der Cookie gilt pro Host. `example.org` und `shop.example.org` fragen getrennt.
