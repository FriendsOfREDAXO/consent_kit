# Gestaltung

Die Komponente ist bewusst neutral: Sie übernimmt die Schrift der Seite, bringt zurückhaltende Farben mit und lässt sich über wenige Variablen an jedes Design anpassen. Das Shadow DOM schützt sie vor dem CSS der Website – und umgekehrt.

## Design-Editor

**Design** zeigt links die Variablen – Farben hell und dunkel, Schrift, Abstände und Breiten, Form, Schaltflächen –, rechts eine Live-Vorschau mit den echten Diensten: Hinweis, Einstellungen und Platzhalter, alle vier Formen (Box, Leiste, Dialog, Off-Canvas), hell und dunkel, Desktop und Mobil. Der Formen-Umschalter wirkt nur in der Vorschau; gespeichert wird die Form unter **Einstellungen**. Eine Kontrastprüfung meldet Kombinationen unter WCAG AA (4,5 : 1 für Text, 3 : 1 für Rahmen und das Keks-Symbol). Gespeichert werden nur Abweichungen vom Standard.

Abgeleitete Felder – Hover-Farben und die Farben der Keks-Schaltfläche – zeigen den Wert, der tatsächlich gilt, und folgen ihrem Ausgangsfeld, bis Sie sie selbst ändern. Gespeichert werden sie nur, wenn sie davon abweichen.

Wer die Werte lieber im eigenen Stylesheet pflegt, kopiert den Block unter „Als CSS für das eigene Stylesheet“.

## Variablen

```css
consent-kit,
consent-embed {
    --ck-accent: #0a7d5a;
    --ck-button-bg: #0a7d5a;
    --ck-button-border: #0a7d5a;
    --ck-radius: 4px;
}
```

| Variable | Standard hell | Dunkel (`--ck-dark-…`) | Wirkung |
| --- | --- | --- | --- |
| `--ck-bg` | `#ffffff` | `#18181b` | Hintergrund |
| `--ck-text` | `#1a1a1a` | `#f4f4f5` | Text |
| `--ck-muted` | `#595959` | `#b4b4bb` | Nebentext |
| `--ck-border` | `#8c8c8c` | `#8e8e96` | Rahmen, Schalter aus |
| `--ck-line` | `#d9d9d9` | `#3f3f46` | Trennlinien |
| `--ck-accent` | `#1d4ed8` | `#93c5fd` | Links, Schalter an, Fokusrahmen |
| `--ck-button-bg` | `#1f2937` | `#f4f4f5` | Schaltflächen |
| `--ck-button-text` | `#ffffff` | `#18181b` | Schaltflächen-Text |
| `--ck-button-border` | `#1f2937` | `#f4f4f5` | Schaltflächen-Rahmen |
| `--ck-shadow` | weicher Schatten | kräftiger | Schatten des Dialogs |
| `--ck-backdrop` | `rgba(0,0,0,.55)` | `rgba(0,0,0,.7)` | Abdunklung hinter dem Dialog |

Die Hover-Farben der Schaltflächen gibt es ebenfalls hell und dunkel. Ohne eigene Hover-Farben hellt der Standard die Schaltfläche auf. Sind eigene gesetzt – im Backend oder im eigenen Stylesheet –, entfällt die Aufhellung für dieses Thema, die Farben erscheinen exakt wie eingestellt:

| Variable | Standard | Wirkung |
| --- | --- | --- |
| `--ck-button-hover-bg` | wie `--ck-button-bg` | Schaltfläche im Hover |
| `--ck-button-hover-text` | wie `--ck-button-text` | Text im Hover |
| `--ck-button-hover-border` | wie `--ck-button-border` | Rahmen im Hover |
| `--ck-button-hover-filter` | automatisch | Ausdrücklicher Hover-Effekt, gilt dann immer: `none` schaltet ihn ab, z. B. `brightness(1.1)` setzt einen eigenen. Ohne Wert: `brightness(1.15)`, solange keine eigenen Hover-Farben gesetzt sind. Im Backend: „Hover-Effekt“ (`auto`) |
| `--ck-dark-button-hover-filter` | wie oben | Nur für das dunkle Thema |

### Keks-Schaltfläche

Die schwebende Schaltfläche öffnet die Einstellungen erneut. Unter **Design → Keks-Schaltfläche** wählen Sie den Stil – **Keks im Kreis** (Standard) oder **Nur Keks** ohne Kreis, Rahmen und Schatten – und optional ein **eigenes Symbol** als SVG aus dem Medienpool. Das eigene Symbol wird als Bild eingebunden und behält seine Farben; Füllung und Umriss gelten nur für den eingebauten Keks. Ist die Datei als Symbol gesetzt, meldet der Medienpool sie beim Löschen als „in Verwendung“.

