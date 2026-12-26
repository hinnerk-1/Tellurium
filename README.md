# Interaktives 3D-Tellurium (Sonne–Erde–Mond)

Datenschutzkonforme, iPad-optimierte 3D-Webanwendung für den Physikunterricht (Sek I, KC Niedersachsen NW 5/6) ohne externe Requests zur Laufzeit.

## Starten (lokal)

Da ES-Module im Browser über HTTP ausgeliefert werden müssen, starte einen beliebigen lokalen Webserver im Projektordner, z. B.:

```bash
python3 -m http.server 8080
```

und öffne anschließend `http://localhost:8080` im Browser.

## Projektstruktur

- `index.html` – **Weltraum-Perspektive (3D-Tellurium):** Sonne–Erde–Mond-System inkl. einklappbarem Steuerungs-Panel und Modellkritik-Overlay
- `igs-delmenhorst.html` – **Horizont-Perspektive (IGS Delmenhorst, 53,1° N):** Reales 3D-Schulmodell mit Himmelskuppel, Jahreszeiten-Sonnenbögen, 6-m-Schattenstab, Einfallswinkel-Lichtbündel („Taschenlampen-Prinzip“) & Breitengrad-Vergleich
- `css/style.css` – Responsives, Touch-optimiertes Styling ohne externe Fonts
- `js/main.js` – Steuerung des 3D-Telluriums
- `js/celestialBodies.js` – Sonne (inkl. Korona-Sprite), Erde (23,5° konstante Achsneigung, Wolken, Fresnel-Atmosphäre, Nachtlichter-Shader), Mond (5° geneigte Bahn, ~27,3 Tage) und didaktische Hilfslinien
- `js/igsDelmenhorst.js` – Wiederverwendbares 3D-Architekturmodell der IGS Delmenhorst (Pestalozziweg 88, reale OSM-Grundrisse, nordgerecht)
- `js/solarAstronomy.js` – Astronomische Sonnenstands-, Tageslängen- und Einstrahlungsberechnung
- `js/skyDome.js` – 3D-Himmelskuppel, dynamischer Tag-/Nacht-Himmel, Vergleichs-Sonnenbögen & Lichtbündel-Visualisierung
- `js/igsHorizonApp.js` – Steuerung der Horizont-Simulation (mit Datumssynchronisation zum Tellurium)
- `js/fallbacks.js` – Prozedurale Canvas-Fallback-Texturen & 3D-Label-Sprites
- `vendor/three/` – Lokal gebündelte ES-Module (`three.module.min.js` & `OrbitControls.js`)
- `assets/textures/` – Optionaler Ordner für eigene 2K-`.webp`-Texturen (Anleitung in `assets/textures/README.md`)

## Gestaltung „Präparat“ (seit 26.12.2026)

Tellurium-Ansicht im Stil der übrigen Lernmodelle, Stilreferenz ist `modellauge-3d`. Gegenüber der dunklen Fassung (d0bca27) sind nur Farben, Schrift, Licht und Oberflächen geändert; Navigation, Texte, Reihenfolge und Steuerungslogik sind gleich. Die Sonnenbahn-Seite `igs-delmenhorst.html` behält ihr bisheriges Aussehen.

- `css/praeparat.css` – Gestaltung, wird nach `style.css` geladen und nur von `index.html` eingebunden
- `js/palette.js` – Farben für 3D-Szene und Schaubilder
- `assets/textures/` – Erde nach NASA Blue Marble ([SVS 2915](https://svs.gsfc.nasa.gov/2915)), Glanz- und Reliefkarte daraus abgeleitet, Mond nach NASA LRO ([SVS 4720](https://svs.gsfc.nasa.gov/4720)). Farben leicht angepasst.
- Sternenhimmel und Weltall-Hintergrund entfallen zugunsten des Papiergrunds.
- In der Modell-Sammlung steht beim Eintrag `tellurium` in `modelle.json` `"ordner": ["assets/textures"]`, weil die Texturen erst zur Laufzeit geladen werden.
