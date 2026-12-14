# Interaktives 3D-Tellurium (Sonne–Erde–Mond)

Datenschutzkonforme, iPad-optimierte 3D-Webanwendung für den Physikunterricht (Sek I, KC Niedersachsen NW 5/6) ohne externe Requests zur Laufzeit.

## Starten (lokal)

Da ES-Module im Browser über HTTP ausgeliefert werden müssen, starte einen beliebigen lokalen Webserver im Projektordner, z. B.:

```bash
python3 -m http.server 8080
```

und öffne anschließend `http://localhost:8080` im Browser.

## Projektstruktur

- `index.html` – Einstiegspunkt & Dark-UI inkl. einklappbarem Steuerungs-Panel und Modellkritik-Overlay
- `css/style.css` – Responsives, Touch-optimiertes Styling ohne externe Fonts
- `js/main.js` – Three.js-Szene, iPad-optimierter Renderer, OrbitControls, Kamera-Modi & UI-Steuerung
- `js/celestialBodies.js` – Sonne (inkl. Korona-Sprite), Erde (23,5° konstante Achsneigung, Wolken, Fresnel-Atmosphäre, Nachtlichter-Shader), Mond (5° geneigte Bahn, ~27,3 Tage) und didaktische Hilfslinien
- `js/fallbacks.js` – Prozedurale Canvas-Fallback-Texturen bei fehlenden Bilddateien
- `vendor/three/` – Lokal gebündelte ES-Module (`three.module.min.js` & `OrbitControls.js`)
- `assets/textures/` – Optionaler Ordner für eigene 2K-`.webp`-Texturen (Anleitung in `assets/textures/README.md`)
