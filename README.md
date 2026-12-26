# Webseite SAMCO Holding

Statische Seite mit einer 3D-Szene in three.js. Keine Abhängigkeiten, keine Cookies, keine externen Dienste.

- Bauen: `node build.mjs`, Ergebnis in `dist/`
- Lokal ansehen: `npm start`
- Name, Adresse, E-Mail, Firmenbuchnummer: nur in `site.config.json`. Auch der Schriftzug in 3D folgt `marke`.
- Texte der Firmen: `src/index.html`. Fotos: `src/bilder/` (`name.jpg` groß, `-2`/`-3` Nebenfotos, `-raum` unscharfer Hintergrund). Logos: `src/logos/`. 3D: `src/szene.js`.
- Farben: die Variablen am Anfang von `src/stil.css`, die 3D-Szene liest sie mit.

## Nach der Gründung

1. Daten in `site.config.json` eintragen und `gegruendet` auf `true` stellen. Die Hinweise "geplant" verschwinden, der Build bricht ab, solange Pflichtangaben fehlen.
2. `suchmaschinen` auf `true` stellen und die Zeile `X-Robots-Tag` aus `vercel.json` löschen.
3. Impressum und Datenschutz rechtlich prüfen lassen.

Schriften: Jost und Figtree (SIL Open Font License), selbst gehostet. three.js: MIT.