Ohne eigene Werte übernimmt die Schaltfläche die Farben des Dialogs, wie bisher. Alle Farben gibt es auch dunkel (`--ck-dark-…`):

| Variable | Standard | Wirkung |
| --- | --- | --- |
| `--ck-trigger-bg` | wie `--ck-bg` | Kreis |
| `--ck-trigger-border` | wie `--ck-border` | Rahmen des Kreises |
| `--ck-trigger-text` | wie `--ck-text` | Keks: Umriss und Krümel |
| `--ck-trigger-icon-fill` | wie `--ck-trigger-bg` | Keks: Füllung |
| `--ck-trigger-hover-bg` | wie `--ck-trigger-bg` | Kreis im Hover |
| `--ck-trigger-hover-border` | wie `--ck-trigger-border` | Rahmen im Hover |
| `--ck-trigger-hover-text` | wie `--ck-trigger-text` | Umriss und Krümel im Hover |
| `--ck-trigger-hover-icon-fill` | wie `--ck-trigger-icon-fill` | Füllung im Hover (nur per CSS) |
| `--ck-trigger-size` | `2.75rem` | Größe der Schaltfläche (Trefferfläche, für Touch nicht kleiner) |
| `--ck-trigger-icon-size` | `1.4rem`, bei „Nur Keks“ 85 % der Schaltfläche | Größe des Symbols |
| `--ck-trigger-radius` | `50%` | Ecken des Kreises |
| `--ck-trigger-shadow` | weicher Schatten | Schatten des Kreises |
| `--ck-trigger-icon-shadow` | `0 1px 2px rgba(0,0,0,.35)` | Schatten des Symbols beim Stil „Nur Keks“ (nur per CSS) |

Im eigenen Stylesheet wählt das Attribut den Stil: `<consent-kit trigger-style="cookie">`.

Ohne dunkle Entsprechung:

| Variable | Standard | Wirkung |
| --- | --- | --- |
| `--ck-font` | `inherit` | Schriftart |
| `--ck-rem` | `1rem` | Maßeinheit, aus der sich alle `rem`-Werte dieser Tabelle und die inneren Abstände ableiten (siehe unten) |
| `--ck-font-size` | `1rem` | Schriftgröße |
| `--ck-line-height` | `1.5` | Zeilenhöhe |
| `--ck-heading-size` | `1.2em` | Größe der Überschrift |
| `--ck-heading-weight` | `700` | Stärke der Überschrift |
| `--ck-small-size` | `.875em` | Größe von Nebentext, Tabellen und Details |
| `--ck-space` | `1.25rem` | Innenabstand von Kopf, Inhalt und Fuß |
| `--ck-gap` | `.6rem` | Abstand zwischen Schaltflächen und Gruppen |
| `--ck-radius` | `12px` | Ecken von Dialog und Platzhalter |
| `--ck-button-radius` | `8px` | Ecken der Schaltflächen |
| `--ck-group-radius` | `10px` | Ecken von Gruppen, Tabellen und Hinweisen |
| `--ck-border-width` | `1px` | Rahmen von Dialog, Gruppen und Tabellen |
| `--ck-button-padding` | `.55rem 1rem` | Innenabstand der Schaltflächen |
| `--ck-button-weight` | `600` | Schriftstärke der Schaltflächen |
| `--ck-button-border-width` | `2px` | Rahmenbreite der Schaltflächen |
| `--ck-button-transform` | `none` | z. B. `uppercase` |
| `--ck-button-letter-spacing` | `normal` | Laufweite der Schaltflächen |
| `--ck-switch-width` | `2.75rem` | Breite der Schalter |
| `--ck-switch-height` | `1.5rem` | Höhe der Schalter; der Knopf richtet sich danach |
| `--ck-tap-size` | `2.75rem` | Mindestgröße aller Bedienelemente (44 px, nicht kleiner setzen) |
| `--ck-width` | `30rem` | Breite von Box und Dialog |
| `--ck-settings-width` | `44rem` | Breite des Einstellungen-Dialogs |
| `--ck-offcanvas-width` | `26rem` | Breite des Off-Canvas-Panels (schmale Schirme: volle Breite) |
| `--ck-offcanvas-settings-width` | wie `--ck-offcanvas-width` | Breite der Einstellungen als Off-Canvas-Panel |
| `--ck-backdrop-filter` | `none` | z. B. `blur(4px)` hinter dem Dialog |
| `--ck-z` | `2147483000` | Stapelreihenfolge |
| `--ck-embed-ratio` | `16 / 9` | Seitenverhältnis des Platzhalters |
| `--ck-embed-min-height` | `14rem` | Mindesthöhe des Platzhalters |

### Seiten mit verkleinerter Grundschrift

