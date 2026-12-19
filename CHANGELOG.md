# Changelog

## 1.18.0-beta1 – unveröffentlicht

### Features

- **Eigenes Markup für Hinweis und Einstellungen:** Enthält die Seite `[data-consent-kit="banner"]` bzw. `[data-consent-kit="settings"]`, zeigt Consent Kit diese Elemente statt des eingebauten Dialogs. Aktionen über `data-consent-kit-action` (`accept`, `reject`, `save`, `settings`, `close`, `withdraw`), Schalter über `data-consent-kit-group` / `data-consent-kit-service`. Vorlage: Fragment `consent_kit/own_markup.php` (ins Projekt kopieren und anpassen), Inhalte aus `Consent::view()`. Fehlt eine Pflichtfunktion (Akzeptieren, Ablehnen, Wahl je Dienst), warnt die Konsole und der eingebaute Dialog erscheint. Abbrechbare Ereignisse `consentkit:show` / `consentkit:hide` überlassen die Anzeige auf Wunsch dem Framework (siehe [Gestaltung](docs/04_design.md#eigenes-markup)).

### Rückwärtskompatibel

Ja. Ohne eigenes Markup in der Seite ändert sich nichts.

## 1.17.0 – 2026-12-19

Enthält alles aus 1.17.0-beta1 (Content Security Policy mit upkeep, siehe unten) und zusätzlich:

### Features

- **Eigenes Recht für den Code der Dienste:** `consent_kit[code]` („Consent Kit: Code der Dienste“) regelt HTML- und JavaScript-Felder, Ereignisse, Varianten, Einbettungs-Domains und CSP-Quellen. Ohne das Recht sind diese Felder im Dienst-Formular gesperrt und behalten beim Speichern ihren Wert; Name, Beschreibung, Cookies, Domains und Werte wie Tracking-IDs lassen sich weiter pflegen. Werte wie Tracking-IDs dürfen ohne das Recht nur Buchstaben, Ziffern und `. : / ? & = % + , @ # - _` enthalten.
- **Gesperrte Scripts und Nonce:** `<script type="text/plain" data-consent="…">` bekommt bei der Aktivierung die Nonce der Seite nur noch, wenn es sie schon trägt. Scripts aus Template oder Modul brauchen bei nonce-basierter CSP deshalb `nonce="<?= rex_response::getNonce() ?>"` (siehe [Einbindung](docs/03_einbindung.md#eigene-scripts-sperren)). Die HTML- und JavaScript-Felder der Dienste bekommen die Nonce wie bisher.

### Rückwärtskompatibel

Weitgehend. Beim Update bekommen alle Rollen mit `consent_kit[settings]` einmalig auch `consent_kit[code]`; Rollen nur mit `consent_kit[]` können danach keinen Code mehr ändern – bei Bedarf das Recht ergänzen. Ohne Content Security Policy laufen gesperrte Scripts wie bisher; mit nonce-basierter CSP brauchen gesperrte Scripts im Template die Nonce.

## 1.17.0-beta1 – 2026-12-06

### Features

- **Content Security Policy mit upkeep ohne Handarbeit:** Ist das AddOn upkeep installiert und dort die CSP eingeschaltet („Nur melden“ oder „Durchsetzen“), meldet Consent Kit die Hosts aller aktiven Dienste der Domain an (`KLXM\Upkeep\Csp::allow(…, 'consent_kit')`). Neue oder geänderte Dienste funktionieren dadurch auch bei durchgesetzter CSP sofort; upkeep zeigt die Quellen bei den AddOn-Quellen.
- **Hosts werden erkannt** aus dem ausgelieferten Code (nach Varianten und Parametern: `<script src>`, `<iframe src>`, `<img src>`, Medien, Stylesheets, URLs im JavaScript), aus der Vorlage (`presets/_csp.json` aus consent_kit_base, u. a. Google Analytics/Ads/Tag Manager, Meta, LinkedIn, Hotjar, Clarity) und aus den Domains eingebetteter Inhalte (`frame-src`, mit Subdomains).
- **Ohne upkeep:** Die Übersicht der Dienste zeigt unter **Content Security Policy** alle Hosts mit Diensten und fertige Zeilen zum Übernehmen in die eigene Richtlinie.
- **Eigene Quellen je Dienst:** *Erweitert → Zusätzliche Quellen für die Content Security Policy* (je Zeile `direktive quelle …`) für Hosts, die nicht im Code stehen. Darunter die automatisch erkannten Quellen des Dienstes.
- `tools/presets-update.php` übernimmt `presets/_csp.json` aus dem Kern (geprüft); andere `_`-Dateien weiterhin nicht.

### Rückwärtskompatibel

Ja. Ohne upkeep bzw. mit ausgeschalteter CSP sendet Consent Kit nichts an upkeep; Ausgabe, Einwilligung und Revisionen der Dienste bleiben unverändert. Neue Spalte `csp` (leer) in `rex_consent_kit_service`.

## 1.16.0 – 2026-12-03

- **Strenge Content-Security-Policy ohne Nonce:** Banner und Platzhalter bringen ihr CSS als Constructable Stylesheet (`adoptedStyleSheets`) statt als `<style>` mit. Damit reicht `style-src 'self'` – vorher sperrte eine Policy ohne Nonce das gesamte Aussehen. Ohne Unterstützung im Browser bleibt es beim `<style>` mit Nonce.
- Das Basis-CSS liegt jetzt in der Ebene `@layer consent-kit`: Ein eigenes Stylesheet (Design → eigene CSS-Datei) gewinnt dadurch immer, auch bei geringerer Spezifität.
- **Seitenverhältnis als Attribut:** `Consent::embed(…, ['ratio' => '16/9'])` erzeugt `ratio="16/9"` statt `style="--ck-embed-ratio:…"` (ein `style`-Attribut verletzt `style-src` ohne `'unsafe-inline'`). Von Hand geschriebenes `style="--ck-embed-ratio: …"` funktioniert weiter.

## 1.15.0 – 2026-12-03

- **Platzhalter mit Vorschaubild schneidet auf schmalen Bildschirmen nichts mehr ab:** `clip-path` statt `overflow: hidden` – sonst griff die Mindesthöhe aus `aspect-ratio` nicht mehr, und auf dem Handy fehlten Titel und Schaltflächen („YouTube immer erlauben“, „Datenschutz-Einstellungen öffnen“). Wie consent_kit_base 2.0.0-beta.7.
- **Platzhalter zentriert:** Text, Angaben und Schaltflächen stehen standardmäßig mittig (`--ck-embed-align: center`), wie im gemeinsamen Kern; linksbündig unter Design → Platzhalter oder mit `--ck-embed-align: start`.

## 1.14.0 – 2026-12-02

- **Eigener Scrollbalken:** Hinweis und Einstellungen zeigen einen schmalen Scrollbalken in eigener Farbe, sobald gescrollt werden kann – auch unter macOS, wo Balken sonst erst beim Scrollen erscheinen. Design: *Scrollbalken* (Farbe hell/dunkel, folgt anfangs dem Rahmen) und *Breite Scrollbalken* (`--ck-scrollbar`, `--ck-dark-scrollbar`, `--ck-scrollbar-size`). Firefox: `scrollbar-color`, schmal.
- **Box nutzt auf breiten Fenstern die volle Höhe:** Die Halbhöhen-Grenze (WCAG 2.4.11) gilt nur noch auf schmalen Fenstern (unter 60em), wo die Box fast die ganze Breite einnimmt. Auf breiten Fenstern belegt sie nur eine Ecke; ein verdeckter Fokus wird wie bisher weggescrollt oder der Hinweis klappt zusammen. Vorher blieb in niedrigen Fenstern kaum Platz für den Text.

## 1.13.1 – 2026-12-02

- **Fußzeile besser lesbar:** Datenschutzerklärung, Impressum und „Einwilligung widerrufen“ in normaler Schriftgröße und Akzentfarbe (vorher klein und grau), mit mehr Abstand. Größe einstellbar unter Design → Typografie (*Schriftgröße Links*, `--ck-links-size`, Standard `1em`).

## 1.13.0 – 2026-12-02

- **Widerruf immer sichtbar:** „Einwilligung widerrufen“ steht in den Einstellungen nach einer Entscheidung in der Fußzeile neben Datenschutzerklärung und Impressum statt am Ende des scrollenden Bereichs. Einwilligungs-ID und Hinweis zur Wirkung bleiben im Inhalt. Links und Widerruf mit mindestens 24 px Trefferhöhe (WCAG 2.5.8).
- **Widerruf löscht auch Cookies mit angehängter Kennung:** Ein Cookie-Name ohne `*` trifft beim Löschen auch Namen mit angehängtem `.`, `_` oder `-` – etwa `_pk_id.3.ab12` (Matomo) für `_pk_id` oder `_ga_XYZ` für `_ga`. Bisher blieben solche Cookies nach Widerruf oder Abwahl stehen.

## 1.12.0 – 2026-12-02

- **Datenschutzerklärung und Impressum immer sichtbar:** Die Links stehen im Hinweis und in den Einstellungen unter den Schaltflächen statt am Ende des scrollenden Bereichs – auch auf kleinen Bildschirmen ohne Scrollen erreichbar.
- **Scroll-Hinweis:** Geht der Inhalt im Hinweis oder in den Einstellungen weiter, zeigt ein weicher Schatten am oberen bzw. unteren Rand, dass gescrollt werden kann (nur CSS, hell und dunkel).

## 1.11.0 – 2026-12-02

- **Platzhalter gestalten:** Neue Gruppe *Platzhalter für Einbettungen* unter Design (mit Vorschau): Eckenradius, Innenabstand, Textbreite, Ausrichtung (linksbündig/zentriert), Schaltflächen (nebeneinander gleich breit, untereinander, nebeneinander so breit wie nötig), Abdunklung und Unschärfe des Vorschaubilds, Drittland und Datenschutzerklärung ein/aus. CSS-Variablen `--ck-embed-radius`, `--ck-embed-padding`, `--ck-embed-width`, `--ck-embed-align`, `--ck-embed-buttons`, `--ck-embed-overlay` (0–1), `--ck-embed-blur`, `--ck-embed-facts`. Auf schmalen Platzhaltern stehen die Schaltflächen weiter untereinander.
- **Angaben im Platzhalter wie im gemeinsamen Kern** (consent_kit_base 2.0.0-beta.4): Drittland und Datenschutzerklärung des Anbieters stehen zwischen Text und Schaltflächen; Anbieteranschrift und eigene Datenschutzerklärung entfallen dort (sie stehen in den Details und im Hinweis). Steht `{service_privacy}` schon im Erklärungstext, erscheint der Link nicht doppelt.

## 1.10.0 – 2026-12-02

- **Platzhalter mit Pflichtangaben:** Unter den Schaltflächen steht kurz der Anbieter, ein Drittland (z. B. „Verarbeitung außerhalb der EU/des EWR: USA“), die Datenschutzerklärung des Dienstes und die eigene Datenschutzerklärung (wenn für die Domain hinterlegt). Werte aus den Angaben des Dienstes, Texte aus den vorhandenen Textfeldern (Anbieter, Drittland, Datenschutzerklärung); CSS-Part `facts`.

## 1.9.0 – 2026-12-02

- **Vorschaubild für YouTube und Vimeo automatisch:** Platzhalter von YouTube- und Vimeo-Videos zeigen das Standbild des Videos – auch bei Einbettungen aus dem Editor (oEmbed) und automatisch verpackten iframes. Der Server lädt das Bild einmal (Proxy), prüft es und legt es unter `assets/addons/consent_kit/thumbs/` ab; der Browser fragt nicht bei YouTube oder Vimeo an. Die API `consent_kit_thumbnail` nimmt nur signierte Anfragen an. Abschaltbar in den Einstellungen (*Vorschaubild für YouTube und Vimeo*); ein eigenes `poster` hat Vorrang.

## 1.8.0 – 2026-12-02

- **Vorschaubild im Platzhalter:** `Consent::embed($key, $html, ['poster' => '/media/standbild.jpg'])` zeigt das Bild abgedunkelt hinter Titel und Schaltflächen (Text und Links hell, Kontrast bleibt). Nur eigene Adressen oder `https://`; ohne `poster` bleibt alles wie bisher. Gedacht für Videos: Ein Vorschaubild vom Anbieter würde schon vor der Einwilligung laden.

## 1.7.0 – 2026-11-29

- **Eine Datenquelle für drei Systeme:** Die Dienst-Vorlagen kommen aus [KLXM/consent_kit_base](https://github.com/KLXM/consent_kit_base) – gemeinsam mit consent_kit für REDAXO 6 und KLXM Studio. Vorbereitet für den Umstieg auf REDAXO 6. Eine Prüfung (GitHub Action) lehnt Änderungen an `presets/` von Hand ab; neue Dienste werden beim Kern eingereicht.

Angleichung an den gemeinsamen Kern [KLXM/consent_kit_base](https://github.com/KLXM/consent_kit_base) (KLXM Studio, consent_kit für REDAXO 6) – rechtlich und funktional, ohne Umstellung auf den Kern. Struktur, PHP ≥ 8.2 und REDAXO ≥ 5.18 bleiben.

#### Verhaltensänderungen

- **Neue Installationen speichern keine Einwilligungs-ID mehr im Cookie** (DSK OH Digitale Dienste Rn. 84). Neue Einstellung *Einwilligung → „Einwilligungs-ID im Cookie“* (`consent_id`). **Bestehende Installationen behalten das bisherige Verhalten (an)** – das Update erkennt sie am vorhandenen Protokoll. Ohne ID bekommt jeder Protokolleintrag eine eigene, nicht verknüpfbare ID; der Einstellungen-Dialog zeigt „Auswahl gespeichert am …“. Cookies mit leerer ID sind gültig, ein Widerruf geht auch ohne ID.
- **Zusammenfassung auf der ersten Ebene** (DSK OH Rn. 53, 119), Standard an, auch nach dem Update: Unter dem Einleitungstext steht „Zwecke: … · N Anbieter“ und, falls eingetragen, die Drittländer. Abschaltbar unter *Darstellung → „Zusammenfassung im Hinweis“*, Wortlaut unter *Texte* (`summary`, `summary_providers`, `summary_providers_one`, `summary_third_country`).
- **Schwebende Schaltfläche automatisch**, wenn eine Entscheidung vorliegt und die Seite keinen Link zum Öffnen der Einstellungen hat – auch wenn sie in den Einstellungen aus ist (Art. 7 Abs. 3 DSGVO: Widerruf so einfach wie die Einwilligung).
- **Box höchstens halbe Fensterhöhe** (mindestens 18rem), der Text scrollt (WCAG 2.2 SC 2.4.11).

#### Neu

- **Drittland je Dienst:** Feld „Verarbeitung außerhalb der EU/des EWR“ (Spalte `third_country`, Reiter *Allgemein*), Anzeige in den Details des Dienstes und in `Consent::overview()`, Teil der Zusammenfassung. Vorlagen bringen den Wert mit; beim Update übernehmen Dienste aus Vorlagen ihn einmalig. Die Werte sind Hinweise zum Prüfdatum der Vorlage – bitte gegen Datenschutzerklärung und Vertrag des Anbieters prüfen.
- **Nachweis mit Texten und Darstellung** (DSK OH Rn. 85): Der Stand (Revision) speichert zusätzlich Sprache, angezeigte Texte, Zusammenfassung und Darstellung (Layout, Position, Theme, Hinweis beim Seitenaufruf, Gruppen im Hinweis, Schließen, Schaltfläche, GPC, Einwilligungs-ID); der Hash schließt sie ein. Ein bereits vorhandener Stand wird wiederverwendet. Die Protokollseite zeigt alte und neue Schnappschüsse. Nach dem Update entsteht einmal ein neuer Stand; Entscheidungen bleiben gültig (sie hängen an den Fingerabdrücken der Dienste, nicht am Stand). Der protokollierte Stand folgt jetzt der Sprache des Besuchers.
- **„Inhalt einmal laden“ wird protokolliert** (Aktion `embed_once`, „Einmal geladen (Platzhalter)“) – ohne Cookie, ohne Entscheidung, nicht in den Kennzahlen, ohne `CONSENT_KIT_SAVED`.
- **Protokoll lückenlos:** Scheitert das Speichern am Netz oder am Server (5xx), merkt sich der Browser den Eintrag (`localStorage` `consent_kit_pending`, höchstens 10) und reicht ihn beim nächsten Seitenaufruf nach (`replay`, setzt keinen Cookie).
- **Widerruf:** Hinweis „Ein Widerruf wirkt für die Zukunft; die bis dahin erfolgte Verarbeitung bleibt davon unberührt.“ in den Einstellungen (`withdraw_note`).
- **Warnung „Notwendig“:** Dienste in der Gruppe „Notwendig“ mit fremden Hosts im Code (auch in Parametern und Varianten), Consent-Mode-Signalen oder einer Vorlage der Gruppen Statistik/Marketing erscheinen im Status der Übersicht, in der Dienstliste („Prüfen: lädt ohne Einwilligung“) und im Formular (`NecessaryCheck`).
- **WCAG 2.2 SC 2.4.11:** Verdeckt der nicht-modale Hinweis (Box, Leiste) ein fokussiertes Element der Seite, wird es in den freien Bereich gescrollt; hilft das nicht, klappt der Hinweis zur schwebenden Schaltfläche zusammen, die ihn wieder öffnet.
- **Vorlagen aus dem Kern:** `php tools/presets-update.php --from=<kern>` bzw. `--ref=main` / `--tag=v…` (GitHub) übernimmt `presets/*.json`, prüft sie vorher und schreibt `presets/VERSION`. Neue oder geänderte Dienste bitte bei KLXM/consent_kit_base einreichen ([CONTRIBUTING.md](https://github.com/KLXM/consent_kit_base/blob/main/CONTRIBUTING.md)). Übernommen: Stand `8f28960` – 41 Vorlagen, neu mit `third_country`, aktualisierte Einträge, Laufzeiten und Quellen.
- Frontend-Texte `third_country`, `withdraw_note`, `consent_info_noid` und die Zusammenfassung in allen sechs Sprachen; Backend Deutsch und Englisch.

#### Für Entwickler

- Konfiguration: neu `summary`, `withId`, `groups[].services[].thirdCountry`.
- `CONSENT_KIT_SAVED`: Subjekt ist die ID des Protokolleintrags (mit `consent_id` wie bisher die Einwilligungs-ID), neue Parameter `with_id`, `replay`.
- `Consent::state()` / `parseState()`: `id` kann leer sein.
- Revision-Schnappschuss: `{lang, epoch, groups, shown}` statt der Gruppenliste.
- Doku: README (*Rechtlicher Rahmen*, *Dienste einreichen*), Einrichtung, Dienste, Protokoll, API, Eigene Vorlagen, `presets/FORMAT.md`.

## 1.6.0 – 2026-11-21

#### Verhaltensänderung: Hinweis nur, wenn nötig (Standard: an)

**Nach dem Update erscheint auf Websites, die ausschließlich Einbettungen mit Platzhalter nutzen (etwa nur YouTube, Vimeo, Google Maps), beim Seitenaufruf kein Hinweis mehr.** Die Einwilligung holt der 2-Klick-Platzhalter am Inhalt ein; die schwebende Schaltfläche bzw. der Link „Datenschutz-Einstellungen“ bleibt zum Ansehen und Widerrufen. Wer den Hinweis weiterhin immer zeigen will: *Einstellungen → Darstellung → „Hinweis nur, wenn nötig“* ausschalten.

Sobald ein Dienst aktiv ist, der nicht nur über Platzhalter lädt (Statistik, Marketing, Tag Manager, eigenes Script von einem anderen Host, Consent Mode, Ereignisse, JavaScript vor der Entscheidung), erscheint der Hinweis wie bisher.

- **Neue Einstellung** `only_needed` (Standard `true`) unter *Einstellungen → Darstellung*, unterhalb von „Hinweis beim Seitenaufruf“. Sie gilt zusätzlich zu `open_mode`.
- **Neues Merkmal je Dienst** „Nur Einbettung mit Platzhalter“ (Spalte `embed_only`, Reiter *Erweitert*). Vorlagen der Gruppe „Externe Medien“ bringen es mit (abgeleitet: Gruppe `media`, Domains eingebetteter Inhalte, kein Consent Mode, keine Ereignisse, kein `js_default`; ausdrücklich per Schlüssel `embed_only` in der Vorlage). Eigene Dienste setzen es im Formular.
- **Geprüft wird am fertigen Dienst** (`EmbedOnly::issues()`): Merkmal gesetzt, nicht Statistik/Marketing, Domains eingebetteter Inhalte vorhanden, keine Consent-Mode-Signale, keine Ereignisse, kein `js_default`, Code in `html_head`/`html_body`/`js_accept` höchstens vom Anbieter der Einbettung (z. B. `embed.js` von `instagram.com`). Ist das Merkmal gesetzt, passt aber etwas nicht, nennt das Formular den Grund.
- **Update:** Bestehende Dienste aus Vorlagen übernehmen das Merkmal der Vorlage (einmalig, wenn die Spalte neu angelegt wird); eigene Dienste bleiben ohne.
- **Status in der Übersicht „Dienste“:** ob der Hinweis beim Seitenaufruf erscheint und wegen welcher Dienste; Hinweis, wenn er nicht nötig wäre, die Einstellung aber aus ist. Dienste, die nur über Platzhalter laden, tragen das Merkmal „Nur Platzhalter“.
- **Frontend:** Die Konfiguration trägt `embedOnly` (bool); `assets/consent-kit.js` unterdrückt damit den Hinweis beim Seitenaufruf (nicht in der Design-Vorschau). `embedOnlyBlockers` bleibt serverseitig und lässt sich wie die übrige Konfiguration über `CONSENT_KIT_CONFIG` anpassen.
- Geprüft: Vor einer Entscheidung lädt die Seite in dieser Konstellation nichts von fremden Servern (auch der Platzhalter lädt kein Vorschaubild), setzt keinen Cookie und schreibt nichts in Local/Session Storage. „Inhalt einmal laden“ speichert nichts, „… immer erlauben“ wird wie jede Einwilligung gespeichert und protokolliert.
- Doku: *Einrichtung → Hinweis nur, wenn nötig* (mit technischer Einordnung zu § 25 TDDDG, keine Rechtsberatung), *Dienste → Nur Einbettung mit Platzhalter*, `presets/FORMAT.md`, API (`CONSENT_KIT_CONFIG`). Deutsch und Englisch in den Sprachdateien.

## 1.5.0 – 2026-11-19

#### Fehlerbehebung: Eigene Hover-Farben erscheinen exakt (#26)

Unter **Design** gesetzte Hover-Farben der Schaltflächen wurden im Frontend zusätzlich um 15 % aufgehellt (`filter: brightness(1.15)`), die Felder „Schaltfläche (Hover)“ waren damit nicht präzise steuerbar.

- Die Aufhellung ist jetzt nur noch der Standard **ohne** eigene Hover-Farben. Sind welche gesetzt – im Backend oder im eigenen Stylesheet –, entfällt sie, und zwar je Thema: Hover-Farben nur für hell lassen den dunklen Hover bei der Aufhellung.
- Neu unter **Design → Schaltflächen**: **Hover-Effekt** – `auto` (Standard), `none` (immer ohne Aufhellung, auch ohne eigene Farben) oder ein eigener Filter wie `brightness(1.1)`. Entspricht `--ck-button-hover-filter`; ein dort schon gesetzter Wert gilt weiter.
- Abgeleitete Felder (Hover-Farben, Keks-Schaltfläche) zeigen den Wert, der tatsächlich gilt, und folgen ihrem Ausgangsfeld, bis sie geändert werden. Bisher stand dort der feste Standard – mit eigener Schaltflächenfarbe zeigte das Hover-Feld z. B. `#1f2937`, und genau diesen Wert konnte man nicht gezielt speichern. Gespeichert wird ein abgeleitetes Feld jetzt, wenn es von seinem Ausgangsfeld abweicht.

#### Neu: Keks-Schaltfläche gestalten (#26)

Die schwebende Schaltfläche zum erneuten Öffnen übernahm bisher fest die Farben des Dialogs. Neuer Abschnitt **Design → Keks-Schaltfläche** mit Live-Vorschau:

- **Stil:** „Keks im Kreis“ (Standard, wie bisher) oder „Nur Keks“ ohne Kreis, Rahmen und Schatten – mit leichtem Schatten am Symbol, damit es auf jedem Untergrund sichtbar bleibt.
- **Keks färben:** Füllung (hell/dunkel) sowie Umriss und Krümel (hell/dunkel, auch im Hover); Größe des Symbols. Die Füllung im Hover gibt es per CSS (`--ck-trigger-hover-icon-fill`).
- **Kreis:** Hintergrund, Rahmen (auch im Hover), Größe, Eckenradius, Schatten (`--ck-trigger-shadow` gab es schon, jetzt auch im Backend).
- **Eigenes Symbol:** SVG aus dem Medienpool statt des Kekses. Eingebunden als Bild, nicht als Markup – eine SVG-Datei kann so keinen Code ins Shadow DOM bringen. Der Medienpool meldet die Datei beim Löschen als „in Verwendung“.
- Ohne eigene Werte sieht alles aus wie bisher. Variablen: `--ck-trigger-*`, `--ck-dark-trigger-*`, Attribut `trigger-style`; Übersicht unter *Hilfe → Gestaltung*.

#### Neu: Französisch und Spanisch

#### Neu: Französisch und Spanisch

Frontend-Texte und Dienst-Vorlagen sprechen jetzt sechs Sprachen. Das Backend bleibt bei Deutsch und Englisch.

- `resources/texts.php`: Blöcke `fr` und `es` mit allen 52 Schlüsseln. Wie bei `nl` und `it` ist keine Änderung am Code nötig – `Texts::defaultsFor()` findet die Sprachen über den zweistelligen Code.
- `presets/*.json`: Alle 204 mehrsprachigen Felder der Vorlagen um `fr` und `es` ergänzt – Dienstbeschreibungen, Hinweise, Parameter-Beschriftungen und die Zwecke der Cookie- und Storage-Einträge. Übernommen wird das beim Anlegen eines Dienstes aus einer Vorlage; bereits angelegte Dienste bleiben unverändert.
- Französisch mit geschütztem Leerzeichen (U+00A0) vor `:` `;` `!` `?` und innerhalb von « », Spanisch mit « ». Beide in der Höflichkeitsform (vous/usted).

## 1.4.0 – 2026-11-17

#### Fehlerbehebungen: Dienste landen immer in einer Gruppe

Enthält auch die Korrekturen aus 1.3.5 und 1.3.6 (Import aus dem Consent Manager, Wording „Vorlagen importieren“).

Gab es keine (passende) Gruppe – etwa weil alle Gruppen gelöscht waren oder die Installation sie nicht angelegt hatte –, wurden Dienste ohne Gruppe gespeichert: unsichtbar in der Übersicht und im Banner, ohne Fehlermeldung.

- **Dienst aus Vorlage:** Fehlt die Gruppe der Vorlage, wird sie angelegt – Standardgruppen mit Name und Beschreibung wie bei der Installation (z. B. YouTube → „Externe Medien“), und zwar an ihrer Stelle in der Standardreihenfolge. Gibt es noch gar keine Gruppe, werden zuerst alle fünf Standardgruppen angelegt. Bisher landete der Dienst in der ersten vorhandenen Gruppe oder, ganz ohne Gruppen, nirgends.
- **Übersicht „Dienste“:** Gibt es gar keine Gruppe, werden die fünf Standardgruppen angelegt. Dienste ohne gültige Gruppe werden ihrer Gruppe zugeordnet (der Consent-Kit-Dienst nach „Notwendig“, Dienste aus Vorlagen in die Gruppe der Vorlage) – mit Hinweis. Eigene Dienste ohne Vorlage bleiben unter „Ohne Gruppe“.
- **Eigener Dienst:** Ohne Gruppen werden vor dem Formular die Standardgruppen angelegt – bisher war die Gruppenauswahl leer und das Speichern scheiterte.
- **Übernahme aus consent_manager – Dienste ohne Gruppe:** Dienste, die im consent_manager keiner Gruppe zugeordnet waren (dort also nie im Banner erschienen), wurden bisher übersprungen. Jetzt werden sie übernommen:
  - Passt der Schlüssel zu einer Vorlage (z. B. `youtube`, `google_maps`), kommt der Dienst in deren Gruppe.
  - Alle anderen stehen in der Übersicht unter „Ohne Gruppe“ – bitte bearbeiten und eine Gruppe wählen, vorher erscheinen sie nicht im Banner. Die Import-Meldung nennt sie und verlinkt die Übersicht.
  - Wie alle übernommenen Dienste starten sie inaktiv. Eine Rückfrage beim Import gibt es bewusst nicht: Zugeordnet wird beim Prüfen des Dienstes, das ohnehin nötig ist.
- **Update/Neuinstallation brach ab**, wenn alle Gruppen gelöscht waren, der Consent-Kit-Dienst aber noch existierte (doppelter Schlüssel beim erneuten Anlegen). Der vorhandene Dienst wird jetzt nur der neuen Gruppe „Notwendig“ zugeordnet.

## 1.3.6 – 2026-11-17

#### Verbessert: „Vorlagen importieren“ ist nicht mehr mit „Dienste anlegen“ zu verwechseln

Der Import unter *Werkzeuge → Eigene Vorlagen* legt Vorlagen ab, keine Dienste. Die Erfolgsmeldung „1 als „datei.json“ gespeichert: youtube“ wurde aber als „Dienst importiert“ gelesen – und der Dienst dann in der Liste vermisst.

- **Überschrift** „Vorlagen importieren“ statt „Importieren“.
- **Einleitung** beginnt mit „Fügt **Vorlagen** hinzu, keine Dienste“ und sagt, wo eine Vorlage zum Dienst wird.
- **Meldung nach dem Import:** „1 Vorlage(n) in „datei.json“ gespeichert: youtube. Noch ist kein Dienst angelegt.“ – darunter der Link **„Jetzt als Dienst anlegen: Dienste → Dienst hinzufügen“**.

Deutsch und Englisch.

## 1.3.5 – 2026-11-17

#### Fehlerbehebungen

- **Übernahme aus einer Consent-Manager-Exportdatei (JSON) übernahm nichts.** Der Export von Consent-Manager 5.x („Setup exportieren“) schreibt die Spalten mit Tabellennamen, etwa `rex_consent_manager_cookie.uid`. Der Import erwartete `uid` und fand deshalb keinen einzigen Dienst – gemeldet wurde trotzdem „0 Gruppen, 0 Dienste“ ohne Warnung. Beide Schreibweisen werden jetzt verstanden; mit dem Standard-Setup von Consent-Manager 5.9.2 kommen alle 23 Dienste an, wie bei der Übernahme direkt aus den Tabellen.
- **Kein stilles „0 Dienste“ mehr:** Enthalten die Daten Einträge, aus denen kein Dienst entsteht, erscheint ein Hinweis mit der Zahl der Einträge.
- **Dienste ohne Gruppe waren unsichtbar.** Die Übersicht zeigte Dienste nur innerhalb ihrer Gruppe; ein Dienst, dessen Gruppe fehlt (gelöscht, aus einer älteren Installation, `group_id` 0), tauchte nirgends auf – auch nicht im Banner. Solche Dienste stehen jetzt im Abschnitt „Ohne Gruppe“ mit dem Hinweis, eine Gruppe zu wählen.

## 1.3.4 – 2026-11-11

#### Neu: Vorlage „Leadfeeder (Dealfront) Website-Tracker“

B2B-Besuchererkennung von Leadfeeder/Dealfront (`leadfeeder`, Gruppe *Marketing*). Einzugeben ist nur die Tracker-ID, also der Wert in den Klammern am Ende des Tracker-Scripts, z. B. `('AbCdEfGhIjKlMnOp')`. Geladen wird `https://sc.lfeeder.com/lftracker_v1_<ID>.js`, gemeldet wird an `tr.lfeeder.com`.

- **Cookies und Speicher:** `_lfa` (Cookie und lokaler Speicher, 1 Jahr), `_lfa_expiry` (lokaler Speicher), `_lfa_consent` (nur mit Einwilligungsmodus im Leadfeeder-Konto) und das Testcookie `_lfa_test_cookie_stored`. Beim Widerruf werden alle entfernt.
- **Einwilligungsmodus:** Ist im Leadfeeder-Konto der Einwilligungsmodus aktiv, meldet die Einwilligung `ldfdr.acceptCookie()` und der Widerruf `ldfdr.rejectCookie()`. Ohne Einwilligungsmodus bleibt beides wirkungslos; das Script lädt ohnehin erst nach der Einwilligung.
- **Anbieter:** Dealfront Group GmbH, Karlsruhe.
- **Quellen:** Hilfe-Center und Datenschutzhinweis von Leadfeeder.
- **Im Browser geprüft:** welche Cookies und Speichereinträge entstehen und welche Anfragen das Script stellt.
- **Script vergleichen:** Leadfeeder zeigt das Script nur im Kundenkonto. Den Code der Vorlage bitte mit dem Code aus dem eigenen Konto vergleichen; im Dienst steht ein entsprechender Hinweis.

Außerdem nennt die README jetzt die richtige Zahl an Vorlagen.

## 1.3.3 – 2026-10-27

#### Fehlerbehebungen

- **Backend im automatischen Dunkelmodus:** Steht im Profil kein Theme, folgt das REDAXO-Backend der Systemeinstellung (`prefers-color-scheme: dark`). Dann trägt `<body>` keine Klasse `rex-theme-dark`, und die Dunkel-Regeln von Consent Kit griffen nicht: Checkliste, Gruppenzeilen und Tabellenkopf der Dienste blieben hell, mit heller Schrift darauf – kaum lesbar. Die Regeln gelten jetzt in beiden Fällen, wie in be_style selbst. Mit Theme „hell“ im Profil bleibt alles hell.
- **Hinweise im Dunkelmodus:** Warn- und Erfolgshinweise (`.ck-note-warn`, `.ck-note-ok`) verloren im dunklen Theme ihren farbigen Rand, der Warnhinweis auch seinen Hintergrund – die allgemeine Regel für `.ck-note` stand dahinter und überstimmte sie.

## 1.3.1 – 2026-10-23

#### Fehlerbehebungen

- **Content-Security-Policy mit Nonce:** Die Felder „JavaScript bei Einwilligung“, „bei Widerruf“ und die Ereignisse liefen über `new Function()` und wurden ohne `'unsafe-eval'` blockiert. Sie laufen jetzt als Inline-Script mit der Nonce der Seite (gleicher Funktions-Scope, `return` funktioniert weiter); nur wenn das nicht ausgeführt wird, wie bisher über `new Function()`.
- **CSP mit `'strict-dynamic'`:** Das Script `consent-kit.js` wurde ohne Nonce eingebunden und war damit gesperrt, Banner und Platzhalter erschienen nicht. Es trägt jetzt die Nonce der Seite.
- **CSP mit `style-src` ohne `'unsafe-inline'`:** Das CSS von Banner, Einstellungen und Platzhaltern stand als `<style>` ohne Nonce im Shadow DOM und wurde gesperrt – alles erschien ungestylt (Browser-Standardknöpfe, Dialog nicht fixiert). Das `<style>` trägt jetzt die Nonce der Seite; die zwei `style`-Attribute der Gruppenüberschriften sind ins CSS gewandert (Darstellung unverändert).

## 1.3.0 – 2026-10-19

#### Neu: Vorlage „OpenAI Measurement Pixel – nur Anzeigen-Besucher (ChatGPT Ads)“

Zweite Vorlage für das OpenAI-Messpixel (`openai_pixel_ads`): Das Pixel lädt **nur für Besucher, die über eine Anzeige in ChatGPT kommen** – erkannt an der Klick-Kennung `oppref` in der Adresse – oder die in den letzten 30 Tagen so gekommen sind (Markierung `ck_openai_ad` im lokalen Speicher, nur nach Einwilligung). Alle anderen laden auch nach „Alle akzeptieren“ nichts von OpenAI.

Warum: Die Server von OpenAI (`bzrcdn.openai.com`, `bzr.openai.com`) setzen über Cloudflare die Drittanbieter-Cookies `__cf_bm` und `_cfuvid`. Mit dem bisherigen Pixel hat damit jeder Besucher, der zustimmt, Drittanbieter-Cookies – Lighthouse wertet das unter „Bewährte Verfahren“ ab. Mit der neuen Vorlage betrifft das nur noch die Besucher, die man messen will.

- Ereignisse („Anfrage“, „Terminbuchung“ …) funktionieren unverändert; bei allen anderen Besuchern ruft das Ereignis eine leere `oaiq`-Funktion auf – keine Anfrage, kein Fehler.
- Widerruf löscht die Markierung und meldet den Widerruf an das Pixel.
- Die Anzeigen-Kennung wird nur erkannt, wenn die Einwilligung auf der Landingpage erteilt wird – vor der Einwilligung wird bewusst nichts gespeichert.
- Die bisherige Vorlage `openai_pixel` bleibt unverändert. Wechsel: Dienst mit der neuen Vorlage anlegen (Pixel-ID und Ereignisse übernehmen), alten Dienst deaktivieren. Nur eine der beiden Vorlagen verwenden.

## 1.2.1 – 2026-10-15

#### Behoben

- **Hinweis auf iPhone und iPad unsichtbar, Seite gesperrt.** Auf einigen iOS-/iPadOS-Versionen (Safari/WebKit) fiel der mittige Dialog (Layout „modal“ und die Einstellungen) auf 0 px Höhe zusammen: Zu sehen war nur ein feiner Strich quer über der abgedunkelten Seite, die gleichzeitig gesperrt war. Ursache war das Zusammenspiel aus `max-height: 100%` am Inhalt und der nicht festgelegten Höhe des fixierten Dialogs – ältere WebKit-Versionen lösen die Prozentangabe dabei zu 0 auf. Der Dialog erhält jetzt ausdrücklich seine Inhaltshöhe (`fit-content`), das Höchstmaß des Inhalts richtet sich nach dem Viewport statt nach dem Dialog. Langer Inhalt scrollt weiterhin im Textbereich, die Schaltflächen bleiben sichtbar – geprüft für Hinweis und Einstellungen in den Layouts modal, box, bar und offcanvas.
- **Absicherung gegen Layoutfehler:** Nach dem Öffnen prüft der Dialog seine Höhe. Ist sie unplausibel klein, bekommt er seine Inhaltshöhe ausdrücklich; hilft auch das nicht, öffnet er sich nicht-modal. Ein Darstellungsfehler kann die Seite damit nicht mehr komplett sperren.
- Ältere Safari-Versionen ohne `dvh`-Einheit erhalten ein Höchstmaß über `vh`; die Einblend-Animation kommt ohne Custom Properties in den Keyframes aus.

Die `--ck-*`-Variablen sind unverändert.

## 1.2.0 – 2026-10-13

#### Neu: Vorlage „Microsoft Forms“

Eingebettete Formulare und Umfragen aus Microsoft Forms (Gruppe *Externe Medien*). Hosts für eingebettete Inhalte: `forms.office.com`, `forms.microsoft.com`, `forms.cloud.microsoft` – mit „iframes bekannter Dienste automatisch sperren“ werden die üblichen Einbettungscodes (`<iframe src="https://forms.office.com/…&embed=true">`) erst nach Einwilligung geladen.

Cookies sind bewusst nicht hinterlegt: Microsoft veröffentlicht für Forms keine eigene Liste, die Beschreibung nennt die Übertragung der IP-Adresse und mögliche Cookies neutral. Quellen: Microsoft-Hilfe „Send a form and collect responses“ (Einbetten) und die Microsoft-Datenschutzerklärung.

## 1.1.1 – 2026-10-04

#### Behoben

- **`open_mode`: unbekannter Wert wirkte wie `on_demand`.** `suppressed()` in `assets/consent-kit.js` prüfte nur auf `always` und `never` und behandelte alles Übrige als `on_demand` – ein unbekannter Wert unterdrückte den Hinweis also, sobald kein gesperrter `<consent-embed>` auf der Seite stand. Jetzt greift die Unterdrückung ausschließlich bei den beiden bekannten Werten, alles andere fällt wie im Backend auf `always` zurück. Das Verhalten der drei gültigen Werte bleibt unverändert.

  Über das Backend war der Fall nicht erreichbar (`pages/settings.php` lässt nur die drei Werte zu, `lib/Cache.php` prüft erneut) – er betrifft eigene Integrationen, die die Konfiguration selbst erzeugen, einen veralteten Cache oder einen künftigen vierten Modus, den ein älteres Frontend noch nicht kennt. Danke an [@skerbis](https://github.com/skerbis) (#13), aufgefallen beim Portieren nach KLXM Studio.

## 1.1.0 – 2026-10-04

#### Neu: Einstellung „Hinweis beim Seitenaufruf“ (`open_mode`)

Bisher öffnete sich der Hinweis immer, sobald eine Entscheidung fehlte. Auf Websites, die nur externe Inhalte einbinden und sonst nichts laden, ist das unnötig: Dort entsteht der Bedarf erst beim Platzhalter. Die neue Einstellung hat drei Werte:

| Wert | Verhalten |
| --- | --- |
| `always` (Standard) | wie bisher – Hinweis beim ersten Aufruf, solange keine Entscheidung vorliegt |
| `on_demand` | Hinweis nur, wenn auf der Seite ein `<consent-embed>` steht, dessen Dienst noch nicht erlaubt ist |
| `never` | Hinweis ausschließlich auf Zuruf (Platzhalter, schwebende Schaltfläche, eigener Link) |

**Umsetzung im Einzelnen** (relevant für Portierungen):

- `pages/settings.php`: `open_mode` in der Whitelist `$choices`, Auswahl als `Form::choice()` im Panel „Darstellung“ oberhalb der Schließen-Schaltfläche. Ohne gültigen Wert bleibt die Einstellung unangetastet.
- `lib/Cache.php`: Der Wert wandert als `openMode` in die Frontend-Konfiguration; beim Lesen gegen die drei erlaubten Werte geprüft, sonst `always`. Damit bleibt eine beschädigte Konfiguration auf der sicheren Seite.
- `assets/consent-kit.js`: Beim Start entscheidet `suppressed()` in `ConsentKitElement`, ob der Hinweis unterdrückt wird. Die Methode sitzt in der bestehenden Kette hinter `wasDismissed()`, damit GPC und „für diese Sitzung geschlossen“ unverändert Vorrang behalten. In der Vorschau (`cfg.preview`) greift sie nie.
- `blockedEmbed()` sucht `consent-embed[service]` im Dokument und meldet `true`, sobald ein Dienst dabei ist, der in der Konfiguration existiert und noch keine Einwilligung hat. Platzhalter unbekannter Dienste zählen nicht, weil sie ohnehin keinen Weg zur Einwilligung bieten.
- `loadsOnConsent(service)` (modulweite Funktion) prüft `head`, `body`, `jsAccept` und `jsEvents` eines Dienstes. Trifft das auf einen **optionalen** Dienst zu, ist `on_demand` wirkungslos und der Hinweis erscheint trotzdem – ein solcher Dienst würde sonst nie starten. Nur `never` unterdrückt ausnahmslos.
- Die Einstellungsseite warnt bei `on_demand`/`never`, wenn aktive Dienste eigenen Code mitbringen, und nennt sie beim Namen (`consent_kit_open_mode_warning`). Geprüft werden `html_head`, `html_body`, `js_accept` und hinterlegte Ereignisse.

Die schwebende Schaltfläche bleibt wie bisher rein optional (`trigger`) – der Einstieg kann genauso über einen eigenen Link `<a href="#consent-kit">` laufen.

#### Neu: Niederländisch und Italienisch

Frontend-Texte und Dienst-Vorlagen sprechen jetzt vier Sprachen. Das Backend bleibt bei Deutsch und Englisch.

- `resources/texts.php`: Blöcke `nl` und `it` mit allen 52 Schlüsseln. Die Auflösung läuft unverändert über `Texts::defaultsFor()`, das zuerst den vollen Code (`nl_nl`), dann die zweistellige Form (`nl`) und zuletzt `en` versucht — es ist also keine Änderung am Code nötig, damit die Sprachen greifen.
- `presets/*.json`: Alle 189 mehrsprachigen Felder der 38 Vorlagen um `nl` und `it` ergänzt — Dienstbeschreibungen, Hinweise, Parameter-Beschriftungen und die Zwecke der 125 Cookie- und Storage-Einträge. Übernommen wird das beim Anlegen eines Dienstes aus einer Vorlage; bereits angelegte Dienste bleiben unverändert.
- Korrigiert: Die Standardtexte `intro` verwiesen in beiden Sprachen noch auf „Cookie-Einstellungen“ bzw. „Cookie settings“.

#### Geändert: Wording

Der Dialog verwaltet Dienste und jede Form von Speicher (Cookies, Local Storage, Session Storage, IndexedDB) – „Cookie-Einstellungen“ war dafür zu eng und sachlich falsch. Betroffen sind Frontend-Texte und Backend-Beschriftungen:

- `resources/texts.php`: `trigger` „Cookie-Einstellungen“ → „Datenschutz-Einstellungen“ (en: „Cookie settings“ → „Privacy settings“), `embed_settings` und `embed_text` entsprechend.
- `lang/*.lang`: Beschriftung der schwebenden Schaltfläche, Hilfetext mit dem Beispiel-Link, GPC-Hinweistext.
- `docs/`: Beispiel-Links und Beschreibung des Platzhalters.

Bestehende Übersetzungen in der Datenbank bleiben unangetastet – geändert wurden nur die Standardtexte. Wer die Texte im Backend überschrieben hat, behält seine Fassung.

#### Hinweis zum Update

Es sind keine Datenbankänderungen nötig. Die neue Einstellung greift ohne Eintrag auf `always` zurück — das Verhalten bleibt nach dem Update also unverändert, bis sie bewusst umgestellt wird. Die geänderten Standardtexte wirken nur dort, wo sie im Backend nicht überschrieben wurden; die ergänzten Sprachen der Vorlagen gelten für neu angelegte Dienste, bestehende bleiben wie sie sind.

## 1.0.1 – 2026-10-03

#### Behoben

- **YRewrite-Default-Domain:** Die Seiten „Dienste“ und „Einstellungen“ brachen mit einem `TypeError` ab, wenn YRewrite eine Default-Domain ohne Host kennt (`rex_yrewrite_domain::getHost()` liefert dort `null`). Diese Domain wird beim Abgleich jetzt übersprungen, bevor der Host normalisiert wird. (#11)

#### Intern

- Cache-Leerung bei Sprachänderungen (`CLANG_ADDED`, `CLANG_UPDATED`, `CLANG_DELETED`) wird in einem Aufruf registriert. Danke an [@christophboecker](https://github.com/christophboecker) (#10).

## 1.0.0 – 2026-09-27

Die erste stabile Version von Consent Kit: Einwilligungsverwaltung für REDAXO mit einer neutralen, barrierefreien Web Component im Frontend, einem kompakten Backend und einem nachvollziehbaren Protokoll. Consent Kit ist der Nachfolger des `consent_manager` und kann parallel zu ihm installiert werden. So ist ein Umstieg ohne Lücke möglich.

#### Frontend

- **Web Components** `<consent-kit>` (Hinweis und Einstellungen) und `<consent-embed>` (2-Klick-Platzhalter) im Shadow DOM, ohne Abhängigkeiten. Die Einbindung erfolgt automatisch, alternativ über `REX_CONSENT_KIT[]` oder `Consent::head()`.
- **Vier Formen des Hinweises:** Box, Leiste, Dialog und Off-Canvas. Wahlweise mit Gruppen-Schaltern direkt im Hinweis, bewusst ohne Vorauswahl.
- **Gleichwertige Entscheidung:** „Alle ablehnen“ und „Alle akzeptieren“ sind technisch immer gleich gestaltet. Es gibt keine Variable, die eine Schaltfläche hervorhebt.
- **Einwilligung je Dienst mit Fassungsstand:** Ändert sich ein Dienst, wird nur zu diesem neu gefragt. „Einwilligung widerrufen“ stoppt die Dienste, löscht den Cookie und protokolliert den Widerruf.
- **2-Klick-Platzhalter** für Videos, Karten und Social Media mit den Aktionen „einmal laden“, „immer erlauben“ und „Einstellungen“. `<oembed>`-Tags aus CKEditor 5 und TinyMCE werden automatisch gesperrt, iframes bekannter Dienste auf Wunsch ebenfalls. Im Text des Platzhalters sind Links zur Datenschutzerklärung möglich (`{privacy}`, `{imprint}`, `{service_privacy}`). Für Dienste, die fehlen oder inaktiv sind, lässt sich nichts laden.
- **Signale:** Google Consent Mode v2 (Standardwerte früh im `<head>`, automatisch aktiv, sobald ein Dienst Signale nutzt) und Global Privacy Control (ablehnen, nachfragen oder ignorieren).
- **Barrierefrei:** natives `<dialog>`, Fokusführung, vollständige Tastaturbedienung, Mindest-Trefferflächen, `prefers-reduced-motion` und `forced-colors`.
- **JavaScript-API:** `ConsentKit.has()`, `accepted()`, `accept()`, `open()`, `withdraw()`, `reset()` und `onChange()`, dazu die Ereignisse `consentkit:ready` und `consentkit:change`. Links mit `href="#consent-kit"` oder der alten Klasse `consent_manager-show-box` öffnen die Einstellungen.

#### Backend

- **Dienste × Domains** als kompakte Matrix, Domains kommen automatisch aus YRewrite. **Varianten** je Domain oder Sprache erlauben andere IDs und anderen Code.
- **38 geprüfte Vorlagen** (Deutsch/Englisch) mit Scripts, Cookies, Storage-Einträgen, Laufzeiten und Quellenangabe. Eigene Vorlagen lassen sich update-sicher ablegen, importieren und exportieren.
- **Conversions ohne Code:** Anfrage, Registrierung, Terminbuchung oder Seitenaufruf werden per Klick, Seite oder Formular gemeldet. Den Aufruf je Anbieter (GA4, Google Ads, Meta, Matomo, OpenAI Pixel, Microsoft UET/Clarity …) liefert die Vorlage.
- **Cookie-Scanner** mit tatsächlicher Laufzeit aus dem Browser und optionaler Open Cookie Database.
- **Design-Editor** mit Live-Vorschau aller Formen, hellem und dunklem Farbschema und Kontrastprüfung. Gestaltet wird über rund 60 CSS Custom Properties (`--ck-*`), dazu kommen `--ck-rem` für Seiten mit verkleinerter Grundschrift und ein eigenes Stylesheet im Shadow DOM.
- **Texte** je Sprache überschreibbar, fehlende Übersetzungen per WriteAssist mit einem Klick.
- **Protokoll** ohne IP-Adresse und User-Agent, mit Schnappschuss dessen, was zur Auswahl stand. Bereinigung per Cronjob oder `consent_kit:log-purge`.
- **Übernahme aus `consent_manager`** direkt aus den Tabellen oder aus einem JSON-Export. Übernommene Dienste starten inaktiv, ein Bericht nennt, was zu prüfen ist.

#### Für Entwickler

- PHP-API `FriendsOfRedaxo\ConsentKit\Consent`: `has()`, `state()`, `embed()`, `oembed()`, `overview()` (Dienste-Liste für die Datenschutzerklärung, auch als `REX_CONSENT_KIT[output=overview]`) und `head()`.
- Extension Points `CONSENT_KIT_CONFIG` und `CONSENT_KIT_SAVED`.
- Dokumentation in elf Kapiteln direkt im Backend unter **Hilfe**.

#### Update von einer Beta

Eine neue `update.php` ergänzt beim Update über den Installer fehlende Tabellen und Spalten und leert den Konfigurations-Cache. Bestehende Dienste, Einstellungen und Einwilligungen bleiben erhalten. Neu gegenüber 1.0.0-beta4 ist nur dieser Update-Pfad, am Verhalten ändert sich nichts.

#### Voraussetzungen

REDAXO ≥ 5.18, PHP ≥ 8.2. Optional: YRewrite (Domains), Cronjob (Protokoll bereinigen), WriteAssist (Übersetzungen).

#### Danke

An **Alex Wenz** ([@alexwenz](https://github.com/alexwenz)) für die ersten Beiträge von außen: fünf sorgfältig begründete und gründlich geprüfte Pull Requests sowie zwei Issues aus dem Umstieg einer echten Kundenseite. Sie sind alle in diese Version eingeflossen. Und an alle, die die Betas ausprobiert und Rückmeldung gegeben haben.

Consent Kit ist ein Werkzeug und ersetzt keine Rechtsberatung. Entwickelt von [KLXM Crossmedia](https://klxm.de) für Friends Of REDAXO, MIT-Lizenz.

## 1.0.0-beta4 – 2026-09-26

Vielen Dank an **Alex Wenz** ([@alexwenz](https://github.com/alexwenz)): Alle Änderungen dieser Version gehen auf seine Pull Requests und Issues zurück, entstanden beim Umstieg einer Kundenseite von consent_manager – sorgfältig begründet und gründlich geprüft.

- Platzhalter: `{privacy}`, `{imprint}` und `{service_privacy}` im Text werden zu Links auf die eigene Datenschutzerklärung, das Impressum bzw. die Datenschutzerklärung des Dienstes; der übrige Text bleibt maskiert (#7).
- Platzhalter für Dienste, die nicht angelegt, inaktiv oder der Domain nicht zugeordnet sind: kein „Inhalt einmal laden“ mehr, sondern „Dieser Inhalt ist derzeit nicht verfügbar“. Der Name kommt aus der gleichnamigen Vorlage statt des rohen Schlüssels; angemeldete Redakteure sehen, welcher Dienst fehlt, die Konsole meldet es ebenfalls (#4).
- `ConsentKit.accept()` für eigene 2-Klick-Lösungen (#2), `--ck-rem` für Seiten mit verkleinerter Grundschrift (#3), Cache-Buster für das eigene Stylesheet (#6).
- Behoben: Vorlagensuche und Filter unter „Dienst hinzufügen“ blendeten nichts aus (#1); der Platzhalter wurde auf schmalen Schirmen abgeschnitten (#5).

## 1.0.0-beta3 – 2026-09-23

- **Eigene Vorlagen importieren und exportieren** unter **Werkzeuge → Eigene Vorlagen**: angelegte Dienste als Vorlagen-Datei herunterladen (alle oder eine Auswahl, einzeln auch im Dienst-Formular) und fremde Vorlagen einspielen. Der Export enthält Code, Cookies und die auszufüllenden Felder, aber nie die eingetragenen IDs, Domains, Varianten oder den Status – die Platzhalter `{{…}}` bleiben im Code stehen. Der Import prüft Schlüssel, Gruppe, Eintragsarten, Laufzeiten und Consent-Mode-Signale und benennt fehlerhafte Einträge einzeln. Vorhandene eigene Vorlagen lassen sich dort auch herunterladen und löschen.
- Behoben: Nach einem REDAXO-Cache-Reset brach die nächste Aktion, die den Konfigurations-Cache leert, mit einer `UnexpectedValueException` ab („Failed to open directory“) – der Ordner `var/cache/addons/consent_kit/` existierte dann nicht mehr. Betroffen waren alle Speichervorgänge sowie die Sammelübersetzung.
- Neues Kapitel **Eigene Vorlagen** in der Hilfe: wie Platzhalter (`params`, `{{measurement_id}}`, `{{lang}}`, `{{domain}}`), `placeholder` und `pattern` zusammenspielen, was beim Export draußen bleibt und worauf beim Weitergeben zu achten ist.

## 1.0.0-beta2 – 2026-09-23

- Neue Form des Hinweises: **Off-Canvas** – ein Panel über die volle Höhe am linken oder rechten Rand, wie bei Box und Leiste ohne Abdunklung, die Seite bleibt bedienbar. Breite über `--ck-offcanvas-width`, auf schmalen Schirmen volle Breite; das Einfahren entfällt bei `prefers-reduced-motion`.
- Option **Gruppen im Hinweis zeigen** (nur bei Dialog und Off-Canvas): Der Hinweis listet die Gruppen mit Schaltern, die mittlere Schaltfläche wird „Auswahl speichern“. Es ist bewusst nichts vorausgewählt – eine Vorbelegung wäre keine wirksame Einwilligung. Die einzelnen Dienste bleiben in den Einstellungen.
- Die Vorschau im Design-Editor hat einen Umschalter für die Form (Box, Leiste, Dialog, Off-Canvas). Damit lassen sich die Formen durchprobieren, ohne die gespeicherte Einstellung zu ändern.
- Behoben: Im Hinweis mit Gruppen liessen sich die Schalter nicht bedienen – der Zustand wurde aus den (dort nicht vorhandenen) Dienst-Schaltern abgeleitet und sofort wieder zurueckgesetzt.
- Die Einstellungen behalten die Off-Canvas-Form: Wer den Hinweis seitlich einfahren laesst, bekommt auch beim erneuten Aufruf ein Panel an derselben Seite statt eines mittigen Dialogs. Breite optional ueber `--ck-offcanvas-settings-width`.
- Behoben: Bei langem Inhalt konnte der Textbereich des Hinweises die Schaltflächen aus dem Dialog schieben, sodass „Akzeptieren“ unter dem sichtbaren Bereich lag. Jetzt scrollt der Inhalt, die Schaltflächen bleiben immer vollständig sichtbar.
- Gestaltung deutlich erweitert: Abstände, Zeilenhöhe, Überschriften- und Nebentextgröße, Innenabstand, Schriftstärke, Rahmenbreite, Schreibweise und Hover-Farben der Schaltflächen, Größe der Schalter, Eckenradius von Gruppen und Tabellen, Backdrop-Filter, Mindesthöhe des Platzhalters. Alle neuen Variablen behalten als Standard exakt den bisherigen Wert, die Darstellung ändert sich also nicht von selbst.
- Eigenes Stylesheet unter **Design**: Eine CSS-Datei (Projektpfad oder vollständige Adresse) wird zusätzlich im Shadow DOM geladen und erreicht damit auch Elemente ohne eigene Variable – projektübergreifend wiederverwendbar.
- Design-Editor nach Themen gegliedert (Farben hell/dunkel, Schrift, Abstände und Breiten, Form, Schaltflächen); die Kontrastprüfung berücksichtigt auch die Hover-Farben.
- Die Schaltflächen bleiben bewusst gemeinsam gestaltet: Es gibt weiterhin keine Variable, mit der sich „Akzeptieren“ gegenüber „Ablehnen“ hervorheben ließe.

## 1.0.0-beta1 – 2026-09-22

Erste öffentliche Beta. Rückmeldungen bitte über die GitHub-Issues.

- Reiter „Ereignisse“ je Dienst: Conversions (Anfrage, Registrierung, Terminbuchung, Seite) per Klick/Seite/Formular ohne Code; Aufrufe für OpenAI Pixel, Meta Pixel, Google Ads, GA4 und Matomo in den Vorlagen.
- Vorlage „OpenAI Measurement Pixel (ChatGPT Ads)“ mit Consent-Aufrufen; Anleitung zum Conversion-Tracking in den Tipps.
- Cookie-Scanner zeigt die tatsächliche Laufzeit aus dem Browser neben der dokumentierten und markiert Abweichungen.
- Schlüssel von Diensten und Gruppen sind nach dem Anlegen gesperrt (Freigabe mit Rückfrage).
- „Einwilligung widerrufen“ im Einstellungen-Dialog (Cookie löschen, Dienste stoppen, Protokoll „Widerrufen“), `ConsentKit.withdraw()`.
- Sprachfelder per WriteAssist aus der Standardsprache übersetzen (wenn installiert und konfiguriert): einzeln, alle leeren Felder eines Formulars oder unter Werkzeuge alle fehlenden Übersetzungen einer Sprache.
- `<oembed>`-Tags von CKEditor 5 und TinyMCE (YouTube, Vimeo, Hosts der Dienste) werden automatisch in gesperrte Platzhalter umgewandelt; `Consent::oembed()`, `Consent::head()`.
- Schließen-Schaltfläche (×) und Escape: schließen ohne Entscheidung, für die Browser-Sitzung gemerkt; abschaltbar. Warnung, wenn eine Startseite als Datenschutzerklärung/Impressum gewählt ist. Einstellungen bleiben unangetastet, wenn ein veraltetes Formular gespeichert wird.
- Usability-Runde: Dienste × Domains als kompakte Matrix, Varianten je Domain/Sprache, Fokus und Formatprüfung bei Vorlagen-IDs, bedingte Einstellungen, Einstieg für Erstnutzer, Mobilansicht ohne horizontales Scrollen.
- Vorlagen „Google Analytics 4 / Google Ads (über Tag Manager)“, eigene Vorlagen update-sicher im Data-Ordner.
- `Consent::overview()` bzw. `REX_CONSENT_KIT[output=overview]`, Extension Points `CONSENT_KIT_CONFIG` und `CONSENT_KIT_SAVED`.
- Dokumentation in elf Kapiteln mit eigener Hilfe-Seite, darunter „Conversions und Ereignisse“.
- Erste Fassung: Web Components `<consent-kit>` und `<consent-embed>`, Dienste × Domains, Varianten je Domain/Sprache, 38 geprüfte Vorlagen (de/en), Google Consent Mode v2, Global Privacy Control, Protokoll mit Revisionen, Design-Editor mit Live-Vorschau, Cookie-Scanner, Übernahme aus `consent_manager`.
