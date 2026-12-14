# Texturen für das 3D-Tellurium

Dieses Verzeichnis nimmt lokale Planetentexturen im `.webp`-Format (maximal **2K**, z. B. `2048 × 1024 px`) auf.  
**Offline- & Fallback-Hinweis:** Solange einzelne oder alle Bilddateien hier fehlen, erzeugt die Anwendung automatisch prozedurale Fallback-Texturen per HTML5-Canvas (`js/fallbacks.js`) — die App funktioniert also sofort ohne Fehler und ohne externe Requests.

## Benötigte Dateinamen

Lege die Dateien exakt mit diesen Namen in `assets/textures/` ab:

| Dateiname | Verwendung | Farbraum / Kanal | Empfohlene Auflösung |
|---|---|---|---|
| `earth_day.webp` | Tagseite der Erde (Farbtextur) | sRGB | 2048 × 1024 (2K) |
| `earth_specular.webp` | Glanz-/Rauheitskarte (Ozeane glänzend, Land matt) | Linear / Graustufen | 2048 × 1024 (2K) |
| `earth_bump.webp` | Höhenrelief / Gebirge (Bump Map) | Linear / Graustufen | 2048 × 1024 (2K) |
| `earth_clouds.webp` | Wolkenschicht (Alpha Map: weiß = Wolken, schwarz = transparent) | Linear / Graustufen | 2048 × 1024 (2K) |
| `earth_night.webp` | *(Optional)* Nachtlichter auf der sonnenabgewandten Seite | sRGB | 2048 × 1024 (2K) |
| `moon.webp` | Mondoberfläche | sRGB | 2048 × 1024 (2K) |
| `sun.webp` | Sonnenoberfläche (Photosphäre / Granulation) | sRGB | 2048 × 1024 (2K) |

> **Hinweis zu `earth_specular.webp`:** Klassische Specular-Maps (z. B. von Solar System Scope, Ozeane = weiß, Land = schwarz) werden beim Laden automatisch für die PBR-Roughness-Map invertiert, sodass die Ozeane glänzen und Kontinente matt erscheinen. Auch bereits invertierte Roughness-Maps (Ozeane = dunkel, Land = hell) werden automatisch erkannt.

## Woher bekomme ich freie 2K-Texturen?

Sehr gut geeignet sind die frei lizenzierten 2K-Texturen von **Solar System Scope** (CC BY 4.0, Suchbegriff: *Solar System Scope Textures*, 2K-Variante):

1. Lade dort folgende 2K-Dateien herunter:
   - *2k Earth Daymap* → umwandeln zu `earth_day.webp`
   - *2k Earth Specular Map* → umwandeln zu `earth_specular.webp`
   - *2k Earth Normal/Bump Map* (bzw. NASA Blue Marble Topography / Relief-Graustufenbild) → umwandeln zu `earth_bump.webp`
   - *2k Earth Clouds* → umwandeln zu `earth_clouds.webp`
   - *2k Earth Nightmap* *(optional)* → umwandeln zu `earth_night.webp`
   - *2k Moon* → umwandeln zu `moon.webp`
   - *2k Sun* → umwandeln zu `sun.webp`
2. Konvertiere die heruntergeladenen `.jpg`-Dateien lokal zu `.webp` (Qualität ~80–85 %, max. 2048 px Breite für flüssige iPad-Performance), z. B. mit `cwebp`:
   ```bash
   cwebp -q 82 2k_earth_daymap.jpg -o earth_day.webp
   cwebp -q 80 2k_earth_specular_map.jpg -o earth_specular.webp
   cwebp -q 80 2k_earth_clouds.jpg -o earth_clouds.webp
   cwebp -q 80 2k_earth_nightmap.jpg -o earth_night.webp
   cwebp -q 82 2k_moon.jpg -o moon.webp
   cwebp -q 82 2k_sun.jpg -o sun.webp
   ```
3. Lege die `.webp`-Dateien direkt in diesem Ordner (`assets/textures/`) ab und lade die Anwendung neu.