Alle Größen der Komponente beziehen sich auf `--ck-rem`. Setzt eine Website `html { font-size: 62.5% }` (1rem = 10px), wäre sonst alles auf 62,5 % verkleinert – Schrift, Abstände, Breiten und auch die Mindestgröße der Bedienelemente. Ein Wert gleicht das aus:

```css
consent-kit,
consent-embed {
    --ck-rem: 1.6rem;
}
```

`1.6rem` statt `16px` hält die Komponente an der Schriftgröße, die Besucher im Browser eingestellt haben. Die Umbrüche für schmale Bildschirme hängen nicht davon ab; sie folgen wie jede Media Query der Standardschriftgröße des Browsers.

## Eigenes Stylesheet

Was sich mit Variablen nicht erreichen lässt, geht über eine eigene CSS-Datei: **Design › Eigenes Stylesheet**. Die Datei wird zusätzlich im Shadow DOM geladen und erreicht damit auch Elemente, für die es keine Variable gibt. Sie gilt für alle Komponenten – Hinweis, Einstellungen und Platzhalter. Hinweis und Platzhalter teilen sich Klassen wie `.buttons` und `.btn`; was nur den Platzhalter betreffen soll, gehört deshalb unter `.placeholder`.

```css
/* /assets/consent-kit.css – projektübergreifend wiederverwendbar */
.btn { letter-spacing: .05em; }
.group { border-style: dashed; }
caption { text-transform: uppercase; }
```

Angegeben wird ein projektinterner Pfad (`/assets/consent-kit.css`) oder eine vollständige Adresse. Zwei Dinge sind dabei zu beachten: Eine Datei auf fremder Domain muss dort erreichbar und in der `Content-Security-Policy` der Website erlaubt sein. Und das eigene Stylesheet gewinnt gegen das Basis-CSS (das liegt in der Ebene `@layer consent-kit`) – auch bei geringerer Spezifität; `!important` ist nicht nötig.

An projektinterne Pfade hängt Consent Kit die Änderungszeit der Datei an (`?v=…`), damit Besucher nach einer Änderung nicht die alte Fassung aus dem Browser-Cache sehen. Ein selbst angegebener Query-String bleibt unverändert, ebenso eine vollständige Adresse.

Wer nur Variablen setzen will, braucht dafür kein Feld im Backend: `--ck-*` sind vererbte Custom Properties und wirken deshalb auch aus einem ganz normalen Stylesheet der Website heraus durch die Shadow-Grenze.

```css
consent-kit, consent-embed { --ck-accent: #1e87f0; }
```

Der Dunkelmodus wird über das Attribut `theme` gesteuert (`light`, `dark`, `auto`), nicht über eigene Media Queries: `auto` folgt `prefers-color-scheme`.

## Parts

Für alles, was über Variablen hinausgeht:

| Part | Element |
| --- | --- |
| `dialog` | Hinweis bzw. Einstellungen |
| `button` | **jede** Schaltfläche |
| `close` | das × zum Schließen ohne Entscheidung |
| `withdraw` | Link „Einwilligung widerrufen“ im Einstellungen-Dialog |
| `group` | Gruppe in den Einstellungen und – falls aktiviert – im Hinweis |
| `service` | Dienst innerhalb einer Gruppe |
| `trigger` | schwebende Schaltfläche |
| `placeholder` | Platzhalter von `<consent-embed>` |

```css
consent-kit::part(dialog) { border-width: 2px; }
consent-kit::part(button) { text-transform: uppercase; letter-spacing: .04em; }
consent-kit::part(trigger) { bottom: 5rem; }
```

### Warum es nur ein `button`-Part gibt

„Ablehnen“ muss so leicht erreichbar und so auffällig sein wie „Akzeptieren“. Alle Schaltflächen teilen sich deshalb Klasse und Part – eine einzelne hervorzuheben ist absichtlich nicht vorgesehen. Je nach Platz stehen alle nebeneinander oder alle untereinander; nie steht eine allein in einer Zeile.

## Eigenes Markup

Wer Hinweis und Einstellungen im Markup des eigenen Frameworks (Bootstrap, UIkit, Tailwind …) ausgeben will, statt die Komponente zu gestalten, legt sie selbst in die Seite. Consent Kit zeigt dann diese Elemente statt des eingebauten Dialogs. Wann der Hinweis erscheint, Protokoll, GPC, Fassungen der Dienste, Laden und Widerruf bleiben beim Kit.

**Ausgangspunkt** ist das Fragment `consent_kit/own_markup.php`. Es liefert schlichtes, semantisches HTML mit Klassen `consent-own__…` und ohne Inline-Styles (CSP). Ins Projekt kopieren – gleicher Pfad im Ordner `fragments` eines eigenen AddOns, etwa `project/fragments/consent_kit/own_markup.php` – und dort Klassen und Aufbau anpassen. Ausgabe im Template:

