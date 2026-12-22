# Interaktives 3D-Tellurium (Sonne–Erde–Mond)

Datenschutzkonforme, iPad-optimierte 3D-Webanwendung für den Physikunterricht (Sek I, KC Niedersachsen NW 5/6) ohne externe Requests zur Laufzeit.

## Starten (lokal)

Da ES-Module im Browser über HTTP ausgeliefert werden müssen, starte einen beliebigen lokalen Webserver im Projektordner, z. B.:

```bash
python3 -m http.server 8080
```

und öffne anschließend `http://localhost:8080` im Browser.

## Bisherige und neue Ansicht

Das bisherige Modell (`index.html` und `igs-delmenhorst.html`) bleibt dauerhaft erhalten. Die neue Ansicht entsteht daneben in `probe/` und ersetzt es nicht. Ein Knopf oben links in beiden Seiten führt zum Entwurf (`probe/a-weltraum.html`, `probe/a-schulhof.html`), von dort geht es über „Bisherige Ansicht“ zurück. Gewählt am 22.12.2026: Entwurf A mit schlichtem Arm, ohne Zahnräder.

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