```php
<?= (new rex_fragment())->parse('consent_kit/own_markup.php') ?>
```

Die Inhalte kommen aus `Consent::view()`: Texte der aktuellen Sprache, Zusammenfassung der ersten Ebene, Links zu Datenschutzerklärung und Impressum, Gruppen mit Diensten (siehe [API](07_api.md)).

### Attribute

| Attribut | Wirkung |
| --- | --- |
| `data-consent-kit="banner"` | Hinweis (erste Ebene). Als `<dialog>` nicht-modal, mit `data-consent-kit-modal` modal. Ein anderes Element bekommt anfangs `hidden`. |
| `data-consent-kit="settings"` | Einstellungen. Als `<dialog>` modal; der Fokus geht auf `[data-consent-kit-focus]` bzw. `[autofocus]`. |
| `data-consent-kit-action="accept"` / `"reject"` | Alle akzeptieren / alle ablehnen |
| `data-consent-kit-action="save"` | Auswahl speichern |
| `data-consent-kit-action="settings"` / `"close"` / `"withdraw"` | Einstellungen öffnen / ohne Entscheidung schließen / Einwilligung widerrufen |
| `<input type="checkbox" data-consent-kit-group="…">` | Schalter für alle Dienste einer Gruppe (zeigt „teilweise“ als `indeterminate`) |
| `<input type="checkbox" data-consent-kit-service="…">` | Schalter für einen Dienst |
| `data-consent-kit-if="decided"` / `"gpc"` | nur sichtbar, wenn eine Entscheidung vorliegt (z. B. Widerruf) bzw. der Browser GPC sendet |

Es genügt auch nur eines der beiden: Gibt es nur einen eigenen Hinweis, öffnet „Einstellungen“ den eingebauten Dialog. Aktionen funktionieren überall auf der Seite, etwa ein „Alle ablehnen“ im Footer.

### Pflichtfunktionen werden geprüft

Der Hinweis braucht „Alle akzeptieren“, „Alle ablehnen“ und einen Weg zu den Einstellungen (oder „Speichern“ mit Schaltern); die Einstellungen brauchen „Speichern“ und für jeden optionalen Dienst einen Schalter – für den Dienst oder seine Gruppe. Fehlt etwas, meldet die Browser-Konsole, was fehlt, und es erscheint der eingebaute Dialog. So kann ein unvollständiges Template nie dazu führen, dass Besucher nicht ablehnen oder nicht einzeln wählen können.

Was das Kit nicht prüfen kann, liegt beim Projekt: „Ablehnen“ so auffällig gestalten wie „Akzeptieren“ (kein Hervorheben einer Schaltfläche, siehe unten), ausreichender Kontrast, Tastaturbedienung und Fokus.

### Anzeige dem Framework überlassen

Vor dem Zeigen und Verbergen löst das Kit `consentkit:show` bzw. `consentkit:hide` auf `document` aus (`event.detail`: `view`, `element`). Mit `preventDefault()` übernimmt das eigene Script die Anzeige, z. B. ein Bootstrap-Modal:

```js
document.addEventListener('consentkit:show', (event) => {
    if (event.detail.view !== 'settings') return;
    event.preventDefault();
    bootstrap.Modal.getOrCreateInstance(event.detail.element).show();
});
document.addEventListener('consentkit:hide', (event) => {
    if (event.detail.view !== 'settings') return;
    event.preventDefault();
    bootstrap.Modal.getOrCreateInstance(event.detail.element).hide();
});
```

Während ein Element angezeigt wird, trägt es `data-consent-kit-view="open"` – nützlich als CSS-Haken.

## Barrierefreiheit

- Natives `<dialog>`: Fokusfalle, Escape und „Rest der Seite inert“ kommen vom Browser. Escape und das × schließen ohne Entscheidung – nichts wird geladen, der Hinweis bleibt für die Browser-Sitzung ausgeblendet.
- Box, Leiste und Off-Canvas ziehen beim Seitenaufruf **keinen** Fokus an sich, sind aber der erste Tab-Stopp. Dialog und Einstellungen setzen den Fokus auf die Überschrift und geben ihn beim Schließen zurück.
- Schalter sind echte Checkboxen mit Beschriftung, Gruppen zeigen einen gemischten Zustand.
- Auf schmalen Bildschirmen wird die Cookie-Tabelle zur Liste, es gibt kein horizontales Scrollen.
- Animationen nur ohne `prefers-reduced-motion` – auch das Einfahren des Off-Canvas-Panels; `forced-colors` (Windows-Kontrastmodus) wird unterstützt.
- Mindestgröße der Bedienelemente 44 × 44 px.
